
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import (
    Notification,
    NotificationRead,
    Department,
    Employee,
)
from schemas import NotificationCreate
from routers.auth import get_current_employee, require_admin


router = APIRouter(prefix="/notifications", tags=["Notifications"])


# ----------------------------------------
# SHARED HELPERS
# ----------------------------------------

def notification_data(item):
    return {
        "notification_id": item.notification_id,
        "title": item.title,
        "message": item.message,
        "target_type": item.target_type,
        "department_id": item.department_id,
        "employee_id": item.employee_id,
        "created_at": item.created_at,
    }


def visible_notifications_query(db, employee):
    return db.query(Notification).filter(
        or_(
            Notification.target_type == "ALL",
            (
                (Notification.target_type == "DEPARTMENT")
                & (
                    Notification.department_id
                    == employee.department_id
                )
            ),
            (
                (Notification.target_type == "EMPLOYEE")
                & (
                    Notification.employee_id
                    == employee.employee_id
                )
            ),
        )
    )


# ----------------------------------------
# ADMIN: CREATE NOTIFICATION
# ----------------------------------------

@router.post("/", status_code=201)
def create_notification(
    notification: NotificationCreate,
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        target_type = notification.target_type.upper()

        if target_type == "ALL":
            if (
                notification.department_id is not None
                or notification.employee_id is not None
            ):
                raise HTTPException(
                    status_code=400,
                    detail="An ALL notification must not include a department or employee ID.",
                )

        elif target_type == "DEPARTMENT":
            if notification.department_id is None:
                raise HTTPException(
                    status_code=400,
                    detail="department_id is required for a department notification.",
                )

            if notification.employee_id is not None:
                raise HTTPException(
                    status_code=400,
                    detail="Do not provide employee_id for a department notification.",
                )

            department = db.query(Department).filter(
                Department.department_id == notification.department_id
            ).first()

            if not department:
                raise HTTPException(
                    status_code=404,
                    detail="Department not found",
                )

        elif target_type == "EMPLOYEE":
            if notification.employee_id is None:
                raise HTTPException(
                    status_code=400,
                    detail="employee_id is required for an individual notification.",
                )

            if notification.department_id is not None:
                raise HTTPException(
                    status_code=400,
                    detail="Do not provide department_id for an individual notification.",
                )

            employee = db.query(Employee).filter(
                Employee.employee_id == notification.employee_id
            ).first()

            if not employee:
                raise HTTPException(
                    status_code=404,
                    detail="Employee not found",
                )

        new_notification = Notification(
            title=notification.title,
            message=notification.message,
            target_type=target_type,
            department_id=notification.department_id,
            employee_id=notification.employee_id,
        )

        db.add(new_notification)
        db.commit()
        db.refresh(new_notification)

        return {
            "status": "success",
            "message": "Notification created successfully",
            "notification": notification_data(new_notification),
        }

    except HTTPException:
        db.rollback()
        raise

    finally:
        db.close()


# ----------------------------------------
# ADMIN: VIEW ALL NOTIFICATIONS
# ----------------------------------------

@router.get("/")
def get_all_notifications(
    current_employee: Employee = Depends(require_admin),
):
    db = SessionLocal()

    try:
        notifications = (
            db.query(Notification)
            .order_by(Notification.created_at.desc())
            .all()
        )

        return {
            "notifications": [
                notification_data(item)
                for item in notifications
            ],
            "total": len(notifications),
        }

    finally:
        db.close()


# ----------------------------------------
# EMPLOYEE: VIEW RELEVANT NOTIFICATIONS
# ----------------------------------------

@router.get("/me")
def get_my_notifications(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        notifications = (
            visible_notifications_query(db, current_employee)
            .order_by(Notification.created_at.desc())
            .all()
        )

        notification_ids = [
            item.notification_id for item in notifications
        ]

        read_receipts = []

        if notification_ids:
            read_receipts = (
                db.query(NotificationRead)
                .filter(
                    NotificationRead.employee_id
                    == current_employee.employee_id,
                    NotificationRead.notification_id.in_(
                        notification_ids
                    ),
                )
                .all()
            )

        read_map = {
            item.notification_id: item.read_at
            for item in read_receipts
        }

        result = []

        for item in notifications:
            read_at = read_map.get(item.notification_id)

            result.append({
                **notification_data(item),
                "is_read": read_at is not None,
                "read_at": read_at,
            })

        unread_count = sum(
            1 for item in result if not item["is_read"]
        )

        return {
            "notifications": result,
            "total": len(result),
            "unread_count": unread_count,
        }

    finally:
        db.close()


# ----------------------------------------
# EMPLOYEE: MARK NOTIFICATION AS READ
# ----------------------------------------

@router.post("/{notification_id}/read")
def mark_notification_as_read(
    notification_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()

    try:
        notification = (
            visible_notifications_query(db, current_employee)
            .filter(
                Notification.notification_id == notification_id
            )
            .first()
        )

        if not notification:
            raise HTTPException(
                status_code=404,
                detail="Notification not found",
            )

        existing_receipt = db.query(NotificationRead).filter(
            NotificationRead.notification_id == notification_id,
            NotificationRead.employee_id == current_employee.employee_id,
        ).first()

        if existing_receipt:
            return {
                "status": "success",
                "message": "Notification already marked as read",
                "notification_id": notification_id,
                "is_read": True,
                "read_at": existing_receipt.read_at,
            }

        receipt = NotificationRead(
            notification_id=notification_id,
            employee_id=current_employee.employee_id,
        )

        db.add(receipt)

        try:
            db.commit()
            db.refresh(receipt)

        except IntegrityError:
            db.rollback()

            existing_receipt = db.query(NotificationRead).filter(
                NotificationRead.notification_id == notification_id,
                NotificationRead.employee_id == current_employee.employee_id,
            ).first()

            if not existing_receipt:
                raise

            return {
                "status": "success",
                "message": "Notification already marked as read",
                "notification_id": notification_id,
                "is_read": True,
                "read_at": existing_receipt.read_at,
            }

        return {
            "status": "success",
            "message": "Notification marked as read",
            "notification_id": notification_id,
            "is_read": True,
            "read_at": receipt.read_at,
        }

    except HTTPException:
        db.rollback()
        raise

    finally:
        db.close()
