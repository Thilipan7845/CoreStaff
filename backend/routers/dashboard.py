
from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, text

from database import SessionLocal
from models import (
    Employee,
    Department,
    Role,
    Notification,
    NotificationRead,
    Suggestion,
    LeaveApplication,
    LeaveRecord,
)
from routers.auth import get_current_employee


router = APIRouter(prefix="/dashboard", tags=["Dashboard"])

IST = ZoneInfo("Asia/Kolkata")


@router.get("/")
def get_dashboard(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        employee = db.query(Employee).filter(
            Employee.employee_id == current_employee.employee_id
        ).first()

        if not employee:
            raise HTTPException(
                status_code=404,
                detail="Employee not found",
            )

        department = None
        role = None

        if employee.department_id:
            department = db.query(Department).filter(
                Department.department_id == employee.department_id
            ).first()

        if employee.role_id:
            role = db.query(Role).filter(
                Role.role_id == employee.role_id
            ).first()

        suggestion_rows = db.execute(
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
            {"employee_id": employee.employee_id},
        ).mappings().all()

        notification_query = db.query(Notification).filter(
            or_(
                Notification.target_type == "ALL",
                (
                    (Notification.target_type == "DEPARTMENT")
                    & (Notification.department_id == employee.department_id)
                ),
                (
                    (Notification.target_type == "EMPLOYEE")
                    & (Notification.employee_id == employee.employee_id)
                ),
            )
        )

        all_notifications = (
            notification_query
            .order_by(Notification.created_at.desc())
            .all()
        )

        notification_ids = [
            item.notification_id for item in all_notifications
        ]

        read_receipts = []

        if notification_ids:
            read_receipts = db.query(NotificationRead).filter(
                NotificationRead.employee_id == employee.employee_id,
                NotificationRead.notification_id.in_(notification_ids),
            ).all()

        read_map = {
            item.notification_id: item.read_at
            for item in read_receipts
        }

        unread_count = sum(
            1 for item in all_notifications
            if item.notification_id not in read_map
        )

        today = datetime.now(IST).date()
        year_start = date(today.year, 1, 1)

        applications = db.query(LeaveApplication).filter(
            LeaveApplication.employee_id == employee.employee_id
        ).all()

        approved_leave_days = db.query(LeaveRecord).filter(
            LeaveRecord.employee_id == employee.employee_id,
            LeaveRecord.status == "APPROVED",
            LeaveRecord.leave_date >= year_start,
            LeaveRecord.leave_date <= today,
        ).count()

        leave_summary = {
            "year": today.year,
            "approved_leave_days": approved_leave_days,
            "total_requests": len(applications),
            "pending_requests": sum(
                item.status == "PENDING" for item in applications
            ),
            "approved_requests": sum(
                item.status == "APPROVED" for item in applications
            ),
            "rejected_requests": sum(
                item.status == "REJECTED" for item in applications
            ),
            "cancelled_requests": sum(
                item.status == "CANCELLED" for item in applications
            ),
        }

        first_name = (
            employee.full_name.strip().split()[0]
            if employee.full_name and employee.full_name.strip()
            else "Employee"
        )

        return {
            "status": "success",
            "welcome_message": f"Welcome, {first_name}!",
            "current_date": today,

            "employee": {
                "employee_id": employee.employee_id,
                "employee_code": employee.employee_code,
                "full_name": employee.full_name,
                "email": employee.email,
                "phone": employee.phone,
                "department": (
                    department.department_name if department else None
                ),
                "role": role.role_name if role else None,
                "designation": employee.designation,
                "joining_date": employee.joining_date,
                "employment_status": employee.employment_status,
            },

            "suggestions": [
                {
                    "suggestion_id": item["suggestion_id"],
                    "title": item["title"],
                    "message": item["message"],
                    "status": item["status"],
                    "created_at": item["created_at"],
                    "admin_reply": item["admin_reply"],
                    "replied_at": item["replied_at"],
                }
                for item in suggestion_rows
            ],

            "suggestions_total": len(suggestion_rows),

            "notifications": [
                {
                    "notification_id": item.notification_id,
                    "title": item.title,
                    "message": item.message,
                    "target_type": item.target_type,
                    "created_at": item.created_at,
                    "is_read": item.notification_id in read_map,
                    "read_at": read_map.get(item.notification_id),
                }
                for item in all_notifications[:10]
            ],

            "notifications_total": len(all_notifications),
            "unread_count": unread_count,
            "leave_summary": leave_summary,
        }

    finally:
        db.close()
