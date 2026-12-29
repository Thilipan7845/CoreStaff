from datetime import datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import Employee, Project, ProjectAssignment, Role
from routers.auth import get_current_employee, require_admin
from schemas import (
    PROJECT_PRIORITIES,
    PROJECT_STATUSES,
    ProjectAssign,
    ProjectCreate,
    ProjectProgressUpdate,
    ProjectUpdate,
)


router = APIRouter(tags=["Projects"])


def _today():
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()


def _is_admin_role(role):
    return bool(role and str(role.role_name or "").strip().lower() == "admin")


def _active_assignable_employees(db, employee_ids):
    rows = (
        db.query(Employee, Role)
        .outerjoin(Role, Role.role_id == Employee.role_id)
        .filter(
            Employee.employee_id.in_(employee_ids),
            func.lower(func.trim(Employee.employment_status)) == "active",
        )
        .with_for_update()
        .all()
    )
    employees = {
        employee.employee_id: (employee, role)
        for employee, role in rows
        if not _is_admin_role(role)
    }
    if len(employees) != len(set(employee_ids)):
        raise HTTPException(
            status_code=422,
            detail="Assignments require active, non-administrator employees.",
        )
    return employees


def _assignment_role(role):
    return str(role.role_name).strip() if role and role.role_name else "Contributor"


def _assignment_rows(db, project_ids):
    assignments_by_project = {project_id: [] for project_id in project_ids}
    if not project_ids:
        return assignments_by_project

    rows = (
        db.query(ProjectAssignment, Employee, Role)
        .join(Employee, Employee.employee_id == ProjectAssignment.employee_id)
        .outerjoin(Role, Role.role_id == Employee.role_id)
        .filter(ProjectAssignment.project_id.in_(project_ids))
        .order_by(ProjectAssignment.assigned_at, ProjectAssignment.id)
        .all()
    )
    for assignment, employee, role in rows:
        assignments_by_project[assignment.project_id].append({
            "id": assignment.id,
            "employee_id": employee.employee_id,
            "employee_code": employee.employee_code,
            "employee_name": employee.full_name,
            "email": employee.email,
            "assigned_role": assignment.assigned_role or _assignment_role(role),
            "assigned_at": assignment.assigned_at,
            "progress": float(assignment.progress or 0),
            "remarks": assignment.remarks,
        })
    return assignments_by_project


def _serialize_projects(db, projects):
    project_ids = [project.id for project in projects]
    assignments_by_project = _assignment_rows(db, project_ids)
    result = []
    for project in projects:
        assignments = assignments_by_project[project.id]
        progress = (
            round(sum(item["progress"] for item in assignments) / len(assignments), 1)
            if assignments else 0
        )
        result.append({
            "id": project.id,
            "project_name": project.project_name,
            "description": project.description,
            "category": project.category,
            "start_date": project.start_date,
            "end_date": project.end_date,
            "deadline": project.end_date,
            "priority": project.priority,
            "status": project.status,
            "created_at": project.created_at,
            "assignments": assignments,
            "average_progress": progress,
            "overdue": project.end_date < _today() and project.status != "Completed",
        })
    return result


def _get_project(db, project_id):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.get("/admin/projects/assignable-employees")
def get_assignable_employees(admin: Employee = Depends(require_admin)):
    db = SessionLocal()
    try:
        rows = (
            db.query(Employee, Role)
            .outerjoin(Role, Role.role_id == Employee.role_id)
            .filter(
                func.lower(func.trim(Employee.employment_status)) == "active",
                or_(
                    Role.role_id.is_(None),
                    func.lower(func.trim(Role.role_name)) != "admin",
                ),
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


@router.get("/admin/projects")
def list_projects(
    status: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    admin: Employee = Depends(require_admin),
):
    if status and status not in PROJECT_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid project status filter.")
    if priority and priority not in PROJECT_PRIORITIES:
        raise HTTPException(status_code=422, detail="Invalid project priority filter.")

    db = SessionLocal()
    try:
        query = db.query(Project)
        if status:
            query = query.filter(Project.status == status)
        if priority:
            query = query.filter(Project.priority == priority)
        projects = query.order_by(Project.created_at.desc(), Project.id.desc()).all()
        return {"total": len(projects), "projects": _serialize_projects(db, projects)}
    finally:
        db.close()


@router.post("/admin/projects", status_code=201)
def create_project(
    payload: ProjectCreate,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        assignable = _active_assignable_employees(db, payload.assigned_employee_ids)
        project = Project(
            project_name=payload.project_name,
            description=payload.description,
            category=payload.category,
            start_date=payload.start_date,
            end_date=payload.end_date,
            priority=payload.priority,
            status=payload.status,
        )
        db.add(project)
        db.flush()
        for employee_id in payload.assigned_employee_ids:
            employee, role = assignable[employee_id]
            db.add(ProjectAssignment(
                project_id=project.id,
                employee_id=employee.employee_id,
                assigned_role=_assignment_role(role),
            ))
        db.commit()
        db.refresh(project)
        return {
            "message": "Project created successfully.",
            "project": _serialize_projects(db, [project])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="The project or one of its employee assignments conflicts with existing data.",
        )
    finally:
        db.close()


@router.get("/admin/projects/{project_id}")
def get_project(
    project_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        project = _get_project(db, project_id)
        return {"project": _serialize_projects(db, [project])[0]}
    finally:
        db.close()


@router.put("/admin/projects/{project_id}")
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    admin: Employee = Depends(require_admin),
):
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No project changes supplied.")

    db = SessionLocal()
    try:
        project = (
            db.query(Project)
            .filter(Project.id == project_id)
            .with_for_update()
            .first()
        )
        if not project:
            raise HTTPException(status_code=404, detail="Project not found")
        if any(
            updates.get(field) is None
            for field in ("project_name", "description", "category", "start_date", "end_date", "priority", "status")
            if field in updates
        ):
            raise HTTPException(status_code=422, detail="Project fields cannot be empty.")

        start_date = updates.get("start_date", project.start_date)
        end_date = updates.get("end_date", project.end_date)
        if end_date < start_date:
            raise HTTPException(
                status_code=422,
                detail="Deadline cannot be earlier than the start date.",
            )

        for field, value in updates.items():
            setattr(project, field, value)
        db.commit()
        db.refresh(project)
        return {
            "message": "Project updated successfully.",
            "project": _serialize_projects(db, [project])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="The project update conflicts with existing data.")
    finally:
        db.close()


@router.delete("/admin/projects/{project_id}")
def delete_project(
    project_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        project = _get_project(db, project_id)
        db.delete(project)
        db.commit()
        return {"message": "Project deleted successfully.", "project_id": project_id}
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="The project could not be deleted.")
    finally:
        db.close()


@router.post("/admin/projects/{project_id}/assign")
def assign_project_employees(
    project_id: int,
    payload: ProjectAssign,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        _get_project(db, project_id)
        assignable = _active_assignable_employees(db, payload.employee_ids)
        existing_ids = {
            employee_id
            for (employee_id,) in (
                db.query(ProjectAssignment.employee_id)
                .filter(
                    ProjectAssignment.project_id == project_id,
                    ProjectAssignment.employee_id.in_(payload.employee_ids),
                )
                .all()
            )
        }
        if existing_ids:
            raise HTTPException(
                status_code=409,
                detail="One or more employees are already assigned to this project.",
            )
        for employee_id in payload.employee_ids:
            employee, role = assignable[employee_id]
            db.add(ProjectAssignment(
                project_id=project_id,
                employee_id=employee.employee_id,
                assigned_role=_assignment_role(role),
            ))
        db.commit()
        project = _get_project(db, project_id)
        return {
            "message": "Employees assigned successfully.",
            "project": _serialize_projects(db, [project])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="One or more employee assignments already exist.",
        )
    finally:
        db.close()


@router.delete("/admin/projects/{project_id}/employees/{employee_id}")
def unassign_project_employee(
    project_id: int,
    employee_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        _get_project(db, project_id)
        assignment = (
            db.query(ProjectAssignment)
            .filter(
                ProjectAssignment.project_id == project_id,
                ProjectAssignment.employee_id == employee_id,
            )
            .first()
        )
        if not assignment:
            raise HTTPException(status_code=404, detail="Project assignment not found.")
        db.delete(assignment)
        db.commit()
        project = _get_project(db, project_id)
        return {
            "message": "Employee unassigned successfully.",
            "project": _serialize_projects(db, [project])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@router.get("/employee/projects")
def list_my_projects(current_employee: Employee = Depends(get_current_employee)):
    db = SessionLocal()
    try:
        rows = (
            db.query(ProjectAssignment, Project)
            .join(Project, Project.id == ProjectAssignment.project_id)
            .filter(ProjectAssignment.employee_id == current_employee.employee_id)
            .order_by(Project.end_date, Project.id)
            .all()
        )
        return {
            "projects": [
                {
                    "id": project.id,
                    "project_name": project.project_name,
                    "description": project.description,
                    "category": project.category,
                    "assigned_date": assignment.assigned_at,
                    "start_date": project.start_date,
                    "end_date": project.end_date,
                    "deadline": project.end_date,
                    "priority": project.priority,
                    "status": project.status,
                    "overdue": project.end_date < _today() and project.status != "Completed",
                    "progress": float(assignment.progress or 0),
                    "remarks": assignment.remarks,
                }
                for assignment, project in rows
            ]
        }
    finally:
        db.close()


@router.patch("/employee/projects/{project_id}/progress")
def update_my_project_progress(
    project_id: int,
    payload: ProjectProgressUpdate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        assignment = (
            db.query(ProjectAssignment)
            .filter(
                ProjectAssignment.project_id == project_id,
                ProjectAssignment.employee_id == current_employee.employee_id,
            )
            .with_for_update()
            .first()
        )
        if not assignment:
            raise HTTPException(status_code=404, detail="Assigned project not found.")
        assignment.progress = payload.progress
        assignment.remarks = payload.remarks
        db.commit()
        return {
            "message": "Project progress updated successfully.",
            "project_id": project_id,
            "progress": float(assignment.progress),
            "remarks": assignment.remarks,
        }
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()
