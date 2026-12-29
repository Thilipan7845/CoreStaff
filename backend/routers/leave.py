
import calendar
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import Employee, LeaveApplication, LeaveRecord, CompanyHoliday
from schemas import LeaveApplicationCreate, LeaveDecision
from routers.auth import get_current_employee, require_admin


router = APIRouter(prefix="/leaves", tags=["Leave Management"])

IST = ZoneInfo("Asia/Kolkata")

VALID_STATUSES = {"PENDING", "APPROVED", "REJECTED", "CANCELLED"}
VALID_LEAVE_TYPES = {"Casual", "Sick", "Earned", "Other"}


# ==================================================
# HELPERS
# ==================================================

def now_ist():
    return datetime.now(IST)


def current_ist_date():
    return now_ist().date()


def get_working_days(db, from_date, to_date):
    """Return weekdays excluding company holidays, inclusive of both dates."""

    holidays = (
        db.query(CompanyHoliday.holiday_date)
        .filter(
            CompanyHoliday.holiday_date >= from_date,
            CompanyHoliday.holiday_date <= to_date,
        )
        .all()
    )

    holiday_dates = {item[0] for item in holidays}
    result = []
    current_day = from_date

    while current_day <= to_date:
        if current_day.weekday() < 5 and current_day not in holiday_dates:
            result.append(current_day)

        current_day += timedelta(days=1)

    return result


def application_to_dict(application, employee=None, db=None):
    """
    Convert a leave application to a response dictionary.

    If the employee is not already provided, retrieve the employee
    from the database using the application's employee_id.
    """

    if employee is None and db is not None:
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == application.employee_id)
            .first()
        )

    return {
        "application_id": application.application_id,
        "employee_id": application.employee_id,
        "employee_name": employee.full_name if employee else None,
        "employee_code": employee.employee_code if employee else None,
        "leave_type": application.leave_type,
        "from_date": application.from_date,
        "to_date": application.to_date,
        "total_days": application.total_days,
        "reason": application.reason,
        "status": application.status,
        "admin_remarks": application.admin_remarks,
        "applied_at": application.applied_at,
        "decided_at": application.decided_at,
        "cancelled_at": application.cancelled_at,
        "decided_by": application.decided_by,
    }


def check_application_overlap(
    db,
    employee_id,
    from_date,
    to_date,
    exclude_application_id=None,
):
    query = db.query(LeaveApplication).filter(
        LeaveApplication.employee_id == employee_id,
        LeaveApplication.status.in_(["PENDING", "APPROVED"]),
        LeaveApplication.from_date <= to_date,
        LeaveApplication.to_date >= from_date,
    )

    if exclude_application_id is not None:
        query = query.filter(
            LeaveApplication.application_id != exclude_application_id
        )

    return query.first()


def apply_leave_filters(query, status, leave_type, month, year):
    if status:
        status = status.strip().upper()

        if status not in VALID_STATUSES:
            raise HTTPException(
                status_code=400,
                detail="Invalid leave status filter.",
            )

        query = query.filter(LeaveApplication.status == status)

    if leave_type:
        normalized_type = leave_type.strip().title()

        if normalized_type not in VALID_LEAVE_TYPES:
            raise HTTPException(
                status_code=400,
                detail="Invalid leave type filter.",
            )

        query = query.filter(
            LeaveApplication.leave_type == normalized_type
        )

    if month is not None:
        selected_year = year or current_ist_date().year

        start_date = date(selected_year, month, 1)

        end_date = date(
            selected_year,
            month,
            calendar.monthrange(selected_year, month)[1],
        )

        query = query.filter(
            LeaveApplication.from_date <= end_date,
            LeaveApplication.to_date >= start_date,
        )

    elif year is not None:
        start_date = date(year, 1, 1)
        end_date = date(year, 12, 31)

        query = query.filter(
            LeaveApplication.from_date <= end_date,
            LeaveApplication.to_date >= start_date,
        )

    return query


# ==================================================
# EMPLOYEE: SUMMARY
# ==================================================

@router.get("/summary")
def get_leave_summary(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        employee_id = current_employee.employee_id
        today = current_ist_date()

        applications = (
            db.query(LeaveApplication)
            .filter(LeaveApplication.employee_id == employee_id)
            .all()
        )

        counts = {status: 0 for status in VALID_STATUSES}

        for application in applications:
            if application.status in counts:
                counts[application.status] += 1

        year_start = date(today.year, 1, 1)
        year_end = date(today.year, 12, 31)

        approved_leave_days = (
            db.query(LeaveRecord)
            .filter(
                LeaveRecord.employee_id == employee_id,
                LeaveRecord.status == "APPROVED",
                LeaveRecord.leave_date >= year_start,
                LeaveRecord.leave_date <= today,
            )
            .count()
        )

        upcoming_approved_leave_days = (
            db.query(LeaveRecord)
            .filter(
                LeaveRecord.employee_id == employee_id,
                LeaveRecord.status == "APPROVED",
                LeaveRecord.leave_date > today,
                LeaveRecord.leave_date <= year_end,
            )
            .count()
        )

        return {
            "total_requests": len(applications),
            "pending_requests": counts["PENDING"],
            "approved_requests": counts["APPROVED"],
            "rejected_requests": counts["REJECTED"],
            "cancelled_requests": counts["CANCELLED"],
            "approved_leave_days": approved_leave_days,
            "upcoming_approved_leave_days": upcoming_approved_leave_days,
            "year": today.year,
        }

    finally:
        db.close()


# ==================================================
# EMPLOYEE: APPLY FOR LEAVE
# ==================================================

@router.post("/apply", status_code=201)
def apply_for_leave(
    payload: LeaveApplicationCreate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        employee_id = current_employee.employee_id

        working_days = get_working_days(
            db,
            payload.from_date,
            payload.to_date,
        )

        if not working_days:
            raise HTTPException(
                status_code=400,
                detail="The selected date range contains no working days.",
            )

        overlap = check_application_overlap(
            db,
            employee_id,
            payload.from_date,
            payload.to_date,
        )

        if overlap:
            raise HTTPException(
                status_code=409,
                detail=(
                    "A pending or approved leave application already "
                    "overlaps with the selected dates."
                ),
            )

        application = LeaveApplication(
            employee_id=employee_id,
            leave_type=payload.leave_type,
            from_date=payload.from_date,
            to_date=payload.to_date,
            total_days=len(working_days),
            reason=payload.reason,
            status="PENDING",
        )

        db.add(application)
        db.commit()
        db.refresh(application)

        return {
            "status": "success",
            "message": "Leave application submitted successfully.",
            "application": application_to_dict(
                application,
                employee=current_employee,
            ),
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="A conflicting leave application already exists.",
        )

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


# ==================================================
# EMPLOYEE: VIEW OWN APPLICATIONS
# ==================================================

@router.get("/me")
def get_my_leave_applications(
    status: str | None = Query(default=None),
    leave_type: str | None = Query(default=None),
    month: int | None = Query(default=None, ge=1, le=12),
    year: int | None = Query(default=None, ge=2000, le=2100),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        query = db.query(LeaveApplication).filter(
            LeaveApplication.employee_id == current_employee.employee_id
        )

        query = apply_leave_filters(
            query,
            status,
            leave_type,
            month,
            year,
        )

        applications = (
            query.order_by(
                LeaveApplication.applied_at.desc(),
                LeaveApplication.application_id.desc(),
            )
            .all()
        )

        return {
            "applications": [
                application_to_dict(
                    item,
                    employee=current_employee,
                )
                for item in applications
            ],
            "total": len(applications),
        }

    finally:
        db.close()


# ==================================================
# ADMIN: VIEW ALL APPLICATIONS
# ==================================================

@router.get("/admin/all")
def admin_get_all_leave_applications(
    status: str | None = Query(default=None),
    leave_type: str | None = Query(default=None),
    month: int | None = Query(default=None, ge=1, le=12),
    year: int | None = Query(default=None, ge=2000, le=2100),
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        query = db.query(LeaveApplication)

        query = apply_leave_filters(
            query,
            status,
            leave_type,
            month,
            year,
        )

        applications = (
            query.order_by(
                LeaveApplication.applied_at.desc(),
                LeaveApplication.application_id.desc(),
            )
            .all()
        )

        employee_ids = {
            item.employee_id for item in applications
        }

        employees = {}

        if employee_ids:
            employee_rows = (
                db.query(Employee)
                .filter(Employee.employee_id.in_(employee_ids))
                .all()
            )

            employees = {
                item.employee_id: item
                for item in employee_rows
            }

        return {
            "applications": [
                application_to_dict(
                    item,
                    employee=employees.get(item.employee_id),
                )
                for item in applications
            ],
            "total": len(applications),
        }

    finally:
        db.close()


# ==================================================
# ADMIN: APPROVE OR REJECT
# ==================================================

@router.post("/admin/{application_id}/decision")
def admin_decide_leave_application(
    application_id: int,
    payload: LeaveDecision,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        application = (
            db.query(LeaveApplication)
            .filter(
                LeaveApplication.application_id == application_id
            )
            .with_for_update()
            .first()
        )

        if not application:
            raise HTTPException(
                status_code=404,
                detail="Leave application not found.",
            )

        if application.status != "PENDING":
            raise HTTPException(
                status_code=409,
                detail="Only pending applications can be decided.",
            )

        decision_time = now_ist().replace(tzinfo=None)

        if payload.decision == "APPROVED":
            overlap = check_application_overlap(
                db,
                application.employee_id,
                application.from_date,
                application.to_date,
                exclude_application_id=application.application_id,
            )

            if overlap:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "This application overlaps another pending "
                        "or approved leave application."
                    ),
                )

            working_days = get_working_days(
                db,
                application.from_date,
                application.to_date,
            )

            if not working_days:
                raise HTTPException(
                    status_code=400,
                    detail="No working days are available for approval.",
                )

            existing_records = (
                db.query(LeaveRecord)
                .filter(
                    LeaveRecord.employee_id == application.employee_id,
                    LeaveRecord.leave_date.in_(working_days),
                )
                .all()
            )

            if existing_records:
                raise HTTPException(
                    status_code=409,
                    detail=(
                        "One or more selected dates already have "
                        "leave records. Resolve those records first."
                    ),
                )

            for leave_day in working_days:
                db.add(
                    LeaveRecord(
                        employee_id=application.employee_id,
                        leave_date=leave_day,
                        leave_type=application.leave_type,
                        reason=application.reason[:255],
                        status="APPROVED",
                        approved_by=current_employee.employee_id,
                    )
                )

            application.total_days = len(working_days)
            application.status = "APPROVED"

        else:
            application.status = "REJECTED"

        application.admin_remarks = payload.admin_remarks
        application.decided_by = current_employee.employee_id
        application.decided_at = decision_time

        db.commit()
        db.refresh(application)

        return {
            "status": "success",
            "message": (
                "Leave application approved successfully."
                if application.status == "APPROVED"
                else "Leave application rejected successfully."
            ),
            "application": application_to_dict(
                application,
                db=db,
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
                "A leave record already exists for one or more "
                "selected dates."
            ),
        )

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


# ==================================================
# EMPLOYEE: VIEW APPLICATION DETAILS
# ==================================================

@router.get("/{application_id}")
def get_leave_application_details(
    application_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        application = (
            db.query(LeaveApplication)
            .filter(
                LeaveApplication.application_id == application_id,
                LeaveApplication.employee_id == current_employee.employee_id,
            )
            .first()
        )

        if not application:
            raise HTTPException(
                status_code=404,
                detail="Leave application not found.",
            )

        return application_to_dict(
            application,
            employee=current_employee,
        )

    finally:
        db.close()


# ==================================================
# EMPLOYEE: CANCEL PENDING APPLICATION
# ==================================================

@router.post("/{application_id}/cancel")
def cancel_leave_application(
    application_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        application = (
            db.query(LeaveApplication)
            .filter(
                LeaveApplication.application_id == application_id,
                LeaveApplication.employee_id == current_employee.employee_id,
            )
            .with_for_update()
            .first()
        )

        if not application:
            raise HTTPException(
                status_code=404,
                detail="Leave application not found.",
            )

        if application.status != "PENDING":
            raise HTTPException(
                status_code=409,
                detail="Only pending leave applications can be cancelled.",
            )

        application.status = "CANCELLED"
        application.cancelled_at = now_ist().replace(tzinfo=None)

        db.commit()
        db.refresh(application)

        return {
            "status": "success",
            "message": "Leave application cancelled successfully.",
            "application": application_to_dict(
                application,
                employee=current_employee,
            ),
        }

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()
