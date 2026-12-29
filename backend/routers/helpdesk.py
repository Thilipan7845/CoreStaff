from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_

from database import SessionLocal
from models import Employee, Role, SupportTicket, SupportTicketReply
from routers.auth import get_current_employee, require_admin
from schemas import (
    SUPPORT_CATEGORIES,
    SUPPORT_PRIORITIES,
    SUPPORT_STATUSES,
    SupportTicketAdminUpdate,
    SupportTicketCreate,
    SupportTicketReplyCreate,
)


router = APIRouter(tags=["Helpdesk"])
IST = ZoneInfo("Asia/Kolkata")


def _now_utc_naive():
    return datetime.now(IST).replace(tzinfo=None)


def _serialize_employee(db, employee_id):
    if employee_id is None:
        return None
    employee = db.query(Employee).filter(
        Employee.employee_id == employee_id
    ).first()
    if not employee:
        return None
    role = db.query(Role).filter(Role.role_id == employee.role_id).first()
    return {
        "employee_id": employee.employee_id,
        "employee_code": employee.employee_code,
        "full_name": employee.full_name,
        "email": employee.email,
        "role": role.role_name if role else None,
    }


def _serialize_ticket(db, ticket, include_replies=True):
    employee = db.query(Employee).filter(
        Employee.employee_id == ticket.employee_id
    ).first()
    role = db.query(Role).filter(Role.role_id == employee.role_id).first() if employee else None

    replies = []
    if include_replies:
        reply_rows = (
            db.query(SupportTicketReply)
            .filter(SupportTicketReply.ticket_id == ticket.ticket_id)
            .order_by(
                SupportTicketReply.created_at.asc(),
                SupportTicketReply.reply_id.asc(),
            )
            .all()
        )
        author_ids = {reply.author_employee_id for reply in reply_rows}
        authors = {
            item.employee_id: item
            for item in db.query(Employee).filter(
                Employee.employee_id.in_(author_ids)
            ).all()
        } if author_ids else {}
        author_role_ids = {
            item.role_id for item in authors.values() if item.role_id is not None
        }
        author_roles = {
            r.role_id: r.role_name
            for r in db.query(Role).filter(Role.role_id.in_(author_role_ids)).all()
        } if author_role_ids else {}
        replies = [
            {
                "reply_id": reply.reply_id,
                "author_employee_id": reply.author_employee_id,
                "author_name": (
                    authors[reply.author_employee_id].full_name
                    if reply.author_employee_id in authors
                    else None
                ),
                "author_role": (
                    author_roles.get(authors[reply.author_employee_id].role_id)
                    if reply.author_employee_id in authors
                    else None
                ),
                "message": reply.message,
                "created_at": reply.created_at,
            }
            for reply in reply_rows
        ]

    return {
        "ticket_id": ticket.ticket_id,
        "ticket_code": ticket.ticket_code,
        "employee_id": ticket.employee_id,
        "employee_name": employee.full_name if employee else None,
        "employee_code": employee.employee_code if employee else None,
        "employee_role": role.role_name if role else None,
        "category": ticket.category,
        "subject": ticket.subject,
        "description": ticket.description,
        "priority": ticket.priority,
        "status": ticket.status,
        "assigned_to": _serialize_employee(db, ticket.assigned_to_employee_id),
        "reopen_requested": bool(ticket.reopen_requested),
        "reopen_requested_at": ticket.reopen_requested_at,
        "created_at": ticket.created_at,
        "updated_at": ticket.updated_at,
        "replies": replies,
    }


@router.post("/api/employee/tickets", status_code=201)
def create_support_ticket(
    payload: SupportTicketCreate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        ticket = SupportTicket(
            ticket_code="TKT-PENDING",
            employee_id=current_employee.employee_id,
            category=payload.category,
            subject=payload.subject,
            description=payload.description,
            priority=payload.priority,
            status="Open",
            reopen_requested=False,
        )
        db.add(ticket)
        db.flush()
        ticket.ticket_code = f"TKT-{ticket.ticket_id:06d}"
        db.commit()
        db.refresh(ticket)
        return {
            "status": "success",
            "message": "Support ticket submitted successfully.",
            "ticket": _serialize_ticket(db, ticket),
        }
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Ticket submission failed.")
    finally:
        db.close()


@router.get("/api/employee/tickets")
def list_my_support_tickets(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        tickets = (
            db.query(SupportTicket)
            .filter(SupportTicket.employee_id == current_employee.employee_id)
            .order_by(
                SupportTicket.created_at.desc(),
                SupportTicket.ticket_id.desc(),
            )
            .all()
        )
        return {
            "total": len(tickets),
            "tickets": [_serialize_ticket(db, ticket) for ticket in tickets],
        }
    finally:
        db.close()


@router.get("/api/employee/tickets/{ticket_id}")
def get_my_support_ticket(
    ticket_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        ticket = (
            db.query(SupportTicket)
            .filter(
                SupportTicket.ticket_id == ticket_id,
                SupportTicket.employee_id == current_employee.employee_id,
            )
            .first()
        )
        if not ticket:
            raise HTTPException(status_code=404, detail="Ticket not found.")
        return {"ticket": _serialize_ticket(db, ticket)}
    finally:
        db.close()


@router.get("/api/employee/tickets/{ticket_id}/replies")
def get_my_support_ticket_replies(
    ticket_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        ticket = (
            db.query(SupportTicket)
            .filter(
                SupportTicket.ticket_id == ticket_id,
                SupportTicket.employee_id == current_employee.employee_id,
            )
            .first()
        )
        if not ticket:
            raise HTTPException(status_code=404, detail="Ticket not found.")
        serialized = _serialize_ticket(db, ticket)
        return {
            "ticket": {
                "ticket_id": serialized["ticket_id"],
                "ticket_code": serialized["ticket_code"],
                "status": serialized["status"],
            },
            "total": len(serialized["replies"]),
            "replies": serialized["replies"],
        }
    finally:
        db.close()


@router.post("/api/employee/tickets/{ticket_id}/reopen", status_code=201)
def request_support_ticket_reopen(
    ticket_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        ticket = (
            db.query(SupportTicket)
            .filter(
                SupportTicket.ticket_id == ticket_id,
                SupportTicket.employee_id == current_employee.employee_id,
            )
            .with_for_update()
            .first()
        )
        if not ticket:
            raise HTTPException(status_code=404, detail="Ticket not found.")
        if ticket.status != "Resolved":
            raise HTTPException(
                status_code=409,
                detail="Only resolved tickets can request reopening.",
            )
        was_already_requested = bool(ticket.reopen_requested)
        if not was_already_requested:
            ticket.reopen_requested = True
            ticket.reopen_requested_at = _now_utc_naive()
            db.commit()
            db.refresh(ticket)
        return {
            "status": "success",
            "message": (
                "Reopening request was already submitted."
                if was_already_requested
                else "Reopening request submitted."
            ),
            "ticket": _serialize_ticket(db, ticket),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Reopening request failed.")
    finally:
        db.close()


@router.get("/api/admin/tickets/assignable-employees")
def get_ticket_assignable_employees(
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        rows = (
            db.query(Employee, Role)
            .outerjoin(Role, Role.role_id == Employee.role_id)
            .filter(
                func.lower(func.trim(Employee.employment_status)) == "active"
            )
            .order_by(Employee.full_name, Employee.employee_id)
            .all()
        )
        return {
            "employees": [
                {
                    "employee_id": employee.employee_id,
                    "employee_code": employee.employee_code,
                    "full_name": employee.full_name,
                    "email": employee.email,
                    "role": role.role_name if role else None,
                }
                for employee, role in rows
            ]
        }
    finally:
        db.close()


@router.get("/api/admin/tickets/statistics")
def get_helpdesk_statistics(
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        total = db.query(func.count(SupportTicket.ticket_id)).scalar() or 0
        open_count = db.query(func.count(SupportTicket.ticket_id)).filter(
            SupportTicket.status == "Open"
        ).scalar() or 0
        in_progress = db.query(func.count(SupportTicket.ticket_id)).filter(
            SupportTicket.status == "In Progress"
        ).scalar() or 0
        resolved = db.query(func.count(SupportTicket.ticket_id)).filter(
            SupportTicket.status == "Resolved"
        ).scalar() or 0
        high_priority = db.query(func.count(SupportTicket.ticket_id)).filter(
            SupportTicket.priority == "High",
            SupportTicket.status.notin_(("Resolved", "Closed")),
        ).scalar() or 0
        return {
            "total_tickets": int(total),
            "open_tickets": int(open_count),
            "in_progress": int(in_progress),
            "resolved_tickets": int(resolved),
            "high_priority_unresolved": int(high_priority),
        }
    finally:
        db.close()


@router.get("/api/admin/tickets")
def list_support_tickets(
    search: str | None = Query(default=None),
    category: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    status: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    admin: Employee = Depends(require_admin),
):
    if category and category not in SUPPORT_CATEGORIES:
        raise HTTPException(status_code=422, detail="Invalid ticket category filter.")
    if priority and priority not in SUPPORT_PRIORITIES:
        raise HTTPException(status_code=422, detail="Invalid ticket priority filter.")
    if status and status not in SUPPORT_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid ticket status filter.")

    db = SessionLocal()
    try:
        query = db.query(SupportTicket)
        if search and search.strip():
            term = f"%{search.strip()}%"
            employee_ids = [
                employee_id
                for (employee_id,) in (
                    db.query(Employee.employee_id)
                    .filter(
                        or_(
                            Employee.full_name.ilike(term),
                            Employee.email.ilike(term),
                            Employee.employee_code.ilike(term),
                        )
                    )
                    .all()
                )
            ]
            query = query.filter(
                or_(
                    SupportTicket.ticket_code.ilike(term),
                    SupportTicket.employee_id.in_(employee_ids),
                )
            )
        if category:
            query = query.filter(SupportTicket.category == category)
        if priority:
            query = query.filter(SupportTicket.priority == priority)
        if status:
            query = query.filter(SupportTicket.status == status)

        total = query.count()
        total_pages = max(1, (total + page_size - 1) // page_size)
        offset = (page - 1) * page_size
        tickets = (
            query.order_by(
                SupportTicket.created_at.desc(),
                SupportTicket.ticket_id.desc(),
            )
            .offset(offset)
            .limit(page_size)
            .all()
        )
        return {
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "tickets": [_serialize_ticket(db, ticket) for ticket in tickets],
        }
    finally:
        db.close()


@router.patch("/api/admin/tickets/{ticket_id}")
def update_support_ticket(
    ticket_id: int,
    payload: SupportTicketAdminUpdate,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        ticket = db.query(SupportTicket).filter(
            SupportTicket.ticket_id == ticket_id
        ).with_for_update().first()
        if not ticket:
            raise HTTPException(status_code=404, detail="Ticket not found.")

        if payload.assigned_to_employee_id is not None:
            assignee = db.query(Employee).filter(
                Employee.employee_id == payload.assigned_to_employee_id
            ).first()
            if not assignee:
                raise HTTPException(status_code=404, detail="Assigned employee not found.")
            if str(assignee.employment_status or "").strip().lower() != "active":
                raise HTTPException(
                    status_code=422,
                    detail="The assigned employee must be active.",
                )
            ticket.assigned_to_employee_id = assignee.employee_id

        if payload.status is not None:
            ticket.status = payload.status
            if payload.status in ("Open", "In Progress", "Closed"):
                ticket.reopen_requested = False

        db.commit()
        db.refresh(ticket)
        return {
            "status": "success",
            "message": "Support ticket updated successfully.",
            "ticket": _serialize_ticket(db, ticket),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Ticket update failed.")
    finally:
        db.close()


@router.post("/api/admin/tickets/{ticket_id}/replies", status_code=201)
def reply_to_support_ticket(
    ticket_id: int,
    payload: SupportTicketReplyCreate,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        ticket = db.query(SupportTicket).filter(
            SupportTicket.ticket_id == ticket_id
        ).with_for_update().first()
        if not ticket:
            raise HTTPException(status_code=404, detail="Ticket not found.")

        reply = SupportTicketReply(
            ticket_id=ticket.ticket_id,
            author_employee_id=admin.employee_id,
            message=payload.message,
        )
        db.add(reply)
        db.flush()
        db.commit()
        db.refresh(reply)
        db.refresh(ticket)
        return {
            "status": "success",
            "message": "Reply added successfully.",
            "reply": {
                "reply_id": reply.reply_id,
                "author_employee_id": reply.author_employee_id,
                "author_name": admin.full_name,
                "message": reply.message,
                "created_at": reply.created_at,
            },
            "ticket": _serialize_ticket(db, ticket),
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Reply submission failed.")
    finally:
        db.close()
