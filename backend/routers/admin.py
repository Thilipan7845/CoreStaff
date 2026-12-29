from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from io import StringIO
import csv
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import or_, func

from database import SessionLocal
from models import (
    Employee, Department, Role, Attendance, AttendanceSession, CompanyHoliday,
    LeaveApplication, LeaveRecord, PayrollRecord, Project,
)
from routers.auth import require_admin
from routers.attendance import (
    WORK_END, WORK_START, calculate_session_hours, get_attendance_flags, has_valid_attendance,
    get_valid_attendance_sessions, attendance_display_times,
)
from schemas import PROJECT_STATUSES

router = APIRouter(prefix="/admin", tags=["Admin Dashboard"])
IST = ZoneInfo("Asia/Kolkata")


def _today():
    return datetime.now(IST).date()


def _employee_row(db, employee):
    department = db.query(Department).filter(Department.department_id == employee.department_id).first() if employee.department_id else None
    role = db.query(Role).filter(Role.role_id == employee.role_id).first() if employee.role_id else None
    return {
        "employee_id": employee.employee_id,
        "employee_code": employee.employee_code,
        "full_name": employee.full_name,
        "email": employee.email,
        "phone": employee.phone,
        "department_id": employee.department_id,
        "department": department.department_name if department else None,
        "role_id": employee.role_id,
        "role": role.role_name if role else None,
        "designation": employee.designation,
        "joining_date": employee.joining_date,
        "employment_status": employee.employment_status,
        "salary": float(employee.salary) if employee.salary is not None else None,
        "default_allowances": float(employee.default_allowances or 0),
        "default_deductions": float(employee.default_deductions or 0),
    }


@router.get("/dashboard")
@router.get("/statistics")
def admin_dashboard(current_admin: Employee = Depends(require_admin)):
    db = SessionLocal()
    try:
        today = _today()
        total = db.query(Employee).count()
        active = db.query(Employee).filter(func.lower(Employee.employment_status) == "active").count()
        today_records = db.query(Attendance).filter(
            Attendance.attendance_date == today
        ).all()
        present = sum(1 for row in today_records if has_valid_attendance(db, row))
        on_leave = db.query(LeaveRecord.employee_id).filter(
            LeaveRecord.leave_date == today,
            func.upper(LeaveRecord.status) == "APPROVED",
        ).distinct().count()
        pending = db.query(LeaveApplication).filter(
            func.upper(LeaveApplication.status) == "PENDING"
        ).count()
        project_status_counts = dict(
            db.query(
                func.lower(func.trim(Project.status)),
                func.count(Project.id),
            )
            .group_by(func.lower(func.trim(Project.status)))
            .all()
        )
        total_projects = sum(project_status_counts.values())
        departments = (
            db.query(func.count(func.distinct(Department.department_id))).scalar()
            or 0
        )
        return {
            "date": today,
            "total_employees": total,
            "active_employees": active,
            "present_today": present,
            "confirmed_absent_today": None,
            "confirmed_absence_tracked": False,
            "on_approved_leave_today": on_leave,
            "pending_leave_requests": pending,
            "total_departments": departments,
            "total_projects": total_projects,
            "active_projects": project_status_counts.get("in progress", 0),
            "completed_projects": project_status_counts.get("completed", 0),
            "pending_projects": project_status_counts.get("pending", 0),
        }
    finally:
        db.close()


def _is_valid_analytics_session(session, attendance, holiday_dates, now_utc):
    day = attendance.attendance_date
    if day.weekday() >= 5 or day in holiday_dates:
        return False

    login_ist = session.login_time_utc.replace(
        tzinfo=timezone.utc
    ).astimezone(IST)
    if (
        login_ist.date() != day
        or not WORK_START <= login_ist.time().replace(tzinfo=None) < WORK_END
    ):
        return False

    cutoff_utc = datetime.combine(day, WORK_END, tzinfo=IST).astimezone(
        timezone.utc
    ).replace(tzinfo=None)
    effective_end = min(session.logout_time_utc or now_utc, cutoff_utc)
    return effective_end > session.login_time_utc


@router.get("/analytics")
def admin_analytics(
    days: int = Query(default=7, ge=7, le=30),
    current_admin: Employee = Depends(require_admin),
):
    if days not in (7, 30):
        raise HTTPException(
            status_code=422,
            detail="days must be either 7 or 30.",
        )

    db = SessionLocal()
    try:
        today = _today()
        start_date = today - timedelta(days=days - 1)

        grouped_project_statuses = db.query(
            func.lower(func.trim(Project.status)),
            func.count(Project.id),
        ).group_by(func.lower(func.trim(Project.status))).all()
        canonical_statuses = {status.lower(): status for status in PROJECT_STATUSES}
        project_status_counts = {status: 0 for status in PROJECT_STATUSES}
        other_status_counts = {}
        for raw_status, count in grouped_project_statuses:
            normalized = raw_status or "unspecified"
            status = canonical_statuses.get(normalized)
            if status:
                project_status_counts[status] += count
            else:
                other_status_counts[normalized.title()] = count
        project_statuses = [
            {"status": status, "count": project_status_counts[status]}
            for status in PROJECT_STATUSES
        ]
        project_statuses.extend(
            {"status": status, "count": count}
            for status, count in sorted(other_status_counts.items())
        )

        department_rows = (
            db.query(
                Department.department_id,
                Department.department_name,
                func.count(Employee.employee_id),
            )
            .outerjoin(Employee, Employee.department_id == Department.department_id)
            .group_by(Department.department_id, Department.department_name)
            .order_by(Department.department_name)
            .all()
        )
        department_distribution = [
            {
                "department_id": department_id,
                "department_name": department_name,
                "employee_count": employee_count,
            }
            for department_id, department_name, employee_count in department_rows
        ]
        unassigned_count = (
            db.query(Employee.employee_id)
            .filter(Employee.department_id.is_(None))
            .count()
        )
        if unassigned_count:
            department_distribution.append({
                "department_id": None,
                "department_name": "Unassigned",
                "employee_count": unassigned_count,
            })

        days_in_range = [
            start_date + timedelta(days=offset)
            for offset in range(days)
        ]
        daily_activity = {
            day: {"employee_ids": set(), "activity_count": 0}
            for day in days_in_range
        }
        holiday_dates = {
            row[0] for row in db.query(CompanyHoliday.holiday_date)
            .filter(
                CompanyHoliday.holiday_date >= start_date,
                CompanyHoliday.holiday_date <= today,
            )
            .all()
        }
        attendance_rows = (
            db.query(Attendance)
            .filter(Attendance.attendance_date.between(start_date, today))
            .all()
        )
        session_rows = (
            db.query(AttendanceSession, Attendance)
            .join(
                Attendance,
                Attendance.attendance_id == AttendanceSession.attendance_id,
            )
            .filter(Attendance.attendance_date.between(start_date, today))
            .all()
        )
        sessions_by_attendance = {}
        for session, attendance in session_rows:
            sessions_by_attendance.setdefault(attendance.attendance_id, []).append(session)

        now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
        for session, attendance in session_rows:
            if _is_valid_analytics_session(session, attendance, holiday_dates, now_utc):
                day = attendance.attendance_date
                daily_activity[day]["employee_ids"].add(attendance.employee_id)
                daily_activity[day]["activity_count"] += 1

        for attendance in attendance_rows:
            if sessions_by_attendance.get(attendance.attendance_id):
                continue
            day = attendance.attendance_date
            check_in = attendance.first_check_in
            if (
                day.weekday() < 5
                and day not in holiday_dates
                and check_in
                and check_in.date() == day
                and WORK_START <= check_in.time().replace(tzinfo=None) < WORK_END
            ):
                daily_activity[day]["employee_ids"].add(attendance.employee_id)
                daily_activity[day]["activity_count"] += 1

        attendance_trends = [
            {
                "date": day,
                "present_employees": len(daily_activity[day]["employee_ids"]),
                "activity_count": daily_activity[day]["activity_count"],
            }
            for day in days_in_range
        ]
        return {
            "date": today,
            "range_days": days,
            "start_date": start_date,
            "end_date": today,
            "project_statuses": project_statuses,
            "department_distribution": department_distribution,
            "attendance_trends": attendance_trends,
        }
    finally:
        db.close()


@router.get("/employees")
def admin_employees(
    search: str | None = Query(default=None, max_length=150),
    department_id: int | None = Query(default=None, ge=1),
    employment_status: str | None = Query(default=None),
    current_admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        query = db.query(Employee)
        if search and search.strip():
            term = f"%{search.strip()}%"
            query = query.filter(or_(Employee.full_name.ilike(term), Employee.email.ilike(term), Employee.employee_code.ilike(term)))
        if department_id is not None:
            query = query.filter(Employee.department_id == department_id)
        if employment_status:
            if employment_status.lower() not in {"active", "inactive"}:
                raise HTTPException(400, "employment_status must be Active or Inactive")
            query = query.filter(func.lower(Employee.employment_status) == employment_status.lower())
        rows = query.order_by(Employee.employee_id.asc()).all()
        return {"total": len(rows), "employees": [_employee_row(db, row) for row in rows]}
    finally:
        db.close()


@router.get("/employees/{employee_id}")
def admin_employee_detail(employee_id: int, current_admin: Employee = Depends(require_admin)):
    db = SessionLocal()
    try:
        employee = db.query(Employee).filter(Employee.employee_id == employee_id).first()
        if not employee:
            raise HTTPException(404, "Employee not found")
        return {"employee": _employee_row(db, employee)}
    finally:
        db.close()


@router.patch("/employees/{employee_id}/status")
def set_employee_status(
    employee_id: int,
    status: str = Query(..., pattern="^(Active|Inactive)$"),
    current_admin: Employee = Depends(require_admin),
):
    if employee_id == current_admin.employee_id and status == "Inactive":
        raise HTTPException(400, "You cannot deactivate your own administrator account")
    db = SessionLocal()
    try:
        employee = db.query(Employee).filter(Employee.employee_id == employee_id).with_for_update().first()
        if not employee:
            raise HTTPException(404, "Employee not found")
        employee.employment_status = status
        db.commit()
        db.refresh(employee)
        return {"status": "success", "employee_id": employee_id, "employment_status": employee.employment_status}
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


def _attendance_status(db, employee_id, day, attendance):
    holiday = db.query(CompanyHoliday).filter(
        CompanyHoliday.holiday_date == day
    ).first()
    if holiday:
        return "HOLIDAY"
    if day.weekday() >= 5:
        return "WEEKEND"
    approved_leave = db.query(LeaveRecord).filter(
        LeaveRecord.employee_id == employee_id,
        LeaveRecord.leave_date == day,
        func.upper(LeaveRecord.status) == "APPROVED",
    ).first()
    if approved_leave:
        return "APPROVED_LEAVE"
    if has_valid_attendance(db, attendance):
        return "PRESENT"
    return "NOT_CHECKED_IN" if day >= _today() else "NO_RECORD"


@router.get("/attendance")
def admin_attendance(
    attendance_date: date | None = None,
    month: int | None = Query(default=None, ge=1, le=12),
    year: int | None = Query(default=None, ge=2000, le=2100),
    employee_id: int | None = Query(default=None, ge=1),
    department_id: int | None = Query(default=None, ge=1),
    current_admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        # Without a period filter, return today's roster including employees
        # who have not checked in. For month/year views, return recorded rows.
        daily_view = attendance_date is not None or (month is None and year is None)
        selected_day = attendance_date or _today()
        employees_query = db.query(Employee)
        if employee_id:
            employees_query = employees_query.filter(Employee.employee_id == employee_id)
        if department_id:
            employees_query = employees_query.filter(Employee.department_id == department_id)
        employees = employees_query.order_by(Employee.employee_id).all()
        employee_map = {e.employee_id: e for e in employees}

        attendance_query = db.query(Attendance)
        if daily_view:
            attendance_query = attendance_query.filter(Attendance.attendance_date == selected_day)
        elif month is not None and year is not None:
            start = date(year, month, 1)
            end = date(year + (month == 12), (month % 12) + 1, 1) - timedelta(days=1)
            attendance_query = attendance_query.filter(Attendance.attendance_date.between(start, end))
        elif month is not None or year is not None:
            raise HTTPException(400, "Provide both month and year")
        if employee_id:
            attendance_query = attendance_query.filter(Attendance.employee_id == employee_id)
        rows = attendance_query.order_by(Attendance.attendance_date.desc(), Attendance.employee_id.asc()).all()
        attendance_map = {(row.employee_id, row.attendance_date): row for row in rows}

        result = []
        if daily_view:
            row_dates = [selected_day]
            employee_date_pairs = [(e, selected_day) for e in employees]
        else:
            row_dates = sorted({row.attendance_date for row in rows}, reverse=True)
            employee_date_pairs = [(employee_map[row.employee_id], row.attendance_date) for row in rows if row.employee_id in employee_map]

        for employee, day in employee_date_pairs:
            row = attendance_map.get((employee.employee_id, day))
            sessions = []
            if row:
                valid_sessions = get_valid_attendance_sessions(db, row)
                for session, effective_end in valid_sessions:
                    start = session.login_time_utc.replace(tzinfo=ZoneInfo("UTC")).astimezone(IST)
                    end = (
                        effective_end.replace(tzinfo=ZoneInfo("UTC")).astimezone(IST)
                        if session.logout_time_utc else None
                    )
                    seconds = max(0, (effective_end - session.login_time_utc).total_seconds())
                    sessions.append({
                        "session_id": session.session_id,
                        "login_time": start.isoformat(),
                        "logout_time": end.isoformat() if end else None,
                        "duration_hours": round(seconds / 3600, 2),
                        "logout_type": session.logout_type,
                    })
                working_hours = calculate_session_hours(db, employee.employee_id, row.attendance_id)
                flags = get_attendance_flags(db, row)
                first_check_in, latest_check_out = attendance_display_times(db, row)
            else:
                working_hours = 0.0
                flags = {"late_login": False, "early_logout": False}
                first_check_in, latest_check_out = None, None
            result.append({
                "employee_id": employee.employee_id,
                "employee_code": employee.employee_code,
                "employee_name": employee.full_name,
                "department_id": employee.department_id,
                "department": db.query(Department.department_name).filter(Department.department_id == employee.department_id).scalar() if employee.department_id else None,
                "attendance_date": day,
                "first_check_in": first_check_in,
                "latest_check_out": latest_check_out,
                "working_hours": working_hours,
                "status": _attendance_status(db, employee.employee_id, day, row),
                "late_login": flags["late_login"],
                "early_logout": flags["early_logout"],
                "sessions": sessions,
            })
        return {"total": len(result), "attendance": result}
    finally:
        db.close()


@router.get("/reports/{report_type}/csv")
def export_report(
    report_type: str,
    start_date: date | None = None,
    end_date: date | None = None,
    month: int | None = Query(default=None, ge=1, le=12),
    year: int | None = Query(default=None, ge=2000, le=2100),
    department_id: int | None = Query(default=None, ge=1),
    employment_status: str | None = None,
    status: str | None = None,
    current_admin: Employee = Depends(require_admin),
):
    allowed = {"employees", "attendance", "leave", "payroll", "departments"}
    if report_type not in allowed:
        raise HTTPException(404, "Unsupported report type")
    if start_date and end_date and end_date < start_date:
        raise HTTPException(400, "end_date cannot be earlier than start_date")
    if (month is None) != (year is None):
        raise HTTPException(400, "Provide both month and year")
    if month is not None:
        period_start = date(year, month, 1)
        period_end = date(year + (month == 12), (month % 12) + 1, 1) - timedelta(days=1)
        start_date = start_date or period_start
        end_date = end_date or period_end
    db = SessionLocal()
    try:
        output = StringIO()
        writer = csv.writer(output)
        if report_type == "employees":
            writer.writerow(["employee_id", "employee_code", "name", "email", "department_id", "designation", "joining_date", "employment_status"])
            query = db.query(Employee)
            if department_id is not None:
                query = query.filter(Employee.department_id == department_id)
            if employment_status:
                if employment_status.lower() not in {"active", "inactive"}:
                    raise HTTPException(400, "employment_status must be Active or Inactive")
                query = query.filter(func.lower(Employee.employment_status) == employment_status.lower())
            if start_date:
                query = query.filter(Employee.joining_date >= start_date)
            if end_date:
                query = query.filter(Employee.joining_date <= end_date)
            for e in query.order_by(Employee.employee_id).all():
                writer.writerow([e.employee_id, e.employee_code, e.full_name, e.email, e.department_id, e.designation, e.joining_date, e.employment_status])
        elif report_type == "attendance":
            writer.writerow([
                "employee_id", "attendance_date", "status", "first_check_in",
                "latest_check_out", "working_hours", "late_login", "early_logout",
            ])
            q = db.query(Attendance).join(Employee, Employee.employee_id == Attendance.employee_id)
            if start_date:
                q = q.filter(Attendance.attendance_date >= start_date)
            if end_date:
                q = q.filter(Attendance.attendance_date <= end_date)
            if department_id is not None:
                q = q.filter(Employee.department_id == department_id)
            for a in q.order_by(Attendance.attendance_date, Attendance.employee_id).all():
                row_status = _attendance_status(db, a.employee_id, a.attendance_date, a)
                if status and row_status != status.strip().upper():
                    continue
                first_check_in, latest_check_out = attendance_display_times(db, a)
                flags = get_attendance_flags(db, a)
                writer.writerow([
                    a.employee_id,
                    a.attendance_date,
                    row_status,
                    first_check_in or "",
                    latest_check_out or "",
                    calculate_session_hours(db, a.employee_id, a.attendance_id),
                    "Yes" if flags["late_login"] else "No",
                    "Yes" if flags["early_logout"] else "No",
                ])
        elif report_type == "leave":
            writer.writerow(["application_id", "employee_id", "leave_type", "from_date", "to_date", "total_days", "status", "admin_remarks"])
            q = db.query(LeaveApplication).join(Employee, Employee.employee_id == LeaveApplication.employee_id)
            if start_date and end_date:
                q = q.filter(
                    LeaveApplication.from_date <= end_date,
                    LeaveApplication.to_date >= start_date,
                )
            elif start_date:
                q = q.filter(LeaveApplication.from_date >= start_date)
            elif end_date:
                q = q.filter(LeaveApplication.to_date <= end_date)
            if department_id is not None: q = q.filter(Employee.department_id == department_id)
            if status:
                if status.upper() not in {"PENDING", "APPROVED", "REJECTED", "CANCELLED"}:
                    raise HTTPException(400, "Invalid leave status filter")
                q = q.filter(func.upper(LeaveApplication.status) == status.upper())
            for x in q.order_by(LeaveApplication.applied_at).all(): writer.writerow([x.application_id, x.employee_id, x.leave_type, x.from_date, x.to_date, x.total_days, x.status, x.admin_remarks])
        elif report_type == "payroll":
            writer.writerow(["payroll_id", "employee_id", "month", "year", "basic_salary", "allowances", "deductions", "net_salary", "payment_status", "payment_date", "is_finalized"])
            q = db.query(PayrollRecord).join(Employee, Employee.employee_id == PayrollRecord.employee_id)
            if month is not None: q = q.filter(PayrollRecord.payroll_month == month)
            if year is not None: q = q.filter(PayrollRecord.payroll_year == year)
            if department_id is not None: q = q.filter(Employee.department_id == department_id)
            if status:
                if status not in {"Pending", "Processing", "Paid"}:
                    raise HTTPException(400, "Invalid payroll payment status")
                q = q.filter(PayrollRecord.payment_status == status)
            if month is None and year is None:
                if start_date: q = q.filter(PayrollRecord.created_at >= start_date)
                if end_date: q = q.filter(PayrollRecord.created_at < end_date + timedelta(days=1))
            for p in q.order_by(PayrollRecord.payroll_year, PayrollRecord.payroll_month, PayrollRecord.employee_id).all(): writer.writerow([p.payroll_id, p.employee_id, p.payroll_month, p.payroll_year, p.basic_salary, p.allowances, p.deductions, p.net_salary, p.payment_status, p.payment_date, p.is_finalized])
        else:
            writer.writerow(["department_id", "department_name", "employee_count", "active_employee_count"])
            query = db.query(Department)
            if department_id is not None:
                query = query.filter(Department.department_id == department_id)
            for d in query.order_by(Department.department_name).all():
                q = db.query(Employee).filter(Employee.department_id == d.department_id)
                writer.writerow([d.department_id, d.department_name, q.count(), q.filter(func.lower(Employee.employment_status) == "active").count()])
        filename = f"ems_{report_type}_report.csv"
        return Response(content=output.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{filename}"'})
    finally:
        db.close()
