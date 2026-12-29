"""Isolated unit and in-memory SQLite workflow tests for CoreStaff.

Runs strictly against in-memory objects and SQLite (:memory:) so the live
MySQL database and running backend server on port 8001 are never touched.
"""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import sys
from pathlib import Path
import unittest
from types import SimpleNamespace

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials
import jwt
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from database import Base  # noqa: E402
import models  # noqa: E402
import schemas  # noqa: E402
from routers import attendance as attendance_router  # noqa: E402
from routers import auth as auth_router  # noqa: E402
from routers import leave as leave_router  # noqa: E402
from routers import notification as notification_router  # noqa: E402
from routers import payroll as payroll_router  # noqa: E402
from routers import settings as settings_router  # noqa: E402
from routers import tasks as tasks_router  # noqa: E402
from routers import training as training_router  # noqa: E402


def _make_memory_session():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine)
    return Session()


class AuthJwtAndRbacTests(unittest.TestCase):
    def test_password_hash_and_verify_roundtrip(self):
        raw = "CoreStaff!Test2026"
        hashed = auth_router.password_hash.hash(raw)
        self.assertNotEqual(hashed, raw)
        self.assertTrue(auth_router.password_hash.verify(raw, hashed))
        self.assertFalse(auth_router.password_hash.verify("WrongPass!123", hashed))

    def test_is_admin_role_all_four_roles(self):
        self.assertTrue(auth_router.is_admin_role(SimpleNamespace(role_name="Admin")))
        self.assertTrue(auth_router.is_admin_role(SimpleNamespace(role_name=" admin ")))
        for role_name in ("HR Manager", "Department Manager", "Employee", "", None):
            self.assertFalse(auth_router.is_admin_role(SimpleNamespace(role_name=role_name)))
        self.assertFalse(auth_router.is_admin_role(None))

    def test_require_admin_blocks_non_admin_roles_with_403(self):
        db = _make_memory_session()
        try:
            roles = [
                models.Role(role_id=1, role_name="Admin"),
                models.Role(role_id=2, role_name="HR Manager"),
                models.Role(role_id=3, role_name="Department Manager"),
                models.Role(role_id=4, role_name="Employee"),
            ]
            db.add_all(roles)
            db.commit()

            for rid in (2, 3, 4):
                emp = SimpleNamespace(employee_id=100 + rid, role_id=rid)
                with self.assertRaises(HTTPException) as ctx:
                    auth_router.require_admin(current_employee=emp, db=db)
                self.assertEqual(ctx.exception.status_code, 403)

            admin_emp = SimpleNamespace(employee_id=101, role_id=1)
            self.assertIs(auth_router.require_admin(current_employee=admin_emp, db=db), admin_emp)
        finally:
            db.close()

    def test_jwt_validation_and_revocation_in_memory(self):
        db = _make_memory_session()
        try:
            db.add(models.Role(role_id=4, role_name="Employee"))
            db.add(
                models.Employee(
                    employee_id=1,
                    employee_code="EMPID901",
                    full_name="QA User",
                    email="qa901@gmail.com",
                    password_hash="hash",
                    role_id=4,
                    employment_status="Active",
                )
            )
            db.commit()

            jti = "test-jti-revoke-1"
            token = jwt.encode(
                {
                    "sub": "1",
                    "jti": jti,
                    "exp": datetime.now(timezone.utc) + timedelta(minutes=15),
                },
                auth_router.JWT_SECRET_KEY,
                algorithm=auth_router.JWT_ALGORITHM,
            )
            creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
            emp = auth_router.get_current_employee(credentials=creds, db=db)
            self.assertEqual(emp.employee_id, 1)

            # Revoke token and verify 401
            db.add(
                models.RevokedToken(
                    id=1,
                    jti=jti,
                    employee_id=1,
                    expires_at=datetime.utcnow() + timedelta(minutes=15),
                )
            )
            db.commit()
            with self.assertRaises(HTTPException) as ctx:
                auth_router.get_current_employee(credentials=creds, db=db)
            self.assertEqual(ctx.exception.status_code, 401)

            # Tampered token -> 401
            bad_creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token + "tamper")
            with self.assertRaises(HTTPException) as ctx2:
                auth_router.get_current_employee(credentials=bad_creds, db=db)
            self.assertEqual(ctx2.exception.status_code, 401)
        finally:
            db.close()


class AttendancePolicyTests(unittest.TestCase):
    def test_is_weekday_mon_to_fri(self):
        self.assertTrue(attendance_router.is_weekday(date(2026, 12, 28)))
        self.assertTrue(attendance_router.is_weekday(date(2026, 12, 25)))
        self.assertFalse(attendance_router.is_weekday(date(2026, 12, 26)))
        self.assertFalse(attendance_router.is_weekday(date(2026, 12, 27)))

    def test_resolve_employee_period_valid_and_invalid_ranges(self):
        today = date(2026, 12, 28)

        s, e, m, y = attendance_router._resolve_employee_period(
            today, date(2026, 11, 20), date(2026, 12, 15), 12, 2026
        )
        self.assertEqual((s, e, m, y), (date(2026, 11, 20), date(2026, 12, 15), None, None))

        for bad_args in (
            (date(2026, 12, 20), date(2026, 12, 10)),
            (date(2026, 12, 1), date(2026, 12, 29)),
            (date(2026, 12, 1), None),
        ):
            with self.assertRaises(HTTPException) as ctx:
                attendance_router._resolve_employee_period(today, bad_args[0], bad_args[1], None, None)
            self.assertEqual(ctx.exception.status_code, 400)

    def test_attendance_status_classification(self):
        db = _make_memory_session()
        try:
            today = date(2026, 12, 28)
            holiday_day = date(2026, 12, 25)
            leave_day = date(2026, 12, 24)
            weekend_day = date(2026, 12, 26)
            missing_day = date(2026, 12, 23)

            self.assertEqual(
                attendance_router.attendance_status(
                    db, 1, holiday_day, None, {holiday_day: "Christmas"}, set(), today
                ),
                "HOLIDAY",
            )
            self.assertEqual(
                attendance_router.attendance_status(
                    db, 1, weekend_day, None, {}, set(), today
                ),
                "WEEKEND",
            )
            self.assertEqual(
                attendance_router.attendance_status(
                    db, 1, leave_day, None, {}, {leave_day}, today
                ),
                "APPROVED_LEAVE",
            )
            self.assertEqual(
                attendance_router.attendance_status(
                    db, 1, missing_day, None, {}, set(), today
                ),
                "NO_RECORD",
            )
        finally:
            db.close()


class LeaveCalculationAndOverlapTests(unittest.TestCase):
    def test_get_working_days_excludes_weekends_and_holidays(self):
        db = _make_memory_session()
        try:
            db.add(models.CompanyHoliday(holiday_date=date(2026, 12, 25), holiday_name="Christmas"))
            db.commit()
            # Mon Dec 21 -> Sun Dec 27 (5 weekdays minus 1 holiday = 4 working days)
            days = leave_router.get_working_days(db, date(2026, 12, 21), date(2026, 12, 27))
            self.assertEqual(len(days), 4)
            self.assertNotIn(date(2026, 12, 25), days)
            self.assertNotIn(date(2026, 12, 26), days)
        finally:
            db.close()

    def test_leave_overlap_detection(self):
        db = _make_memory_session()
        try:
            db.add(
                models.LeaveApplication(
                    application_id=1,
                    employee_id=1,
                    leave_type="Casual",
                    from_date=date(2026, 12, 10),
                    to_date=date(2026, 12, 12),
                    total_days=3,
                    reason="Personal",
                    status="PENDING",
                )
            )
            db.commit()
            overlap = leave_router.check_application_overlap(
                db, 1, date(2026, 12, 11), date(2026, 12, 14)
            )
            self.assertIsNotNone(overlap)
            no_overlap = leave_router.check_application_overlap(
                db, 1, date(2026, 12, 14), date(2026, 12, 15)
            )
            self.assertIsNone(no_overlap)
        finally:
            db.close()


class PayrollCalculationTests(unittest.TestCase):
    def test_calculate_net_salary_and_validation(self):
        self.assertEqual(
            payroll_router.calculate_net_salary(25000, 5000, 1000),
            Decimal("29000.00"),
        )
        with self.assertRaises(HTTPException) as ctx:
            payroll_router.calculate_net_salary(-100, 0, 0)
        self.assertEqual(ctx.exception.status_code, 422)

        with self.assertRaises(HTTPException) as ctx:
            payroll_router.calculate_net_salary(10000, 1000, 15000)
        self.assertEqual(ctx.exception.status_code, 422)


class TasksDailyReportsHelpdeskSuggestionsTests(unittest.TestCase):
    def test_task_status_progress_consistency(self):
        tasks_router._validate_status_progress_consistency("Completed", 100)
        tasks_router._validate_status_progress_consistency("To Do", 0)

        with self.assertRaises(HTTPException) as ctx:
            tasks_router._validate_status_progress_consistency("Completed", 80)
        self.assertEqual(ctx.exception.status_code, 422)

        with self.assertRaises(HTTPException) as ctx2:
            tasks_router._validate_status_progress_consistency("To Do", 20)
        self.assertEqual(ctx2.exception.status_code, 422)

    def test_daily_work_report_schema_and_idempotency_uniqueness(self):
        valid = schemas.DailyWorkReportCreate(
            project_id=None,
            work_completed="  Completed API QA  ",
            idempotency_key="idem-key-123",
        )
        self.assertEqual(valid.work_completed, "Completed API QA")

        with self.assertRaises(ValidationError):
            schemas.DailyWorkReportCreate(
                project_id=None,
                work_completed="   ",
                idempotency_key="idem-key-123",
            )

        db = _make_memory_session()
        try:
            r1 = models.DailyWorkReport(
                report_id=1,
                employee_id=1,
                project_id=None,
                report_date=date(2026, 12, 28),
                work_completed="Work 1",
                idempotency_key="dup-key-1",
            )
            r2 = models.DailyWorkReport(
                report_id=2,
                employee_id=1,
                project_id=None,
                report_date=date(2026, 12, 28),
                work_completed="Work 2",
                idempotency_key="dup-key-1",
            )
            db.add(r1)
            db.commit()
            db.add(r2)
            with self.assertRaises(IntegrityError):
                db.commit()
        finally:
            db.close()

    def test_helpdesk_and_suggestion_schema_validation(self):
        ticket = schemas.SupportTicketCreate(
            category="IT Support",
            subject="  VPN access  ",
            description="  Cannot connect  ",
            priority="High",
        )
        self.assertEqual(ticket.subject, "VPN access")

        with self.assertRaises(ValidationError):
            schemas.SupportTicketCreate(
                category="InvalidCategory",
                subject="Test",
                description="Test",
                priority="High",
            )

        sug = schemas.SuggestionCreate(title="  Idea  ", message="  Details  ")
        self.assertEqual(sug.title, "Idea")
        with self.assertRaises(ValidationError):
            schemas.SuggestionCreate(title="   ", message="Details")


class NotificationVisibilityTests(unittest.TestCase):
    def test_visible_notifications_query_scopes_by_employee_and_department(self):
        db = _make_memory_session()
        try:
            db.add_all([
                models.Notification(notification_id=1, title="Global", message="All", target_type="ALL"),
                models.Notification(
                    notification_id=2,
                    title="Dept 2",
                    message="Dept",
                    target_type="DEPARTMENT",
                    department_id=2,
                ),
                models.Notification(
                    notification_id=3,
                    title="Emp 10",
                    message="Direct",
                    target_type="EMPLOYEE",
                    employee_id=10,
                ),
                models.Notification(
                    notification_id=4,
                    title="Emp 99",
                    message="Other",
                    target_type="EMPLOYEE",
                    employee_id=99,
                ),
            ])
            db.commit()

            emp10 = SimpleNamespace(employee_id=10, department_id=2)
            visible_titles = {
                n.title for n in notification_router.visible_notifications_query(db, emp10).all()
            }
            self.assertEqual(visible_titles, {"Global", "Dept 2", "Emp 10"})
        finally:
            db.close()


class TrainingValidationTests(unittest.TestCase):
    def test_start_date_gating_and_effective_status(self):
        today = training_router._today_ist()
        future_prog = SimpleNamespace(start_date=today + timedelta(days=5))
        active_prog = SimpleNamespace(start_date=today - timedelta(days=1))

        self.assertFalse(training_router._is_training_started(future_prog))
        self.assertTrue(training_router._is_training_started(active_prog))

        with self.assertRaises(HTTPException) as ctx:
            training_router._ensure_training_started(future_prog)
        self.assertEqual(ctx.exception.status_code, 403)

        assignment = SimpleNamespace(
            completion_status="Assigned",
            deadline=today + timedelta(days=10),
            training=future_prog,
        )
        self.assertEqual(
            training_router._effective_status(assignment, future_prog),
            ("Upcoming", False),
        )

    def test_material_byte_validation_rejects_spoofed_pdf(self):
        training_router._validate_material_bytes(".pdf", b"%PDF-1.7\n%valid")
        with self.assertRaises(HTTPException) as ctx:
            training_router._validate_material_bytes(".pdf", b"NOT_A_PDF_HEADER")
        self.assertEqual(ctx.exception.status_code, 400)


class SettingsPhotoAccessTests(unittest.TestCase):
    def test_profile_photo_authorization_matrix_all_roles(self):
        db = _make_memory_session()
        try:
            db.add_all([
                models.Role(role_id=1, role_name="Admin"),
                models.Role(role_id=2, role_name="HR Manager"),
                models.Role(role_id=3, role_name="Department Manager"),
                models.Role(role_id=4, role_name="Employee"),
            ])
            db.add_all([
                models.Employee(
                    employee_id=10,
                    employee_code="EMPID910",
                    full_name="Target User",
                    email="target910@gmail.com",
                    password_hash="hash",
                    role_id=4,
                    employment_status="Active",
                ),
                models.Employee(
                    employee_id=11,
                    employee_code="EMPID911",
                    full_name="Other User",
                    email="other911@gmail.com",
                    password_hash="hash",
                    role_id=4,
                    employment_status="Active",
                ),
            ])
            db.commit()

            # Employee accessing own photo -> allowed past auth (404 because no photo stored)
            emp_self = SimpleNamespace(employee_id=10, role_id=4)
            with self.assertRaises(HTTPException) as ctx_self:
                settings_router.get_profile_photo(employee_id=10, current_employee=emp_self, db=db)
            self.assertEqual(ctx_self.exception.status_code, 404)

            # Employee, HR Manager, Department Manager accessing another employee's photo -> 403
            for rid in (4, 2, 3):
                actor = SimpleNamespace(employee_id=20 + rid, role_id=rid)
                with self.assertRaises(HTTPException) as ctx_denied:
                    settings_router.get_profile_photo(employee_id=10, current_employee=actor, db=db)
                self.assertEqual(ctx_denied.exception.status_code, 403)

            # Admin accessing another employee's photo -> allowed past auth (404 because no photo stored)
            admin = SimpleNamespace(employee_id=1, role_id=1)
            with self.assertRaises(HTTPException) as ctx_admin:
                settings_router.get_profile_photo(employee_id=10, current_employee=admin, db=db)
            self.assertEqual(ctx_admin.exception.status_code, 404)
        finally:
            db.close()


class DiagnosticRouteGatingTests(unittest.TestCase):
    def test_fail_closed_in_production_when_diag_vars_unset(self):
        import importlib, os
        import main as main_mod

        old_env = {k: os.environ.get(k) for k in ("APP_ENV", "ENVIRONMENT", "ENABLE_API_DOCS", "ENABLE_DB_TEST")}
        try:
            os.environ["APP_ENV"] = "production"
            os.environ.pop("ENABLE_API_DOCS", None)
            os.environ.pop("ENABLE_DB_TEST", None)
            importlib.reload(main_mod)
            self.assertIsNone(main_mod.app.docs_url)
            self.assertIsNone(main_mod.app.redoc_url)
            self.assertIsNone(main_mod.app.openapi_url)
            self.assertFalse(main_mod._enable_db_test)
            with self.assertRaises(HTTPException) as ctx:
                main_mod.db_test()
            self.assertEqual(ctx.exception.status_code, 404)
        finally:
            for k, v in old_env.items():
                if v is None:
                    os.environ.pop(k, None)
                else:
                    os.environ[k] = v
            importlib.reload(main_mod)


if __name__ == "__main__":
    unittest.main()
