
from sqlalchemy import (
    Boolean,
    Column,
    Integer,
    BigInteger,
    String,
    Text,
    CheckConstraint,
    Date,
    DateTime,
    Time,
    Numeric,
    ForeignKey,
    UniqueConstraint,
    text,
)
from sqlalchemy.sql import func

from database import Base


class Department(Base):
    __tablename__ = "departments"

    department_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    department_name = Column(String(100), nullable=False, unique=True)


class Role(Base):
    __tablename__ = "roles"

    role_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    role_name = Column(String(50), nullable=False, unique=True)


class Employee(Base):
    __tablename__ = "employees"

    employee_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    employee_code = Column(String(20), nullable=False, unique=True)
    full_name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    phone = Column(String(20), nullable=True)

    department_id = Column(
        Integer, ForeignKey("departments.department_id"), nullable=True
    )
    role_id = Column(
        Integer, ForeignKey("roles.role_id"), nullable=True
    )

    salary = Column(Numeric(10, 2), nullable=True)
    default_allowances = Column(
        Numeric(10, 2), nullable=False, server_default=text("0.00")
    )
    default_deductions = Column(
        Numeric(10, 2), nullable=False, server_default=text("0.00")
    )

    employment_status = Column(
        String(20), nullable=False, server_default=text("'Active'")
    )
    profile_photo_path = Column(String(255), nullable=True)

    date_of_birth = Column(Date, nullable=True)
    joining_date = Column(Date, nullable=True)
    location = Column(String(150), nullable=True)
    gender = Column(String(20), nullable=True)
    designation = Column(String(100), nullable=True)

    created_at = Column(DateTime, server_default=func.now())


class EmployeeCodeSequence(Base):
    __tablename__ = "employee_code_sequence"

    id = Column(Integer, primary_key=True)
    next_value = Column(Integer, nullable=False)


class Attendance(Base):
    __tablename__ = "attendance"

    attendance_id = Column(BigInteger, primary_key=True, autoincrement=True)
    employee_id = Column(
        Integer, ForeignKey("employees.employee_id"), nullable=False
    )
    attendance_date = Column(Date, nullable=False)
    first_check_in = Column(DateTime, nullable=True)
    latest_check_out = Column(DateTime, nullable=True)

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "employee_id",
            "attendance_date",
            name="uq_attendance_employee_date",
        ),
    )


class AttendanceSession(Base):
    __tablename__ = "attendance_sessions"

    session_id = Column(BigInteger, primary_key=True, autoincrement=True)
    attendance_id = Column(
        BigInteger, ForeignKey("attendance.attendance_id"), nullable=False
    )
    employee_id = Column(
        Integer, ForeignKey("employees.employee_id"), nullable=False
    )
    login_time_utc = Column(DateTime, nullable=False)
    logout_time_utc = Column(DateTime, nullable=True)
    logout_type = Column(String(20), nullable=True)
    created_at = Column(DateTime, server_default=func.now())


class LeaveRecord(Base):
    __tablename__ = "leave_records"

    leave_id = Column(BigInteger, primary_key=True, autoincrement=True)
    employee_id = Column(
        Integer, ForeignKey("employees.employee_id"), nullable=False
    )
    leave_date = Column(Date, nullable=False)
    leave_type = Column(String(50), nullable=False)
    reason = Column(String(255), nullable=True)
    status = Column(String(20), nullable=False, default="PENDING")
    approved_by = Column(
        Integer, ForeignKey("employees.employee_id"), nullable=True
    )

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "employee_id",
            "leave_date",
            name="uq_leave_employee_date",
        ),
    )


class LeaveApplication(Base):
    __tablename__ = "leave_applications"

    application_id = Column(
        BigInteger, primary_key=True, autoincrement=True
    )
    employee_id = Column(
        Integer, ForeignKey("employees.employee_id"), nullable=False
    )

    leave_type = Column(String(50), nullable=False)
    from_date = Column(Date, nullable=False)
    to_date = Column(Date, nullable=False)
    total_days = Column(Integer, nullable=False)
    reason = Column(Text, nullable=False)

    status = Column(
        String(20), nullable=False, server_default=text("'PENDING'")
    )
    admin_remarks = Column(Text, nullable=True)
    decided_by = Column(
        Integer, ForeignKey("employees.employee_id"), nullable=True
    )

    applied_at = Column(DateTime, server_default=func.now())
    decided_at = Column(DateTime, nullable=True)
    cancelled_at = Column(DateTime, nullable=True)


class Suggestion(Base):
    __tablename__ = "suggestions"

    suggestion_id = Column(
        BigInteger, primary_key=True, autoincrement=True
    )
    employee_id = Column(
        Integer, ForeignKey("employees.employee_id"), nullable=False
    )

    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)
    status = Column(
        String(20), nullable=False, server_default=text("'Pending'")
    )

    admin_reply = Column(Text, nullable=True)
    replied_by = Column(
        Integer, ForeignKey("employees.employee_id"), nullable=True
    )
    replied_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, server_default=func.now())


class Notification(Base):
    __tablename__ = "notifications"

    notification_id = Column(
        BigInteger, primary_key=True, autoincrement=True
    )
    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)

    target_type = Column(
        String(20), nullable=False, server_default=text("'ALL'")
    )
    department_id = Column(
        Integer,
        ForeignKey("departments.department_id", ondelete="SET NULL"),
        nullable=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
    )

    created_at = Column(DateTime, server_default=func.now())


class NotificationRead(Base):
    __tablename__ = "notification_reads"

    notification_id = Column(
        BigInteger,
        ForeignKey("notifications.notification_id", ondelete="CASCADE"),
        primary_key=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="CASCADE"),
        primary_key=True,
    )
    read_at = Column(DateTime, nullable=False, server_default=func.now())


class CompanyHoliday(Base):
    __tablename__ = "company_holidays"

    holiday_id = Column(Integer, primary_key=True, autoincrement=True)
    holiday_date = Column(Date, nullable=False, unique=True, index=True)
    holiday_name = Column(String(150), nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class PayrollRecord(Base):
    __tablename__ = "payroll_records"

    payroll_id = Column(BigInteger, primary_key=True, autoincrement=True)
    employee_id = Column(
        Integer,
        ForeignKey(
            "employees.employee_id",
            ondelete="RESTRICT",
            onupdate="CASCADE",
        ),
        nullable=False,
    )

    payroll_month = Column(Integer, nullable=False)
    payroll_year = Column(Integer, nullable=False)

    basic_salary = Column(Numeric(10, 2), nullable=False)
    allowances = Column(Numeric(10, 2), nullable=False)
    deductions = Column(Numeric(10, 2), nullable=False)
    net_salary = Column(Numeric(10, 2), nullable=False)

    payment_status = Column(
        String(30), nullable=False, server_default=text("'Pending'")
    )
    payment_date = Column(Date, nullable=True)

    is_finalized = Column(
        Boolean, nullable=False, server_default=text("0")
    )
    finalized_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(
        DateTime, server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        UniqueConstraint(
            "employee_id",
            "payroll_month",
            "payroll_year",
            name="uq_employee_payroll_period",
        ),
    )


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    project_name = Column(String(150), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(50), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    priority = Column(String(20), nullable=False, server_default=text("'Medium'"))
    status = Column(String(30), nullable=False, server_default=text("'Pending'"))
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class ProjectAssignment(Base):
    __tablename__ = "project_assignments"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    project_id = Column(
        Integer,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
    )
    assigned_role = Column(
        String(100),
        nullable=False,
        server_default=text("'Contributor'"),
    )
    assigned_at = Column(DateTime, nullable=False, server_default=func.now())
    progress = Column(
        Numeric(5, 2),
        nullable=False,
        server_default=text("0.00"),
    )
    remarks = Column(Text, nullable=True)

    __table_args__ = (
        UniqueConstraint(
            "project_id",
            "employee_id",
            name="uq_project_assignment_employee",
        ),
        CheckConstraint(
            "progress >= 0 AND progress <= 100",
            name="ck_project_assignment_progress_range",
        ),
    )


class DailyWorkReport(Base):
    __tablename__ = "daily_work_reports"

    report_id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    project_id = Column(
        Integer,
        ForeignKey("projects.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    report_date = Column(Date, nullable=False, index=True)
    work_completed = Column(Text, nullable=False)
    idempotency_key = Column(String(64), nullable=False)
    created_at = Column(DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        UniqueConstraint(
            "employee_id",
            "idempotency_key",
            name="uq_daily_report_employee_idempotency",
        ),
    )


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    ticket_id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    ticket_code = Column(String(20), nullable=False, unique=True, index=True)
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    category = Column(String(30), nullable=False, index=True)
    subject = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    priority = Column(String(20), nullable=False, index=True)
    status = Column(String(20), nullable=False, index=True)
    assigned_to_employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    reopen_requested = Column(
        Boolean,
        nullable=False,
        server_default=text("0"),
        index=True,
    )
    reopen_requested_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now())
    updated_at = Column(
        DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class SupportTicketReply(Base):
    __tablename__ = "support_ticket_replies"

    reply_id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    ticket_id = Column(
        BigInteger,
        ForeignKey("support_tickets.ticket_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    author_employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class Task(Base):
    __tablename__ = "tasks"

    task_id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    task_title = Column(String(200), nullable=False)
    project_id = Column(
        Integer,
        ForeignKey("projects.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    description = Column(Text, nullable=False)
    assigned_employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    assigned_date = Column(Date, nullable=False)
    due_date = Column(Date, nullable=False, index=True)
    priority = Column(
        String(20),
        nullable=False,
        server_default=text("'Medium'"),
    )
    status = Column(
        String(20),
        nullable=False,
        server_default=text("'To Do'"),
        index=True,
    )
    progress = Column(
        Integer,
        nullable=False,
        server_default=text("0"),
    )
    created_at = Column(DateTime, nullable=False, server_default=func.now())
    updated_at = Column(
        DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    __table_args__ = (
        CheckConstraint(
            "progress >= 0 AND progress <= 100",
            name="ck_task_progress_range",
        ),
    )


class TaskDailyUpdate(Base):
    __tablename__ = "task_daily_updates"

    update_id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    task_id = Column(
        BigInteger,
        ForeignKey("tasks.task_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    update_date = Column(Date, nullable=False, index=True)
    work_completed = Column(Text, nullable=False)
    progress_percentage = Column(Integer, nullable=False)
    challenges = Column(Text, nullable=True)
    next_plan = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        CheckConstraint(
            "progress_percentage >= 0 AND progress_percentage <= 100",
            name="ck_task_update_progress_range",
        ),
    )


class AdminRegistrationRequest(Base):
    __tablename__ = "admin_registration_requests"

    request_id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    full_name = Column(String(100), nullable=False)
    phone = Column(String(20), nullable=False)
    email = Column(String(150), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    status = Column(
        String(20),
        nullable=False,
        server_default=text("'Pending'"),
        index=True,
    )
    reviewed_by_employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class Shift(Base):
    __tablename__ = "shifts"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    shift_name = Column(String(100), nullable=False, unique=True)
    start_time = Column(Time, nullable=False)
    end_time = Column(Time, nullable=False)
    break_duration = Column(Integer, nullable=False, server_default=text("0"))
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class EmployeeShiftAssignment(Base):
    __tablename__ = "employee_shift_assignments"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    shift_id = Column(
        BigInteger,
        ForeignKey("shifts.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    shift_date = Column(Date, nullable=False, index=True)
    assigned_by = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at = Column(DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        UniqueConstraint(
            "employee_id",
            "shift_date",
            name="uq_shift_assignment_employee_date",
        ),
    )


class ShiftChangeRequest(Base):
    __tablename__ = "shift_change_requests"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    current_shift_id = Column(
        BigInteger,
        ForeignKey("shifts.id", ondelete="RESTRICT"),
        nullable=False,
    )
    requested_shift_id = Column(
        BigInteger,
        ForeignKey("shifts.id", ondelete="RESTRICT"),
        nullable=False,
    )
    requested_date = Column(Date, nullable=False, index=True)
    reason = Column(Text, nullable=False)
    approval_status = Column(
        String(20),
        nullable=False,
        server_default=text("'Pending'"),
        index=True,
    )
    reviewed_by = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class TrainingProgram(Base):
    __tablename__ = "training_programs"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    learning_objectives = Column(Text, nullable=True)
    category = Column(String(100), nullable=False)
    department_id = Column(
        Integer,
        ForeignKey("departments.department_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    trainer_name = Column(String(150), nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    status = Column(
        String(30),
        nullable=False,
        server_default=text("'Active'"),
        index=True,
    )
    passing_marks = Column(
        Integer,
        nullable=False,
        server_default=text("60"),
    )
    created_by = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at = Column(DateTime, nullable=False, server_default=func.now())
    updated_at = Column(
        DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    __table_args__ = (
        CheckConstraint(
            "passing_marks >= 0 AND passing_marks <= 100",
            name="ck_training_passing_marks_range",
        ),
    )


class TrainingAssignment(Base):
    __tablename__ = "training_assignments"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    training_id = Column(
        BigInteger,
        ForeignKey("training_programs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    assigned_date = Column(Date, nullable=False)
    deadline = Column(Date, nullable=False, index=True)
    progress_percentage = Column(
        Integer,
        nullable=False,
        server_default=text("0"),
    )
    completion_status = Column(
        String(20),
        nullable=False,
        server_default=text("'Not Started'"),
        index=True,
    )
    completed_at = Column(DateTime, nullable=True)
    allowed_attempts = Column(
        Integer,
        nullable=False,
        server_default=text("1"),
    )
    created_at = Column(DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        UniqueConstraint(
            "training_id",
            "employee_id",
            name="uq_training_assignment_employee",
        ),
        CheckConstraint(
            "progress_percentage >= 0 AND progress_percentage <= 100",
            name="ck_training_assignment_progress_range",
        ),
        CheckConstraint(
            "allowed_attempts >= 1",
            name="ck_training_allowed_attempts_min",
        ),
    )


class TrainingMaterial(Base):
    __tablename__ = "training_materials"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    training_id = Column(
        BigInteger,
        ForeignKey("training_programs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    material_title = Column(String(200), nullable=False)
    original_filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    content_type = Column(String(100), nullable=False)
    file_size = Column(Integer, nullable=False)
    uploaded_by = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    uploaded_at = Column(DateTime, nullable=False, server_default=func.now())


class TrainingActivity(Base):
    __tablename__ = "training_activities"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    training_id = Column(
        BigInteger,
        ForeignKey("training_programs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    sort_order = Column(Integer, nullable=False, server_default=text("1"))
    is_required = Column(Boolean, nullable=False, server_default=text("1"))
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class EmployeeActivityCompletion(Base):
    __tablename__ = "employee_activity_completions"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    assignment_id = Column(
        BigInteger,
        ForeignKey("training_assignments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    activity_id = Column(
        BigInteger,
        ForeignKey("training_activities.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    completed_at = Column(DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        UniqueConstraint(
            "assignment_id",
            "activity_id",
            name="uq_activity_completion_assignment_activity",
        ),
    )


class TrainingAssessment(Base):
    __tablename__ = "training_assessments"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    training_id = Column(
        BigInteger,
        ForeignKey("training_programs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    question = Column(Text, nullable=False)
    option_a = Column(String(500), nullable=False)
    option_b = Column(String(500), nullable=False)
    option_c = Column(String(500), nullable=False)
    option_d = Column(String(500), nullable=False)
    correct_answer = Column(String(1), nullable=False)
    created_at = Column(DateTime, nullable=False, server_default=func.now())


class AssessmentAttempt(Base):
    __tablename__ = "assessment_attempts"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    training_id = Column(
        BigInteger,
        ForeignKey("training_programs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    attempt_number = Column(
        Integer,
        nullable=False,
        server_default=text("1"),
    )
    total_questions = Column(Integer, nullable=False)
    correct_count = Column(Integer, nullable=False)
    score_percentage = Column(Integer, nullable=False)
    passing_marks = Column(Integer, nullable=False)
    passed = Column(Boolean, nullable=False, server_default=text("0"))
    submitted_at = Column(DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        UniqueConstraint(
            "training_id",
            "employee_id",
            "attempt_number",
            name="uq_assessment_attempt_number",
        ),
    )


class AssessmentResult(Base):
    __tablename__ = "assessment_results"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    attempt_id = Column(
        BigInteger,
        ForeignKey("assessment_attempts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    assessment_id = Column(
        BigInteger,
        ForeignKey("training_assessments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    selected_answer = Column(String(1), nullable=False)
    is_correct = Column(Boolean, nullable=False, server_default=text("0"))
    score = Column(Integer, nullable=False)
    submitted_at = Column(DateTime, nullable=False, server_default=func.now())


class TrainingCertificate(Base):
    __tablename__ = "training_certificates"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    training_id = Column(
        BigInteger,
        ForeignKey("training_programs.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    certificate_code = Column(String(64), nullable=False, unique=True, index=True)
    issued_at = Column(DateTime, nullable=False, server_default=func.now())

    __table_args__ = (
        UniqueConstraint(
            "training_id",
            "employee_id",
            name="uq_training_certificate_employee",
        ),
    )



class RevokedToken(Base):
    __tablename__ = "revoked_tokens"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    jti = Column(String(64), nullable=False, unique=True, index=True)
    employee_id = Column(Integer, nullable=True, index=True)
    expires_at = Column(DateTime, nullable=False, index=True)
    revoked_at = Column(DateTime, nullable=False, server_default=func.now())



class UserPreference(Base):
    __tablename__ = "user_preferences"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    notify_leave = Column(Boolean, nullable=False, server_default=text("1"))
    notify_payroll = Column(Boolean, nullable=False, server_default=text("1"))
    notify_training = Column(Boolean, nullable=False, server_default=text("1"))
    notify_tasks = Column(Boolean, nullable=False, server_default=text("1"))
    notify_announcements = Column(Boolean, nullable=False, server_default=text("1"))
    language = Column(String(20), nullable=False, server_default=text("'English'"))
    date_format = Column(String(20), nullable=False, server_default=text("'YYYY-MM-DD'"))
    time_format = Column(String(10), nullable=False, server_default=text("'12h'"))
    updated_at = Column(
        DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class CompanySettings(Base):
    __tablename__ = "company_settings"

    id = Column(Integer, primary_key=True, autoincrement=False, default=1)
    company_name = Column(String(150), nullable=True)
    company_logo_path = Column(String(255), nullable=True)
    company_email = Column(String(120), nullable=True)
    contact_number = Column(String(30), nullable=True)
    office_address = Column(Text, nullable=True)
    website = Column(String(200), nullable=True)
    notify_leave_default = Column(Boolean, nullable=False, server_default=text("1"))
    notify_payroll_default = Column(Boolean, nullable=False, server_default=text("1"))
    notify_training_default = Column(Boolean, nullable=False, server_default=text("1"))
    notify_tasks_default = Column(Boolean, nullable=False, server_default=text("1"))
    notify_announcements_default = Column(
        Boolean, nullable=False, server_default=text("1")
    )
    updated_by = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
    )
    updated_at = Column(
        DateTime,
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(BigInteger, primary_key=True, index=True, autoincrement=True)
    actor_employee_id = Column(
        Integer,
        ForeignKey("employees.employee_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    action = Column(String(80), nullable=False, index=True)
    resource_type = Column(String(60), nullable=False, index=True)
    resource_id = Column(String(60), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, server_default=func.now(), index=True)
