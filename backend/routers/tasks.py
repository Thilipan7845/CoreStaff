from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import (
    Employee,
    Project,
    ProjectAssignment,
    Role,
    Task,
    TaskDailyUpdate,
)
from routers.auth import get_current_employee, require_admin
from schemas import (
    TASK_PRIORITIES,
    TASK_STATUSES,
    EmployeeTaskProgressUpdate,
    TaskAdminUpdate,
    TaskCreate,
    TaskDailyUpdateCreate,
)


router = APIRouter(tags=["Tasks"])


def _today():
    return datetime.now(ZoneInfo("Asia/Kolkata")).date()


def _is_admin_role(role):
    return bool(role and str(role.role_name or "").strip().lower() == "admin")


def _validate_status_progress_consistency(status: str, progress: int):
    if status == "Completed" and progress != 100:
        raise HTTPException(
            status_code=422,
            detail="Completed tasks must have 100% progress.",
        )
    if status == "To Do" and progress > 0:
        raise HTTPException(
            status_code=422,
            detail="Tasks with progress above 0% cannot remain in To Do status.",
        )


def _validate_project_and_assignee(db, project_id: int, employee_id: int):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Selected project not found.")

    row = (
        db.query(Employee, Role)
        .outerjoin(Role, Role.role_id == Employee.role_id)
        .filter(Employee.employee_id == employee_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Assigned employee not found.")

    employee, role = row
    if str(employee.employment_status or "").strip().lower() != "active" or _is_admin_role(role):
        raise HTTPException(
            status_code=422,
            detail="Tasks can only be assigned to active, non-administrator employees.",
        )

    assignment = (
        db.query(ProjectAssignment)
        .filter(
            ProjectAssignment.project_id == project_id,
            ProjectAssignment.employee_id == employee_id,
        )
        .first()
    )
    if not assignment:
        raise HTTPException(
            status_code=422,
            detail="The selected employee is not assigned to this project.",
        )

    return project, employee


def _serialize_tasks(db, tasks):
    if not tasks:
        return []

    project_ids = {t.project_id for t in tasks}
    employee_ids = {t.assigned_employee_id for t in tasks}
    task_ids = [t.task_id for t in tasks]

    projects = {
        p.id: p
        for p in db.query(Project).filter(Project.id.in_(project_ids)).all()
    }
    employees = {
        e.employee_id: e
        for e in db.query(Employee).filter(Employee.employee_id.in_(employee_ids)).all()
    }

    update_counts = {
        task_id: count
        for task_id, count in (
            db.query(TaskDailyUpdate.task_id, func.count(TaskDailyUpdate.update_id))
            .filter(TaskDailyUpdate.task_id.in_(task_ids))
            .group_by(TaskDailyUpdate.task_id)
            .all()
        )
    }

    today = _today()
    serialized = []
    for task in tasks:
        project = projects.get(task.project_id)
        employee = employees.get(task.assigned_employee_id)
        serialized.append({
            "task_id": task.task_id,
            "task_title": task.task_title,
            "project_id": task.project_id,
            "project_name": project.project_name if project else None,
            "description": task.description,
            "assigned_employee_id": task.assigned_employee_id,
            "employee_name": employee.full_name if employee else None,
            "employee_code": employee.employee_code if employee else None,
            "employee_email": employee.email if employee else None,
            "assigned_date": task.assigned_date,
            "due_date": task.due_date,
            "priority": task.priority,
            "status": task.status,
            "progress": int(task.progress or 0),
            "overdue": task.due_date < today and task.status != "Completed",
            "updates_count": int(update_counts.get(task.task_id, 0)),
            "created_at": task.created_at,
            "updated_at": task.updated_at,
        })
    return serialized


def _serialize_updates(db, task: Task, updates):
    project = db.query(Project).filter(Project.id == task.project_id).first()
    employee_ids = {u.employee_id for u in updates} | {task.assigned_employee_id}
    employees = {
        e.employee_id: e
        for e in db.query(Employee).filter(Employee.employee_id.in_(employee_ids)).all()
    }

    return [
        {
            "update_id": u.update_id,
            "task_id": u.task_id,
            "task_title": task.task_title,
            "project_name": project.project_name if project else None,
            "employee_id": u.employee_id,
            "employee_name": employees[u.employee_id].full_name if u.employee_id in employees else None,
            "employee_code": employees[u.employee_id].employee_code if u.employee_id in employees else None,
            "update_date": u.update_date,
            "work_completed": u.work_completed,
            "progress_percentage": int(u.progress_percentage),
            "challenges": u.challenges,
            "next_plan": u.next_plan,
            "created_at": u.created_at,
        }
        for u in updates
    ]


def _compute_statistics(db):
    today = _today()
    total_tasks = db.query(func.count(Task.task_id)).scalar() or 0
    completed_tasks = (
        db.query(func.count(Task.task_id))
        .filter(Task.status == "Completed")
        .scalar()
        or 0
    )
    in_progress_tasks = (
        db.query(func.count(Task.task_id))
        .filter(Task.status == "In Progress")
        .scalar()
        or 0
    )
    overdue_tasks = (
        db.query(func.count(Task.task_id))
        .filter(Task.due_date < today, Task.status != "Completed")
        .scalar()
        or 0
    )
    return {
        "total_tasks": int(total_tasks),
        "completed_tasks": int(completed_tasks),
        "in_progress_tasks": int(in_progress_tasks),
        "overdue_tasks": int(overdue_tasks),
    }


# =========================================================
# ADMIN TASK ENDPOINTS
# =========================================================


@router.get("/api/admin/tasks/projects/{project_id}/employees")
def get_project_eligible_employees(
    project_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        project = db.query(Project).filter(Project.id == project_id).first()
        if not project:
            raise HTTPException(status_code=404, detail="Project not found.")

        rows = (
            db.query(Employee, Role)
            .join(ProjectAssignment, ProjectAssignment.employee_id == Employee.employee_id)
            .outerjoin(Role, Role.role_id == Employee.role_id)
            .filter(
                ProjectAssignment.project_id == project_id,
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
            "project_id": project_id,
            "employees": [
                {
                    "employee_id": emp.employee_id,
                    "employee_code": emp.employee_code,
                    "full_name": emp.full_name,
                    "email": emp.email,
                    "role": role.role_name if role else None,
                }
                for emp, role in rows
            ],
        }
    finally:
        db.close()


@router.get("/api/admin/tasks/statistics")
def get_admin_task_statistics(admin: Employee = Depends(require_admin)):
    db = SessionLocal()
    try:
        return {"statistics": _compute_statistics(db)}
    finally:
        db.close()


@router.get("/api/admin/tasks")
def list_admin_tasks(
    employee_id: int | None = Query(default=None, gt=0),
    project_id: int | None = Query(default=None, gt=0),
    priority: str | None = Query(default=None),
    status: str | None = Query(default=None),
    deadline: date | None = Query(default=None),
    search: str | None = Query(default=None, max_length=150),
    admin: Employee = Depends(require_admin),
):
    if priority and priority not in TASK_PRIORITIES:
        raise HTTPException(status_code=422, detail="Invalid task priority filter.")
    if status and status not in TASK_STATUSES:
        raise HTTPException(status_code=422, detail="Invalid task status filter.")

    db = SessionLocal()
    try:
        query = (
            db.query(Task)
            .join(Project, Project.id == Task.project_id)
            .join(Employee, Employee.employee_id == Task.assigned_employee_id)
        )
        if employee_id is not None:
            query = query.filter(Task.assigned_employee_id == employee_id)
        if project_id is not None:
            query = query.filter(Task.project_id == project_id)
        if priority:
            query = query.filter(Task.priority == priority)
        if status:
            query = query.filter(Task.status == status)
        if deadline is not None:
            query = query.filter(Task.due_date == deadline)
        if search and search.strip():
            term = f"%{search.strip()}%"
            filters = [
                Task.task_title.ilike(term),
                Project.project_name.ilike(term),
                Employee.full_name.ilike(term),
                Employee.employee_code.ilike(term),
            ]
            if search.strip().isdigit():
                filters.append(Task.task_id == int(search.strip()))
            query = query.filter(or_(*filters))

        tasks = query.order_by(Task.due_date.asc(), Task.task_id.desc()).all()
        return {
            "total": len(tasks),
            "statistics": _compute_statistics(db),
            "tasks": _serialize_tasks(db, tasks),
        }
    finally:
        db.close()


@router.post("/api/admin/tasks", status_code=201)
def create_admin_task(
    payload: TaskCreate,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        assigned_date = _today()
        if payload.due_date < assigned_date:
            raise HTTPException(
                status_code=422,
                detail="Due Date cannot be earlier than the assigned date.",
            )

        _validate_project_and_assignee(
            db, payload.project_id, payload.assigned_employee_id
        )

        task = Task(
            task_title=payload.task_title,
            project_id=payload.project_id,
            description=payload.description,
            assigned_employee_id=payload.assigned_employee_id,
            assigned_date=assigned_date,
            due_date=payload.due_date,
            priority=payload.priority,
            status=payload.status,
            progress=payload.progress,
        )
        db.add(task)
        db.commit()
        db.refresh(task)
        return {
            "message": "Task created and assigned successfully.",
            "task": _serialize_tasks(db, [task])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Task could not be created due to a data constraint conflict.",
        )
    finally:
        db.close()


@router.patch("/api/admin/tasks/{task_id}")
def update_admin_task(
    task_id: int,
    payload: TaskAdminUpdate,
    admin: Employee = Depends(require_admin),
):
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No task changes supplied.")

    db = SessionLocal()
    try:
        task = (
            db.query(Task)
            .filter(Task.task_id == task_id)
            .with_for_update()
            .first()
        )
        if not task:
            raise HTTPException(status_code=404, detail="Task not found.")

        if any(
            updates.get(field) is None
            for field in (
                "task_title",
                "project_id",
                "description",
                "assigned_employee_id",
                "due_date",
                "priority",
                "status",
                "progress",
            )
            if field in updates
        ):
            raise HTTPException(status_code=422, detail="Task fields cannot be empty.")

        next_project_id = updates.get("project_id", task.project_id)
        next_employee_id = updates.get(
            "assigned_employee_id", task.assigned_employee_id
        )
        next_due_date = updates.get("due_date", task.due_date)
        next_status = updates.get("status", task.status)
        next_progress = updates.get("progress", task.progress)

        if next_due_date < task.assigned_date:
            raise HTTPException(
                status_code=422,
                detail="Due Date cannot be earlier than the task's assigned date.",
            )

        _validate_status_progress_consistency(next_status, next_progress)
        _validate_project_and_assignee(db, next_project_id, next_employee_id)

        for field, value in updates.items():
            setattr(task, field, value)

        db.commit()
        db.refresh(task)
        return {
            "message": "Task updated successfully.",
            "task": _serialize_tasks(db, [task])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Task update conflicts with existing data.",
        )
    finally:
        db.close()


@router.delete("/api/admin/tasks/{task_id}")
def delete_admin_task(
    task_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        task = (
            db.query(Task)
            .filter(Task.task_id == task_id)
            .with_for_update()
            .first()
        )
        if not task:
            raise HTTPException(status_code=404, detail="Task not found.")

        db.query(TaskDailyUpdate).filter(
            TaskDailyUpdate.task_id == task_id
        ).delete(synchronize_session=False)
        db.delete(task)
        db.commit()
        return {"message": "Task deleted successfully.", "task_id": task_id}
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@router.get("/api/admin/tasks/{task_id}/updates")
def get_admin_task_updates(
    task_id: int,
    admin: Employee = Depends(require_admin),
):
    db = SessionLocal()
    try:
        task = db.query(Task).filter(Task.task_id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found.")

        updates = (
            db.query(TaskDailyUpdate)
            .filter(TaskDailyUpdate.task_id == task_id)
            .order_by(TaskDailyUpdate.update_date.desc(), TaskDailyUpdate.created_at.desc())
            .all()
        )
        return {
            "task": _serialize_tasks(db, [task])[0],
            "total": len(updates),
            "updates": _serialize_updates(db, task, updates),
        }
    finally:
        db.close()


# =========================================================
# EMPLOYEE TASK ENDPOINTS
# =========================================================


def _get_owned_task_or_error(db, task_id: int, employee_id: int, lock: bool = False):
    query = db.query(Task).filter(Task.task_id == task_id)
    if lock:
        query = query.with_for_update()
    task = query.first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")
    if task.assigned_employee_id != employee_id:
        raise HTTPException(
            status_code=403,
            detail="You are not authorized to access or modify another employee's task.",
        )
    return task


@router.get("/api/employee/tasks")
def list_my_tasks(current_employee: Employee = Depends(get_current_employee)):
    db = SessionLocal()
    try:
        tasks = (
            db.query(Task)
            .filter(Task.assigned_employee_id == current_employee.employee_id)
            .order_by(Task.due_date.asc(), Task.task_id.desc())
            .all()
        )
        return {
            "total": len(tasks),
            "tasks": _serialize_tasks(db, tasks),
        }
    finally:
        db.close()


@router.patch("/api/employee/tasks/{task_id}/progress")
def update_my_task_progress(
    task_id: int,
    payload: EmployeeTaskProgressUpdate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        task = _get_owned_task_or_error(
            db, task_id, current_employee.employee_id, lock=True
        )
        _validate_status_progress_consistency(payload.status, payload.progress)

        task.status = payload.status
        task.progress = payload.progress
        db.commit()
        db.refresh(task)
        return {
            "message": "Task progress updated successfully.",
            "task": _serialize_tasks(db, [task])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


@router.get("/api/employee/tasks/{task_id}/updates")
def list_my_task_updates(
    task_id: int,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        task = _get_owned_task_or_error(db, task_id, current_employee.employee_id)
        updates = (
            db.query(TaskDailyUpdate)
            .filter(TaskDailyUpdate.task_id == task_id)
            .order_by(TaskDailyUpdate.update_date.desc(), TaskDailyUpdate.created_at.desc())
            .all()
        )
        return {
            "task": _serialize_tasks(db, [task])[0],
            "total": len(updates),
            "updates": _serialize_updates(db, task, updates),
        }
    finally:
        db.close()


@router.post("/api/employee/tasks/{task_id}/updates", status_code=201)
def submit_my_task_daily_update(
    task_id: int,
    payload: TaskDailyUpdateCreate,
    current_employee: Employee = Depends(get_current_employee),
):
    db = SessionLocal()
    try:
        task = _get_owned_task_or_error(
            db, task_id, current_employee.employee_id, lock=True
        )
        update_date = _today()

        daily_update = TaskDailyUpdate(
            task_id=task.task_id,
            employee_id=current_employee.employee_id,
            update_date=update_date,
            work_completed=payload.work_completed,
            progress_percentage=payload.progress_percentage,
            challenges=payload.challenges,
            next_plan=payload.next_plan,
        )
        db.add(daily_update)

        # Synchronize task progress and status cleanly
        task.progress = payload.progress_percentage
        if payload.mark_completed:
            task.status = "Completed"
        elif task.status == "To Do" and payload.progress_percentage > 0:
            task.status = "In Progress"
        elif task.status == "Completed" and payload.progress_percentage < 100:
            task.status = "In Progress"

        db.commit()
        db.refresh(task)
        db.refresh(daily_update)

        return {
            "message": "Daily work progress submitted successfully.",
            "task": _serialize_tasks(db, [task])[0],
            "update": _serialize_updates(db, task, [daily_update])[0],
        }
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Could not save daily progress update.",
        )
    finally:
        db.close()
