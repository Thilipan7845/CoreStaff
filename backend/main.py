import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, time, timezone

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, text

from database import Base, engine, SessionLocal
from models import (
    AdminRegistrationRequest,
    Attendance,
    AttendanceSession,
    DailyWorkReport,
    Employee,
    EmployeeShiftAssignment,
    Project,
    ProjectAssignment,
    Role,
    Shift,
    ShiftChangeRequest,
    SupportTicket,
    SupportTicketReply,
    Task,
    TaskDailyUpdate,
    TrainingActivity,
    TrainingAssessment,
    TrainingAssignment,
    TrainingCertificate,
    TrainingMaterial,
    TrainingProgram,
    AssessmentAttempt,
    AssessmentResult,
    EmployeeActivityCompletion,
    RevokedToken,
    UserPreference,
    CompanySettings,
    AuditLog,
)
from routers import (
    auth,
    employee,
    dashboard,
    reference,
    attendance,
    suggestion,
    notification,
    leave,
    admin,
    payroll,
    projects,
    tasks,
    daily_reports,
    helpdesk,
    shifts,
    training,
    settings,
)


async def close_expired_sessions():
    """Close every tracked session at its same-day 5 PM cutoff."""
    db = SessionLocal()
    try:
        now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
        admin_employee_ids = {
            employee_id
            for (employee_id,) in (
                db.query(Employee.employee_id)
                .join(Role, Role.role_id == Employee.role_id)
                .filter(func.lower(func.trim(Role.role_name)) == "admin")
                .all()
            )
        }
        sessions_query = db.query(AttendanceSession).filter(
            AttendanceSession.logout_time_utc.is_(None)
        )
        if admin_employee_ids:
            sessions_query = sessions_query.filter(
                ~AttendanceSession.employee_id.in_(admin_employee_ids)
            )
        sessions = sessions_query.with_for_update().all()

        for session in sessions:
            attendance_record = (
                db.query(Attendance)
                .filter(Attendance.attendance_id == session.attendance_id)
                .first()
            )
            if not attendance_record:
                session.logout_time_utc = session.login_time_utc
                session.logout_type = "AUTOMATIC"
                continue

            cutoff_ist = auth.session_closing_time_ist(
                db, attendance_record, session
            )
            cutoff_utc = auth.to_utc_naive(cutoff_ist)
            if now_utc >= cutoff_utc:
                auth.close_session_automatically(
                    db, session, attendance_record
                )

        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()


async def automatic_logout_worker():
    while True:
        await close_expired_sessions()
        await asyncio.sleep(30)


def ensure_project_schema():
    project_tables = [Project.__table__, ProjectAssignment.__table__]
    Base.metadata.create_all(bind=engine, tables=project_tables)

    with engine.begin() as connection:
        constraint_exists = connection.execute(
            text("""
                SELECT 1
                FROM information_schema.TABLE_CONSTRAINTS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'project_assignments'
                  AND CONSTRAINT_NAME = 'ck_project_assignment_progress_range'
                  AND CONSTRAINT_TYPE = 'CHECK'
            """)
        ).first()
        if constraint_exists:
            return

        invalid_progress_count = connection.execute(
            text("""
                SELECT COUNT(*)
                FROM project_assignments
                WHERE progress < 0 OR progress > 100
            """)
        ).scalar()
        if invalid_progress_count:
            raise RuntimeError(
                "Project assignment progress contains values outside 0-100; "
                "the database constraint was not applied and no rows were changed."
            )

        connection.execute(
            text("""
                ALTER TABLE project_assignments
                ADD CONSTRAINT ck_project_assignment_progress_range
                CHECK (progress >= 0 AND progress <= 100)
            """)
        )


def ensure_task_schema():
    task_tables = [Task.__table__, TaskDailyUpdate.__table__]
    Base.metadata.create_all(bind=engine, tables=task_tables)


def ensure_daily_report_schema():
    Base.metadata.create_all(bind=engine, tables=[DailyWorkReport.__table__])


def ensure_helpdesk_schema():
    ticket_tables = [SupportTicket.__table__, SupportTicketReply.__table__]
    Base.metadata.create_all(bind=engine, tables=ticket_tables)


def ensure_admin_registration_schema():
    Base.metadata.create_all(
        bind=engine,
        tables=[AdminRegistrationRequest.__table__],
    )


def ensure_training_schema():
    training_tables = [
        TrainingProgram.__table__,
        TrainingAssignment.__table__,
        TrainingMaterial.__table__,
        TrainingActivity.__table__,
        EmployeeActivityCompletion.__table__,
        TrainingAssessment.__table__,
        AssessmentAttempt.__table__,
        AssessmentResult.__table__,
        TrainingCertificate.__table__,
    ]
    Base.metadata.create_all(bind=engine, tables=training_tables)

    # Safe additive migration for assessment retake policy columns/constraints
    with engine.begin() as connection:
        allowed_col = connection.execute(
            text("""
                SELECT 1
                FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'training_assignments'
                  AND COLUMN_NAME = 'allowed_attempts'
            """)
        ).first()
        if not allowed_col:
            connection.execute(
                text("""
                    ALTER TABLE training_assignments
                    ADD COLUMN allowed_attempts INT NOT NULL DEFAULT 1
                """)
            )

        attempt_num_col = connection.execute(
            text("""
                SELECT 1
                FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'assessment_attempts'
                  AND COLUMN_NAME = 'attempt_number'
            """)
        ).first()
        if not attempt_num_col:
            connection.execute(
                text("""
                    ALTER TABLE assessment_attempts
                    ADD COLUMN attempt_number INT NOT NULL DEFAULT 1
                """)
            )
            # Backfill sequential attempt_number per (training_id, employee_id) preserving existing rows
            rows = connection.execute(
                text("""
                    SELECT id, training_id, employee_id
                    FROM assessment_attempts
                    ORDER BY training_id, employee_id, submitted_at, id
                """)
            ).fetchall()
            counters = {}
            for row in rows:
                key = (row.training_id, row.employee_id)
                counters[key] = counters.get(key, 0) + 1
                connection.execute(
                    text("UPDATE assessment_attempts SET attempt_number = :num WHERE id = :id"),
                    {"num": counters[key], "id": row.id},
                )
            # Ensure allowed_attempts is at least as high as existing attempt counts
            for (tid, eid), cnt in counters.items():
                if cnt > 1:
                    connection.execute(
                        text("""
                            UPDATE training_assignments
                            SET allowed_attempts = GREATEST(allowed_attempts, :cnt)
                            WHERE training_id = :tid AND employee_id = :eid
                        """),
                        {"cnt": cnt, "tid": tid, "eid": eid},
                    )

        uq_attempt = connection.execute(
            text("""
                SELECT 1
                FROM information_schema.TABLE_CONSTRAINTS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'assessment_attempts'
                  AND CONSTRAINT_NAME = 'uq_assessment_attempt_number'
                  AND CONSTRAINT_TYPE = 'UNIQUE'
            """)
        ).first()
        if not uq_attempt:
            connection.execute(
                text("""
                    ALTER TABLE assessment_attempts
                    ADD CONSTRAINT uq_assessment_attempt_number
                    UNIQUE (training_id, employee_id, attempt_number)
                """)
            )


def ensure_shift_schema():
    shift_tables = [
        Shift.__table__,
        EmployeeShiftAssignment.__table__,
        ShiftChangeRequest.__table__,
    ]
    Base.metadata.create_all(bind=engine, tables=shift_tables)
    db = SessionLocal()
    try:
        if db.query(Shift).count() == 0:
            db.add_all(
                [
                    Shift(
                        shift_name="Morning Shift",
                        start_time=time(6, 0),
                        end_time=time(14, 0),
                        break_duration=30,
                    ),
                    Shift(
                        shift_name="General Shift",
                        start_time=time(9, 0),
                        end_time=time(18, 0),
                        break_duration=60,
                    ),
                    Shift(
                        shift_name="Evening Shift",
                        start_time=time(14, 0),
                        end_time=time(22, 0),
                        break_duration=30,
                    ),
                    Shift(
                        shift_name="Night Shift",
                        start_time=time(22, 0),
                        end_time=time(6, 0),
                        break_duration=30,
                    ),
                ]
            )
            db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def ensure_auth_security_schema():
    Base.metadata.create_all(
        bind=engine,
        tables=[
            RevokedToken.__table__,
            UserPreference.__table__,
            CompanySettings.__table__,
            AuditLog.__table__,
        ],
    )
    with engine.begin() as connection:
        photo_col = connection.execute(
            text("""
                SELECT 1
                FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'employees'
                  AND COLUMN_NAME = 'profile_photo_path'
            """)
        ).first()
        if not photo_col:
            connection.execute(
                text("""
                    ALTER TABLE employees
                    ADD COLUMN profile_photo_path VARCHAR(255) NULL
                """)
            )


@asynccontextmanager
async def lifespan(app: FastAPI):
    ensure_project_schema()
    ensure_task_schema()
    ensure_daily_report_schema()
    ensure_helpdesk_schema()
    ensure_admin_registration_schema()
    ensure_shift_schema()
    ensure_training_schema()
    ensure_auth_security_schema()
    run_worker = os.getenv("RUN_BACKGROUND_WORKER", "true").strip().lower() in {
        "1",
        "true",
        "yes",
    }
    worker = asyncio.create_task(automatic_logout_worker()) if run_worker else None
    try:
        yield
    finally:
        if worker is not None:
            worker.cancel()
            try:
                await worker
            except asyncio.CancelledError:
                pass


import os
from starlette.middleware.base import BaseHTTPMiddleware


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault(
            "Referrer-Policy", "strict-origin-when-cross-origin"
        )
        response.headers.setdefault(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        return response


_app_env = os.getenv("APP_ENV", os.getenv("ENVIRONMENT", "development")).strip().lower()
_is_production = _app_env in {"prod", "production"}
_diag_default = "false" if _is_production else "true"

_enable_docs = os.getenv("ENABLE_API_DOCS", _diag_default).strip().lower() in {
    "1",
    "true",
    "yes",
}
_enable_db_test = os.getenv("ENABLE_DB_TEST", _diag_default).strip().lower() in {
    "1",
    "true",
    "yes",
}

app = FastAPI(
    title="CoreStaff Employee Portal API",
    description="CoreStaff Employee Management System API",
    version="3.2.0",
    lifespan=lifespan,
    docs_url="/docs" if _enable_docs else None,
    redoc_url="/redoc" if _enable_docs else None,
    openapi_url="/openapi.json" if _enable_docs else None,
)

_default_origins = (
    "http://localhost:3000,"
    "http://127.0.0.1:3000,"
    "http://localhost:5173,"
    "http://127.0.0.1:5173"
)
_raw_origins = os.getenv("CORS_ORIGINS", _default_origins)
_allowed_origins = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

app.include_router(auth.router)
app.include_router(employee.router)
app.include_router(dashboard.router)
app.include_router(reference.router)
app.include_router(attendance.router)
app.include_router(suggestion.router)
app.include_router(notification.router)
app.include_router(leave.router)
app.include_router(admin.router)
app.include_router(payroll.router)
app.include_router(projects.router)
app.include_router(tasks.router)
app.include_router(daily_reports.router)
app.include_router(helpdesk.router)
app.include_router(shifts.router)
app.include_router(training.router)
app.include_router(settings.router)


@app.get("/")
def root():
    return {"message": "CoreStaff Employee Portal Backend is running"}


@app.get("/health")
def health():
    return {"status": "ok", "service": "corestaff-api"}


@app.get("/ready")
def readiness_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "success", "database": "connected"}
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed",
        )


@app.get("/db-test")
def db_test():
    if not _enable_db_test:
        raise HTTPException(status_code=404, detail="Not found")
    return readiness_check()
