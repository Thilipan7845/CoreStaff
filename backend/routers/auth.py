
import os
import threading
import time as time_mod
from collections import deque
from datetime import datetime, timedelta, timezone, time
from uuid import uuid4
from zoneinfo import ZoneInfo

import jwt
from pwdlib import PasswordHash

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from database import SessionLocal, get_db
from models import (
    AdminRegistrationRequest,
    Employee,
    EmployeeCodeSequence,
    Role,
    Attendance,
    AttendanceSession,
    CompanyHoliday,
    RevokedToken,
)
from schemas import (
    AdminRegisterRequestCreate,
    EmployeeRegister,
    EmployeeLogin,
    PasswordChange,
)


router = APIRouter(prefix="/auth", tags=["Authentication"])

password_hash = PasswordHash.recommended()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")

JWT_EXPIRE_MINUTES = int(
    os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "30")
)

if not JWT_SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY is missing from .env")

security = HTTPBearer()
IST = ZoneInfo("Asia/Kolkata")

WORK_START = time(9, 0)
WORK_END = time(17, 0)

AUTH_RATE_LIMIT_MAX = int(os.getenv("AUTH_RATE_LIMIT_MAX", "20"))
AUTH_RATE_LIMIT_WINDOW_SECONDS = int(
    os.getenv("AUTH_RATE_LIMIT_WINDOW_SECONDS", "60")
)
_rate_lock = threading.Lock()
_rate_buckets: dict[tuple[str, str], deque[float]] = {}


def _check_auth_rate_limit(request: Request, bucket: str) -> None:
    if AUTH_RATE_LIMIT_MAX <= 0:
        return
    client_ip = (
        request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    key = (bucket, client_ip)
    now = time_mod.monotonic()
    cutoff = now - AUTH_RATE_LIMIT_WINDOW_SECONDS
    with _rate_lock:
        dq = _rate_buckets.setdefault(key, deque())
        while dq and dq[0] <= cutoff:
            dq.popleft()
        if len(dq) >= AUTH_RATE_LIMIT_MAX:
            retry_after = max(1, int(AUTH_RATE_LIMIT_WINDOW_SECONDS - (now - dq[0])))
            raise HTTPException(
                status_code=429,
                detail="Too many authentication attempts. Please try again shortly.",
                headers={"Retry-After": str(retry_after)},
            )
        dq.append(now)


# ----------------------------------------
# TIME HELPERS
# ----------------------------------------

def current_ist():
    return datetime.now(IST)


def current_utc_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_utc_naive(value):
    return (
        value.astimezone(timezone.utc)
        .replace(tzinfo=None)
    )


def utc_naive_to_ist(value):
    return value.replace(
        tzinfo=timezone.utc
    ).astimezone(IST)


def is_attendance_working_day(db, day):
    """A working day is Monday-Friday and not a company holiday."""
    if day.weekday() >= 5:
        return False
    return not (
        db.query(CompanyHoliday)
        .filter(CompanyHoliday.holiday_date == day)
        .first()
        is not None
    )


def attendance_window_ist(attendance_date):
    return (
        datetime.combine(attendance_date, WORK_START, tzinfo=IST),
        datetime.combine(attendance_date, WORK_END, tzinfo=IST),
    )


def session_closing_time_ist(db, attendance, session):
    """Return the same-day 5 PM cutoff, or the login instant for an invalid session."""
    login_ist = utc_naive_to_ist(session.login_time_utc)
    work_start, work_end = attendance_window_ist(attendance.attendance_date)

    valid_day = is_attendance_working_day(db, attendance.attendance_date)
    valid_login = (
        valid_day
        and login_ist.date() == attendance.attendance_date
        and work_start <= login_ist < work_end
    )

    # Invalid legacy sessions (pre-9, at/after-5, weekends, holidays,
    # or sessions attached to the wrong date) have zero valid duration.
    return work_end if valid_login else login_ist


def close_session_automatically(db, session, attendance):
    closing_ist = session_closing_time_ist(db, attendance, session)
    closing_utc = to_utc_naive(closing_ist)

    session.logout_time_utc = closing_utc
    session.logout_type = "AUTOMATIC"

    login_ist = utc_naive_to_ist(session.login_time_utc)
    work_start, work_end = attendance_window_ist(attendance.attendance_date)
    valid_session = (
        is_attendance_working_day(db, attendance.attendance_date)
        and login_ist.date() == attendance.attendance_date
        and work_start <= login_ist < work_end
        and closing_ist > login_ist
    )

    if valid_session:
        closing_local_naive = closing_ist.replace(tzinfo=None)
        if (
            attendance.latest_check_out is None
            or attendance.latest_check_out < closing_local_naive
        ):
            attendance.latest_check_out = closing_local_naive


def close_expired_employee_sessions(db, employee_id, now_utc):
    sessions = (
        db.query(AttendanceSession)
        .filter(
            AttendanceSession.employee_id == employee_id,
            AttendanceSession.logout_time_utc.is_(None),
        )
        .with_for_update()
        .all()
    )

    for session in sessions:
        attendance = (
            db.query(Attendance)
            .filter(Attendance.attendance_id == session.attendance_id)
            .first()
        )
        if not attendance:
            session.logout_time_utc = session.login_time_utc
            session.logout_type = "AUTOMATIC"
            continue

        closing_utc = to_utc_naive(
            session_closing_time_ist(db, attendance, session)
        )
        if now_utc >= closing_utc:
            close_session_automatically(db, session, attendance)


# ----------------------------------------
# ACCESS TOKEN
# ----------------------------------------

def create_access_token(employee_id: int, session_id: int | None = None):
    """Issue a tracked token during working hours or an attendance-free token otherwise."""
    expire = datetime.now(timezone.utc) + timedelta(minutes=JWT_EXPIRE_MINUTES)
    payload = {
        "sub": str(employee_id),
        "jti": str(uuid4()),
        "exp": expire,
        "attendance_tracked": session_id is not None,
    }
    if session_id is not None:
        payload["sid"] = int(session_id)
    return jwt.encode(payload, JWT_SECRET_KEY, algorithm=JWT_ALGORITHM)


def _revoke_token_jti(db, payload: dict, employee_id: int | None = None) -> None:
    jti = payload.get("jti")
    if not jti:
        return
    exp_ts = payload.get("exp")
    if isinstance(exp_ts, (int, float)):
        expires_at = datetime.fromtimestamp(exp_ts, tz=timezone.utc).replace(
            tzinfo=None
        )
    else:
        expires_at = current_utc_naive() + timedelta(minutes=JWT_EXPIRE_MINUTES)
    exists = db.query(RevokedToken.id).filter(RevokedToken.jti == str(jti)).first()
    if not exists:
        db.add(
            RevokedToken(
                jti=str(jti),
                employee_id=employee_id,
                expires_at=expires_at,
            )
        )
        db.commit()


def is_admin_role(role):
    return bool(role and str(role.role_name or "").strip().lower() == "admin")


def is_admin_employee(db, employee):
    role = db.query(Role).filter(Role.role_id == employee.role_id).first()
    return is_admin_role(role)


# ----------------------------------------
# CURRENT EMPLOYEE
# ----------------------------------------

def get_current_employee(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db=Depends(get_db),
):
    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
        )
        employee_id = int(payload["sub"])
        jti = payload.get("jti")
        raw_session_id = payload.get("sid")
        session_id = int(raw_session_id) if raw_session_id is not None else None
    except (jwt.InvalidTokenError, ValueError, KeyError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token",
        )

    if jti:
        revoked = (
            db.query(RevokedToken.id)
            .filter(RevokedToken.jti == str(jti))
            .first()
        )
        if revoked:
            raise HTTPException(
                status_code=401,
                detail="Authentication token has been revoked. Please sign in again.",
            )

    employee = (
        db.query(Employee)
        .filter(Employee.employee_id == employee_id)
        .first()
    )
    if not employee:
        raise HTTPException(status_code=401, detail="Employee account not found")

    if str(employee.employment_status or "").strip().lower() != "active":
        raise HTTPException(
            status_code=403,
            detail="Your account is inactive. Please contact the administrator.",
        )

    # Attendance-free tokens are used for allowed logins before 9 AM,
    # after 5 PM, on weekends, and on company holidays.
    if session_id is None or is_admin_employee(db, employee):
        return employee

    session = (
        db.query(AttendanceSession)
        .filter(
            AttendanceSession.session_id == session_id,
            AttendanceSession.employee_id == employee_id,
            AttendanceSession.logout_time_utc.is_(None),
        )
        .first()
    )
    if not session:
        # A tracked JWT remains valid after manual or automatic logout
        # unless explicitly revoked via /auth/logout.
        return employee

    attendance = (
        db.query(Attendance)
        .filter(Attendance.attendance_id == session.attendance_id)
        .first()
    )
    if not attendance:
        raise HTTPException(
            status_code=401,
            detail="Attendance record for this session was not found.",
        )

    now_utc = current_utc_naive()
    closing_utc = to_utc_naive(
        session_closing_time_ist(db, attendance, session)
    )
    if now_utc >= closing_utc:
        locked_session = (
            db.query(AttendanceSession)
            .filter(
                AttendanceSession.session_id == session_id,
                AttendanceSession.logout_time_utc.is_(None),
            )
            .with_for_update()
            .first()
        )
        if locked_session:
            close_session_automatically(db, locked_session, attendance)
            db.commit()
        return employee

    return employee


# ----------------------------------------
# ADMIN AUTHORIZATION
# ----------------------------------------

def require_admin(
    current_employee: Employee = Depends(get_current_employee),
    db=Depends(get_db),
):
    role = (
        db.query(Role)
        .filter(Role.role_id == current_employee.role_id)
        .first()
    )

    if not is_admin_role(role):
        raise HTTPException(
            status_code=403,
            detail="Administrator access required",
        )

    return current_employee


# ----------------------------------------
# REGISTRATION
# PUBLIC REGISTRATION ALWAYS CREATES EMPLOYEE
# ADMIN MUST BE CREATED THROUGH CONTROLLED SETUP
# ----------------------------------------

@router.post("/register", status_code=201)
def register_employee(employee: EmployeeRegister, request: Request):
    _check_auth_rate_limit(request, "register")
    db = SessionLocal()

    try:
        email = str(employee.email).strip().lower()

        existing = (
            db.query(Employee)
            .filter(Employee.email == email)
            .first()
        )

        if existing:
            raise HTTPException(
                status_code=409,
                detail="Email is already registered",
            )

        employee_role = (
            db.query(Role)
            .filter(Role.role_name == "Employee")
            .first()
        )

        if not employee_role:
            raise HTTPException(
                status_code=500,
                detail="Default Employee role is missing",
            )

        # Reserve the next employee code under a database row lock.
        # The sequence increment and employee insert share one transaction.
        sequence = (
            db.query(EmployeeCodeSequence)
            .filter(EmployeeCodeSequence.id == 1)
            .with_for_update()
            .first()
        )

        if not sequence:
            raise HTTPException(
                status_code=500,
                detail="Employee code sequence is not configured",
            )

        code_number = sequence.next_value
        sequence.next_value = code_number + 1
        employee_code = f"EMPID{code_number:03d}"

        new_employee = Employee(
            employee_code=employee_code,
            full_name=employee.full_name.strip(),
            email=email,
            password_hash=password_hash.hash(employee.password),
            phone=employee.phone,
            role_id=employee_role.role_id,
            employment_status="Active",
        )

        db.add(new_employee)
        db.commit()
        db.refresh(new_employee)

        return {
            "status": "success",
            "message": "Registration successful",
            "employee": {
                "employee_id": new_employee.employee_id,
                "employee_code": new_employee.employee_code,
                "full_name": new_employee.full_name,
                "email": new_employee.email,
                "phone": new_employee.phone,
                "employment_status": new_employee.employment_status,
            },
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Email is already registered",
        )

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Registration failed",
        )

    finally:
        db.close()


# ----------------------------------------
# LOGIN
# MULTIPLE SESSIONS PER DAY ARE ALLOWED
# ONLY ONE ACTIVE SESSION AT A TIME
# ----------------------------------------

@router.post("/login")
def login_employee(employee: EmployeeLogin, request: Request):
    _check_auth_rate_limit(request, "login")
    db = SessionLocal()
    try:
        existing = (
            db.query(Employee)
            .filter(Employee.email == str(employee.email).strip().lower())
            .with_for_update()
            .first()
        )
        if not existing:
            if employee.portal == "admin":
                pending_req = (
                    db.query(AdminRegistrationRequest)
                    .filter(
                        AdminRegistrationRequest.email
                        == str(employee.email).strip().lower()
                    )
                    .first()
                )
                if pending_req and password_hash.verify(
                    employee.password, pending_req.password_hash
                ):
                    if pending_req.status == "Pending":
                        raise HTTPException(
                            status_code=403,
                            detail="Your administrator registration request is pending approval by an existing administrator.",
                        )
                    if pending_req.status == "Rejected":
                        raise HTTPException(
                            status_code=403,
                            detail="Your administrator registration request was rejected.",
                        )
            raise HTTPException(status_code=401, detail="Invalid email or password")

        if not password_hash.verify(employee.password, existing.password_hash):
            db.execute(
                text("INSERT INTO login_logs (employee_id, status) VALUES (:employee_id, 'FAILED')"),
                {"employee_id": existing.employee_id},
            )
            db.commit()
            raise HTTPException(status_code=401, detail="Invalid email or password")

        if str(existing.employment_status or "").strip().lower() != "active":
            db.execute(
                text("INSERT INTO login_logs (employee_id, status) VALUES (:employee_id, 'FAILED')"),
                {"employee_id": existing.employee_id},
            )
            db.commit()
            raise HTTPException(
                status_code=403,
                detail="Your account is inactive. Please contact the administrator.",
            )

        role = db.query(Role).filter(Role.role_id == existing.role_id).first()
        is_admin = is_admin_role(role)
        role_name = str(role.role_name or "").strip().lower() if role else ""

        if employee.portal == "employee" and role_name != "employee":
            raise HTTPException(
                status_code=403,
                detail="Administrator accounts must use the Admin Login.",
            )
        if employee.portal == "admin" and not is_admin:
            raise HTTPException(
                status_code=403,
                detail="This account does not have administrator access.",
            )

        attendance_session = None
        if is_admin:
            attendance_message = "Administrator login; attendance tracking is not applicable."
        else:
            now_ist = current_ist()
            now_utc = current_utc_naive()
            attendance_date = now_ist.date()

            if existing.joining_date is None:
                existing.joining_date = attendance_date

            # Close any expired or invalid legacy session before processing this login.
            close_expired_employee_sessions(db, existing.employee_id, now_utc)

            is_tracking_day_and_window = (
                is_attendance_working_day(db, attendance_date)
                and now_ist.time().replace(tzinfo=None) < WORK_END
            )

            if is_tracking_day_and_window:
                active_session = (
                    db.query(AttendanceSession)
                    .filter(
                        AttendanceSession.employee_id == existing.employee_id,
                        AttendanceSession.logout_time_utc.is_(None),
                    )
                    .with_for_update()
                    .first()
                )
                if active_session:
                    db.commit()
                    raise HTTPException(
                        status_code=409,
                        detail="You already have an active attendance session. Please log out first.",
                    )

                attendance = (
                    db.query(Attendance)
                    .filter(
                        Attendance.employee_id == existing.employee_id,
                        Attendance.attendance_date == attendance_date,
                    )
                    .with_for_update()
                    .first()
                )
                # A pre-9 AM login is accepted, but its attendance session is
                # scheduled to begin at exactly 9:00 AM. No pre-9 time is counted.
                attendance_start_ist = now_ist
                if now_ist.time().replace(tzinfo=None) < WORK_START:
                    attendance_start_ist = datetime.combine(
                        attendance_date, WORK_START, tzinfo=IST
                    )
                local_login_time = attendance_start_ist.replace(tzinfo=None)
                attendance_start_utc = to_utc_naive(attendance_start_ist)

                if not attendance:
                    attendance = Attendance(
                        employee_id=existing.employee_id,
                        attendance_date=attendance_date,
                        first_check_in=local_login_time,
                    )
                    db.add(attendance)
                    db.flush()
                elif attendance.first_check_in is None or local_login_time < attendance.first_check_in:
                    attendance.first_check_in = local_login_time

                attendance_session = AttendanceSession(
                    attendance_id=attendance.attendance_id,
                    employee_id=existing.employee_id,
                    login_time_utc=attendance_start_utc,
                )
                db.add(attendance_session)
                db.flush()

            if attendance_session is not None and now_ist.time().replace(tzinfo=None) < WORK_START:
                attendance_message = "Attendance tracking will begin at 9:00 AM."
            elif attendance_session is not None:
                attendance_message = "Attendance tracking started."
            elif attendance_date.weekday() >= 5:
                attendance_message = "Weekend login allowed. Attendance will be marked as WEEKEND; no attendance session is recorded."
            elif db.query(CompanyHoliday).filter(CompanyHoliday.holiday_date == attendance_date).first():
                attendance_message = "Company holiday login allowed. No attendance session is recorded."
            else:
                attendance_message = "Login allowed outside working hours. Attendance is not recorded before 9:00 AM or after 5:00 PM."

        # Login audit remains separate from attendance tracking.
        db.execute(
            text("INSERT INTO login_logs (employee_id, status) VALUES (:employee_id, 'SUCCESS')"),
            {"employee_id": existing.employee_id},
        )

        employee_details = {
            "employee_id": existing.employee_id,
            "employee_code": existing.employee_code,
            "full_name": existing.full_name,
            "email": existing.email,
            "phone": existing.phone,
            "role": role.role_name if role else None,
            "joining_date": existing.joining_date.isoformat() if existing.joining_date else None,
            "employment_status": existing.employment_status,
            "attendance_tracked": attendance_session is not None,
            "attendance_message": attendance_message,
        }

        session_id = attendance_session.session_id if attendance_session else None
        employee_id = existing.employee_id
        db.commit()

        token = create_access_token(employee_id, session_id)
        return {
            "status": "success",
            "message": "Login successful",
            "access_token": token,
            "token_type": "bearer",
            "expires_in_minutes": JWT_EXPIRE_MINUTES,
            "employee": employee_details,
        }

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="An attendance record already exists for today.",
        )
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Login failed")
    finally:
        db.close()


# ----------------------------------------
# REFRESH TOKEN
# ----------------------------------------

@router.post("/refresh")
def refresh_access_token(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
            options={"verify_exp": False},
        )
        employee_id = int(payload["sub"])
        raw_session_id = payload.get("sid")
        session_id = int(raw_session_id) if raw_session_id is not None else None
    except (jwt.InvalidTokenError, ValueError, KeyError, TypeError):
        raise HTTPException(status_code=401, detail="Invalid authentication token")

    db = SessionLocal()
    try:
        employee = db.query(Employee).filter(Employee.employee_id == employee_id).first()
        if not employee:
            raise HTTPException(status_code=401, detail="Employee account not found")
        if str(employee.employment_status or "").strip().lower() != "active":
            raise HTTPException(
                status_code=403,
                detail="Your account is inactive. Token refresh is not permitted.",
            )

        if session_id is None or is_admin_employee(db, employee):
            return {
                "status": "success",
                "message": "Attendance-free access token refreshed successfully",
                "access_token": create_access_token(employee_id, None),
                "token_type": "bearer",
                "expires_in_minutes": JWT_EXPIRE_MINUTES,
            }

        session = (
            db.query(AttendanceSession)
            .filter(
                AttendanceSession.session_id == session_id,
                AttendanceSession.employee_id == employee_id,
                AttendanceSession.logout_time_utc.is_(None),
            )
            .with_for_update()
            .first()
        )
        if not session:
            return {
                "status": "success",
                "message": "Attendance session has ended. A new attendance-free access token was issued.",
                "access_token": create_access_token(employee_id, None),
                "token_type": "bearer",
                "expires_in_minutes": JWT_EXPIRE_MINUTES,
            }

        attendance = db.query(Attendance).filter(
            Attendance.attendance_id == session.attendance_id
        ).first()
        if not attendance:
            raise HTTPException(
                status_code=401,
                detail="Attendance record for this session was not found.",
            )

        if current_utc_naive() >= to_utc_naive(session_closing_time_ist(db, attendance, session)):
            close_session_automatically(db, session, attendance)
            db.commit()
            return {
                "status": "success",
                "message": "Attendance session has automatically ended.",
                "access_token": create_access_token(employee_id, None),
                "token_type": "bearer",
                "expires_in_minutes": JWT_EXPIRE_MINUTES,
            }

        return {
            "status": "success",
            "message": "Access token refreshed successfully",
            "access_token": create_access_token(employee_id, session_id),
            "token_type": "bearer",
            "expires_in_minutes": JWT_EXPIRE_MINUTES,
        }
    finally:
        db.close()


# ----------------------------------------
# CHANGE OWN PASSWORD
# ----------------------------------------

@router.post("/password/change")
def change_password(
    payload: PasswordChange,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == current_employee.employee_id)
            .with_for_update()
            .first()
        )
        if not employee:
            raise HTTPException(status_code=404, detail="Employee account not found")

        if not password_hash.verify(payload.current_password, employee.password_hash):
            raise HTTPException(status_code=400, detail="Current password is incorrect")

        employee.password_hash = password_hash.hash(payload.new_password)
        db.commit()
        return {
            "status": "success",
            "message": "Password updated successfully",
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# ----------------------------------------
# LOGOUT
# ----------------------------------------

@router.post("/logout")
def logout_employee(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    current_employee: Employee = Depends(get_current_employee),
):
    try:
        payload = jwt.decode(
            credentials.credentials,
            JWT_SECRET_KEY,
            algorithms=[JWT_ALGORITHM],
        )
        raw_session_id = payload.get("sid")
        session_id = int(raw_session_id) if raw_session_id is not None else None
    except (jwt.InvalidTokenError, ValueError, KeyError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token",
        )

    db = SessionLocal()
    try:
        _revoke_token_jti(db, payload, current_employee.employee_id)

        # No attendance session exists for an allowed off-hours/weekend/holiday login.
        if session_id is None:
            return {
                "status": "success",
                "message": "Logout successful. No attendance session was recorded for this login.",
                "employee_id": current_employee.employee_id,
                "logout_type": "UNTRACKED",
            }

        if is_admin_employee(db, current_employee):
            return {
                "status": "success",
                "message": "Logout successful. Attendance tracking is not applicable for administrator accounts.",
                "employee_id": current_employee.employee_id,
                "logout_type": "UNTRACKED",
            }

        active_session = (
            db.query(AttendanceSession)
            .filter(
                AttendanceSession.session_id == session_id,
                AttendanceSession.employee_id == current_employee.employee_id,
                AttendanceSession.logout_time_utc.is_(None),
            )
            .with_for_update()
            .first()
        )
        if not active_session:
            return {
                "status": "success",
                "message": "Logout successful. The attendance session had already ended.",
                "employee_id": current_employee.employee_id,
                "logout_type": "AUTOMATIC",
            }

        attendance = (
            db.query(Attendance)
            .filter(
                Attendance.attendance_id == active_session.attendance_id,
                Attendance.employee_id == current_employee.employee_id,
            )
            .with_for_update()
            .first()
        )
        if not attendance:
            raise HTTPException(status_code=404, detail="Attendance record not found.")

        now_utc = current_utc_naive()
        now_ist = current_ist()

        # If the employee logs out before a scheduled 9 AM start, remove the
        # pending session and its otherwise-empty daily attendance row.
        if active_session.login_time_utc > now_utc:
            scheduled_check_in = utc_naive_to_ist(
                active_session.login_time_utc
            ).replace(tzinfo=None)
            db.delete(active_session)
            db.flush()
            other_sessions = db.query(AttendanceSession).filter(
                AttendanceSession.attendance_id == attendance.attendance_id
            ).first()
            if (
                not other_sessions
                and attendance.first_check_in == scheduled_check_in
                and attendance.latest_check_out is None
            ):
                db.delete(attendance)
            db.commit()
            return {
                "status": "success",
                "message": "Logout successful. You logged out before 9:00 AM, so no attendance was recorded.",
                "employee_id": current_employee.employee_id,
                "logout_type": "UNTRACKED",
            }

        cutoff_ist = session_closing_time_ist(db, attendance, active_session)
        if now_ist >= cutoff_ist:
            close_session_automatically(db, active_session, attendance)
            logout_type = "AUTOMATIC"
            message = "Attendance session was automatically closed at 5:00 PM."
        else:
            active_session.logout_time_utc = now_utc
            active_session.logout_type = "MANUAL"
            local_logout = now_ist.replace(tzinfo=None)
            if attendance.latest_check_out is None or local_logout > attendance.latest_check_out:
                attendance.latest_check_out = local_logout
            logout_type = "MANUAL"
            message = "Logout successful. Your attendance session is closed."

        db.commit()
        return {
            "status": "success",
            "message": message,
            "employee_id": current_employee.employee_id,
            "logout_type": logout_type,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Logout failed")
    finally:
        db.close()


# ----------------------------------------
# SECURE ADMIN REGISTRATION & APPROVAL
# ----------------------------------------


def _serialize_admin_request(db, req: AdminRegistrationRequest):
    reviewer_name = None
    if req.reviewed_by_employee_id:
        reviewer = (
            db.query(Employee)
            .filter(Employee.employee_id == req.reviewed_by_employee_id)
            .first()
        )
        reviewer_name = reviewer.full_name if reviewer else None

    return {
        "request_id": req.request_id,
        "full_name": req.full_name,
        "phone": req.phone,
        "email": req.email,
        "status": req.status,
        "created_at": req.created_at,
        "reviewed_at": req.reviewed_at,
        "reviewed_by_name": reviewer_name,
    }


@router.post("/admin/register-request", status_code=201)
def create_admin_registration_request(payload: AdminRegisterRequestCreate, request: Request):
    _check_auth_rate_limit(request, "admin_register")
    db = SessionLocal()
    try:
        email = str(payload.email).strip().lower()

        if db.query(Employee).filter(Employee.email == email).first():
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists.",
            )

        existing_request = (
            db.query(AdminRegistrationRequest)
            .filter(AdminRegistrationRequest.email == email)
            .first()
        )
        if existing_request:
            if existing_request.status == "Pending":
                raise HTTPException(
                    status_code=409,
                    detail="An administrator registration request for this email is already pending approval.",
                )
            raise HTTPException(
                status_code=409,
                detail="An administrator registration request with this email already exists.",
            )

        req = AdminRegistrationRequest(
            full_name=payload.full_name.strip(),
            phone=payload.phone.strip(),
            email=email,
            password_hash=password_hash.hash(payload.password),
            status="Pending",
        )
        db.add(req)
        db.commit()
        db.refresh(req)

        return {
            "status": "success",
            "message": "Your administrator registration request has been submitted and is pending approval by an existing administrator.",
            "request": _serialize_admin_request(db, req),
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="An administrator registration request with this email already exists.",
        )
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to submit administrator registration request.",
        )
    finally:
        db.close()


@router.get("/admin/registration-requests")
def list_admin_registration_requests(
    status: str | None = None,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        query = db.query(AdminRegistrationRequest)
        if status and status in ("Pending", "Approved", "Rejected"):
            query = query.filter(AdminRegistrationRequest.status == status)
        rows = query.order_by(
            AdminRegistrationRequest.created_at.desc(),
            AdminRegistrationRequest.request_id.desc(),
        ).all()
        return {
            "total": len(rows),
            "requests": [_serialize_admin_request(db, r) for r in rows],
        }
    finally:
        db.close()


@router.post("/admin/registration-requests/{request_id}/approve")
def approve_admin_registration_request(
    request_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        req = (
            db.query(AdminRegistrationRequest)
            .filter(AdminRegistrationRequest.request_id == request_id)
            .with_for_update()
            .first()
        )
        if not req:
            raise HTTPException(
                status_code=404,
                detail="Admin registration request not found.",
            )
        if req.status != "Pending":
            raise HTTPException(
                status_code=409,
                detail=f"This request has already been {req.status.lower()}.",
            )

        if db.query(Employee).filter(Employee.email == req.email).first():
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists.",
            )

        admin_role = (
            db.query(Role)
            .filter(Role.role_name == "Admin")
            .first()
        )
        if not admin_role:
            raise HTTPException(
                status_code=500,
                detail="Admin role is not configured.",
            )

        sequence = (
            db.query(EmployeeCodeSequence)
            .filter(EmployeeCodeSequence.id == 1)
            .with_for_update()
            .first()
        )
        if not sequence:
            raise HTTPException(
                status_code=500,
                detail="Employee code sequence is not configured.",
            )

        code_number = sequence.next_value
        sequence.next_value = code_number + 1
        employee_code = f"EMPID{code_number:03d}"

        new_admin = Employee(
            employee_code=employee_code,
            full_name=req.full_name,
            email=req.email,
            password_hash=req.password_hash,
            phone=req.phone,
            role_id=admin_role.role_id,
            employment_status="Active",
        )
        db.add(new_admin)
        db.flush()

        req.status = "Approved"
        req.reviewed_by_employee_id = admin.employee_id
        req.reviewed_at = current_ist().replace(tzinfo=None)

        db.commit()
        db.refresh(req)
        db.refresh(new_admin)

        return {
            "status": "success",
            "message": f"Administrator account approved and created ({new_admin.employee_code}).",
            "request": _serialize_admin_request(db, req),
            "employee": {
                "employee_id": new_admin.employee_id,
                "employee_code": new_admin.employee_code,
                "full_name": new_admin.full_name,
                "email": new_admin.email,
                "phone": new_admin.phone,
                "role": admin_role.role_name,
                "employment_status": new_admin.employment_status,
            },
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="An account with this email already exists.",
        )
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to approve administrator registration request.",
        )
    finally:
        db.close()


@router.post("/admin/registration-requests/{request_id}/reject")
def reject_admin_registration_request(
    request_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        req = (
            db.query(AdminRegistrationRequest)
            .filter(AdminRegistrationRequest.request_id == request_id)
            .with_for_update()
            .first()
        )
        if not req:
            raise HTTPException(
                status_code=404,
                detail="Admin registration request not found.",
            )
        if req.status != "Pending":
            raise HTTPException(
                status_code=409,
                detail=f"This request has already been {req.status.lower()}.",
            )

        req.status = "Rejected"
        req.reviewed_by_employee_id = admin.employee_id
        req.reviewed_at = current_ist().replace(tzinfo=None)

        db.commit()
        db.refresh(req)

        return {
            "status": "success",
            "message": "Administrator registration request rejected.",
            "request": _serialize_admin_request(db, req),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to reject administrator registration request.",
        )
    finally:
        db.close()

