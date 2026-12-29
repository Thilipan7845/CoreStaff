from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import (
    Attendance,
    AttendanceSession,
    CompanyHoliday,
    Department,
    Employee,
    EmployeeShiftAssignment,
    LeaveRecord,
    Shift,
    ShiftChangeRequest,
)
from routers.auth import get_current_employee, require_admin
from schemas import (
    ShiftAssignmentCreate,
    ShiftAssignmentUpdate,
    ShiftChangeRequestCreate,
    ShiftChangeRequestDecision,
    ShiftCreate,
    ShiftUpdate,
)

router = APIRouter(prefix="/api/shifts", tags=["Shifts"])
IST = ZoneInfo("Asia/Kolkata")


def _now_ist_naive():
    return datetime.now(IST).replace(tzinfo=None)


def _is_overnight(start_time: time, end_time: time) -> bool:
    return end_time <= start_time


def _shift_interval(shift_date: date, start_time: time, end_time: time) -> tuple[datetime, datetime]:
    start_dt = datetime.combine(shift_date, start_time)
    if _is_overnight(start_time, end_time):
        end_dt = datetime.combine(shift_date + timedelta(days=1), end_time)
    else:
        end_dt = datetime.combine(shift_date, end_time)
    return start_dt, end_dt


def _shift_duration_hours(start_time: time, end_time: time, break_duration: int) -> float:
    start_dt, end_dt = _shift_interval(date(2000, 1, 1), start_time, end_time)
    total_minutes = (end_dt - start_dt).total_seconds() / 60.0
    net_minutes = max(0.0, total_minutes - float(break_duration or 0))
    return round(net_minutes / 60.0, 2)


def _serialize_shift(shift: Shift) -> dict:
    return {
        "id": shift.id,
        "shift_name": shift.shift_name,
        "start_time": shift.start_time.strftime("%H:%M:%S"),
        "end_time": shift.end_time.strftime("%H:%M:%S"),
        "break_duration": shift.break_duration,
        "is_overnight": _is_overnight(shift.start_time, shift.end_time),
        "duration_hours": _shift_duration_hours(
            shift.start_time, shift.end_time, shift.break_duration
        ),
        "created_at": shift.created_at,
    }


def _check_assignment_overlap(
    db,
    employee_id: int,
    target_shift: Shift,
    target_date: date,
    exclude_assignment_id: int | None = None,
):
    new_start, new_end = _shift_interval(
        target_date, target_shift.start_time, target_shift.end_time
    )
    window_start = target_date - timedelta(days=1)
    window_end = target_date + timedelta(days=1)

    query = (
        db.query(EmployeeShiftAssignment, Shift)
        .join(Shift, Shift.id == EmployeeShiftAssignment.shift_id)
        .filter(
            EmployeeShiftAssignment.employee_id == employee_id,
            EmployeeShiftAssignment.shift_date >= window_start,
            EmployeeShiftAssignment.shift_date <= window_end,
        )
    )
    if exclude_assignment_id is not None:
        query = query.filter(EmployeeShiftAssignment.id != exclude_assignment_id)

    for existing_assignment, existing_shift in query.all():
        if existing_assignment.shift_date == target_date:
            raise HTTPException(
                status_code=409,
                detail=f"Employee already has a shift ({existing_shift.shift_name}) assigned on {target_date}.",
            )
        existing_start, existing_end = _shift_interval(
            existing_assignment.shift_date,
            existing_shift.start_time,
            existing_shift.end_time,
        )
        if new_start < existing_end and existing_start < new_end:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Shift overlaps with {existing_shift.shift_name} assigned on "
                    f"{existing_assignment.shift_date}."
                ),
            )


def _serialize_assignment(
    assignment: EmployeeShiftAssignment,
    employee: Employee,
    department: Department | None,
    shift: Shift,
    assigner: Employee | None,
) -> dict:
    return {
        "id": assignment.id,
        "employee_id": employee.employee_id,
        "employee_code": employee.employee_code,
        "employee_name": employee.full_name,
        "department_id": employee.department_id,
        "department": department.department_name if department else None,
        "shift_id": shift.id,
        "shift_name": shift.shift_name,
        "shift_date": assignment.shift_date,
        "start_time": shift.start_time.strftime("%H:%M:%S"),
        "end_time": shift.end_time.strftime("%H:%M:%S"),
        "break_duration": shift.break_duration,
        "is_overnight": _is_overnight(shift.start_time, shift.end_time),
        "assigned_by": assignment.assigned_by,
        "assigned_by_name": assigner.full_name if assigner else None,
        "created_at": assignment.created_at,
    }


def _serialize_assignments_bulk(db, rows) -> list[dict]:
    if not rows:
        return []
    dept_ids = {emp.department_id for _, emp, _ in rows if emp.department_id is not None}
    assigner_ids = {ass.assigned_by for ass, _, _ in rows if ass.assigned_by is not None}

    depts = (
        {
            d.department_id: d
            for d in db.query(Department).filter(Department.department_id.in_(dept_ids)).all()
        }
        if dept_ids
        else {}
    )
    assigners = (
        {
            e.employee_id: e
            for e in db.query(Employee).filter(Employee.employee_id.in_(assigner_ids)).all()
        }
        if assigner_ids
        else {}
    )

    return [
        _serialize_assignment(
            ass,
            emp,
            depts.get(emp.department_id),
            sh,
            assigners.get(ass.assigned_by),
        )
        for ass, emp, sh in rows
    ]


def _serialize_change_requests_bulk(db, requests: list[ShiftChangeRequest]) -> list[dict]:
    if not requests:
        return []
    emp_ids = {r.employee_id for r in requests}
    reviewer_ids = {r.reviewed_by for r in requests if r.reviewed_by is not None}
    all_emp_ids = emp_ids | reviewer_ids
    shift_ids = {r.current_shift_id for r in requests} | {r.requested_shift_id for r in requests}

    employees = {
        e.employee_id: e
        for e in db.query(Employee).filter(Employee.employee_id.in_(all_emp_ids)).all()
    }
    dept_ids = {e.department_id for e in employees.values() if e.department_id is not None}
    departments = (
        {
            d.department_id: d
            for d in db.query(Department).filter(Department.department_id.in_(dept_ids)).all()
        }
        if dept_ids
        else {}
    )
    shifts = {
        s.id: s for s in db.query(Shift).filter(Shift.id.in_(shift_ids)).all()
    }

    result = []
    for req in requests:
        emp = employees.get(req.employee_id)
        dept = departments.get(emp.department_id) if emp and emp.department_id else None
        curr_shift = shifts.get(req.current_shift_id)
        req_shift = shifts.get(req.requested_shift_id)
        reviewer = employees.get(req.reviewed_by) if req.reviewed_by else None
        result.append(
            {
                "id": req.id,
                "employee_id": req.employee_id,
                "employee_code": emp.employee_code if emp else None,
                "employee_name": emp.full_name if emp else None,
                "department": dept.department_name if dept else None,
                "current_shift_id": req.current_shift_id,
                "current_shift_name": curr_shift.shift_name if curr_shift else None,
                "current_start_time": curr_shift.start_time.strftime("%H:%M:%S") if curr_shift else None,
                "current_end_time": curr_shift.end_time.strftime("%H:%M:%S") if curr_shift else None,
                "requested_shift_id": req.requested_shift_id,
                "requested_shift_name": req_shift.shift_name if req_shift else None,
                "requested_start_time": req_shift.start_time.strftime("%H:%M:%S") if req_shift else None,
                "requested_end_time": req_shift.end_time.strftime("%H:%M:%S") if req_shift else None,
                "requested_date": req.requested_date,
                "reason": req.reason,
                "approval_status": req.approval_status,
                "reviewed_by": req.reviewed_by,
                "reviewed_by_name": reviewer.full_name if reviewer else None,
                "reviewed_at": req.reviewed_at,
                "created_at": req.created_at,
            }
        )
    return result


# =========================================================
# 1. SHIFT CRUD (ADMIN) & LIST (AUTHENTICATED)
# =========================================================


@router.post("", status_code=201)
def create_shift(
    payload: ShiftCreate,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        existing = (
            db.query(Shift)
            .filter(func.lower(Shift.shift_name) == payload.shift_name.lower())
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=409,
                detail="A shift with this name already exists.",
            )

        shift = Shift(
            shift_name=payload.shift_name,
            start_time=payload.start_time,
            end_time=payload.end_time,
            break_duration=payload.break_duration,
        )
        db.add(shift)
        db.commit()
        db.refresh(shift)
        return {
            "status": "success",
            "message": "Shift created successfully.",
            "shift": _serialize_shift(shift),
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A shift with this name already exists.")
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create shift.")
    finally:
        db.close()


@router.get("")
def list_shifts(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        shifts = db.query(Shift).order_by(Shift.start_time.asc(), Shift.id.asc()).all()
        return {
            "total": len(shifts),
            "shifts": [_serialize_shift(s) for s in shifts],
        }
    finally:
        db.close()


@router.put("/{shift_id}")
def update_shift(
    shift_id: int,
    payload: ShiftUpdate,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        shift = db.query(Shift).filter(Shift.id == shift_id).with_for_update().first()
        if not shift:
            raise HTTPException(status_code=404, detail="Shift not found.")

        if payload.shift_name is not None:
            dup = (
                db.query(Shift)
                .filter(
                    func.lower(Shift.shift_name) == payload.shift_name.lower(),
                    Shift.id != shift_id,
                )
                .first()
            )
            if dup:
                raise HTTPException(
                    status_code=409,
                    detail="Another shift with this name already exists.",
                )
            shift.shift_name = payload.shift_name

        if payload.start_time is not None:
            shift.start_time = payload.start_time
        if payload.end_time is not None:
            shift.end_time = payload.end_time
        if payload.break_duration is not None:
            shift.break_duration = payload.break_duration

        db.commit()
        db.refresh(shift)
        return {
            "status": "success",
            "message": "Shift updated successfully.",
            "shift": _serialize_shift(shift),
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Shift name already exists.")
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update shift.")
    finally:
        db.close()


@router.delete("/{shift_id}")
def delete_shift(
    shift_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        shift = db.query(Shift).filter(Shift.id == shift_id).with_for_update().first()
        if not shift:
            raise HTTPException(status_code=404, detail="Shift not found.")

        in_assignments = (
            db.query(EmployeeShiftAssignment)
            .filter(EmployeeShiftAssignment.shift_id == shift_id)
            .first()
        )
        in_requests = (
            db.query(ShiftChangeRequest)
            .filter(
                (ShiftChangeRequest.current_shift_id == shift_id)
                | (ShiftChangeRequest.requested_shift_id == shift_id)
            )
            .first()
        )
        if in_assignments or in_requests:
            raise HTTPException(
                status_code=409,
                detail="Cannot delete a shift that is referenced by assignments or change requests.",
            )

        db.delete(shift)
        db.commit()
        return {"status": "success", "message": "Shift deleted successfully."}
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete shift.")
    finally:
        db.close()


# =========================================================
# 2. EMPLOYEE SHIFT ASSIGNMENT (ADMIN)
# =========================================================


@router.post("/assign", status_code=201)
def assign_shift(
    payload: ShiftAssignmentCreate,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == payload.employee_id)
            .first()
        )
        if not employee:
            raise HTTPException(status_code=404, detail="Employee not found.")
        if str(employee.employment_status or "").strip().lower() != "active":
            raise HTTPException(
                status_code=422,
                detail="Shifts can only be assigned to active employees.",
            )

        shift = db.query(Shift).filter(Shift.id == payload.shift_id).first()
        if not shift:
            raise HTTPException(status_code=404, detail="Shift not found.")

        _check_assignment_overlap(db, employee.employee_id, shift, payload.shift_date)

        assignment = EmployeeShiftAssignment(
            employee_id=employee.employee_id,
            shift_id=shift.id,
            shift_date=payload.shift_date,
            assigned_by=admin.employee_id,
        )
        db.add(assignment)
        db.commit()
        db.refresh(assignment)

        department = (
            db.query(Department)
            .filter(Department.department_id == employee.department_id)
            .first()
            if employee.department_id
            else None
        )
        return {
            "status": "success",
            "message": "Shift assigned successfully.",
            "assignment": _serialize_assignment(
                assignment, employee, department, shift, admin
            ),
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Employee already has a shift assigned on this date.",
        )
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to assign shift.")
    finally:
        db.close()


@router.put("/assignments/{assignment_id}")
def update_shift_assignment(
    assignment_id: int,
    payload: ShiftAssignmentUpdate,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        assignment = (
            db.query(EmployeeShiftAssignment)
            .filter(EmployeeShiftAssignment.id == assignment_id)
            .with_for_update()
            .first()
        )
        if not assignment:
            raise HTTPException(status_code=404, detail="Shift assignment not found.")

        target_shift_id = payload.shift_id or assignment.shift_id
        target_date = payload.shift_date or assignment.shift_date

        shift = db.query(Shift).filter(Shift.id == target_shift_id).first()
        if not shift:
            raise HTTPException(status_code=404, detail="Shift not found.")

        _check_assignment_overlap(
            db,
            assignment.employee_id,
            shift,
            target_date,
            exclude_assignment_id=assignment.id,
        )

        assignment.shift_id = target_shift_id
        assignment.shift_date = target_date
        assignment.assigned_by = admin.employee_id
        db.commit()
        db.refresh(assignment)

        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == assignment.employee_id)
            .first()
        )
        department = (
            db.query(Department)
            .filter(Department.department_id == employee.department_id)
            .first()
            if employee and employee.department_id
            else None
        )
        return {
            "status": "success",
            "message": "Shift assignment updated successfully.",
            "assignment": _serialize_assignment(
                assignment, employee, department, shift, admin
            ),
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Employee already has a shift assigned on this date.",
        )
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update shift assignment.")
    finally:
        db.close()


@router.delete("/assignments/{assignment_id}")
def delete_shift_assignment(
    assignment_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        assignment = (
            db.query(EmployeeShiftAssignment)
            .filter(EmployeeShiftAssignment.id == assignment_id)
            .with_for_update()
            .first()
        )
        if not assignment:
            raise HTTPException(status_code=404, detail="Shift assignment not found.")
        db.delete(assignment)
        db.commit()
        return {"status": "success", "message": "Shift assignment removed."}
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to remove shift assignment.")
    finally:
        db.close()


# =========================================================
# 3. EMPLOYEE SCHEDULE & ADMIN WEEKLY/MONTHLY ROSTER
# =========================================================


@router.get("/my-schedule")
def get_my_shift_schedule(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        today = _now_ist_naive().date()
        if start_date is None and end_date is None:
            start_date = today - timedelta(days=today.weekday())
            end_date = start_date + timedelta(days=30)
        elif start_date is not None and end_date is None:
            end_date = start_date + timedelta(days=30)
        elif end_date is not None and start_date is None:
            start_date = end_date - timedelta(days=30)

        if end_date < start_date:
            raise HTTPException(status_code=400, detail="end_date cannot be before start_date.")

        rows = (
            db.query(EmployeeShiftAssignment, Employee, Shift)
            .join(Employee, Employee.employee_id == EmployeeShiftAssignment.employee_id)
            .join(Shift, Shift.id == EmployeeShiftAssignment.shift_id)
            .filter(
                EmployeeShiftAssignment.employee_id == current_employee.employee_id,
                EmployeeShiftAssignment.shift_date >= start_date,
                EmployeeShiftAssignment.shift_date <= end_date,
            )
            .order_by(EmployeeShiftAssignment.shift_date.asc())
            .all()
        )
        holidays = (
            db.query(CompanyHoliday)
            .filter(
                CompanyHoliday.holiday_date >= start_date,
                CompanyHoliday.holiday_date <= end_date,
            )
            .order_by(CompanyHoliday.holiday_date.asc())
            .all()
        )
        leaves = (
            db.query(LeaveRecord)
            .filter(
                LeaveRecord.employee_id == current_employee.employee_id,
                LeaveRecord.leave_date >= start_date,
                LeaveRecord.leave_date <= end_date,
                LeaveRecord.status == "APPROVED",
            )
            .order_by(LeaveRecord.leave_date.asc())
            .all()
        )
        return {
            "start_date": start_date,
            "end_date": end_date,
            "assignments": _serialize_assignments_bulk(db, rows),
            "holidays": [
                {"holiday_date": h.holiday_date, "holiday_name": h.holiday_name}
                for h in holidays
            ],
            "approved_leaves": [lr.leave_date for lr in leaves],
        }
    finally:
        db.close()


@router.get("/weekly-roster")
def get_weekly_roster(
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    shift_id: int | None = Query(default=None, ge=1),
    employee_id: int | None = Query(default=None, ge=1),
    department_id: int | None = Query(default=None, ge=1),
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        today = _now_ist_naive().date()
        if start_date is None and end_date is None:
            start_date = today - timedelta(days=today.weekday())
            end_date = start_date + timedelta(days=6)
        elif start_date is not None and end_date is None:
            end_date = start_date + timedelta(days=6)
        elif end_date is not None and start_date is None:
            start_date = end_date - timedelta(days=6)

        if end_date < start_date:
            raise HTTPException(status_code=400, detail="end_date cannot be before start_date.")

        query = (
            db.query(EmployeeShiftAssignment, Employee, Shift)
            .join(Employee, Employee.employee_id == EmployeeShiftAssignment.employee_id)
            .join(Shift, Shift.id == EmployeeShiftAssignment.shift_id)
            .filter(
                EmployeeShiftAssignment.shift_date >= start_date,
                EmployeeShiftAssignment.shift_date <= end_date,
            )
        )
        if shift_id is not None:
            query = query.filter(EmployeeShiftAssignment.shift_id == shift_id)
        if employee_id is not None:
            query = query.filter(EmployeeShiftAssignment.employee_id == employee_id)
        if department_id is not None:
            query = query.filter(Employee.department_id == department_id)

        rows = query.order_by(
            EmployeeShiftAssignment.shift_date.asc(),
            Employee.full_name.asc(),
        ).all()

        holidays = (
            db.query(CompanyHoliday)
            .filter(
                CompanyHoliday.holiday_date >= start_date,
                CompanyHoliday.holiday_date <= end_date,
            )
            .order_by(CompanyHoliday.holiday_date.asc())
            .all()
        )
        return {
            "start_date": start_date,
            "end_date": end_date,
            "total": len(rows),
            "assignments": _serialize_assignments_bulk(db, rows),
            "holidays": [
                {"holiday_date": h.holiday_date, "holiday_name": h.holiday_name}
                for h in holidays
            ],
        }
    finally:
        db.close()


# =========================================================
# 4. SHIFT CHANGE REQUESTS (EMPLOYEE SUBMIT & ADMIN REVIEW)
# =========================================================


@router.post("/change-request", status_code=201)
def create_shift_change_request(
    payload: ShiftChangeRequestCreate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        assignment = (
            db.query(EmployeeShiftAssignment)
            .filter(
                EmployeeShiftAssignment.employee_id == current_employee.employee_id,
                EmployeeShiftAssignment.shift_date == payload.requested_date,
            )
            .first()
        )
        if not assignment:
            raise HTTPException(
                status_code=404,
                detail="You do not have an assigned shift on the requested date.",
            )

        if assignment.shift_id == payload.requested_shift_id:
            raise HTTPException(
                status_code=422,
                detail="Requested shift must differ from your currently assigned shift.",
            )

        requested_shift = (
            db.query(Shift).filter(Shift.id == payload.requested_shift_id).first()
        )
        if not requested_shift:
            raise HTTPException(status_code=404, detail="Requested shift not found.")

        existing_pending = (
            db.query(ShiftChangeRequest)
            .filter(
                ShiftChangeRequest.employee_id == current_employee.employee_id,
                ShiftChangeRequest.requested_date == payload.requested_date,
                ShiftChangeRequest.approval_status == "Pending",
            )
            .first()
        )
        if existing_pending:
            raise HTTPException(
                status_code=409,
                detail="You already have a pending shift change request for this date.",
            )

        req = ShiftChangeRequest(
            employee_id=current_employee.employee_id,
            current_shift_id=assignment.shift_id,
            requested_shift_id=requested_shift.id,
            requested_date=payload.requested_date,
            reason=payload.reason,
            approval_status="Pending",
        )
        db.add(req)
        db.commit()
        db.refresh(req)

        return {
            "status": "success",
            "message": "Shift change request submitted successfully.",
            "request": _serialize_change_requests_bulk(db, [req])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to submit shift change request.")
    finally:
        db.close()


@router.get("/my-requests")
def list_my_shift_change_requests(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        rows = (
            db.query(ShiftChangeRequest)
            .filter(ShiftChangeRequest.employee_id == current_employee.employee_id)
            .order_by(ShiftChangeRequest.created_at.desc(), ShiftChangeRequest.id.desc())
            .all()
        )
        return {
            "total": len(rows),
            "requests": _serialize_change_requests_bulk(db, rows),
        }
    finally:
        db.close()


@router.get("/change-requests")
def list_all_shift_change_requests(
    status: str | None = Query(default=None),
    admin: Employee = Depends(require_admin),
):
    if status and status not in ("Pending", "Approved", "Rejected"):
        raise HTTPException(status_code=422, detail="Invalid status filter.")
    db = SessionLocal()
    try:
        query = db.query(ShiftChangeRequest)
        if status:
            query = query.filter(ShiftChangeRequest.approval_status == status)
        rows = query.order_by(
            ShiftChangeRequest.created_at.desc(),
            ShiftChangeRequest.id.desc(),
        ).all()
        return {
            "total": len(rows),
            "requests": _serialize_change_requests_bulk(db, rows),
        }
    finally:
        db.close()


@router.put("/change-request/{request_id}")
def review_shift_change_request(
    request_id: int,
    payload: ShiftChangeRequestDecision,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        req = (
            db.query(ShiftChangeRequest)
            .filter(ShiftChangeRequest.id == request_id)
            .with_for_update()
            .first()
        )
        if not req:
            raise HTTPException(status_code=404, detail="Shift change request not found.")
        if req.approval_status != "Pending":
            raise HTTPException(
                status_code=409,
                detail=f"This request has already been {req.approval_status.lower()}.",
            )

        if payload.approval_status == "Approved":
            assignment = (
                db.query(EmployeeShiftAssignment)
                .filter(
                    EmployeeShiftAssignment.employee_id == req.employee_id,
                    EmployeeShiftAssignment.shift_date == req.requested_date,
                )
                .with_for_update()
                .first()
            )
            if not assignment:
                raise HTTPException(
                    status_code=409,
                    detail="Original shift assignment for this date no longer exists.",
                )

            requested_shift = (
                db.query(Shift).filter(Shift.id == req.requested_shift_id).first()
            )
            if not requested_shift:
                raise HTTPException(status_code=404, detail="Requested shift not found.")

            _check_assignment_overlap(
                db,
                req.employee_id,
                requested_shift,
                req.requested_date,
                exclude_assignment_id=assignment.id,
            )

            assignment.shift_id = requested_shift.id
            assignment.assigned_by = admin.employee_id

        req.approval_status = payload.approval_status
        req.reviewed_by = admin.employee_id
        req.reviewed_at = _now_ist_naive()

        db.commit()
        db.refresh(req)
        return {
            "status": "success",
            "message": f"Shift change request {payload.approval_status.lower()}.",
            "request": _serialize_change_requests_bulk(db, [req])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to review shift change request.")
    finally:
        db.close()


# =========================================================
# 5. SHIFT-BASED LATE ARRIVAL MONITORING (ADMIN)
# =========================================================


def _compute_shift_late_minutes(db, attendance_record: Attendance | None, shift: Shift, shift_date: date):
    if not attendance_record:
        return None, 0, False

    check_in_dt = attendance_record.first_check_in
    if check_in_dt is None:
        first_session = (
            db.query(AttendanceSession)
            .filter(AttendanceSession.attendance_id == attendance_record.attendance_id)
            .order_by(AttendanceSession.login_time_utc.asc())
            .first()
        )
        if first_session and first_session.login_time_utc:
            check_in_dt = (
                first_session.login_time_utc.replace(tzinfo=ZoneInfo("UTC"))
                .astimezone(IST)
                .replace(tzinfo=None)
            )

    if check_in_dt is None:
        return None, 0, False

    shift_start_dt = datetime.combine(shift_date, shift.start_time)
    if check_in_dt > shift_start_dt:
        late_minutes = int((check_in_dt - shift_start_dt).total_seconds() // 60)
        return check_in_dt, late_minutes, late_minutes > 0
    return check_in_dt, 0, False


@router.get("/late-arrivals")
def get_shift_late_arrivals(
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    employee_id: int | None = Query(default=None, ge=1),
    shift_id: int | None = Query(default=None, ge=1),
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        today = _now_ist_naive().date()
        if from_date is None and to_date is None:
            from_date = today - timedelta(days=6)
            to_date = today
        elif from_date is not None and to_date is None:
            to_date = today
        elif to_date is not None and from_date is None:
            from_date = to_date - timedelta(days=6)

        if to_date < from_date:
            raise HTTPException(status_code=400, detail="to_date cannot be before from_date.")

        query = (
            db.query(EmployeeShiftAssignment, Employee, Shift)
            .join(Employee, Employee.employee_id == EmployeeShiftAssignment.employee_id)
            .join(Shift, Shift.id == EmployeeShiftAssignment.shift_id)
            .filter(
                EmployeeShiftAssignment.shift_date >= from_date,
                EmployeeShiftAssignment.shift_date <= to_date,
            )
        )
        if employee_id is not None:
            query = query.filter(EmployeeShiftAssignment.employee_id == employee_id)
        if shift_id is not None:
            query = query.filter(EmployeeShiftAssignment.shift_id == shift_id)

        rows = query.order_by(
            EmployeeShiftAssignment.shift_date.desc(),
            Employee.full_name.asc(),
        ).all()

        holidays = {
            h.holiday_date: h.holiday_name
            for h in db.query(CompanyHoliday)
            .filter(
                CompanyHoliday.holiday_date >= from_date,
                CompanyHoliday.holiday_date <= to_date,
            )
            .all()
        }

        records = []
        late_count = 0
        for assignment, emp, shift in rows:
            day = assignment.shift_date
            holiday_name = holidays.get(day)
            approved_leave = (
                db.query(LeaveRecord)
                .filter(
                    LeaveRecord.employee_id == emp.employee_id,
                    LeaveRecord.leave_date == day,
                    LeaveRecord.status == "APPROVED",
                )
                .first()
                is not None
            )
            att = (
                db.query(Attendance)
                .filter(
                    Attendance.employee_id == emp.employee_id,
                    Attendance.attendance_date == day,
                )
                .first()
            )

            if holiday_name:
                status = "HOLIDAY"
                check_in_dt, late_minutes, is_late = None, 0, False
            elif approved_leave:
                status = "APPROVED_LEAVE"
                check_in_dt, late_minutes, is_late = None, 0, False
            else:
                check_in_dt, late_minutes, is_late = _compute_shift_late_minutes(
                    db, att, shift, day
                )
                if check_in_dt is not None:
                    status = "LATE" if is_late else "ON_TIME"
                elif day > today:
                    status = "UPCOMING"
                elif day == today:
                    status = "NOT_CHECKED_IN"
                else:
                    status = "NO_RECORD"

            if is_late:
                late_count += 1

            records.append(
                {
                    "assignment_id": assignment.id,
                    "employee_id": emp.employee_id,
                    "employee_code": emp.employee_code,
                    "employee_name": emp.full_name,
                    "shift_id": shift.id,
                    "shift_name": shift.shift_name,
                    "shift_date": day,
                    "shift_start_time": shift.start_time.strftime("%H:%M:%S"),
                    "shift_end_time": shift.end_time.strftime("%H:%M:%S"),
                    "is_overnight": _is_overnight(shift.start_time, shift.end_time),
                    "actual_check_in": check_in_dt,
                    "late_minutes": late_minutes,
                    "is_late": is_late,
                    "status": status,
                    "holiday_name": holiday_name,
                }
            )

        return {
            "from_date": from_date,
            "to_date": to_date,
            "total": len(records),
            "late_count": late_count,
            "records": records,
        }
    finally:
        db.close()
