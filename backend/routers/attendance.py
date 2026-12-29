import calendar
import csv
import io
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from database import SessionLocal
from models import (
    Department,
    Role,
    Attendance,
    AttendanceSession,
    LeaveRecord,
    CompanyHoliday,
    Employee,
    EmployeeShiftAssignment,
    Shift,
)
from schemas import HolidayCreate
from routers.auth import (
    get_current_employee,
    require_admin,
    session_closing_time_ist,
    is_attendance_working_day,
    to_utc_naive,
)

router = APIRouter(prefix="/attendance", tags=["Attendance"])
IST = ZoneInfo("Asia/Kolkata")
UTC = timezone.utc
WORK_START = time(9, 0)
WORK_END = time(17, 0)


# ==================================================
# TIME HELPERS
# ==================================================

def now_ist():
    return datetime.now(IST)


def now_utc_naive():
    return datetime.now(UTC).replace(tzinfo=None)


def to_utc_naive_local(value):
    return value.astimezone(UTC).replace(tzinfo=None)


def utc_naive_to_ist(value):
    if value is None:
        return None
    return value.replace(tzinfo=UTC).astimezone(IST)


def month_date_range(year: int, month: int):
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, last_day)


def is_weekday(day: date):
    return day.weekday() < 5


def is_working_day(db, day: date):
    return is_attendance_working_day(db, day)


# ==================================================
# HOLIDAY AND LEAVE HELPERS
# ==================================================

def get_holiday_map(db, start_date: date, end_date: date):
    holidays = (
        db.query(CompanyHoliday)
        .filter(
            CompanyHoliday.holiday_date >= start_date,
            CompanyHoliday.holiday_date <= end_date,
        )
        .all()
    )
    return {holiday.holiday_date: holiday.holiday_name for holiday in holidays}


def get_approved_leave_dates(db, employee_id: int, start_date: date, end_date: date):
    records = (
        db.query(LeaveRecord)
        .filter(
            LeaveRecord.employee_id == employee_id,
            LeaveRecord.leave_date >= start_date,
            LeaveRecord.leave_date <= end_date,
            LeaveRecord.status == "APPROVED",
        )
        .all()
    )
    return {record.leave_date for record in records}


# ==================================================
# SESSION VALIDATION AND WORKING-HOUR CALCULATION
# ==================================================

def get_session_effective_end(db, session, now_utc=None):
    """Return the end of valid work time; invalid-day/time sessions return None."""
    if now_utc is None:
        now_utc = now_utc_naive()

    attendance = (
        db.query(Attendance)
        .filter(Attendance.attendance_id == session.attendance_id)
        .first()
    )
    if not attendance or not session.login_time_utc:
        return None

    login_ist = utc_naive_to_ist(session.login_time_utc)
    if (
        login_ist.date() != attendance.attendance_date
        or not is_working_day(db, attendance.attendance_date)
        or login_ist.time().replace(tzinfo=None) < WORK_START
        or login_ist.time().replace(tzinfo=None) >= WORK_END
    ):
        return None

    cutoff_ist = session_closing_time_ist(db, attendance, session)
    cutoff_utc = to_utc_naive_local(cutoff_ist)

    if session.logout_time_utc is not None:
        effective_end = min(session.logout_time_utc, cutoff_utc)
    else:
        effective_end = min(now_utc, cutoff_utc)

    if effective_end <= session.login_time_utc:
        return None
    return effective_end


def get_valid_attendance_sessions(db, attendance_record, now_utc=None):
    if not attendance_record:
        return []
    if now_utc is None:
        now_utc = now_utc_naive()

    sessions = (
        db.query(AttendanceSession)
        .filter(AttendanceSession.attendance_id == attendance_record.attendance_id)
        .order_by(AttendanceSession.login_time_utc.asc())
        .all()
    )

    valid = []
    for session in sessions:
        effective_end = get_session_effective_end(db, session, now_utc)
        if effective_end is not None:
            valid.append((session, effective_end))
    return valid


def has_valid_attendance(db, attendance_record):
    if not attendance_record:
        return False
    if not is_working_day(db, attendance_record.attendance_date):
        return False

    sessions = (
        db.query(AttendanceSession)
        .filter(AttendanceSession.attendance_id == attendance_record.attendance_id)
        .all()
    )
    if sessions:
        return bool(get_valid_attendance_sessions(db, attendance_record))

    # Compatibility for older daily attendance rows created before session tracking.
    check_in = attendance_record.first_check_in
    return bool(
        check_in
        and check_in.date() == attendance_record.attendance_date
        and WORK_START <= check_in.time() < WORK_END
    )


def calculate_session_hours(db, employee_id, attendance_id=None):
    query = db.query(AttendanceSession).filter(
        AttendanceSession.employee_id == employee_id
    )
    if attendance_id is not None:
        query = query.filter(AttendanceSession.attendance_id == attendance_id)

    now_utc = now_utc_naive()
    intervals = []
    for session in query.all():
        end = get_session_effective_end(db, session, now_utc)
        if end and end > session.login_time_utc:
            intervals.append((session.login_time_utc, end))

    if not intervals:
        return 0.0

    # Merge overlapping intervals so simultaneous/duplicate sessions are not double-counted.
    intervals.sort(key=lambda item: item[0])
    merged = []
    current_start, current_end = intervals[0]
    for start, end in intervals[1:]:
        if start <= current_end:
            current_end = max(current_end, end)
        else:
            merged.append((current_start, current_end))
            current_start, current_end = start, end
    merged.append((current_start, current_end))

    seconds = sum((end - start).total_seconds() for start, end in merged)
    return round(seconds / 3600, 2)


def attendance_display_times(db, attendance_record):
    """Return first/last valid local timestamps, hiding ignored legacy activity."""
    if not attendance_record or not has_valid_attendance(db, attendance_record):
        return None, None

    valid = get_valid_attendance_sessions(db, attendance_record)
    if valid:
        first_login = min(item[0].login_time_utc for item in valid)
        completed_ends = [
            end for session, end in valid
            if session.logout_time_utc is not None
        ]
        latest_checkout = max(completed_ends) if completed_ends else None
        return (
            utc_naive_to_ist(first_login).replace(tzinfo=None),
            utc_naive_to_ist(latest_checkout).replace(tzinfo=None) if latest_checkout else None,
        )

    check_in = attendance_record.first_check_in
    if not check_in or check_in.date() != attendance_record.attendance_date:
        return None, None
    latest = attendance_record.latest_check_out
    if latest is not None:
        if latest.date() != attendance_record.attendance_date or latest.time() > WORK_END:
            latest = datetime.combine(attendance_record.attendance_date, WORK_END)
        if latest < check_in:
            latest = None
    return check_in, latest


# ==================================================
# LATE LOGIN / EARLY LOGOUT
# ==================================================

def get_attendance_flags(db, attendance_record):
    if not attendance_record or not has_valid_attendance(db, attendance_record):
        return {"late_login": False, "early_logout": False}

    valid = get_valid_attendance_sessions(db, attendance_record)
    if not valid:
        check_in = attendance_record.first_check_in
        return {
            "late_login": bool(check_in and check_in.time() > WORK_START),
            "early_logout": bool(
                attendance_record.latest_check_out
                and attendance_record.latest_check_out.date() == attendance_record.attendance_date
                and attendance_record.latest_check_out.time() < WORK_END
            ),
        }

    first_session = min(valid, key=lambda item: item[0].login_time_utc)[0]
    first_login_ist = utc_naive_to_ist(first_session.login_time_utc)
    late_login = first_login_ist.time().replace(tzinfo=None) > WORK_START

    completed = [
        (session, effective_end)
        for session, effective_end in valid
        if session.logout_time_utc is not None
    ]
    early_logout = False
    if completed:
        last_session, effective_end = max(completed, key=lambda item: item[1])
        logout_ist = utc_naive_to_ist(effective_end)
        early_logout = (
            last_session.logout_type == "MANUAL"
            and logout_ist.date() == attendance_record.attendance_date
            and logout_ist.time().replace(tzinfo=None) < WORK_END
        )

    return {"late_login": late_login, "early_logout": early_logout}


# ==================================================
# ATTENDANCE STATUS AND RESPONSE ROW
# ==================================================

def attendance_status(db, employee_id, day, attendance_record, holiday_map, approved_leave_dates, today):
    if day in holiday_map:
        return "HOLIDAY"
    if not is_weekday(day):
        return "WEEKEND"
    if day in approved_leave_dates:
        return "APPROVED_LEAVE"
    if has_valid_attendance(db, attendance_record):
        return "PRESENT"
    if day == today:
        return "NOT_CHECKED_IN"
    return "NO_RECORD"


def attendance_row(db, employee_id, day, attendance_record, holiday_map, approved_leave_dates, today):
    status = attendance_status(
        db, employee_id, day, attendance_record,
        holiday_map, approved_leave_dates, today,
    )

    is_present = status == "PRESENT"
    hours = (
        calculate_session_hours(db, employee_id, attendance_record.attendance_id)
        if is_present and attendance_record else 0.0
    )
    flags = get_attendance_flags(db, attendance_record) if is_present else {
        "late_login": False,
        "early_logout": False,
    }
    first_check_in, latest_check_out = (
        attendance_display_times(db, attendance_record)
        if is_present else (None, None)
    )

    # Shift integration: if the employee has an assigned shift on `day`,
    # compute late arrival against the assigned shift's start_time (handling
    # overnight shifts as well), without breaking existing 9-5 behavior when
    # no shift is assigned.
    shift_row = (
        db.query(EmployeeShiftAssignment, Shift)
        .join(Shift, Shift.id == EmployeeShiftAssignment.shift_id)
        .filter(
            EmployeeShiftAssignment.employee_id == employee_id,
            EmployeeShiftAssignment.shift_date == day,
        )
        .first()
    )
    shift_name = None
    shift_start_time = None
    shift_end_time = None
    is_overnight = False
    late_minutes = 0
    late_login = flags["late_login"]

    if shift_row:
        _, assigned_shift = shift_row
        shift_name = assigned_shift.shift_name
        shift_start_time = assigned_shift.start_time.strftime("%H:%M:%S")
        shift_end_time = assigned_shift.end_time.strftime("%H:%M:%S")
        is_overnight = assigned_shift.end_time <= assigned_shift.start_time

        check_in_for_shift = first_check_in or (
            attendance_record.first_check_in if attendance_record else None
        )
        if status not in ("HOLIDAY", "WEEKEND", "APPROVED_LEAVE") and check_in_for_shift is not None:
            shift_start_dt = datetime.combine(day, assigned_shift.start_time)
            if check_in_for_shift > shift_start_dt:
                late_minutes = int((check_in_for_shift - shift_start_dt).total_seconds() // 60)
                late_login = late_minutes > 0
            else:
                late_minutes = 0
                late_login = False
            if first_check_in is None:
                first_check_in = check_in_for_shift

    return {
        "attendance_date": day,
        "status": status,
        "holiday_name": holiday_map.get(day),
        "first_check_in": first_check_in,
        "latest_check_out": latest_check_out,
        "completed_working_hours": hours,
        "late_login": late_login,
        "late_minutes": late_minutes,
        "early_logout": flags["early_logout"],
        "shift_name": shift_name,
        "shift_start_time": shift_start_time,
        "shift_end_time": shift_end_time,
        "is_overnight": is_overnight,
    }


# ==================================================
# TODAY'S ATTENDANCE
# ==================================================

@router.get("/today")
def get_today_attendance(current_employee: Employee = Depends(get_current_employee)):
    db = SessionLocal()
    try:
        today = now_ist().date()
        record = db.query(Attendance).filter(
            Attendance.employee_id == current_employee.employee_id,
            Attendance.attendance_date == today,
        ).first()
        holiday = db.query(CompanyHoliday).filter(
            CompanyHoliday.holiday_date == today
        ).first()
        approved_leave = db.query(LeaveRecord).filter(
            LeaveRecord.employee_id == current_employee.employee_id,
            LeaveRecord.leave_date == today,
            LeaveRecord.status == "APPROVED",
        ).first()

        result = attendance_row(
            db,
            current_employee.employee_id,
            today,
            record,
            {today: holiday.holiday_name} if holiday else {},
            {today} if approved_leave else set(),
            today,
        )
        result["approved_leave"] = bool(approved_leave)
        return result
    finally:
        db.close()


# ==================================================
# MONTHLY ATTENDANCE SUMMARY
# ==================================================

def _resolve_employee_period(
    current_date: date,
    start_date: date | None,
    end_date: date | None,
    month: int | None,
    year: int | None,
    allow_future_end_clamp: bool = True,
) -> tuple[date, date, int | None, int | None]:
    if start_date is not None or end_date is not None:
        if start_date is None or end_date is None:
            raise HTTPException(
                status_code=400,
                detail="Both start_date and end_date are required.",
            )
        if start_date > end_date:
            raise HTTPException(
                status_code=400,
                detail="From Date cannot be later than To Date.",
            )
        if start_date > current_date or end_date > current_date:
            raise HTTPException(
                status_code=400,
                detail="Future dates are not allowed.",
            )
        return start_date, end_date, None, None

    selected_month = month or current_date.month
    selected_year = year or current_date.year
    m_start, m_end = month_date_range(selected_year, selected_month)
    effective_end = min(m_end, current_date) if allow_future_end_clamp else m_end
    return m_start, effective_end, selected_month, selected_year


@router.get("/summary")
def get_month_summary(
    month: int = Query(default=None, ge=1, le=12),
    year: int = Query(default=None, ge=2000, le=2100),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        current_date = now_ist().date()
        period_start, period_end, selected_month, selected_year = _resolve_employee_period(
            current_date, start_date, end_date, month, year
        )

        if period_start > current_date:
            return {
                "month": selected_month,
                "year": selected_year,
                "start_date": period_start.isoformat(),
                "end_date": period_end.isoformat(),
                "present_days": 0,
                "approved_leave_days": 0,
                "eligible_working_days": 0,
                "missing_records": 0,
                "attendance_percentage": 0.0,
                "holidays": 0,
            }

        holiday_map = get_holiday_map(db, period_start, period_end)
        leave_dates = get_approved_leave_dates(
            db, current_employee.employee_id, period_start, period_end
        )
        records = db.query(Attendance).filter(
            Attendance.employee_id == current_employee.employee_id,
            Attendance.attendance_date >= period_start,
            Attendance.attendance_date <= period_end,
        ).all()

        present_dates = {
            record.attendance_date
            for record in records
            if has_valid_attendance(db, record)
        }
        scheduled_dates = []
        current_day = period_start
        while current_day <= period_end:
            if is_weekday(current_day) and current_day not in holiday_map:
                scheduled_dates.append(current_day)
            current_day += timedelta(days=1)

        approved_working_leave = {
            day for day in leave_dates if day in scheduled_dates
        }
        eligible_dates = [
            day for day in scheduled_dates if day not in approved_working_leave
        ]
        present_working_days = len(present_dates.intersection(eligible_dates))
        eligible_working_days = len(eligible_dates)
        approved_leave_days = len(approved_working_leave)
        missing_records = max(eligible_working_days - present_working_days, 0)
        percentage = (
            round(present_working_days / eligible_working_days * 100, 2)
            if eligible_working_days else 0.0
        )

        return {
            "month": selected_month,
            "year": selected_year,
            "start_date": period_start.isoformat(),
            "end_date": period_end.isoformat(),
            "present_days": present_working_days,
            "approved_leave_days": approved_leave_days,
            "eligible_working_days": eligible_working_days,
            "missing_records": missing_records,
            "attendance_percentage": percentage,
            "holidays": len(holiday_map),
        }
    finally:
        db.close()


# ==================================================
# ATTENDANCE HISTORY
# ==================================================

@router.get("/history")
def get_attendance_history(
    month: int = Query(default=None, ge=1, le=12),
    year: int = Query(default=None, ge=2000, le=2100),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        current_date = now_ist().date()
        period_start, period_end, selected_month, selected_year = _resolve_employee_period(
            current_date, start_date, end_date, month, year
        )
        if period_start > current_date:
            return {
                "month": selected_month,
                "year": selected_year,
                "start_date": period_start.isoformat(),
                "end_date": period_end.isoformat(),
                "history": [],
            }

        records = db.query(Attendance).filter(
            Attendance.employee_id == current_employee.employee_id,
            Attendance.attendance_date >= period_start,
            Attendance.attendance_date <= period_end,
        ).all()
        record_map = {record.attendance_date: record for record in records}
        holiday_map = get_holiday_map(db, period_start, period_end)
        leave_dates = get_approved_leave_dates(
            db, current_employee.employee_id, period_start, period_end
        )

        history = []
        day = period_start
        while day <= period_end:
            history.append(attendance_row(
                db,
                current_employee.employee_id,
                day,
                record_map.get(day),
                holiday_map,
                leave_dates,
                current_date,
            ))
            day += timedelta(days=1)

        return {
            "month": selected_month,
            "year": selected_year,
            "start_date": period_start.isoformat(),
            "end_date": period_end.isoformat(),
            "history": history,
        }
    finally:
        db.close()


# ==================================================
# LOGIN / LOGOUT SESSION HISTORY
# ==================================================

@router.get("/sessions")
def get_attendance_sessions(
    month: int = Query(default=None, ge=1, le=12),
    year: int = Query(default=None, ge=2000, le=2100),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        current_date = now_ist().date()
        period_start: date | None = None
        period_end: date | None = None
        if start_date is not None or end_date is not None or month is not None or year is not None:
            period_start, period_end, _, _ = _resolve_employee_period(
                current_date, start_date, end_date, month, year
            )

        sessions_query = db.query(AttendanceSession).filter(
            AttendanceSession.employee_id == current_employee.employee_id
        )
        if period_start is not None and period_end is not None:
            utc_start = to_utc_naive_local(
                datetime.combine(period_start, time.min, tzinfo=IST)
            )
            utc_end = to_utc_naive_local(
                datetime.combine(period_end, time.max, tzinfo=IST)
            )
            sessions_query = sessions_query.filter(
                AttendanceSession.login_time_utc >= utc_start,
                AttendanceSession.login_time_utc <= utc_end,
            )

        sessions = sessions_query.order_by(AttendanceSession.login_time_utc.desc()).all()
        now_utc = now_utc_naive()
        results = []
        for session in sessions:
            effective_end = get_session_effective_end(db, session, now_utc)
            if effective_end is None:
                continue

            login_ist = utc_naive_to_ist(session.login_time_utc)
            logout_ist = (
                utc_naive_to_ist(effective_end)
                if session.logout_time_utc is not None else None
            )
            duration = round(
                (effective_end - session.login_time_utc).total_seconds() / 3600,
                2,
            )
            results.append({
                "session_id": session.session_id,
                "login_time": login_ist,
                "logout_time": logout_ist,
                "login_time_ist": login_ist,
                "logout_time_ist": logout_ist,
                "login_time_utc": session.login_time_utc,
                "logout_time_utc": (
                    to_utc_naive_local(effective_end)
                    if session.logout_time_utc is not None else None
                ),
                "duration_hours": duration,
                "logout_type": session.logout_type,
                "status": "ACTIVE" if session.logout_time_utc is None else "COMPLETED",
                "late_login": login_ist.time().replace(tzinfo=None) > WORK_START,
                "early_logout": bool(
                    session.logout_time_utc is not None
                    and session.logout_type == "MANUAL"
                    and logout_ist
                    and logout_ist.date() == login_ist.date()
                    and logout_ist.time().replace(tzinfo=None) < WORK_END
                ),
            })
        return {"sessions": results, "total_sessions": len(results)}
    finally:
        db.close()


# ==================================================
# EMPLOYEE CSV EXPORT
# ==================================================

@router.get("/export/csv")
def export_attendance_csv(
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    month: int | None = Query(default=None, ge=1, le=12),
    year: int | None = Query(default=None, ge=2000, le=2100),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        today = now_ist().date()
        eff_from = from_date
        eff_to = to_date
        if eff_from is not None or eff_to is not None:
            start_date, end_date, _, _ = _resolve_employee_period(
                today, eff_from, eff_to, None, None
            )
        else:
            start_date, end_date, _, _ = _resolve_employee_period(
                today, None, None, month, year
            )

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow([
            "Date", "Status", "Holiday", "First Check In", "Latest Check Out",
            "Completed Hours", "Late Login", "Early Logout",
        ])

        if start_date <= today and end_date >= start_date:
            records = db.query(Attendance).filter(
                Attendance.employee_id == current_employee.employee_id,
                Attendance.attendance_date >= start_date,
                Attendance.attendance_date <= end_date,
            ).all()
            record_map = {record.attendance_date: record for record in records}
            holiday_map = get_holiday_map(db, start_date, end_date)
            leave_dates = get_approved_leave_dates(
                db, current_employee.employee_id, start_date, end_date
            )
            day = start_date
            while day <= end_date:
                row = attendance_row(
                    db, current_employee.employee_id, day,
                    record_map.get(day), holiday_map, leave_dates, today,
                )
                writer.writerow([
                    day.isoformat(), row["status"], row["holiday_name"] or "",
                    row["first_check_in"] or "", row["latest_check_out"] or "",
                    row["completed_working_hours"],
                    "Yes" if row["late_login"] else "No",
                    "Yes" if row["early_logout"] else "No",
                ])
                day += timedelta(days=1)

        output.seek(0)
        filename = f"attendance_{start_date.isoformat()}_to_{end_date.isoformat()}.csv"
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    finally:
        db.close()


# ==================================================
# COMPANY HOLIDAYS
# ==================================================

@router.get("/holidays")
def get_company_holidays(
    year: int | None = Query(default=None, ge=2000, le=2100),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        query = db.query(CompanyHoliday)
        if year is not None:
            query = query.filter(
                CompanyHoliday.holiday_date >= date(year, 1, 1),
                CompanyHoliday.holiday_date <= date(year, 12, 31),
            )
        holidays = query.order_by(CompanyHoliday.holiday_date.asc()).all()
        return {
            "holidays": [
                {
                    "holiday_id": item.holiday_id,
                    "holiday_date": item.holiday_date,
                    "holiday_name": item.holiday_name,
                }
                for item in holidays
            ]
        }
    finally:
        db.close()


@router.post("/holidays", status_code=201)
def create_company_holiday(
    holiday: HolidayCreate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        existing = db.query(CompanyHoliday).filter(
            CompanyHoliday.holiday_date == holiday.holiday_date
        ).first()
        if existing:
            raise HTTPException(
                status_code=409,
                detail="A company holiday already exists for this date.",
            )
        new_holiday = CompanyHoliday(
            holiday_date=holiday.holiday_date,
            holiday_name=holiday.holiday_name.strip(),
        )
        db.add(new_holiday)
        db.commit()
        db.refresh(new_holiday)
        return {
            "status": "success",
            "message": "Company holiday added successfully",
            "holiday": {
                "holiday_id": new_holiday.holiday_id,
                "holiday_date": new_holiday.holiday_date,
                "holiday_name": new_holiday.holiday_name,
            },
        }
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@router.delete("/holidays/{holiday_id}")
def delete_company_holiday(
    holiday_id: int,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        holiday = db.query(CompanyHoliday).filter(
            CompanyHoliday.holiday_id == holiday_id
        ).first()
        if not holiday:
            raise HTTPException(status_code=404, detail="Company holiday not found")
        db.delete(holiday)
        db.commit()
        return {"status": "success", "message": "Company holiday deleted successfully"}
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


# ==================================================
# ADMIN: COMPANY-WIDE ATTENDANCE
# ==================================================

@router.get("/admin/all")
def get_admin_attendance(
    employee_id: int | None = Query(default=None, ge=1),
    department_id: int | None = Query(default=None, ge=1),
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    month: int | None = Query(default=None, ge=1, le=12),
    year: int | None = Query(default=None, ge=2000, le=2100),
    status: str | None = Query(default=None),
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        today = now_ist().date()
        if from_date and to_date and to_date < from_date:
            raise HTTPException(400, "To Date cannot be earlier than From Date.")
        if from_date is not None or to_date is not None:
            if from_date is None or to_date is None:
                raise HTTPException(400, "Both from_date and to_date are required.")
            start_date, end_date = from_date, min(to_date, today)
        elif month is not None or year is not None:
            selected_month = month or today.month
            selected_year = year or today.year
            start_date, month_end = month_date_range(selected_year, selected_month)
            end_date = min(month_end, today)
        else:
            start_date, end_date = today.replace(day=1), today

        if start_date > today or end_date < start_date:
            return {"records": [], "total": 0, "from_date": start_date, "to_date": end_date}

        employee_query = db.query(Employee)
        if employee_id is not None:
            employee_query = employee_query.filter(Employee.employee_id == employee_id)
        if department_id is not None:
            employee_query = employee_query.filter(Employee.department_id == department_id)
        employees = employee_query.order_by(Employee.employee_id).all()

        holiday_map = get_holiday_map(db, start_date, end_date)
        records = []
        day = start_date
        while day <= end_date:
            for employee in employees:
                attendance_record = db.query(Attendance).filter(
                    Attendance.employee_id == employee.employee_id,
                    Attendance.attendance_date == day,
                ).first()
                leave_dates = get_approved_leave_dates(
                    db, employee.employee_id, day, day
                )
                row = attendance_row(
                    db, employee.employee_id, day, attendance_record,
                    holiday_map, leave_dates, today,
                )
                department = (
                    db.query(Department).filter(
                        Department.department_id == employee.department_id
                    ).first()
                    if employee.department_id else None
                )
                role = (
                    db.query(Role).filter(Role.role_id == employee.role_id).first()
                    if employee.role_id else None
                )
                result = {
                    "employee_id": employee.employee_id,
                    "employee_code": employee.employee_code,
                    "employee_name": employee.full_name,
                    "department_id": employee.department_id,
                    "department": department.department_name if department else None,
                    "designation": employee.designation,
                    "role": role.role_name if role else None,
                    **row,
                }
                if status is None or row["status"] == status.strip().upper():
                    records.append(result)
            day += timedelta(days=1)

        records.sort(
            key=lambda item: (item["attendance_date"], item["employee_id"]),
            reverse=True,
        )
        return {
            "records": records,
            "total": len(records),
            "from_date": start_date,
            "to_date": end_date,
        }
    finally:
        db.close()


@router.get("/admin/export/csv")
def export_admin_attendance_csv(
    employee_id: int | None = Query(default=None, ge=1),
    department_id: int | None = Query(default=None, ge=1),
    from_date: date | None = Query(default=None),
    to_date: date | None = Query(default=None),
    month: int | None = Query(default=None, ge=1, le=12),
    year: int | None = Query(default=None, ge=2000, le=2100),
    status: str | None = Query(default=None),
    current_employee: Employee = Depends(require_admin),
):
    result = get_admin_attendance(
        employee_id=employee_id,
        department_id=department_id,
        from_date=from_date,
        to_date=to_date,
        month=month,
        year=year,
        status=status,
        current_employee=current_employee,
    )
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Employee ID", "Employee Code", "Employee Name", "Department",
        "Designation", "Date", "Status", "First Check In", "Latest Check Out",
        "Completed Hours", "Late Login", "Early Logout", "Holiday",
    ])
    for row in result["records"]:
        writer.writerow([
            row["employee_id"], row["employee_code"], row["employee_name"],
            row["department"] or "", row["designation"] or "",
            row["attendance_date"], row["status"], row["first_check_in"] or "",
            row["latest_check_out"] or "", row["completed_working_hours"],
            "Yes" if row["late_login"] else "No",
            "Yes" if row["early_logout"] else "No", row["holiday_name"] or "",
        ])
    output.seek(0)
    filename = f"admin_attendance_{result['from_date']}_to_{result['to_date']}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
