
from datetime import date, datetime, time
from decimal import Decimal
from typing import Literal

from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    ConfigDict,
    field_validator,
    model_validator,
)


# =========================================================
# AUTHENTICATION
# =========================================================

class EmployeeRegister(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=20)

    @field_validator("email", mode="before")
    @classmethod
    def validate_gmail(cls, value):
        if not isinstance(value, str):
            raise ValueError("A valid Gmail address is required.")
        value = value.strip().lower()
        if not value.endswith("@gmail.com"):
            raise ValueError("Only Gmail addresses are allowed.")
        return value


class EmployeeLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    portal: Literal["employee", "admin"] = "employee"


class PasswordChange(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class AdminRegisterRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=10, max_length=20)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def clean_admin_email(cls, value):
        if not isinstance(value, str):
            raise ValueError("A valid email address is required.")
        return value.strip().lower()

    @field_validator("full_name", mode="before")
    @classmethod
    def clean_admin_name(cls, value):
        if not isinstance(value, str):
            raise ValueError("Full name is required.")
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must contain at least 2 characters.")
        if not any(ch.isalpha() for ch in cleaned):
            raise ValueError("Full name must contain letters.")
        return cleaned

    @field_validator("phone", mode="before")
    @classmethod
    def clean_admin_phone(cls, value):
        if not isinstance(value, str):
            raise ValueError("Phone number is required.")
        cleaned = value.strip()
        if len(cleaned) != 10 or not cleaned.isdigit():
            raise ValueError("Phone number must contain exactly 10 digits.")
        return cleaned

    @model_validator(mode="after")
    def validate_passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


# =========================================================
# EMPLOYEE PROFILE
# =========================================================

class EmployeeProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, min_length=10, max_length=10)
    location: str | None = Field(default=None, min_length=1, max_length=150)
    gender: Literal["Male", "Female", "Non-binary", "Other"] | None = None
    date_of_birth: date | None = None

    @field_validator("email", mode="before")
    @classmethod
    def clean_email(cls, value):
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError("A valid email address is required.")
        return value.strip().lower()

    @field_validator("date_of_birth")
    @classmethod
    def validate_date_of_birth(cls, value):
        if value is not None and value > date.today():
            raise ValueError("Date of birth cannot be in the future.")
        return value

    @field_validator("full_name", "phone", "location", "gender", mode="before")
    @classmethod
    def clean_profile_fields(cls, value, info):
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError(f"Invalid {info.field_name}.")
        value = value.strip()

        if info.field_name == "full_name" and len(value) < 2:
            raise ValueError("Full name must contain at least 2 characters.")
        if info.field_name == "phone" and (
            len(value) != 10 or not value.isdigit()
        ):
            raise ValueError("Phone number must contain exactly 10 digits.")
        if info.field_name == "location" and not value:
            raise ValueError("Location cannot be empty.")
        if info.field_name == "gender" and value not in (
            "Male", "Female", "Non-binary", "Other"
        ):
            raise ValueError("Please select a valid gender.")
        return value


class EmployeeAdminUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=20)
    department_id: int | None = None
    role_id: int | None = None
    salary: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    default_allowances: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    default_deductions: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    date_of_birth: date | None = None
    joining_date: date | None = None
    location: str | None = Field(default=None, max_length=150)
    gender: str | None = Field(default=None, max_length=20)
    designation: str | None = Field(default=None, max_length=100)
    employment_status: Literal["Active", "Inactive"] | None = None

    @field_validator("email", mode="before")
    @classmethod
    def validate_admin_email(cls, value):
        if value is None:
            return value
        if not isinstance(value, str):
            raise ValueError("A valid Gmail address is required.")
        value = value.strip().lower()
        if not value.endswith("@gmail.com"):
            raise ValueError("Only Gmail addresses are allowed.")
        return value


class EmployeeStatusUpdate(BaseModel):
    employment_status: Literal["Active", "Inactive"]


# =========================================================
# DEPARTMENTS AND ROLES
# =========================================================

class DepartmentCreate(BaseModel):
    department_name: str = Field(min_length=2, max_length=100)


class DepartmentUpdate(BaseModel):
    department_name: str = Field(min_length=2, max_length=100)


class RoleCreate(BaseModel):
    role_name: str = Field(min_length=2, max_length=50)


class RoleUpdate(BaseModel):
    role_name: str = Field(min_length=2, max_length=50)


# =========================================================
# ATTENDANCE
# =========================================================

class AttendanceTodayResponse(BaseModel):
    attendance_date: date
    status: str
    first_check_in: datetime | None
    latest_check_out: datetime | None
    completed_working_hours: float
    approved_leave: bool
    late_login: bool = False
    early_logout: bool = False


class AttendanceSummaryResponse(BaseModel):
    month: int
    year: int
    present_days: int
    approved_leave_days: int
    eligible_working_days: int
    missing_records: int
    attendance_percentage: float


class AttendanceSessionResponse(BaseModel):
    session_id: int
    login_time: datetime
    logout_time: datetime | None
    duration_hours: float | None
    logout_type: str | None = None
    status: str = "COMPLETED"
    late_login: bool = False
    early_logout: bool = False


class HolidayCreate(BaseModel):
    holiday_date: date
    holiday_name: str = Field(min_length=2, max_length=150)


# =========================================================
# SUGGESTIONS
# =========================================================

class SuggestionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    message: str = Field(min_length=1, max_length=5000)

    @field_validator("title", "message", mode="before")
    @classmethod
    def validate_suggestion_text(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field cannot be empty.")
        return value.strip()


class SuggestionAdminUpdate(BaseModel):
    status: Literal["Pending", "Reviewing", "Under Review", "Resolved", "Rejected"]
    admin_reply: str | None = Field(default=None, max_length=5000)

    @field_validator("admin_reply", mode="before")
    @classmethod
    def clean_admin_reply(cls, value):
        if isinstance(value, str):
            return value.strip() or None
        return value


class SuggestionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    suggestion_id: int
    title: str
    message: str
    status: str = "Pending"
    admin_reply: str | None = None
    replied_by: int | None = None
    replied_at: datetime | None = None
    created_at: datetime


class AdminSuggestionResponse(SuggestionResponse):
    employee_id: int
    employee_name: str


# =========================================================
# NOTIFICATIONS
# =========================================================

class NotificationCreate(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    message: str = Field(min_length=1, max_length=5000)
    target_type: Literal["ALL", "DEPARTMENT", "EMPLOYEE"] = "ALL"
    department_id: int | None = None
    employee_id: int | None = None

    @field_validator("title", "message", mode="before")
    @classmethod
    def validate_notification_text(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field cannot be empty.")
        return value.strip()

    @field_validator("target_type", mode="before")
    @classmethod
    def normalize_target(cls, value):
        return value.strip().upper() if isinstance(value, str) else value


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    notification_id: int
    title: str
    message: str
    target_type: str
    department_id: int | None
    employee_id: int | None
    created_at: datetime
    is_read: bool = False
    read_at: datetime | None = None


# =========================================================
# LEAVE MANAGEMENT
# =========================================================

class LeaveApplicationCreate(BaseModel):
    leave_type: Literal["Casual", "Sick", "Earned", "Other"]
    from_date: date
    to_date: date
    reason: str = Field(min_length=1, max_length=1000)

    @field_validator("leave_type", mode="before")
    @classmethod
    def normalize_leave_type(cls, value):
        if not isinstance(value, str):
            raise ValueError("Select a valid leave type.")
        allowed = {
            "casual": "Casual",
            "sick": "Sick",
            "earned": "Earned",
            "other": "Other",
        }
        result = allowed.get(value.strip().lower())
        if not result:
            raise ValueError("Select a valid leave type.")
        return result

    @field_validator("reason", mode="before")
    @classmethod
    def validate_leave_reason(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Leave reason is required.")
        return value.strip()

    @model_validator(mode="after")
    def validate_date_range(self):
        if self.to_date < self.from_date:
            raise ValueError("To Date cannot be earlier than From Date.")
        return self


class LeaveDecision(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]
    admin_remarks: str | None = Field(default=None, max_length=2000)

    @field_validator("decision", mode="before")
    @classmethod
    def normalize_decision(cls, value):
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("admin_remarks", mode="before")
    @classmethod
    def clean_remarks(cls, value):
        return value.strip() or None if isinstance(value, str) else value


# =========================================================
# PAYROLL
# =========================================================

class SalaryStructureUpdate(BaseModel):
    basic_salary: Decimal = Field(
        ge=0, max_digits=10, decimal_places=2
    )
    default_allowances: Decimal = Field(
        default=Decimal("0.00"), ge=0,
        max_digits=10, decimal_places=2
    )
    default_deductions: Decimal = Field(
        default=Decimal("0.00"), ge=0,
        max_digits=10, decimal_places=2
    )


class PayrollDraftUpdate(BaseModel):
    allowances: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )
    deductions: Decimal | None = Field(
        default=None, ge=0, max_digits=10, decimal_places=2
    )


class PayrollPaymentUpdate(BaseModel):
    payment_status: Literal["Pending", "Processing", "Paid"]


class PayrollGenerateRequest(BaseModel):
    month: int = Field(ge=1, le=12)
    year: int = Field(ge=2000, le=2100)


# =========================================================
# PROJECT MANAGEMENT
# =========================================================

PROJECT_CATEGORIES = ("Web Development", "UI/UX", "Mobile App", "Other")
PROJECT_PRIORITIES = ("Low", "Medium", "High")
PROJECT_STATUSES = ("Pending", "In Progress", "Completed", "On Hold")


class ProjectCreate(BaseModel):
    project_name: str = Field(min_length=1, max_length=150)
    description: str = Field(min_length=1, max_length=10000)
    category: Literal["Web Development", "UI/UX", "Mobile App", "Other"]
    start_date: date
    end_date: date
    priority: Literal["Low", "Medium", "High"] = "Medium"
    status: Literal["Pending", "In Progress", "Completed", "On Hold"] = "Pending"
    assigned_employee_ids: list[int] = Field(min_length=1)

    @field_validator("project_name", "description", mode="before")
    @classmethod
    def validate_project_text(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field is required.")
        return value.strip()

    @field_validator("assigned_employee_ids")
    @classmethod
    def validate_unique_employee_ids(cls, value):
        if len(value) != len(set(value)):
            raise ValueError("An employee can only be assigned once.")
        return value

    @model_validator(mode="after")
    def validate_project_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("Deadline cannot be earlier than the start date.")
        return self


class ProjectUpdate(BaseModel):
    project_name: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = Field(default=None, min_length=1, max_length=10000)
    category: Literal["Web Development", "UI/UX", "Mobile App", "Other"] | None = None
    start_date: date | None = None
    end_date: date | None = None
    priority: Literal["Low", "Medium", "High"] | None = None
    status: Literal["Pending", "In Progress", "Completed", "On Hold"] | None = None

    @field_validator("project_name", "description", mode="before")
    @classmethod
    def clean_project_text(cls, value):
        if value is None:
            return value
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field cannot be empty.")
        return value.strip()


class ProjectAssign(BaseModel):
    employee_ids: list[int] = Field(min_length=1)

    @field_validator("employee_ids")
    @classmethod
    def validate_unique_employee_ids(cls, value):
        if len(value) != len(set(value)):
            raise ValueError("An employee can only be assigned once.")
        return value


class ProjectProgressUpdate(BaseModel):
    progress: int = Field(ge=0, le=100)
    remarks: str | None = Field(default=None, max_length=5000)

    @field_validator("remarks", mode="before")
    @classmethod
    def clean_project_remarks(cls, value):
        if isinstance(value, str):
            return value.strip() or None
        return value


# =========================================================
# TASK MANAGEMENT & DAILY PROGRESS TRACKING
# =========================================================

TASK_PRIORITIES = ("Low", "Medium", "High")
TASK_STATUSES = ("To Do", "In Progress", "Completed")


def _validate_status_and_progress(status: str, progress: int):
    if status == "Completed" and progress != 100:
        raise ValueError("Completed tasks must have 100% progress.")
    if status == "To Do" and progress > 0:
        raise ValueError("Tasks with progress above 0% cannot remain in To Do status.")


class TaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_title: str = Field(min_length=1, max_length=200)
    project_id: int = Field(gt=0)
    description: str = Field(min_length=1, max_length=10000)
    assigned_employee_id: int = Field(gt=0)
    due_date: date
    priority: Literal["Low", "Medium", "High"] = "Medium"
    status: Literal["To Do", "In Progress", "Completed"] = "To Do"
    progress: int = Field(default=0, ge=0, le=100)

    @field_validator("task_title", "description", mode="before")
    @classmethod
    def validate_task_text(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field is required.")
        return value.strip()

    @model_validator(mode="after")
    def validate_task_rules(self):
        _validate_status_and_progress(self.status, self.progress)
        return self


class TaskAdminUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_title: str | None = Field(default=None, min_length=1, max_length=200)
    project_id: int | None = Field(default=None, gt=0)
    description: str | None = Field(default=None, min_length=1, max_length=10000)
    assigned_employee_id: int | None = Field(default=None, gt=0)
    due_date: date | None = None
    priority: Literal["Low", "Medium", "High"] | None = None
    status: Literal["To Do", "In Progress", "Completed"] | None = None
    progress: int | None = Field(default=None, ge=0, le=100)

    @field_validator("task_title", "description", mode="before")
    @classmethod
    def clean_task_text(cls, value):
        if value is None:
            return value
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field cannot be empty.")
        return value.strip()


class EmployeeTaskProgressUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["To Do", "In Progress", "Completed"]
    progress: int = Field(ge=0, le=100)

    @model_validator(mode="after")
    def validate_employee_progress(self):
        _validate_status_and_progress(self.status, self.progress)
        return self


class TaskDailyUpdateCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    work_completed: str = Field(min_length=1, max_length=10000)
    progress_percentage: int = Field(ge=0, le=100)
    challenges: str | None = Field(default=None, max_length=5000)
    next_plan: str | None = Field(default=None, max_length=5000)
    mark_completed: bool = False

    @field_validator("work_completed", mode="before")
    @classmethod
    def validate_work_completed(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Work Completed is required.")
        return value.strip()

    @field_validator("challenges", "next_plan", mode="before")
    @classmethod
    def clean_optional_update_text(cls, value):
        if isinstance(value, str):
            return value.strip() or None
        return value

    @model_validator(mode="after")
    def validate_completion_flag(self):
        if self.mark_completed and self.progress_percentage != 100:
            raise ValueError("Progress must be 100% to mark the task Completed.")
        return self


# =========================================================
# DAILY WORK REPORTS
# =========================================================

class DailyWorkReportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    project_id: int | None = Field(default=None, gt=0)
    work_completed: str = Field(min_length=1, max_length=10000)
    idempotency_key: str = Field(min_length=1, max_length=64)

    @field_validator("work_completed", mode="before")
    @classmethod
    def validate_work_completed(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Work Completed is required.")
        return value.strip()

    @field_validator("idempotency_key", mode="before")
    @classmethod
    def validate_idempotency_key(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("A submission identifier is required.")
        return value.strip()


# =========================================================
# HELPDESK SUPPORT TICKETS
# =========================================================

SUPPORT_CATEGORIES = ("IT Support", "HR", "Payroll", "Attendance", "Other")
SUPPORT_PRIORITIES = ("Low", "Medium", "High")
SUPPORT_STATUSES = ("Open", "In Progress", "Resolved", "Closed")


class SupportTicketCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: Literal["IT Support", "HR", "Payroll", "Attendance", "Other"]
    subject: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=10000)
    priority: Literal["Low", "Medium", "High"]

    @field_validator("subject", "description", mode="before")
    @classmethod
    def validate_ticket_text(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field is required.")
        return value.strip()


class SupportTicketAdminUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["Open", "In Progress", "Resolved", "Closed"] | None = None
    assigned_to_employee_id: int | None = Field(default=None, gt=0)

    @model_validator(mode="after")
    def validate_update_fields(self):
        if self.status is None and self.assigned_to_employee_id is None:
            raise ValueError("Provide a status or responsible employee.")
        return self


class SupportTicketReplyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1, max_length=10000)

    @field_validator("message", mode="before")
    @classmethod
    def validate_reply_message(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Reply message is required.")
        return value.strip()


# =========================================================
# SHIFT SCHEDULING & WORK ROSTER
# =========================================================


class ShiftCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    shift_name: str = Field(min_length=2, max_length=100)
    start_time: time
    end_time: time
    break_duration: int = Field(default=0, ge=0, le=480)

    @field_validator("shift_name", mode="before")
    @classmethod
    def clean_shift_name(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Shift name is required.")
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Shift name must be at least 2 characters.")
        return cleaned


class ShiftUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    shift_name: str | None = Field(default=None, min_length=2, max_length=100)
    start_time: time | None = None
    end_time: time | None = None
    break_duration: int | None = Field(default=None, ge=0, le=480)

    @field_validator("shift_name", mode="before")
    @classmethod
    def clean_shift_name_opt(cls, value):
        if value is None:
            return value
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Shift name cannot be empty.")
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Shift name must be at least 2 characters.")
        return cleaned

    @model_validator(mode="after")
    def require_at_least_one_field(self):
        if (
            self.shift_name is None
            and self.start_time is None
            and self.end_time is None
            and self.break_duration is None
        ):
            raise ValueError("Provide at least one shift field to update.")
        return self


class ShiftAssignmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    employee_id: int = Field(gt=0)
    shift_id: int = Field(gt=0)
    shift_date: date


class ShiftAssignmentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    shift_id: int | None = Field(default=None, gt=0)
    shift_date: date | None = None

    @model_validator(mode="after")
    def require_update_field(self):
        if self.shift_id is None and self.shift_date is None:
            raise ValueError("Provide shift_id or shift_date to update.")
        return self


class ShiftChangeRequestCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requested_shift_id: int = Field(gt=0)
    requested_date: date
    reason: str = Field(min_length=3, max_length=2000)

    @field_validator("reason", mode="before")
    @classmethod
    def clean_reason(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Reason for change is required.")
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Reason must be at least 3 characters.")
        return cleaned


class ShiftChangeRequestDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approval_status: Literal["Approved", "Rejected"]


# ----------------------------------------
# TRAINING & SKILL DEVELOPMENT SCHEMAS
# ----------------------------------------

TRAINING_STATUSES = ("Active", "Inactive", "Completed", "Draft")
ASSESSMENT_OPTIONS = ("A", "B", "C", "D")


class TrainingActivityCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    sort_order: int = Field(default=1, ge=1, le=1000)
    is_required: bool = True

    @field_validator("title", mode="before")
    @classmethod
    def clean_activity_title(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Activity title is required.")
        return value.strip()


class TrainingProgramCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=3, max_length=5000)
    learning_objectives: str | None = Field(default=None, max_length=5000)
    category: str = Field(min_length=2, max_length=100)
    department_id: int | None = Field(default=None, gt=0)
    trainer_name: str = Field(min_length=2, max_length=150)
    start_date: date
    end_date: date
    status: Literal["Active", "Inactive", "Completed", "Draft"] = "Active"
    passing_marks: int = Field(default=60, ge=0, le=100)
    activities: list[TrainingActivityCreate] = Field(default_factory=list)

    @field_validator("title", "description", "category", "trainer_name", mode="before")
    @classmethod
    def clean_required_text(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field is required.")
        return value.strip()

    @field_validator("learning_objectives", mode="before")
    @classmethod
    def clean_objectives(cls, value):
        if value is None:
            return None
        cleaned = str(value).strip()
        return cleaned or None

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("Completion deadline cannot precede the start date.")
        return self


class TrainingProgramUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, min_length=3, max_length=5000)
    learning_objectives: str | None = Field(default=None, max_length=5000)
    category: str | None = Field(default=None, min_length=2, max_length=100)
    department_id: int | None = Field(default=None, gt=0)
    clear_department: bool = False
    trainer_name: str | None = Field(default=None, min_length=2, max_length=150)
    start_date: date | None = None
    end_date: date | None = None
    status: Literal["Active", "Inactive", "Completed", "Draft"] | None = None
    passing_marks: int | None = Field(default=None, ge=0, le=100)

    @field_validator("title", "description", "category", "trainer_name", mode="before")
    @classmethod
    def clean_optional_text(cls, value):
        if value is None:
            return None
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Field cannot be blank.")
        return value.strip()


class TrainingAssignRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    training_id: int = Field(gt=0)
    employee_ids: list[int] = Field(default_factory=list)
    department_id: int | None = Field(default=None, gt=0)
    deadline: date | None = None

    @model_validator(mode="after")
    def validate_targets(self):
        if not self.employee_ids and self.department_id is None:
            raise ValueError("Select at least one employee or a department.")
        return self


class TrainingDeadlineUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deadline: date


class TrainingProgressUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    activity_id: int = Field(gt=0)
    completed: bool = True


class TrainingMaterialUpload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    material_title: str = Field(min_length=2, max_length=200)
    filename: str = Field(min_length=3, max_length=255)
    content_type: str = Field(min_length=3, max_length=100)
    content_base64: str = Field(min_length=1)

    @field_validator("material_title", "filename", "content_type", mode="before")
    @classmethod
    def clean_material_fields(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("This field is required.")
        return value.strip()


class TrainingAssessmentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=3, max_length=2000)
    option_a: str = Field(min_length=1, max_length=500)
    option_b: str = Field(min_length=1, max_length=500)
    option_c: str = Field(min_length=1, max_length=500)
    option_d: str = Field(min_length=1, max_length=500)
    correct_answer: Literal["A", "B", "C", "D"]

    @field_validator("question", "option_a", "option_b", "option_c", "option_d", mode="before")
    @classmethod
    def clean_question_fields(cls, value):
        if not isinstance(value, str) or not value.strip():
            raise ValueError("Question and all four options are required.")
        return value.strip()


class TrainingAssessmentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str | None = Field(default=None, min_length=3, max_length=2000)
    option_a: str | None = Field(default=None, min_length=1, max_length=500)
    option_b: str | None = Field(default=None, min_length=1, max_length=500)
    option_c: str | None = Field(default=None, min_length=1, max_length=500)
    option_d: str | None = Field(default=None, min_length=1, max_length=500)
    correct_answer: Literal["A", "B", "C", "D"] | None = None


class AssessmentAnswerItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    assessment_id: int = Field(gt=0)
    selected_answer: Literal["A", "B", "C", "D"]


class AssessmentSubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answers: list[AssessmentAnswerItem] = Field(min_length=1)
