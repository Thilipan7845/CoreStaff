
from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from database import SessionLocal
from models import Suggestion, Employee
from schemas import SuggestionCreate
from routers.auth import get_current_employee, require_admin


router = APIRouter(prefix="/suggestions", tags=["Suggestions"])

IST = ZoneInfo("Asia/Kolkata")


class SuggestionAdminUpdate(BaseModel):
    status: str = Field(min_length=1, max_length=20)
    admin_reply: str | None = Field(default=None, max_length=5000)


def suggestion_response(item):
    return {
        "suggestion_id": item.suggestion_id,
        "title": item.title,
        "message": item.message,
        "status": item.status,
        "created_at": item.created_at,
    }


# ----------------------------------------
# EMPLOYEE: SUBMIT SUGGESTION
# ----------------------------------------

@router.post("/", status_code=201)
def create_suggestion(
    suggestion: SuggestionCreate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        new_suggestion = Suggestion(
            employee_id=current_employee.employee_id,
            title=suggestion.title,
            message=suggestion.message,
            status="Pending",
        )

        db.add(new_suggestion)
        db.commit()
        db.refresh(new_suggestion)

        return {
            "status": "success",
            "message": "Suggestion submitted successfully",
            "suggestion": suggestion_response(new_suggestion),
        }

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not submit suggestion",
        )

    finally:
        db.close()


# ----------------------------------------
# EMPLOYEE: VIEW OWN SUGGESTION HISTORY
# ----------------------------------------

@router.get("/me")
def get_my_suggestions(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        rows = db.execute(
            text("""
                SELECT
                    suggestion_id,
                    title,
                    message,
                    status,
                    created_at,
                    admin_reply,
                    replied_at
                FROM suggestions
                WHERE employee_id = :employee_id
                ORDER BY created_at DESC
            """),
            {"employee_id": current_employee.employee_id},
        ).mappings().all()

        return {
            "suggestions": [
                {
                    "suggestion_id": row["suggestion_id"],
                    "title": row["title"],
                    "message": row["message"],
                    "status": row["status"],
                    "created_at": row["created_at"],
                    "admin_reply": row["admin_reply"],
                    "replied_at": row["replied_at"],
                }
                for row in rows
            ],
            "total": len(rows),
        }

    finally:
        db.close()


# ----------------------------------------
# ADMIN: VIEW ALL EMPLOYEE SUGGESTIONS
# ----------------------------------------

@router.get("/")
def get_all_suggestions(
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        rows = db.execute(
            text("""
                SELECT
                    s.suggestion_id,
                    s.employee_id,
                    e.full_name AS employee_name,
                    e.employee_code,
                    d.department_name,
                    s.title,
                    s.message,
                    s.status,
                    s.created_at,
                    s.admin_reply,
                    s.replied_at,
                    s.replied_by,
                    rep.full_name AS replied_by_name
                FROM suggestions s
                INNER JOIN employees e
                    ON e.employee_id = s.employee_id
                LEFT JOIN departments d
                    ON d.department_id = e.department_id
                LEFT JOIN employees rep
                    ON rep.employee_id = s.replied_by
                ORDER BY s.created_at DESC
            """)
        ).mappings().all()

        return {
            "suggestions": [
                {
                    "suggestion_id": row["suggestion_id"],
                    "employee_id": row["employee_id"],
                    "employee_name": row["employee_name"],
                    "employee_code": row["employee_code"],
                    "department_name": row["department_name"],
                    "title": row["title"],
                    "message": row["message"],
                    "status": row["status"],
                    "created_at": row["created_at"],
                    "admin_reply": row["admin_reply"],
                    "replied_at": row["replied_at"],
                    "replied_by": row["replied_by"],
                    "replied_by_name": row["replied_by_name"],
                }
                for row in rows
            ],
            "total": len(rows),
        }

    finally:
        db.close()


# ----------------------------------------
# ADMIN: UPDATE SUGGESTION STATUS / REPLY
# ----------------------------------------

@router.patch("/{suggestion_id}")
def update_suggestion(
    suggestion_id: int,
    payload: SuggestionAdminUpdate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        allowed_statuses = {
            "PENDING": "Pending",
            "REVIEWING": "Reviewing",
            "UNDER REVIEW": "Reviewing",
            "RESOLVED": "Resolved",
            "REJECTED": "Rejected",
        }

        normalized_status = payload.status.strip().upper()

        if normalized_status not in allowed_statuses:
            raise HTTPException(
                status_code=400,
                detail="Status must be Pending, Reviewing, Resolved or Rejected.",
            )

        suggestion = db.query(Suggestion).filter(
            Suggestion.suggestion_id == suggestion_id
        ).first()

        if not suggestion:
            raise HTTPException(
                status_code=404,
                detail="Suggestion not found",
            )

        reply = (
            payload.admin_reply.strip()
            if payload.admin_reply is not None
            else None
        )

        db.execute(
            text("""
                UPDATE suggestions
                SET
                    status = :status,
                    admin_reply = :admin_reply,
                    replied_by = :replied_by,
                    replied_at = :replied_at
                WHERE suggestion_id = :suggestion_id
            """),
            {
                "status": allowed_statuses[normalized_status],
                "admin_reply": reply,
                "replied_by": (
                    current_employee.employee_id if reply else None
                ),
                "replied_at": datetime.now(IST).replace(tzinfo=None)
                if reply else None,
                "suggestion_id": suggestion_id,
            },
        )

        db.commit()

        return {
            "status": "success",
            "message": "Suggestion updated successfully",
            "suggestion_id": suggestion_id,
            "updated_status": allowed_statuses[normalized_status],
            "admin_reply": reply,
        }

    except HTTPException:
        db.rollback()
        raise

    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not update suggestion",
        )

    finally:
        db.close()
