import base64
import binascii
import csv
import io
import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import (
    AssessmentAttempt,
    AssessmentResult,
    Department,
    Employee,
    EmployeeActivityCompletion,
    Notification,
    Role,
    TrainingActivity,
    TrainingAssessment,
    TrainingAssignment,
    TrainingCertificate,
    TrainingMaterial,
    TrainingProgram,
)
from routers.auth import get_current_employee, require_admin
from schemas import (
    AssessmentSubmitRequest,
    TrainingActivityCreate,
    TrainingAssessmentCreate,
    TrainingAssessmentUpdate,
    TrainingAssignRequest,
    TrainingDeadlineUpdate,
    TrainingMaterialUpload,
    TrainingProgramCreate,
    TrainingProgramUpdate,
    TrainingProgressUpdate,
)


router = APIRouter(prefix="/api/training", tags=["Training"])

IST = ZoneInfo("Asia/Kolkata")
UPLOAD_ROOT = (
    Path(__file__).resolve().parent.parent / "uploads" / "training_materials"
)
MAX_MATERIAL_SIZE = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTENSIONS = {".pdf", ".doc", ".docx", ".ppt", ".pptx", ".txt"}


def _today_ist():
    return datetime.now(IST).date()


def _utc_now_naive():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _is_admin(db, employee: Employee) -> bool:
    if not employee or not employee.role_id:
        return False
    role = db.query(Role).filter(Role.role_id == employee.role_id).first()
    return bool(role and str(role.role_name or "").strip().lower() == "admin")


def _is_training_started(program: TrainingProgram | None) -> bool:
    if not program or not program.start_date:
        return True
    return program.start_date <= _today_ist()


def _ensure_training_started(program: TrainingProgram) -> None:
    if program.start_date and program.start_date > _today_ist():
        raise HTTPException(
            status_code=403,
            detail=(
                f"This training program has not started yet. "
                f"It will be available starting on {program.start_date.isoformat()}."
            ),
        )


def _effective_status(
    assignment: TrainingAssignment, program: TrainingProgram | None = None
) -> tuple[str, bool]:
    if assignment.completion_status == "Completed":
        return "Completed", False
    prog = program or getattr(assignment, "training", None)
    if prog and prog.start_date and prog.start_date > _today_ist():
        return "Upcoming", False
    if assignment.deadline and assignment.deadline < _today_ist():
        return "Overdue", True
    return assignment.completion_status, False


def _recalculate_assignment_progress(db, assignment: TrainingAssignment) -> None:
    required_activity_ids = [
        row[0]
        for row in db.query(TrainingActivity.id)
        .filter(
            TrainingActivity.training_id == assignment.training_id,
            TrainingActivity.is_required.is_(True),
        )
        .all()
    ]
    total_required = len(required_activity_ids)
    if total_required == 0:
        assignment.progress_percentage = 0
        assignment.completion_status = "Not Started"
        assignment.completed_at = None
        return

    completed_count = (
        db.query(EmployeeActivityCompletion)
        .filter(
            EmployeeActivityCompletion.assignment_id == assignment.id,
            EmployeeActivityCompletion.activity_id.in_(required_activity_ids),
        )
        .count()
    )
    pct = round((completed_count / total_required) * 100)
    pct = max(0, min(100, pct))
    assignment.progress_percentage = pct

    if completed_count >= total_required:
        assignment.completion_status = "Completed"
        if assignment.completed_at is None:
            assignment.completed_at = _utc_now_naive()
    elif completed_count > 0:
        assignment.completion_status = "In Progress"
        assignment.completed_at = None
    else:
        assignment.completion_status = "Not Started"
        assignment.completed_at = None


def _recalculate_program_assignments(db, training_id: int) -> None:
    assignments = (
        db.query(TrainingAssignment)
        .filter(TrainingAssignment.training_id == training_id)
        .all()
    )
    for assignment in assignments:
        _recalculate_assignment_progress(db, assignment)


def _get_program_or_404(db, training_id: int) -> TrainingProgram:
    program = (
        db.query(TrainingProgram)
        .filter(TrainingProgram.id == training_id)
        .first()
    )
    if not program:
        raise HTTPException(
            status_code=404, detail="Training program not found."
        )
    return program


def _get_assignment_for_employee(
    db, training_id: int, employee_id: int, for_update: bool = False
) -> TrainingAssignment | None:
    q = db.query(TrainingAssignment).filter(
        TrainingAssignment.training_id == training_id,
        TrainingAssignment.employee_id == employee_id,
    )
    if for_update:
        q = q.with_for_update()
    return q.first()


def _attempt_policy_status(
    db, training_id: int, employee_id: int, assignment: TrainingAssignment
) -> tuple[int, int, bool]:
    attempts_used = (
        db.query(AssessmentAttempt)
        .filter(
            AssessmentAttempt.training_id == training_id,
            AssessmentAttempt.employee_id == employee_id,
        )
        .count()
    )
    allowed_attempts = max(1, int(assignment.allowed_attempts or 1))
    can_attempt = attempts_used < allowed_attempts
    return allowed_attempts, attempts_used, can_attempt


def _department_map(db) -> dict[int, str]:
    return {
        dept.department_id: dept.department_name
        for dept in db.query(Department).all()
    }


def _serialize_program(
    db, program: TrainingProgram, dept_map: dict[int, str] | None = None
) -> dict:
    if dept_map is None:
        dept_map = _department_map(db)
    assigned_count = (
        db.query(TrainingAssignment)
        .filter(TrainingAssignment.training_id == program.id)
        .count()
    )
    completed_count = (
        db.query(TrainingAssignment)
        .filter(
            TrainingAssignment.training_id == program.id,
            TrainingAssignment.completion_status == "Completed",
        )
        .count()
    )
    activity_count = (
        db.query(TrainingActivity)
        .filter(TrainingActivity.training_id == program.id)
        .count()
    )
    material_count = (
        db.query(TrainingMaterial)
        .filter(TrainingMaterial.training_id == program.id)
        .count()
    )
    question_count = (
        db.query(TrainingAssessment)
        .filter(TrainingAssessment.training_id == program.id)
        .count()
    )
    return {
        "id": program.id,
        "title": program.title,
        "description": program.description,
        "learning_objectives": program.learning_objectives,
        "category": program.category,
        "department_id": program.department_id,
        "department_name": (
            dept_map.get(program.department_id)
            if program.department_id
            else "All Departments"
        ),
        "trainer_name": program.trainer_name,
        "start_date": program.start_date,
        "end_date": program.end_date,
        "status": program.status,
        "passing_marks": program.passing_marks,
        "created_by": program.created_by,
        "created_at": program.created_at,
        "assigned_count": assigned_count,
        "completed_count": completed_count,
        "activity_count": activity_count,
        "material_count": material_count,
        "question_count": question_count,
    }


def _serialize_material(material: TrainingMaterial) -> dict:
    return {
        "id": material.id,
        "training_id": material.training_id,
        "material_title": material.material_title,
        "original_filename": material.original_filename,
        "content_type": material.content_type,
        "file_size": material.file_size,
        "uploaded_at": material.uploaded_at,
        "download_url": f"/api/training/materials/{material.id}/download",
    }


def _check_certificate_eligibility(
    db, program: TrainingProgram, assignment: TrainingAssignment
) -> tuple[bool, str, AssessmentAttempt | None]:
    required_count = (
        db.query(TrainingActivity)
        .filter(
            TrainingActivity.training_id == program.id,
            TrainingActivity.is_required.is_(True),
        )
        .count()
    )
    if required_count == 0:
        return (
            False,
            "Training program has no required learning activities configured.",
            None,
        )
    if assignment.completion_status != "Completed" or assignment.progress_percentage < 100:
        return (
            False,
            "All required learning activities must be completed before downloading a certificate.",
            None,
        )
    passed_attempt = (
        db.query(AssessmentAttempt)
        .filter(
            AssessmentAttempt.training_id == program.id,
            AssessmentAttempt.employee_id == assignment.employee_id,
            AssessmentAttempt.passed.is_(True),
        )
        .order_by(
            AssessmentAttempt.score_percentage.desc(),
            AssessmentAttempt.submitted_at.desc(),
        )
        .first()
    )
    if not passed_attempt:
        return (
            False,
            f"You must pass the training assessment (minimum {program.passing_marks}%) to unlock the certificate.",
            None,
        )
    return True, "Eligible", passed_attempt


def _validate_material_bytes(ext: str, raw: bytes) -> None:
    if len(raw) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw) > MAX_MATERIAL_SIZE:
        raise HTTPException(
            status_code=400,
            detail="File size exceeds the 10 MB limit.",
        )
    if ext == ".pdf" and not raw.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF file content.",
        )
    if ext in {".docx", ".pptx"} and not raw.startswith(b"PK\x03\x04"):
        raise HTTPException(
            status_code=400,
            detail="Invalid Office document content.",
        )
    if ext in {".doc", ".ppt"} and not raw.startswith(
        b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid legacy Office document content.",
        )
    if ext == ".txt":
        try:
            raw.decode("utf-8")
        except UnicodeDecodeError:
            raise HTTPException(
                status_code=400,
                detail="Text material must be valid UTF-8.",
            )


def _create_certificate_pdf(
    employee_name: str,
    employee_code: str,
    training_title: str,
    category: str,
    trainer_name: str,
    completion_date: str,
    score_text: str,
    certificate_code: str,
) -> bytes:
    """Generate a single-page landscape PDF certificate using pure PDF 1.4 primitives."""

    def esc(val: str) -> str:
        safe = str(val or "").encode("latin-1", "replace").decode("latin-1")
        return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    # Landscape Letter: 792 x 612
    commands = [
        # Outer border
        "0.12 0.14 0.18 RG",
        "3 w",
        "28 28 736 556 re S",
        # Inner border
        "0.45 0.48 0.54 RG",
        "1 w",
        "38 38 716 536 re S",
        # Header
        "BT",
        "/F2 13 Tf",
        "0.35 0.38 0.44 rg",
        f"72 525 Td ({esc('CORESTAFF EMPLOYEE PORTAL')}) Tj",
        "ET",
        "BT",
        "/F2 28 Tf",
        "0.08 0.09 0.12 rg",
        f"72 475 Td ({esc('CERTIFICATE OF COMPLETION')}) Tj",
        "ET",
        # Divider line
        "0.80 0.82 0.85 RG",
        "1 w",
        "72 455 m 720 455 l S",
        # Body
        "BT",
        "/F1 14 Tf",
        "0.30 0.33 0.38 rg",
        f"72 415 Td ({esc('This is to certify that')}) Tj",
        "ET",
        "BT",
        "/F2 24 Tf",
        "0.08 0.09 0.12 rg",
        f"72 375 Td ({esc(employee_name)} ({esc(employee_code)})) Tj",
        "ET",
        "BT",
        "/F1 14 Tf",
        "0.30 0.33 0.38 rg",
        f"72 335 Td ({esc('has successfully completed the training program')}) Tj",
        "ET",
        "BT",
        "/F2 20 Tf",
        "0.08 0.09 0.12 rg",
        f"72 295 Td ({esc(training_title)}) Tj",
        "ET",
        "BT",
        "/F1 12 Tf",
        "0.30 0.33 0.38 rg",
        f"72 255 Td ({esc(f'Category: {category}   |   Trainer: {trainer_name}')}) Tj",
        "ET",
        "BT",
        "/F1 12 Tf",
        "0.30 0.33 0.38 rg",
        f"72 230 Td ({esc(f'Completion Date: {completion_date}   |   {score_text}')}) Tj",
        "ET",
        # Footer divider
        "0.80 0.82 0.85 RG",
        "1 w",
        "72 135 m 720 135 l S",
        "BT",
        "/F2 11 Tf",
        "0.25 0.28 0.33 rg",
        f"72 105 Td ({esc(f'Trainer / Authorized Signatory: {trainer_name}')}) Tj",
        "ET",
        "BT",
        "/F1 10 Tf",
        "0.40 0.43 0.48 rg",
        f"72 82 Td ({esc(f'Certificate ID: {certificate_code}')}) Tj",
        "ET",
    ]
    stream_bytes = "\n".join(commands).encode("latin-1")

    objects = {
        1: b"<< /Type /Catalog /Pages 2 0 R >>",
        2: b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: (
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] "
            b"/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> "
            b"/Contents 6 0 R >>"
        ),
        4: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        5: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
        6: (
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream"
        ),
    }

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = {}
    max_id = max(objects.keys())
    for obj_id in range(1, max_id + 1):
        offsets[obj_id] = len(pdf)
        pdf.extend(f"{obj_id} 0 obj\n".encode("ascii"))
        pdf.extend(objects[obj_id])
        pdf.extend(b"\nendobj\n")

    xref_offset = len(pdf)
    pdf.extend(f"xref\n0 {max_id + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for obj_id in range(1, max_id + 1):
        pdf.extend(f"{offsets[obj_id]:010d} 00000 n \n".encode("ascii"))

    pdf.extend(
        (
            f"trailer\n<< /Size {max_id + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_offset}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(pdf)


# ----------------------------------------
# STATIC ROUTES (MUST PRECEDE /{training_id})
# ----------------------------------------


@router.get("/assignable-employees")
def list_assignable_employees(
    department_id: int | None = Query(default=None, gt=0),
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        dept_map = _department_map(db)
        query = (
            db.query(Employee, Role)
            .outerjoin(Role, Role.role_id == Employee.role_id)
            .filter(func.lower(func.trim(Employee.employment_status)) == "active")
        )
        if department_id is not None:
            query = query.filter(Employee.department_id == department_id)
        rows = query.order_by(Employee.full_name.asc()).all()
        employees = []
        for emp, role in rows:
            if role and str(role.role_name or "").strip().lower() == "admin":
                continue
            employees.append(
                {
                    "employee_id": emp.employee_id,
                    "employee_code": emp.employee_code,
                    "full_name": emp.full_name,
                    "email": emp.email,
                    "department_id": emp.department_id,
                    "department_name": dept_map.get(emp.department_id, "Unassigned"),
                    "designation": emp.designation,
                }
            )
        return {"employees": employees}
    finally:
        db.close()


@router.get("/my-training")
def get_my_training(
    status: str | None = Query(default=None),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        dept_map = _department_map(db)
        rows = (
            db.query(TrainingAssignment, TrainingProgram)
            .join(
                TrainingProgram,
                TrainingProgram.id == TrainingAssignment.training_id,
            )
            .filter(TrainingAssignment.employee_id == current_employee.employee_id)
            .order_by(TrainingAssignment.deadline.asc(), TrainingAssignment.id.desc())
            .all()
        )

        items = []
        for assignment, program in rows:
            effective_status, is_overdue = _effective_status(assignment, program)
            if status and status.strip().lower() != "all":
                if effective_status.lower() != status.strip().lower():
                    continue

            activities = (
                db.query(TrainingActivity)
                .filter(TrainingActivity.training_id == program.id)
                .order_by(TrainingActivity.sort_order.asc(), TrainingActivity.id.asc())
                .all()
            )
            completed_ids = {
                row[0]
                for row in db.query(EmployeeActivityCompletion.activity_id)
                .filter(
                    EmployeeActivityCompletion.assignment_id == assignment.id
                )
                .all()
            }
            materials = (
                db.query(TrainingMaterial)
                .filter(TrainingMaterial.training_id == program.id)
                .order_by(TrainingMaterial.uploaded_at.desc())
                .all()
            )
            question_count = (
                db.query(TrainingAssessment)
                .filter(TrainingAssessment.training_id == program.id)
                .count()
            )
            attempts = (
                db.query(AssessmentAttempt)
                .filter(
                    AssessmentAttempt.training_id == program.id,
                    AssessmentAttempt.employee_id == current_employee.employee_id,
                )
                .order_by(AssessmentAttempt.submitted_at.desc())
                .all()
            )
            eligible, eligibility_reason, _ = _check_certificate_eligibility(
                db, program, assignment
            )

            items.append(
                {
                    "assignment_id": assignment.id,
                    "training_id": program.id,
                    "title": program.title,
                    "description": program.description,
                    "learning_objectives": program.learning_objectives,
                    "category": program.category,
                    "department_id": program.department_id,
                    "department_name": (
                        dept_map.get(program.department_id)
                        if program.department_id
                        else "All Departments"
                    ),
                    "trainer_name": program.trainer_name,
                    "start_date": program.start_date,
                    "end_date": program.end_date,
                    "program_status": program.status,
                    "passing_marks": program.passing_marks,
                    "assigned_date": assignment.assigned_date,
                    "deadline": assignment.deadline,
                    "progress_percentage": assignment.progress_percentage,
                    "completion_status": assignment.completion_status,
                    "effective_status": effective_status,
                    "has_started": _is_training_started(program),
                    "overdue": is_overdue,
                    "completed_at": assignment.completed_at,
                    "activities": [
                        {
                            "id": act.id,
                            "title": act.title,
                            "description": act.description,
                            "sort_order": act.sort_order,
                            "is_required": act.is_required,
                            "completed": act.id in completed_ids,
                        }
                        for act in activities
                    ],
                    "materials": [_serialize_material(m) for m in materials],
                    "question_count": question_count,
                    "allowed_attempts": max(1, int(assignment.allowed_attempts or 1)),
                    "attempts_used": len(attempts),
                    "can_attempt": len(attempts) < max(1, int(assignment.allowed_attempts or 1)),
                    "attempts": [
                        {
                            "id": att.id,
                            "attempt_number": att.attempt_number,
                            "total_questions": att.total_questions,
                            "correct_count": att.correct_count,
                            "score_percentage": att.score_percentage,
                            "passing_marks": att.passing_marks,
                            "passed": att.passed,
                            "submitted_at": att.submitted_at,
                        }
                        for att in attempts
                    ],
                    "certificate_eligible": eligible,
                    "certificate_reason": eligibility_reason,
                }
            )

        return {"trainings": items}
    finally:
        db.close()


@router.post("/assign", status_code=201)
def assign_training(
    payload: TrainingAssignRequest,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, payload.training_id)
        deadline = payload.deadline or program.end_date
        if deadline < program.start_date:
            raise HTTPException(
                status_code=400,
                detail="Assignment deadline cannot precede the training start date.",
            )

        target_ids = set(payload.employee_ids or [])
        if payload.department_id is not None:
            dept = (
                db.query(Department)
                .filter(Department.department_id == payload.department_id)
                .first()
            )
            if not dept:
                raise HTTPException(
                    status_code=404, detail="Department not found."
                )
            dept_rows = (
                db.query(Employee, Role)
                .outerjoin(Role, Role.role_id == Employee.role_id)
                .filter(
                    Employee.department_id == payload.department_id,
                    func.lower(func.trim(Employee.employment_status)) == "active",
                )
                .all()
            )
            for emp, role in dept_rows:
                if role and str(role.role_name or "").strip().lower() == "admin":
                    continue
                target_ids.add(emp.employee_id)

        if not target_ids:
            raise HTTPException(
                status_code=400,
                detail="No eligible active employees found for assignment.",
            )

        valid_employees = (
            db.query(Employee, Role)
            .outerjoin(Role, Role.role_id == Employee.role_id)
            .filter(
                Employee.employee_id.in_(list(target_ids)),
                func.lower(func.trim(Employee.employment_status)) == "active",
            )
            .all()
        )
        assignable = {
            emp.employee_id: emp
            for emp, role in valid_employees
            if not (role and str(role.role_name or "").strip().lower() == "admin")
        }
        if len(assignable) != len(target_ids):
            raise HTTPException(
                status_code=422,
                detail="Assignments require active, non-administrator employees.",
            )

        existing_ids = {
            row[0]
            for row in db.query(TrainingAssignment.employee_id)
            .filter(
                TrainingAssignment.training_id == program.id,
                TrainingAssignment.employee_id.in_(list(target_ids)),
            )
            .all()
        }

        new_ids = sorted(target_ids - existing_ids)
        if not new_ids:
            raise HTTPException(
                status_code=409,
                detail="Selected employee(s) are already assigned to this training program.",
            )

        today = _today_ist()
        created_assignments = []
        for emp_id in new_ids:
            assignment = TrainingAssignment(
                training_id=program.id,
                employee_id=emp_id,
                assigned_date=today,
                deadline=deadline,
                progress_percentage=0,
                completion_status="Not Started",
            )
            db.add(assignment)
            created_assignments.append(assignment)

            db.add(
                Notification(
                    title=f"New Training Assigned: {program.title}"[:150],
                    message=(
                        f"You have been assigned to '{program.title}' "
                        f"(Trainer: {program.trainer_name}). "
                        f"Completion deadline: {deadline.isoformat()}."
                    ),
                    target_type="EMPLOYEE",
                    employee_id=emp_id,
                )
            )

        db.commit()
        return {
            "message": f"Assigned {len(created_assignments)} employee(s) to '{program.title}'.",
            "created_count": len(created_assignments),
            "skipped_count": len(existing_ids),
            "assigned_employee_ids": new_ids,
        }
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Duplicate training assignment prevented.",
        )
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@router.put("/assignments/{assignment_id}/deadline")
def update_assignment_deadline(
    assignment_id: int,
    payload: TrainingDeadlineUpdate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        assignment = (
            db.query(TrainingAssignment)
            .filter(TrainingAssignment.id == assignment_id)
            .first()
        )
        if not assignment:
            raise HTTPException(status_code=404, detail="Assignment not found.")
        program = _get_program_or_404(db, assignment.training_id)
        if payload.deadline < program.start_date:
            raise HTTPException(
                status_code=400,
                detail="Deadline cannot precede the training start date.",
            )
        assignment.deadline = payload.deadline
        db.commit()
        db.refresh(assignment)
        effective_status, is_overdue = _effective_status(assignment)
        return {
            "id": assignment.id,
            "deadline": assignment.deadline,
            "effective_status": effective_status,
            "overdue": is_overdue,
        }
    finally:
        db.close()


@router.post("/assignments/{assignment_id}/allow-retake")
def allow_assessment_retake(
    assignment_id: int,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        assignment = (
            db.query(TrainingAssignment)
            .filter(TrainingAssignment.id == assignment_id)
            .with_for_update()
            .first()
        )
        if not assignment:
            raise HTTPException(status_code=404, detail="Assignment not found.")

        attempts_used = (
            db.query(AssessmentAttempt)
            .filter(
                AssessmentAttempt.training_id == assignment.training_id,
                AssessmentAttempt.employee_id == assignment.employee_id,
            )
            .count()
        )
        if attempts_used == 0:
            raise HTTPException(
                status_code=400,
                detail="Employee has not used their initial attempt yet.",
            )

        current_allowed = max(1, int(assignment.allowed_attempts or 1))
        if current_allowed > attempts_used:
            raise HTTPException(
                status_code=409,
                detail="A retake is already authorized for this employee.",
            )

        assignment.allowed_attempts = attempts_used + 1
        db.commit()
        db.refresh(assignment)
        return {
            "message": "Assessment retake authorized.",
            "assignment_id": assignment.id,
            "training_id": assignment.training_id,
            "employee_id": assignment.employee_id,
            "allowed_attempts": assignment.allowed_attempts,
            "attempts_used": attempts_used,
            "can_attempt": True,
        }
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@router.delete("/activities/{activity_id}")
def delete_activity(
    activity_id: int,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        activity = (
            db.query(TrainingActivity)
            .filter(TrainingActivity.id == activity_id)
            .first()
        )
        if not activity:
            raise HTTPException(status_code=404, detail="Learning activity not found.")
        training_id = activity.training_id
        db.delete(activity)
        db.flush()
        _recalculate_program_assignments(db, training_id)
        db.commit()
        return {"message": "Learning activity deleted."}
    finally:
        db.close()


@router.get("/materials/{material_id}/download")
def download_material(
    material_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        material = (
            db.query(TrainingMaterial)
            .filter(TrainingMaterial.id == material_id)
            .first()
        )
        if not material:
            raise HTTPException(status_code=404, detail="Training material not found.")

        is_admin = _is_admin(db, current_employee)
        if not is_admin:
            program = _get_program_or_404(db, material.training_id)
            assignment = _get_assignment_for_employee(
                db, material.training_id, current_employee.employee_id
            )
            if not assignment:
                raise HTTPException(
                    status_code=403,
                    detail="You are not assigned to this training program.",
                )
            _ensure_training_started(program)
            _ensure_training_started(program)

        upload_root = UPLOAD_ROOT.resolve()
        target_path = (upload_root / Path(material.file_path).name).resolve()
        if target_path.parent != upload_root or not target_path.is_file():
            raise HTTPException(
                status_code=404, detail="Material file not found in storage."
            )

        safe_download_name = re.sub(
            r"[^A-Za-z0-9._-]", "_", material.original_filename
        )

        def iterfile():
            with open(target_path, "rb") as f:
                while chunk := f.read(65536):
                    yield chunk

        return StreamingResponse(
            iterfile(),
            media_type=material.content_type or "application/octet-stream",
            headers={
                "Content-Disposition": f'attachment; filename="{safe_download_name}"'
            },
        )
    finally:
        db.close()


@router.delete("/materials/{material_id}")
def delete_material(
    material_id: int,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        material = (
            db.query(TrainingMaterial)
            .filter(TrainingMaterial.id == material_id)
            .first()
        )
        if not material:
            raise HTTPException(status_code=404, detail="Training material not found.")

        upload_root = UPLOAD_ROOT.resolve()
        target_path = (upload_root / Path(material.file_path).name).resolve()
        db.delete(material)
        db.commit()

        if target_path.parent == upload_root and target_path.is_file():
            try:
                os.remove(target_path)
            except OSError:
                pass
        return {"message": "Training material deleted."}
    finally:
        db.close()


@router.put("/assessments/{question_id}")
def update_assessment_question(
    question_id: int,
    payload: TrainingAssessmentUpdate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        question = (
            db.query(TrainingAssessment)
            .filter(TrainingAssessment.id == question_id)
            .first()
        )
        if not question:
            raise HTTPException(
                status_code=404, detail="Assessment question not found."
            )
        for field in (
            "question",
            "option_a",
            "option_b",
            "option_c",
            "option_d",
            "correct_answer",
        ):
            val = getattr(payload, field)
            if val is not None:
                setattr(question, field, val)
        db.commit()
        db.refresh(question)
        return {
            "id": question.id,
            "training_id": question.training_id,
            "question": question.question,
            "option_a": question.option_a,
            "option_b": question.option_b,
            "option_c": question.option_c,
            "option_d": question.option_d,
            "correct_answer": question.correct_answer,
        }
    finally:
        db.close()


@router.delete("/assessments/{question_id}")
def delete_assessment_question(
    question_id: int,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        question = (
            db.query(TrainingAssessment)
            .filter(TrainingAssessment.id == question_id)
            .first()
        )
        if not question:
            raise HTTPException(
                status_code=404, detail="Assessment question not found."
            )
        db.delete(question)
        db.commit()
        return {"message": "Assessment question deleted."}
    finally:
        db.close()


def _build_report_rows(
    db,
    training_id: int | None = None,
    department_id: int | None = None,
    status: str | None = None,
) -> list[dict]:
    dept_map = _department_map(db)
    query = (
        db.query(TrainingAssignment, TrainingProgram, Employee)
        .join(
            TrainingProgram,
            TrainingProgram.id == TrainingAssignment.training_id,
        )
        .join(Employee, Employee.employee_id == TrainingAssignment.employee_id)
    )
    if training_id is not None:
        query = query.filter(TrainingProgram.id == training_id)
    if department_id is not None:
        query = query.filter(Employee.department_id == department_id)

    rows = query.order_by(
        TrainingProgram.id.desc(), Employee.full_name.asc()
    ).all()

    attempts = db.query(AssessmentAttempt).all()
    attempts_by_key: dict[tuple[int, int], list[AssessmentAttempt]] = {}
    for att in attempts:
        attempts_by_key.setdefault(
            (att.training_id, att.employee_id), []
        ).append(att)

    report = []
    for assignment, program, emp in rows:
        effective_status, is_overdue = _effective_status(assignment)
        if status and status.strip().lower() != "all":
            if effective_status.lower() != status.strip().lower():
                continue

        emp_attempts = sorted(
            attempts_by_key.get((program.id, emp.employee_id), []),
            key=lambda a: a.submitted_at,
            reverse=True,
        )
        latest_score = (
            emp_attempts[0].score_percentage if emp_attempts else None
        )
        best_score = (
            max(a.score_percentage for a in emp_attempts)
            if emp_attempts
            else None
        )
        passed = any(a.passed for a in emp_attempts)

        report.append(
            {
                "assignment_id": assignment.id,
                "training_id": program.id,
                "training_title": program.title,
                "category": program.category,
                "employee_id": emp.employee_id,
                "employee_code": emp.employee_code,
                "employee_name": emp.full_name,
                "department_id": emp.department_id,
                "department_name": dept_map.get(
                    emp.department_id, "Unassigned"
                ),
                "assigned_date": assignment.assigned_date,
                "deadline": assignment.deadline,
                "progress_percentage": assignment.progress_percentage,
                "completion_status": assignment.completion_status,
                "effective_status": effective_status,
                "overdue": is_overdue,
                "completed_at": assignment.completed_at,
                "latest_score": latest_score,
                "best_score": best_score,
                "passed_assessment": passed,
                "attempts_count": len(emp_attempts),
            }
        )
    return report


@router.get("/reports/summary")
def get_training_reports(
    training_id: int | None = Query(default=None, gt=0),
    department_id: int | None = Query(default=None, gt=0),
    status: str | None = Query(default=None),
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        rows = _build_report_rows(
            db,
            training_id=training_id,
            department_id=department_id,
            status=status,
        )
        total = len(rows)
        completed = sum(1 for r in rows if r["effective_status"] == "Completed")
        overdue = sum(1 for r in rows if r["effective_status"] == "Overdue")
        upcoming = sum(1 for r in rows if r["effective_status"] == "Upcoming")
        in_progress = sum(
            1 for r in rows if r["effective_status"] == "In Progress"
        )
        not_started = sum(
            1 for r in rows if r["effective_status"] == "Not Started"
        )
        return {
            "summary": {
                "total_assignments": total,
                "completed": completed,
                "in_progress": in_progress,
                "not_started": not_started,
                "upcoming": upcoming,
                "overdue": overdue,
                "completion_rate": round((completed / total) * 100, 1)
                if total
                else 0.0,
            },
            "records": rows,
        }
    finally:
        db.close()


@router.get("/reports/export-csv")
def export_training_reports_csv(
    training_id: int | None = Query(default=None, gt=0),
    department_id: int | None = Query(default=None, gt=0),
    status: str | None = Query(default=None),
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        rows = _build_report_rows(
            db,
            training_id=training_id,
            department_id=department_id,
            status=status,
        )
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(
            [
                "Training Program",
                "Category",
                "Employee Code",
                "Employee Name",
                "Department",
                "Assigned Date",
                "Deadline",
                "Progress (%)",
                "Status",
                "Completed At",
                "Best Score (%)",
                "Passed Assessment",
            ]
        )
        for r in rows:
            writer.writerow(
                [
                    r["training_title"],
                    r["category"],
                    r["employee_code"],
                    r["employee_name"],
                    r["department_name"],
                    r["assigned_date"].isoformat() if r["assigned_date"] else "",
                    r["deadline"].isoformat() if r["deadline"] else "",
                    r["progress_percentage"],
                    r["effective_status"],
                    r["completed_at"].isoformat() if r["completed_at"] else "",
                    r["best_score"] if r["best_score"] is not None else "N/A",
                    "Yes" if r["passed_assessment"] else "No",
                ]
            )
        output.seek(0)
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={
                "Content-Disposition": 'attachment; filename="training_completion_report.csv"'
            },
        )
    finally:
        db.close()


# ----------------------------------------
# TRAINING PROGRAM CRUD & DYNAMIC ROUTES
# ----------------------------------------


@router.post("", status_code=201)
def create_training_program(
    payload: TrainingProgramCreate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        if payload.department_id is not None:
            dept = (
                db.query(Department)
                .filter(Department.department_id == payload.department_id)
                .first()
            )
            if not dept:
                raise HTTPException(
                    status_code=404, detail="Department not found."
                )

        program = TrainingProgram(
            title=payload.title,
            description=payload.description,
            learning_objectives=payload.learning_objectives,
            category=payload.category,
            department_id=payload.department_id,
            trainer_name=payload.trainer_name,
            start_date=payload.start_date,
            end_date=payload.end_date,
            status=payload.status,
            passing_marks=payload.passing_marks,
            created_by=current_employee.employee_id,
        )
        db.add(program)
        db.flush()

        for idx, act in enumerate(payload.activities, start=1):
            db.add(
                TrainingActivity(
                    training_id=program.id,
                    title=act.title,
                    description=act.description,
                    sort_order=act.sort_order or idx,
                    is_required=act.is_required,
                )
            )

        db.commit()
        db.refresh(program)
        return _serialize_program(db, program)
    finally:
        db.close()


@router.get("")
def list_training_programs(
    search: str | None = Query(default=None),
    category: str | None = Query(default=None),
    status: str | None = Query(default=None),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        dept_map = _department_map(db)
        is_admin = _is_admin(db, current_employee)

        query = db.query(TrainingProgram)
        if not is_admin:
            assigned_training_ids = [
                row[0]
                for row in db.query(TrainingAssignment.training_id)
                .filter(
                    TrainingAssignment.employee_id
                    == current_employee.employee_id
                )
                .all()
            ]
            if not assigned_training_ids:
                return {"trainings": []}
            query = query.filter(TrainingProgram.id.in_(assigned_training_ids))

        if category and category.strip():
            query = query.filter(TrainingProgram.category == category.strip())
        if status and status.strip():
            query = query.filter(TrainingProgram.status == status.strip())
        if search and search.strip():
            term = f"%{search.strip()}%"
            query = query.filter(
                TrainingProgram.title.ilike(term)
                | TrainingProgram.description.ilike(term)
                | TrainingProgram.trainer_name.ilike(term)
            )

        programs = query.order_by(TrainingProgram.id.desc()).all()
        return {
            "trainings": [
                _serialize_program(db, p, dept_map=dept_map) for p in programs
            ]
        }
    finally:
        db.close()


@router.get("/{training_id}")
def get_training_program(
    training_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, training_id)
        is_admin = _is_admin(db, current_employee)

        assignment = None
        if not is_admin:
            assignment = _get_assignment_for_employee(
                db, training_id, current_employee.employee_id
            )
            if not assignment:
                raise HTTPException(
                    status_code=403,
                    detail="You are not assigned to this training program.",
                )
            _ensure_training_started(program)

        dept_map = _department_map(db)
        data = _serialize_program(db, program, dept_map=dept_map)

        activities = (
            db.query(TrainingActivity)
            .filter(TrainingActivity.training_id == program.id)
            .order_by(
                TrainingActivity.sort_order.asc(), TrainingActivity.id.asc()
            )
            .all()
        )
        completed_ids = set()
        if assignment:
            completed_ids = {
                row[0]
                for row in db.query(EmployeeActivityCompletion.activity_id)
                .filter(
                    EmployeeActivityCompletion.assignment_id == assignment.id
                )
                .all()
            }

        materials = (
            db.query(TrainingMaterial)
            .filter(TrainingMaterial.training_id == program.id)
            .order_by(TrainingMaterial.uploaded_at.desc())
            .all()
        )

        data["activities"] = [
            {
                "id": act.id,
                "title": act.title,
                "description": act.description,
                "sort_order": act.sort_order,
                "is_required": act.is_required,
                "completed": act.id in completed_ids,
            }
            for act in activities
        ]
        data["materials"] = [_serialize_material(m) for m in materials]

        if is_admin:
            enrolled_rows = (
                db.query(TrainingAssignment, Employee)
                .join(
                    Employee,
                    Employee.employee_id == TrainingAssignment.employee_id,
                )
                .filter(TrainingAssignment.training_id == program.id)
                .order_by(Employee.full_name.asc())
                .all()
            )
            data["enrolled_employees"] = []
            for asg, emp in enrolled_rows:
                eff_status, is_overdue = _effective_status(asg, program)
                allowed_att, used_att, can_att = _attempt_policy_status(
                    db, program.id, emp.employee_id, asg
                )
                data["enrolled_employees"].append(
                    {
                        "assignment_id": asg.id,
                        "employee_id": emp.employee_id,
                        "employee_code": emp.employee_code,
                        "full_name": emp.full_name,
                        "department_name": dept_map.get(
                            emp.department_id, "Unassigned"
                        ),
                        "assigned_date": asg.assigned_date,
                        "deadline": asg.deadline,
                        "progress_percentage": asg.progress_percentage,
                        "completion_status": asg.completion_status,
                        "effective_status": eff_status,
                        "overdue": is_overdue,
                        "completed_at": asg.completed_at,
                        "allowed_attempts": allowed_att,
                        "attempts_used": used_att,
                        "can_retake": used_att > 0 and not can_att,
                    }
                )
        elif assignment:
            eff_status, is_overdue = _effective_status(assignment, program)
            eligible, reason, _ = _check_certificate_eligibility(
                db, program, assignment
            )
            data["my_assignment"] = {
                "assignment_id": assignment.id,
                "assigned_date": assignment.assigned_date,
                "deadline": assignment.deadline,
                "progress_percentage": assignment.progress_percentage,
                "completion_status": assignment.completion_status,
                "effective_status": eff_status,
                "overdue": is_overdue,
                "completed_at": assignment.completed_at,
                "certificate_eligible": eligible,
                "certificate_reason": reason,
            }

        return data
    finally:
        db.close()


@router.put("/{training_id}")
def update_training_program(
    training_id: int,
    payload: TrainingProgramUpdate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, training_id)

        if payload.clear_department:
            program.department_id = None
        elif payload.department_id is not None:
            dept = (
                db.query(Department)
                .filter(Department.department_id == payload.department_id)
                .first()
            )
            if not dept:
                raise HTTPException(
                    status_code=404, detail="Department not found."
                )
            program.department_id = payload.department_id

        for field in (
            "title",
            "description",
            "learning_objectives",
            "category",
            "trainer_name",
            "start_date",
            "end_date",
            "status",
            "passing_marks",
        ):
            val = getattr(payload, field)
            if val is not None:
                setattr(program, field, val)

        if program.end_date < program.start_date:
            raise HTTPException(
                status_code=400,
                detail="Completion deadline cannot precede the start date.",
            )

        db.commit()
        db.refresh(program)
        return _serialize_program(db, program)
    finally:
        db.close()


@router.delete("/{training_id}")
def delete_training_program(
    training_id: int,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, training_id)
        materials = (
            db.query(TrainingMaterial)
            .filter(TrainingMaterial.training_id == training_id)
            .all()
        )
        file_names = [Path(m.file_path).name for m in materials]

        db.delete(program)
        db.commit()

        upload_root = UPLOAD_ROOT.resolve()
        for fname in file_names:
            target = (upload_root / fname).resolve()
            if target.parent == upload_root and target.is_file():
                try:
                    os.remove(target)
                except OSError:
                    pass

        return {"message": "Training program deleted."}
    finally:
        db.close()


# ----------------------------------------
# LEARNING ACTIVITIES & PROGRESS
# ----------------------------------------


@router.post("/{training_id}/activities", status_code=201)
def create_training_activity(
    training_id: int,
    payload: TrainingActivityCreate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        _get_program_or_404(db, training_id)
        activity = TrainingActivity(
            training_id=training_id,
            title=payload.title,
            description=payload.description,
            sort_order=payload.sort_order,
            is_required=payload.is_required,
        )
        db.add(activity)
        db.flush()
        _recalculate_program_assignments(db, training_id)
        db.commit()
        db.refresh(activity)
        return {
            "id": activity.id,
            "training_id": activity.training_id,
            "title": activity.title,
            "description": activity.description,
            "sort_order": activity.sort_order,
            "is_required": activity.is_required,
        }
    finally:
        db.close()


@router.put("/{training_id}/progress")
def update_training_progress(
    training_id: int,
    payload: TrainingProgressUpdate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, training_id)
        assignment = _get_assignment_for_employee(
            db, training_id, current_employee.employee_id
        )
        if not assignment:
            raise HTTPException(
                status_code=403,
                detail="You are not assigned to this training program.",
            )
        _ensure_training_started(program)

        activity = (
            db.query(TrainingActivity)
            .filter(
                TrainingActivity.id == payload.activity_id,
                TrainingActivity.training_id == training_id,
            )
            .first()
        )
        if not activity:
            raise HTTPException(
                status_code=404,
                detail="Learning activity not found for this training.",
            )

        existing = (
            db.query(EmployeeActivityCompletion)
            .filter(
                EmployeeActivityCompletion.assignment_id == assignment.id,
                EmployeeActivityCompletion.activity_id == activity.id,
            )
            .first()
        )
        if payload.completed and not existing:
            db.add(
                EmployeeActivityCompletion(
                    assignment_id=assignment.id,
                    activity_id=activity.id,
                    employee_id=current_employee.employee_id,
                )
            )
        elif not payload.completed and existing:
            db.delete(existing)

        db.flush()
        _recalculate_assignment_progress(db, assignment)
        db.commit()
        db.refresh(assignment)

        eff_status, is_overdue = _effective_status(assignment, program)
        return {
            "assignment_id": assignment.id,
            "training_id": program.id,
            "progress_percentage": assignment.progress_percentage,
            "completion_status": assignment.completion_status,
            "effective_status": eff_status,
            "overdue": is_overdue,
            "completed_at": assignment.completed_at,
        }
    finally:
        db.close()


# ----------------------------------------
# TRAINING MATERIALS
# ----------------------------------------


@router.post("/{training_id}/materials", status_code=201)
def upload_training_material(
    training_id: int,
    payload: TrainingMaterialUpload,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        _get_program_or_404(db, training_id)

        safe_original = Path(payload.filename).name
        ext = Path(safe_original).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Unsupported file type. Allowed extensions: "
                    + ", ".join(sorted(ALLOWED_EXTENSIONS))
                ),
            )

        b64_data = payload.content_base64
        if "," in b64_data and b64_data.strip().startswith("data:"):
            b64_data = b64_data.split(",", 1)[1]

        try:
            raw_bytes = base64.b64decode(b64_data, validate=True)
        except (binascii.Error, ValueError):
            raise HTTPException(
                status_code=400, detail="Invalid base64 file content."
            )

        _validate_material_bytes(ext, raw_bytes)

        UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)
        stored_name = f"{uuid.uuid4().hex}{ext}"
        dest_path = (UPLOAD_ROOT / stored_name).resolve()
        if dest_path.parent != UPLOAD_ROOT.resolve():
            raise HTTPException(status_code=400, detail="Invalid file path.")

        with open(dest_path, "wb") as f:
            f.write(raw_bytes)

        material = TrainingMaterial(
            training_id=training_id,
            material_title=payload.material_title,
            original_filename=safe_original,
            file_path=stored_name,
            content_type=payload.content_type,
            file_size=len(raw_bytes),
            uploaded_by=current_employee.employee_id,
        )
        db.add(material)
        db.commit()
        db.refresh(material)
        return _serialize_material(material)
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


# ----------------------------------------
# ASSESSMENTS & SCORING
# ----------------------------------------


@router.post("/{training_id}/assessment", status_code=201)
def create_assessment_question(
    training_id: int,
    payload: TrainingAssessmentCreate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        _get_program_or_404(db, training_id)
        question = TrainingAssessment(
            training_id=training_id,
            question=payload.question,
            option_a=payload.option_a,
            option_b=payload.option_b,
            option_c=payload.option_c,
            option_d=payload.option_d,
            correct_answer=payload.correct_answer,
        )
        db.add(question)
        db.commit()
        db.refresh(question)
        return {
            "id": question.id,
            "training_id": question.training_id,
            "question": question.question,
            "option_a": question.option_a,
            "option_b": question.option_b,
            "option_c": question.option_c,
            "option_d": question.option_d,
            "correct_answer": question.correct_answer,
            "created_at": question.created_at,
        }
    finally:
        db.close()


@router.get("/{training_id}/assessment")
def get_assessment_questions(
    training_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, training_id)
        is_admin = _is_admin(db, current_employee)

        assignment = None
        if not is_admin:
            assignment = _get_assignment_for_employee(
                db, training_id, current_employee.employee_id
            )
            if not assignment:
                raise HTTPException(
                    status_code=403,
                    detail="You are not assigned to this training program.",
                )
            _ensure_training_started(program)

        questions = (
            db.query(TrainingAssessment)
            .filter(TrainingAssessment.training_id == training_id)
            .order_by(TrainingAssessment.id.asc())
            .all()
        )
        items = []
        for q in questions:
            row = {
                "id": q.id,
                "training_id": q.training_id,
                "question": q.question,
                "option_a": q.option_a,
                "option_b": q.option_b,
                "option_c": q.option_c,
                "option_d": q.option_d,
            }
            if is_admin:
                row["correct_answer"] = q.correct_answer
            items.append(row)

        response = {
            "training_id": program.id,
            "training_title": program.title,
            "passing_marks": program.passing_marks,
            "questions": items,
        }
        if assignment:
            allowed_att, used_att, can_att = _attempt_policy_status(
                db, program.id, current_employee.employee_id, assignment
            )
            response["allowed_attempts"] = allowed_att
            response["attempts_used"] = used_att
            response["can_attempt"] = can_att
        return response
    finally:
        db.close()


@router.post("/{training_id}/submit", status_code=201)
def submit_assessment(
    training_id: int,
    payload: AssessmentSubmitRequest,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, training_id)
        # Row-level lock on TrainingAssignment serializes concurrent submissions
        # for the same employee and training program.
        assignment = _get_assignment_for_employee(
            db, training_id, current_employee.employee_id, for_update=True
        )
        if not assignment:
            raise HTTPException(
                status_code=403,
                detail="You are not assigned to this training program.",
            )
        _ensure_training_started(program)

        allowed_att, used_att, can_att = _attempt_policy_status(
            db, training_id, current_employee.employee_id, assignment
        )
        if not can_att:
            raise HTTPException(
                status_code=403,
                detail=(
                    "Assessment attempt limit reached. "
                    "Please contact an administrator to authorize a retake."
                ),
            )

        questions = (
            db.query(TrainingAssessment)
            .filter(TrainingAssessment.training_id == training_id)
            .order_by(TrainingAssessment.id.asc())
            .all()
        )
        if not questions:
            raise HTTPException(
                status_code=400,
                detail="This training program has no assessment questions yet.",
            )

        question_map = {q.id: q for q in questions}
        submitted_map: dict[int, str] = {}
        for ans in payload.answers:
            if ans.assessment_id not in question_map:
                raise HTTPException(
                    status_code=400,
                    detail=f"Question ID {ans.assessment_id} does not belong to this training.",
                )
            if ans.assessment_id in submitted_map:
                raise HTTPException(
                    status_code=400,
                    detail=f"Duplicate answer for question ID {ans.assessment_id}.",
                )
            submitted_map[ans.assessment_id] = ans.selected_answer

        if len(submitted_map) != len(questions):
            raise HTTPException(
                status_code=400,
                detail="Please answer all assessment questions before submitting.",
            )

        total_questions = len(questions)
        correct_count = 0
        now_utc = _utc_now_naive()

        for q in questions:
            if submitted_map[q.id] == q.correct_answer:
                correct_count += 1

        score_percentage = round((correct_count / total_questions) * 100)
        passed = score_percentage >= program.passing_marks

        attempt = AssessmentAttempt(
            training_id=training_id,
            employee_id=current_employee.employee_id,
            attempt_number=used_att + 1,
            total_questions=total_questions,
            correct_count=correct_count,
            score_percentage=score_percentage,
            passing_marks=program.passing_marks,
            passed=passed,
            submitted_at=now_utc,
        )
        db.add(attempt)
        db.flush()

        breakdown = []
        for q in questions:
            selected = submitted_map[q.id]
            is_correct = selected == q.correct_answer
            q_score = 1 if is_correct else 0
            db.add(
                AssessmentResult(
                    attempt_id=attempt.id,
                    assessment_id=q.id,
                    employee_id=current_employee.employee_id,
                    selected_answer=selected,
                    is_correct=is_correct,
                    score=q_score,
                    submitted_at=now_utc,
                )
            )
            breakdown.append(
                {
                    "assessment_id": q.id,
                    "question": q.question,
                    "selected_answer": selected,
                    "is_correct": is_correct,
                }
            )

        db.commit()
        db.refresh(attempt)
        return {
            "attempt_id": attempt.id,
            "attempt_number": attempt.attempt_number,
            "training_id": training_id,
            "total_questions": total_questions,
            "correct_count": correct_count,
            "score_percentage": score_percentage,
            "passing_marks": program.passing_marks,
            "passed": passed,
            "submitted_at": attempt.submitted_at,
            "results": breakdown,
        }
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Duplicate assessment submission prevented.",
        )
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@router.get("/{training_id}/results")
def get_assessment_results(
    training_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, training_id)
        is_admin = _is_admin(db, current_employee)

        query = (
            db.query(AssessmentAttempt, Employee)
            .join(
                Employee, Employee.employee_id == AssessmentAttempt.employee_id
            )
            .filter(AssessmentAttempt.training_id == training_id)
        )
        if not is_admin:
            assignment = _get_assignment_for_employee(
                db, training_id, current_employee.employee_id
            )
            if not assignment:
                raise HTTPException(
                    status_code=403,
                    detail="You are not assigned to this training program.",
                )
            _ensure_training_started(program)
            query = query.filter(
                AssessmentAttempt.employee_id == current_employee.employee_id
            )

        rows = query.order_by(AssessmentAttempt.submitted_at.desc()).all()
        attempt_ids = [att.id for att, _ in rows]

        results_by_attempt: dict[int, list[dict]] = {
            aid: [] for aid in attempt_ids
        }
        if attempt_ids:
            detail_rows = (
                db.query(AssessmentResult, TrainingAssessment)
                .join(
                    TrainingAssessment,
                    TrainingAssessment.id == AssessmentResult.assessment_id,
                )
                .filter(AssessmentResult.attempt_id.in_(attempt_ids))
                .order_by(AssessmentResult.id.asc())
                .all()
            )
            for res, q in detail_rows:
                item = {
                    "assessment_id": res.assessment_id,
                    "question": q.question,
                    "selected_answer": res.selected_answer,
                    "is_correct": res.is_correct,
                    "score": res.score,
                }
                if is_admin:
                    item["correct_answer"] = q.correct_answer
                results_by_attempt[res.attempt_id].append(item)

        attempts = []
        for att, emp in rows:
            attempts.append(
                {
                    "attempt_id": att.id,
                    "attempt_number": att.attempt_number,
                    "training_id": att.training_id,
                    "employee_id": emp.employee_id,
                    "employee_code": emp.employee_code,
                    "employee_name": emp.full_name,
                    "total_questions": att.total_questions,
                    "correct_count": att.correct_count,
                    "score_percentage": att.score_percentage,
                    "passing_marks": att.passing_marks,
                    "passed": att.passed,
                    "submitted_at": att.submitted_at,
                    "answers": results_by_attempt.get(att.id, []),
                }
            )

        return {
            "training_id": program.id,
            "training_title": program.title,
            "passing_marks": program.passing_marks,
            "attempts": attempts,
        }
    finally:
        db.close()


# ----------------------------------------
# CERTIFICATES
# ----------------------------------------


@router.get("/{training_id}/certificate")
def download_certificate(
    training_id: int,
    employee_id: int | None = Query(default=None, gt=0),
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        program = _get_program_or_404(db, training_id)
        is_admin = _is_admin(db, current_employee)

        target_emp_id = current_employee.employee_id
        if employee_id is not None and employee_id != current_employee.employee_id:
            if not is_admin:
                raise HTTPException(
                    status_code=403,
                    detail="Employees can only download their own certificates.",
                )
            target_emp_id = employee_id

        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == target_emp_id)
            .first()
        )
        if not employee:
            raise HTTPException(status_code=404, detail="Employee not found.")

        assignment = _get_assignment_for_employee(
            db, training_id, target_emp_id
        )
        if not assignment:
            raise HTTPException(
                status_code=403,
                detail="No training assignment found for this employee.",
            )

        eligible, reason, passed_attempt = _check_certificate_eligibility(
            db, program, assignment
        )
        if not eligible:
            raise HTTPException(status_code=403, detail=reason)

        cert = (
            db.query(TrainingCertificate)
            .filter(
                TrainingCertificate.training_id == program.id,
                TrainingCertificate.employee_id == target_emp_id,
            )
            .first()
        )
        if not cert:
            cert = TrainingCertificate(
                training_id=program.id,
                employee_id=target_emp_id,
                certificate_code=f"CERT-TRN{program.id:04d}-EMP{target_emp_id:04d}-{uuid.uuid4().hex[:6].upper()}",
            )
            db.add(cert)
            db.commit()
            db.refresh(cert)

        completion_date_str = (
            assignment.completed_at.strftime("%Y-%m-%d")
            if assignment.completed_at
            else _today_ist().isoformat()
        )
        score_text = (
            f"Assessment Score: {passed_attempt.score_percentage}% "
            f"(Passing: {program.passing_marks}%)"
        )
        pdf_bytes = _create_certificate_pdf(
            employee_name=employee.full_name,
            employee_code=employee.employee_code,
            training_title=program.title,
            category=program.category,
            trainer_name=program.trainer_name,
            completion_date=completion_date_str,
            score_text=score_text,
            certificate_code=cert.certificate_code,
        )
        filename = f"certificate_{employee.employee_code}_training_{program.id}.pdf"
        return StreamingResponse(
            iter([pdf_bytes]),
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"'
            },
        )
    finally:
        db.close()
