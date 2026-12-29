
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import calendar
import csv
import io
from zoneinfo import ZoneInfo

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, model_validator

from database import SessionLocal
from models import Employee, PayrollRecord
from routers.auth import get_current_employee, require_admin


router = APIRouter(
    prefix="/payroll",
    tags=["Payroll Management"],
)

CENT = Decimal("0.01")
IST = ZoneInfo("Asia/Kolkata")

VALID_PAYMENT_STATUSES = {
    "Pending",
    "Processing",
    "Paid",
}


# ---------------------------------------------------------
# MONEY VALIDATION
# ---------------------------------------------------------

def money(value):
    try:
        result = Decimal(str(value)).quantize(
            CENT,
            rounding=ROUND_HALF_UP,
        )

        if not result.is_finite():
            raise InvalidOperation

    except (InvalidOperation, TypeError, ValueError):
        raise HTTPException(
            status_code=422,
            detail="Invalid monetary amount",
        )

    if result < 0:
        raise HTTPException(
            status_code=422,
            detail="Monetary values cannot be negative",
        )

    return result


def calculate_net_salary(basic, allowances, deductions):
    basic = money(basic)
    allowances = money(allowances)
    deductions = money(deductions)

    net = (
        basic + allowances - deductions
    ).quantize(
        CENT,
        rounding=ROUND_HALF_UP,
    )

    if net < 0:
        raise HTTPException(
            status_code=422,
            detail="Deductions cannot exceed gross salary",
        )

    return net


def current_ist_datetime():
    return datetime.now(IST).replace(tzinfo=None)


# ---------------------------------------------------------
# REQUEST SCHEMAS
# ---------------------------------------------------------

class SalaryStructureUpdate(BaseModel):
    basic_salary: Decimal = Field(
        ge=0,
        max_digits=10,
        decimal_places=2,
    )

    default_allowances: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=10,
        decimal_places=2,
    )

    default_deductions: Decimal = Field(
        default=Decimal("0.00"),
        ge=0,
        max_digits=10,
        decimal_places=2,
    )


class PayrollGenerate(BaseModel):
    month: int = Field(ge=1, le=12)
    year: int = Field(ge=2000, le=2100)


class PayrollDraftUpdate(BaseModel):
    allowances: Decimal = Field(
        ge=0,
        max_digits=10,
        decimal_places=2,
    )

    deductions: Decimal = Field(
        ge=0,
        max_digits=10,
        decimal_places=2,
    )


class PayrollPaymentUpdate(BaseModel):
    payment_status: str

    @model_validator(mode="after")
    def validate_status(self):
        if self.payment_status not in VALID_PAYMENT_STATUSES:
            raise ValueError(
                "payment_status must be Pending, Processing, or Paid"
            )

        return self


# ---------------------------------------------------------
# RESPONSE SERIALIZATION
# ---------------------------------------------------------

def payroll_dict(record, employee=None):
    return {
        "payroll_id": record.payroll_id,
        "employee_id": record.employee_id,

        "employee_name": (
            employee.full_name if employee else None
        ),

        "employee_code": (
            employee.employee_code if employee else None
        ),

        "month": record.payroll_month,

        "month_name": calendar.month_name[
            record.payroll_month
        ],

        "year": record.payroll_year,

        "basic_salary": float(record.basic_salary),
        "allowances": float(record.allowances),
        "deductions": float(record.deductions),
        "net_salary": float(record.net_salary),

        "payment_status": record.payment_status,
        "payment_date": record.payment_date,

        "is_finalized": bool(record.is_finalized),
        "finalized_at": record.finalized_at,
    }


# ---------------------------------------------------------
# SHARED ADMIN PAYROLL QUERY
# ---------------------------------------------------------

def apply_payroll_filters(
    query,
    month=None,
    year=None,
    employee_id=None,
    department_id=None,
    payment_status=None,
    finalized=None,
):
    if month is not None:
        query = query.filter(
            PayrollRecord.payroll_month == month
        )

    if year is not None:
        query = query.filter(
            PayrollRecord.payroll_year == year
        )

    if employee_id is not None:
        query = query.filter(
            PayrollRecord.employee_id == employee_id
        )

    if department_id is not None:
        query = query.filter(
            PayrollRecord.employee_id.in_(
                query.session.query(Employee.employee_id).filter(
                    Employee.department_id == department_id
                )
            )
        )

    if payment_status is not None:
        query = query.filter(
            func.lower(PayrollRecord.payment_status)
            == payment_status.lower()
        )

    if finalized is not None:
        query = query.filter(
            PayrollRecord.is_finalized == finalized
        )

    return query


# ---------------------------------------------------------
# ADMIN: LIST SALARY STRUCTURES
# ---------------------------------------------------------

@router.get("/admin/salary-structures")
def list_salary_structures(
    current_admin: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        employees = (
            db.query(Employee)
            .order_by(Employee.employee_id)
            .all()
        )

        return {
            "total": len(employees),

            "employees": [
                {
                    "employee_id": employee.employee_id,
                    "employee_code": employee.employee_code,
                    "employee_name": employee.full_name,

                    "basic_salary": (
                        float(employee.salary)
                        if employee.salary is not None
                        else None
                    ),

                    "default_allowances": float(
                        employee.default_allowances or 0
                    ),

                    "default_deductions": float(
                        employee.default_deductions or 0
                    ),

                    "employment_status": employee.employment_status,
                }
                for employee in employees
            ],
        }

    finally:
        db.close()


# ---------------------------------------------------------
# ADMIN: UPDATE EMPLOYEE SALARY STRUCTURE
# ---------------------------------------------------------

@router.put("/admin/employees/{employee_id}/salary")
def update_salary_structure(
    employee_id: int,
    payload: SalaryStructureUpdate,
    current_admin: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        employee = (
            db.query(Employee)
            .filter(
                Employee.employee_id == employee_id
            )
            .with_for_update()
            .first()
        )

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found",
            )

        employee.salary = money(payload.basic_salary)

        employee.default_allowances = money(
            payload.default_allowances
        )

        employee.default_deductions = money(
            payload.default_deductions
        )

        db.commit()
        db.refresh(employee)

        return {
            "status": "success",
            "employee_id": employee_id,
            "basic_salary": float(employee.salary),
            "default_allowances": float(
                employee.default_allowances
            ),
            "default_deductions": float(
                employee.default_deductions
            ),
        }

    except HTTPException:
        db.rollback()
        raise

    finally:
        db.close()


# ---------------------------------------------------------
# ADMIN: GENERATE MONTHLY PAYROLL
# ---------------------------------------------------------

@router.post("/admin/generate", status_code=201)
def generate_monthly_payroll(
    payload: PayrollGenerate,
    current_admin: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        active_employees = (
            db.query(Employee)
            .filter(
                func.lower(
                    func.trim(Employee.employment_status)
                ) == "active",

                Employee.salary.is_not(None),
            )
            .order_by(Employee.employee_id)
            .all()
        )

        skipped_without_salary = (
            db.query(Employee)
            .filter(
                func.lower(
                    func.trim(Employee.employment_status)
                ) == "active",

                Employee.salary.is_(None),
            )
            .count()
        )

        created_employee_ids = []
        existing_count = 0

        for employee in active_employees:
            existing = (
                db.query(PayrollRecord)
                .filter(
                    PayrollRecord.employee_id
                    == employee.employee_id,

                    PayrollRecord.payroll_month
                    == payload.month,

                    PayrollRecord.payroll_year
                    == payload.year,
                )
                .with_for_update()
                .first()
            )

            if existing:
                existing_count += 1
                continue

            basic = money(employee.salary)

            allowances = money(
                employee.default_allowances or 0
            )

            deductions = money(
                employee.default_deductions or 0
            )

            net = calculate_net_salary(
                basic,
                allowances,
                deductions,
            )

            record = PayrollRecord(
                employee_id=employee.employee_id,

                payroll_month=payload.month,
                payroll_year=payload.year,

                basic_salary=basic,
                allowances=allowances,
                deductions=deductions,
                net_salary=net,

                payment_status="Pending",
                is_finalized=False,
            )

            db.add(record)

            created_employee_ids.append(
                employee.employee_id
            )

        db.commit()

        return {
            "status": "success",

            "month": payload.month,
            "month_name": calendar.month_name[payload.month],
            "year": payload.year,

            "created_count": len(created_employee_ids),

            "created_employee_ids": created_employee_ids,

            "already_exists_count": existing_count,

            "skipped_without_salary": skipped_without_salary,

            "message": (
                "Review draft records and finalize them "
                "before employees can view them."
            ),
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail=(
                "A payroll record was created concurrently "
                "for this period. Refresh the payroll records "
                "and retry if necessary."
            ),
        )

    finally:
        db.close()


# ---------------------------------------------------------
# ADMIN: LIST PAYROLL RECORDS
# ---------------------------------------------------------

@router.get("/admin/records")
def list_payroll_records(
    month: int | None = Query(
        default=None,
        ge=1,
        le=12,
    ),

    year: int | None = Query(
        default=None,
        ge=2000,
        le=2100,
    ),

    employee_id: int | None = Query(
        default=None,
        ge=1,
    ),

    department_id: int | None = Query(default=None, ge=1),

    payment_status: str | None = Query(
        default=None,
    ),

    finalized: bool | None = Query(
        default=None,
    ),

    current_admin: Employee = Depends(require_admin),
):
    if (
        payment_status is not None
        and payment_status not in VALID_PAYMENT_STATUSES
    ):
        raise HTTPException(
            status_code=422,
            detail="Invalid payment status",
        )

    db = SessionLocal()

    try:
        query = db.query(PayrollRecord)

        query = apply_payroll_filters(
            query,
            month=month,
            year=year,
            employee_id=employee_id,
            department_id=department_id,
            payment_status=payment_status,
            finalized=finalized,
        )

        rows = (
            query.order_by(
                PayrollRecord.payroll_year.desc(),
                PayrollRecord.payroll_month.desc(),
                PayrollRecord.employee_id,
            )
            .all()
        )

        employee_ids = {
            row.employee_id for row in rows
        }

        employees = {}

        if employee_ids:
            employees = {
                employee.employee_id: employee
                for employee in (
                    db.query(Employee)
                    .filter(
                        Employee.employee_id.in_(employee_ids)
                    )
                    .all()
                )
            }

        return {
            "total": len(rows),

            "records": [
                payroll_dict(
                    row,
                    employees.get(row.employee_id),
                )
                for row in rows
            ],
        }

    finally:
        db.close()


# ---------------------------------------------------------
# ADMIN: UPDATE PAYROLL DRAFT
# ---------------------------------------------------------

@router.patch("/admin/records/{payroll_id}/draft")
def update_payroll_draft(
    payroll_id: int,
    payload: PayrollDraftUpdate,
    current_admin: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        record = (
            db.query(PayrollRecord)
            .filter(
                PayrollRecord.payroll_id == payroll_id
            )
            .with_for_update()
            .first()
        )

        if not record:
            raise HTTPException(
                status_code=404,
                detail="Payroll record not found",
            )

        if record.is_finalized:
            raise HTTPException(
                status_code=409,
                detail="Finalized payroll records cannot be edited",
            )

        if record.payment_status == "Paid":
            raise HTTPException(
                status_code=409,
                detail="Paid payroll records cannot be edited",
            )

        record.allowances = money(payload.allowances)
        record.deductions = money(payload.deductions)

        record.net_salary = calculate_net_salary(
            record.basic_salary,
            record.allowances,
            record.deductions,
        )

        db.commit()
        db.refresh(record)

        employee = (
            db.query(Employee)
            .filter(
                Employee.employee_id == record.employee_id
            )
            .first()
        )

        return {
            "status": "success",
            "record": payroll_dict(record, employee),
        }

    except HTTPException:
        db.rollback()
        raise

    finally:
        db.close()


# ---------------------------------------------------------
# ADMIN: FINALIZE PAYROLL
# ---------------------------------------------------------

@router.post("/admin/records/{payroll_id}/finalize")
def finalize_payroll(
    payroll_id: int,
    current_admin: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        record = (
            db.query(PayrollRecord)
            .filter(
                PayrollRecord.payroll_id == payroll_id
            )
            .with_for_update()
            .first()
        )

        if not record:
            raise HTTPException(
                status_code=404,
                detail="Payroll record not found",
            )

        if record.is_finalized:
            raise HTTPException(
                status_code=409,
                detail="Payroll record is already finalized",
            )

        if record.payment_status == "Paid":
            raise HTTPException(
                status_code=409,
                detail="Cannot finalize an already paid draft",
            )

        record.net_salary = calculate_net_salary(
            record.basic_salary,
            record.allowances,
            record.deductions,
        )

        record.is_finalized = True
        record.finalized_at = current_ist_datetime()

        db.commit()
        db.refresh(record)
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == record.employee_id)
            .first()
        )

        return {
            "status": "success",
            "record": payroll_dict(record, employee),
        }

    except HTTPException:
        db.rollback()
        raise

    finally:
        db.close()


# ---------------------------------------------------------
# ADMIN: UPDATE PAYMENT STATUS
# ---------------------------------------------------------

@router.patch("/admin/records/{payroll_id}/payment")
def update_payment_status(
    payroll_id: int,
    payload: PayrollPaymentUpdate,
    current_admin: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        record = (
            db.query(PayrollRecord)
            .filter(
                PayrollRecord.payroll_id == payroll_id
            )
            .with_for_update()
            .first()
        )

        if not record:
            raise HTTPException(
                status_code=404,
                detail="Payroll record not found",
            )

        if not record.is_finalized:
            raise HTTPException(
                status_code=409,
                detail=(
                    "Finalize payroll before updating payment status"
                ),
            )

        if (
            record.payment_status == "Paid"
            and payload.payment_status != "Paid"
        ):
            raise HTTPException(
                status_code=409,
                detail="Paid records cannot be changed",
            )

        record.payment_status = payload.payment_status

        if payload.payment_status == "Paid":
            record.payment_date = current_ist_datetime().date()
        else:
            record.payment_date = None

        db.commit()
        db.refresh(record)

        return {
            "status": "success",
            "record": payroll_dict(record),
        }

    except HTTPException:
        db.rollback()
        raise

    finally:
        db.close()


# ---------------------------------------------------------
# ADMIN: EXPORT PAYROLL CSV
# ---------------------------------------------------------

@router.get("/admin/export-csv")
def export_payroll_csv(
    month: int = Query(
        ge=1,
        le=12,
    ),

    year: int = Query(
        ge=2000,
        le=2100,
    ),

    employee_id: int | None = Query(
        default=None,
        ge=1,
    ),

    department_id: int | None = Query(default=None, ge=1),

    payment_status: str | None = Query(
        default=None,
    ),

    finalized: bool | None = Query(
        default=None,
    ),

    current_admin: Employee = Depends(require_admin),
):
    if (
        payment_status is not None
        and payment_status not in VALID_PAYMENT_STATUSES
    ):
        raise HTTPException(
            status_code=422,
            detail="Invalid payment status",
        )

    db = SessionLocal()

    try:
        query = (
            db.query(PayrollRecord, Employee)
            .outerjoin(
                Employee,
                Employee.employee_id
                == PayrollRecord.employee_id,
            )
        )

        query = apply_payroll_filters(
            query,
            month=month,
            year=year,
            employee_id=employee_id,
            department_id=department_id,
            payment_status=payment_status,
            finalized=True,
        )

        rows = (
            query.order_by(
                PayrollRecord.payroll_year.desc(),
                PayrollRecord.payroll_month.desc(),
                PayrollRecord.employee_id,
            )
            .all()
        )

        output = io.StringIO()

        writer = csv.writer(output)

        writer.writerow([
            "Payroll ID",
            "Employee ID",
            "Employee Code",
            "Employee Name",
            "Month",
            "Month Name",
            "Year",
            "Basic Salary",
            "Allowances",
            "Deductions",
            "Net Salary",
            "Payment Status",
            "Payment Date",
            "Finalized",
            "Finalized At",
        ])

        for record, employee in rows:
            writer.writerow([
                record.payroll_id,
                record.employee_id,
                employee.employee_code if employee else "",
                employee.full_name if employee else "",
                record.payroll_month,
                calendar.month_name[record.payroll_month],
                record.payroll_year,
                record.basic_salary,
                record.allowances,
                record.deductions,
                record.net_salary,
                record.payment_status,
                record.payment_date or "",
                "Yes" if record.is_finalized else "No",
                record.finalized_at or "",
            ])

        output.seek(0)

        filename_parts = ["payroll"]

        if month is not None:
            filename_parts.append(
                calendar.month_name[month].lower()
            )

        if year is not None:
            filename_parts.append(str(year))

        filename = "_".join(filename_parts) + ".csv"

        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": (
                    f'attachment; filename="{filename}"'
                )
            },
        )

    finally:
        db.close()


# ---------------------------------------------------------
# ADMIN: EXPORT FINALIZED PAYROLL PDF
# ---------------------------------------------------------

def create_simple_payroll_pdf(records, month=None, year=None):
    def escape_pdf_text(value):
        text = str(value if value is not None else "")
        return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    rows_per_page = 32
    page_chunks = [
        records[index:index + rows_per_page]
        for index in range(0, len(records), rows_per_page)
    ] or [[]]

    header = (
        "Employee ID | Employee Name | Basic Salary | Allowances "
        "| Deductions | Net Salary | Payment Status | Payment Date"
    )
    page_content_ids = []
    font_id = 4
    objects = {}
    objects[4] = b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"

    first_page_id = 5
    current_id = first_page_id
    for page_index, chunk in enumerate(page_chunks):
        content_id = current_id
        page_content_ids.append(content_id)
        current_id += 1
        page_id = current_id
        current_id += 1

        commands = [
            "BT /F1 14 Tf 40 810 Td (Payroll Report) Tj ET",
            "BT /F1 9 Tf 40 794 Td ("
            + escape_pdf_text(
                f"{calendar.month_name[month]} {year} - Finalized records"
                if month and year
                else "Finalized records"
            )
            + ") Tj ET",
            "BT /F1 7 Tf 40 774 Td ("
            + escape_pdf_text(header)
            + ") Tj ET",
            "BT /F1 7 Tf 40 758 Td ("
            + escape_pdf_text(f"Page {page_index + 1} of {len(page_chunks)}")
            + ") Tj ET",
        ]

        y = 738
        for record, employee in chunk:
            row = [
                record.employee_id,
                employee.full_name if employee else "",
                record.basic_salary,
                record.allowances,
                record.deductions,
                record.net_salary,
                record.payment_status,
                record.payment_date or "",
            ]
            commands.append(
                "BT /F1 7 Tf 40 "
                + str(y)
                + " Td ("
                + escape_pdf_text(" | ".join(str(value) for value in row))
                + ") Tj ET"
            )
            y -= 16

        stream = "\n".join(commands).encode("latin-1", "replace")
        objects[content_id] = (
            b"<< /Length "
            + str(len(stream)).encode("ascii")
            + b" >>\nstream\n"
            + stream
            + b"\nendstream"
        )

        objects[page_id] = (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 842] "
            f"/Resources << /Font << /F1 {font_id} 0 R >> >> "
            f"/Contents {content_id} 0 R >>"
        ).encode("ascii")

    page_ids = []
    page_id = first_page_id
    while page_id < current_id:
        if page_id in objects and b"/Type /Page " in objects[page_id]:
            page_ids.append(page_id)
        page_id += 1

    objects[1] = b"<< /Type /Catalog /Pages 2 0 R >>"
    objects[2] = (
        "<< /Type /Pages /Kids ["
        + " ".join(f"{page_id} 0 R" for page_id in page_ids)
        + f"] /Count {len(page_ids)} >>"
    ).encode("ascii")

    max_object_id = current_id - 1
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0] * (max_object_id + 1)
    for object_id in range(1, max_object_id + 1):
        if object_id not in objects:
            continue
        offsets[object_id] = len(pdf)
        pdf.extend(f"{object_id} 0 obj\n".encode("ascii"))
        pdf.extend(objects[object_id])
        pdf.extend(b"\nendobj\n")

    xref_offset = len(pdf)
    pdf.extend(f"xref\n0 {max_object_id + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for object_id in range(1, max_object_id + 1):
        if offsets[object_id]:
            pdf.extend(f"{offsets[object_id]:010d} 00000 n \n".encode("ascii"))
        else:
            pdf.extend(b"0000000000 65535 f \n")
    pdf.extend(
        (
            f"trailer\n<< /Size {max_object_id + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_offset}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(pdf)


@router.get("/admin/export-pdf")
def export_payroll_pdf(
    month: int = Query(ge=1, le=12),
    year: int = Query(ge=2000, le=2100),
    employee_id: int | None = Query(default=None, ge=1),
    department_id: int | None = Query(default=None, ge=1),
    payment_status: str | None = Query(default=None),
    current_admin: Employee = Depends(require_admin),
):
    if payment_status is not None and payment_status not in VALID_PAYMENT_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid payment status")

    db = SessionLocal()
    try:
        query = (
            db.query(PayrollRecord, Employee)
            .outerjoin(Employee, Employee.employee_id == PayrollRecord.employee_id)
        )
        query = apply_payroll_filters(
            query,
            month=month,
            year=year,
            employee_id=employee_id,
            department_id=department_id,
            payment_status=payment_status,
            finalized=True,
        )
        rows = query.order_by(
            PayrollRecord.employee_id.asc(),
        ).all()

        filename = f"payroll_{calendar.month_name[month].lower()}_{year}.pdf"
        return StreamingResponse(
            iter([create_simple_payroll_pdf(rows, month=month, year=year)]),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    finally:
        db.close()


# ---------------------------------------------------------
# EMPLOYEE: OWN PAYROLL HISTORY
# ---------------------------------------------------------

@router.get("/me")
def employee_payroll_history(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        employee = (
            db.query(Employee)
            .filter(
                Employee.employee_id
                == current_employee.employee_id
            )
            .first()
        )

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found",
            )

        records = (
            db.query(PayrollRecord)
            .filter(
                PayrollRecord.employee_id
                == current_employee.employee_id,

                PayrollRecord.is_finalized.is_(True),
            )
            .order_by(
                PayrollRecord.payroll_year.desc(),
                PayrollRecord.payroll_month.desc(),
            )
            .all()
        )

        return {
            "salary_details": {
                "employee_id": employee.employee_id,
                "employee_code": employee.employee_code,
                "employee_name": employee.full_name,

                "basic_salary": (
                    float(employee.salary)
                    if employee.salary is not None
                    else None
                ),

                "default_allowances": float(
                    employee.default_allowances or 0
                ),

                "default_deductions": float(
                    employee.default_deductions or 0
                ),
            },

            "payroll_history": [
                payroll_dict(record)
                for record in records
            ],

            "total": len(records),
        }

    finally:
        db.close()
