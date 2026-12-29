
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import Department, Role, Employee
from schemas import (
    DepartmentCreate,
    DepartmentUpdate,
    RoleCreate,
    RoleUpdate
)
from routers.auth import get_current_employee, require_admin


router = APIRouter(tags=["Departments and Roles"])


# --------------------------------
# VIEW DEPARTMENTS
# --------------------------------

@router.get("/departments")
def get_departments(
    current_employee: Employee = Depends(get_current_employee)
):

    db = SessionLocal()

    try:
        departments = db.query(Department).order_by(
            Department.department_id
        ).all()

        return {
            "status": "success",
            "departments": [
                {
                    "department_id": d.department_id,
                    "department_name": d.department_name
                }
                for d in departments
            ]
        }

    finally:
        db.close()


# --------------------------------
# ADMIN: CREATE DEPARTMENT
# --------------------------------

@router.post("/departments", status_code=201)
def create_department(
    data: DepartmentCreate,
    admin: Employee = Depends(require_admin)
):

    db = SessionLocal()

    try:
        department = Department(
            department_name=data.department_name.strip()
        )

        db.add(department)
        db.commit()
        db.refresh(department)

        return {
            "status": "success",
            "message": "Department created successfully",
            "department": {
                "department_id": department.department_id,
                "department_name": department.department_name
            }
        }

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409,
            "Department already exists"
        )

    finally:
        db.close()


# --------------------------------
# ADMIN: UPDATE DEPARTMENT
# --------------------------------

@router.put("/departments/{department_id}")
def update_department(
    department_id: int,
    data: DepartmentUpdate,
    admin: Employee = Depends(require_admin)
):

    db = SessionLocal()

    try:
        department = db.query(Department).filter(
            Department.department_id == department_id
        ).first()

        if not department:
            raise HTTPException(404, "Department not found")

        department.department_name = data.department_name.strip()

        db.commit()
        db.refresh(department)

        return {
            "status": "success",
            "message": "Department updated successfully",
            "department": {
                "department_id": department.department_id,
                "department_name": department.department_name
            }
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Department name already exists")

    finally:
        db.close()


# --------------------------------
# ADMIN: DELETE DEPARTMENT
# --------------------------------

@router.delete("/departments/{department_id}")
def delete_department(
    department_id: int,
    admin: Employee = Depends(require_admin)
):

    db = SessionLocal()

    try:
        department = db.query(Department).filter(
            Department.department_id == department_id
        ).first()

        if not department:
            raise HTTPException(404, "Department not found")

        db.delete(department)
        db.commit()

        return {
            "status": "success",
            "message": "Department deleted successfully"
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409,
            "Cannot delete a department assigned to employees"
        )

    finally:
        db.close()


# --------------------------------
# VIEW ROLES
# --------------------------------

@router.get("/roles")
def get_roles(
    current_employee: Employee = Depends(get_current_employee)
):

    db = SessionLocal()

    try:
        roles = db.query(Role).order_by(Role.role_id).all()

        return {
            "status": "success",
            "roles": [
                {
                    "role_id": r.role_id,
                    "role_name": r.role_name
                }
                for r in roles
            ]
        }

    finally:
        db.close()


# --------------------------------
# ADMIN: CREATE ROLE
# --------------------------------

@router.post("/roles", status_code=201)
def create_role(
    data: RoleCreate,
    admin: Employee = Depends(require_admin)
):

    db = SessionLocal()

    try:
        role = Role(role_name=data.role_name.strip())

        db.add(role)
        db.commit()
        db.refresh(role)

        return {
            "status": "success",
            "message": "Role created successfully",
            "role": {
                "role_id": role.role_id,
                "role_name": role.role_name
            }
        }

    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Role already exists")

    finally:
        db.close()


# --------------------------------
# ADMIN: UPDATE ROLE
# --------------------------------

@router.put("/roles/{role_id}")
def update_role(
    role_id: int,
    data: RoleUpdate,
    admin: Employee = Depends(require_admin)
):

    db = SessionLocal()

    try:
        role = db.query(Role).filter(
            Role.role_id == role_id
        ).first()

        if not role:
            raise HTTPException(404, "Role not found")

        role.role_name = data.role_name.strip()

        db.commit()
        db.refresh(role)

        return {
            "status": "success",
            "message": "Role updated successfully",
            "role": {
                "role_id": role.role_id,
                "role_name": role.role_name
            }
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Role name already exists")

    finally:
        db.close()


# --------------------------------
# ADMIN: DELETE ROLE
# --------------------------------

@router.delete("/roles/{role_id}")
def delete_role(
    role_id: int,
    admin: Employee = Depends(require_admin)
):

    db = SessionLocal()

    try:
        role = db.query(Role).filter(
            Role.role_id == role_id
        ).first()

        if not role:
            raise HTTPException(404, "Role not found")

        if role.role_name in ["Admin", "Employee"]:
            raise HTTPException(
                400,
                "Default system roles cannot be deleted"
            )

        db.delete(role)
        db.commit()

        return {
            "status": "success",
            "message": "Role deleted successfully"
        }

    except HTTPException:
        db.rollback()
        raise

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            409,
            "Cannot delete a role assigned to employees"
        )

    finally:
        db.close()
