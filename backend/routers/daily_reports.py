from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import (
    DailyWorkReport,
    Employee,
    Project,
    ProjectAssignment,
)
from routers.auth import get_current_employee, require_admin
from schemas import DailyWorkReportCreate


router = APIRouter(tags=["Daily Work Reports"])
IST = ZoneInfo("Asia/Kolkata")


def _today():
    return datetime.now(IST).date()


def _serialize_report(db, report):
    employee = db.query(Employee).filter(
        Employee.employee_id == report.employee_id
    ).first()
    project = None
    if report.project_id is not None:
        project = db.query(Project).filter(Project.id == report.project_id).first()

    return {
        "report_id": report.report_id,
        "employee_id": report.employee_id,
        "employee_name": employee.full_name if employee else None,
        "employee_code": employee.employee_code if employee else None,
        "project_id": report.project_id,
        "project_name": (
            project.project_name if project else "General Work / Other"
        ),
        "report_date": report.report_date,
        "work_completed": report.work_completed,
        "created_at": report.created_at,
    }


@router.get("/api/employee/daily-work-reports/projects")
def get_daily_report_projects(
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        rows = (
            db.query(ProjectAssignment, Project)
            .join(Project, Project.id == ProjectAssignment.project_id)
            .filter(ProjectAssignment.employee_id == current_employee.employee_id)
            .order_by(Project.project_name, Project.id)
            .all()
        )
        projects = [
            {
                "id": project.id,
                "project_name": project.project_name,
            }
            for _assignment, project in rows
        ]
        return {
            "projects": projects,
            "allow_general_work": len(projects) == 0,
        }
    finally:
        db.close()


@router.post("/api/employee/daily-work-reports", status_code=201)
def submit_daily_work_report(
    payload: DailyWorkReportCreate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        existing = (
            db.query(DailyWorkReport)
            .filter(
                DailyWorkReport.employee_id == current_employee.employee_id,
                DailyWorkReport.idempotency_key == payload.idempotency_key,
            )
            .first()
        )
        if existing:
            return {
                "status": "success",
                "message": "Daily Work Report submitted successfully.",
                "report": _serialize_report(db, existing),
            }

        assigned_projects = (
            db.query(ProjectAssignment)
            .filter(
                ProjectAssignment.employee_id == current_employee.employee_id
            )
            .all()
        )

        if payload.project_id is None:
            if assigned_projects:
                raise HTTPException(
                    status_code=422,
                    detail="Select one of your assigned projects.",
                )
        else:
            assigned = any(
                assignment.project_id == payload.project_id
                for assignment in assigned_projects
            )
            if not assigned:
                raise HTTPException(
                    status_code=403,
                    detail="You can only submit reports for your assigned projects.",
                )

        report = DailyWorkReport(
            employee_id=current_employee.employee_id,
            project_id=payload.project_id,
            report_date=_today(),
            work_completed=payload.work_completed,
            idempotency_key=payload.idempotency_key,
        )
        db.add(report)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            existing = (
                db.query(DailyWorkReport)
                .filter(
                    DailyWorkReport.employee_id == current_employee.employee_id,
                    DailyWorkReport.idempotency_key == payload.idempotency_key,
                )
                .first()
            )
            if existing:
                return {
                    "status": "success",
                    "message": "Daily Work Report submitted successfully.",
                    "report": _serialize_report(db, existing),
                }
            raise

        db.commit()
        db.refresh(report)
        return {
            "status": "success",
            "message": "Daily Work Report submitted successfully.",
            "report": _serialize_report(db, report),
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This report submission is already in progress.",
        )
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="Report submission failed.")
    finally:
        db.close()


@router.get("/api/admin/daily-work-reports")
def list_daily_work_reports(
    employee_id: int | None = Query(default=None, gt=0),
    from_date: str | None = Query(default=None),
    to_date: str | None = Query(default=None),
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        from datetime import date

        try:
            start = date.fromisoformat(from_date) if from_date else None
            end = date.fromisoformat(to_date) if to_date else None
        except ValueError:
            raise HTTPException(
                status_code=422,
                detail="Date filters must use YYYY-MM-DD.",
            )
        if start and end and end < start:
            raise HTTPException(
                status_code=422,
                detail="The end date cannot be earlier than the start date.",
            )

        query = db.query(DailyWorkReport)
        if employee_id is not None:
            query = query.filter(DailyWorkReport.employee_id == employee_id)
        if start:
            query = query.filter(DailyWorkReport.report_date >= start)
        if end:
            query = query.filter(DailyWorkReport.report_date <= end)

        reports = query.order_by(
            DailyWorkReport.report_date.desc(),
            DailyWorkReport.created_at.desc(),
            DailyWorkReport.report_id.desc(),
        ).all()
        return {
            "total": len(reports),
            "reports": [_serialize_report(db, report) for report in reports],
        }
    finally:
        db.close()
