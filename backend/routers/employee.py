
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import Employee, Department, Role
from schemas import EmployeeProfileUpdate, EmployeeAdminUpdate
from routers.auth import get_current_employee, require_admin


router = APIRouter(prefix="/employees", tags=["Employees"])


# --------------------------------------------------
# EMPLOYEE DETAILS HELPER
# --------------------------------------------------

def employee_details(db, employee_id):
    return db.execute(
        text("""
            SELECT
                e.employee_id,
                e.employee_code,
                e.full_name,
                e.email,
                e.phone,
                e.salary,
                e.default_allowances,
                e.default_deductions,
                e.date_of_birth,
                e.joining_date,
                e.location,
                e.gender,
                e.designation,
                e.employment_status,
                e.profile_photo_path,
                e.created_at,
                e.department_id,
                e.role_id,
                d.department_name,
                r.role_name
            FROM employees e
            LEFT JOIN departments d
                ON e.department_id = d.department_id
            LEFT JOIN roles r
                ON e.role_id = r.role_id
            WHERE e.employee_id = :employee_id
        """),
        {"employee_id": employee_id}
    ).mappings().first()


def money(value):
    return float(value) if value is not None else 0.0


def format_employee(row):
    return {
        "employee_id": row["employee_id"],
        "employee_code": row["employee_code"],
        "full_name": row["full_name"],
        "email": row["email"],
        "phone": row["phone"],
        "department_id": row["department_id"],
        "department": row["department_name"],
        "role_id": row["role_id"],
        "role": row["role_name"],
        "designation": row["designation"],
        "salary": (
            float(row["salary"])
            if row["salary"] is not None else None
        ),
        "default_allowances": money(row["default_allowances"]),
        "default_deductions": money(row["default_deductions"]),
        "date_of_birth": row["date_of_birth"],
        "joining_date": row["joining_date"],
        "employment_status": row["employment_status"],
        "location": row["location"],
        "gender": row["gender"],
        "has_profile_photo": bool(row.get("profile_photo_path")),
        "profile_photo_url": (
            f"/settings/profile-photo/{row['employee_id']}"
            if row.get("profile_photo_path")
            else None
        ),
        "created_at": row["created_at"],
    }


# --------------------------------------------------
# EMPLOYEE: VIEW OWN PROFILE
# --------------------------------------------------

@router.get("/me")
def get_my_profile(
    current_employee: Employee = Depends(get_current_employee)
):
    db = SessionLocal()
    try:
        row = employee_details(db, current_employee.employee_id)

        if not row:
            raise HTTPException(status_code=404, detail="Employee not found")

        return {
            "status": "success",
            "employee": format_employee(row)
        }
    finally:
        db.close()


# --------------------------------------------------
# EMPLOYEE: UPDATE OWN PROFILE
# --------------------------------------------------

@router.put("/me")
def update_my_profile(
    data: EmployeeProfileUpdate,
    current_employee: Employee = Depends(get_current_employee)
):
    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No profile changes supplied"
        )

    db = SessionLocal()
    try:
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == current_employee.employee_id)
            .first()
        )

        if not employee:
            raise HTTPException(status_code=404, detail="Employee not found")

        if "email" in updates:
            duplicate = (
                db.query(Employee)
                .filter(
                    Employee.email == updates["email"],
                    Employee.employee_id != current_employee.employee_id,
                )
                .first()
            )
            if duplicate:
                raise HTTPException(
                    status_code=409,
                    detail="Email address is already in use",
                )

        for field, value in updates.items():
            setattr(employee, field, value)

        db.commit()

        row = employee_details(db, current_employee.employee_id)

        return {
            "status": "success",
            "message": "Profile updated successfully",
            "employee": format_employee(row)
        }

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Profile update conflicts with existing data"
        )
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# --------------------------------------------------
# EMPLOYEE: VIEW OWN SALARY STRUCTURE
# --------------------------------------------------

@router.get("/salary/me", tags=["Salary Details"])
def get_my_salary(
    current_employee: Employee = Depends(get_current_employee)
):
    db = SessionLocal()
    try:
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == current_employee.employee_id)
            .first()
        )

        if not employee:
            raise HTTPException(status_code=404, detail="Employee not found")

        basic = money(employee.salary)
        allowances = money(employee.default_allowances)
        deductions = money(employee.default_deductions)

        return {
            "status": "success",
            "salary_details": {
                "employee_id": employee.employee_id,
                "employee_name": employee.full_name,
                "basic_salary": (
                    float(employee.salary)
                    if employee.salary is not None else None
                ),
                "default_allowances": allowances,
                "default_deductions": deductions,
                "calculated_net_salary": (
                    round(basic + allowances - deductions, 2)
                    if employee.salary is not None else None
                )
            }
        }
    finally:
        db.close()


# --------------------------------------------------
# ADMIN: VIEW / SEARCH / FILTER EMPLOYEES
# --------------------------------------------------

@router.get("/")
def get_all_employees(
    search: str | None = Query(default=None, max_length=100),
    department_id: int | None = Query(default=None, gt=0),
    employment_status: str | None = Query(default=None),
    admin: Employee = Depends(require_admin)
):
    db = SessionLocal()
    try:
        query = """
            SELECT
                e.employee_id,
                e.employee_code,
                e.full_name,
                e.email,
                e.phone,
                e.salary,
                e.default_allowances,
                e.default_deductions,
                e.date_of_birth,
                e.joining_date,
                e.location,
                e.gender,
                e.designation,
                e.employment_status,
                e.profile_photo_path,
                e.created_at,
                e.department_id,
                e.role_id,
                d.department_name,
                r.role_name
            FROM employees e
            LEFT JOIN departments d
                ON e.department_id = d.department_id
            LEFT JOIN roles r
                ON e.role_id = r.role_id
            WHERE 1 = 1
        """

        params = {}

        if search and search.strip():
            query += """
                AND (
                    e.full_name LIKE :search
                    OR e.email LIKE :search
                    OR e.employee_code LIKE :search
                    OR CAST(e.employee_id AS CHAR) LIKE :search
                )
            """
            params["search"] = f"%{search.strip()}%"

        if department_id is not None:
            query += " AND e.department_id = :department_id"
            params["department_id"] = department_id

        if employment_status:
            normalized_status = employment_status.strip().lower()

            if normalized_status not in ("active", "inactive"):
                raise HTTPException(
                    status_code=422,
                    detail="Employment status must be Active or Inactive"
                )

            query += " AND LOWER(e.employment_status) = :employment_status"
            params["employment_status"] = normalized_status

        query += " ORDER BY e.employee_id"

        rows = db.execute(text(query), params).mappings().all()

        return {
            "status": "success",
            "total_employees": len(rows),
            "employees": [format_employee(row) for row in rows]
        }
    finally:
        db.close()


# --------------------------------------------------
# ADMIN: VIEW ONE EMPLOYEE
# --------------------------------------------------

@router.get("/{employee_id}")
def get_employee(
    employee_id: int,
    admin: Employee = Depends(require_admin)
):
    db = SessionLocal()
    try:
        row = employee_details(db, employee_id)

        if not row:
            raise HTTPException(status_code=404, detail="Employee not found")

        return {
            "status": "success",
            "employee": format_employee(row)
        }
    finally:
        db.close()


# --------------------------------------------------
# ADMIN: UPDATE EMPLOYEE
# --------------------------------------------------

@router.put("/{employee_id}")
def admin_update_employee(
    employee_id: int,
    data: EmployeeAdminUpdate,
    admin: Employee = Depends(require_admin)
):
    updates = data.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No employee changes supplied"
        )

    if "full_name" in updates:
        if updates["full_name"] is None or not updates["full_name"].strip():
            raise HTTPException(
                status_code=422,
                detail="Name cannot be empty"
            )
        updates["full_name"] = updates["full_name"].strip()

    if "email" in updates:
        if updates["email"] is None:
            raise HTTPException(status_code=422, detail="Email cannot be empty")

        normalized_email = str(updates["email"]).strip().lower()

        if not normalized_email.endswith("@gmail.com"):
            raise HTTPException(
                status_code=422,
                detail="Only Gmail addresses are allowed"
            )

        updates["email"] = normalized_email

    for field in ["phone", "location", "gender", "designation"]:
        if field in updates and updates[field] is not None:
            updates[field] = updates[field].strip() or None

    db = SessionLocal()
    try:
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == employee_id)
            .first()
        )

        if not employee:
            raise HTTPException(status_code=404, detail="Employee not found")

        if "department_id" in updates and updates["department_id"] is not None:
            department = (
                db.query(Department)
                .filter(Department.department_id == updates["department_id"])
                .first()
            )
            if not department:
                raise HTTPException(status_code=404, detail="Department not found")

        if "role_id" in updates and updates["role_id"] is not None:
            role = (
                db.query(Role)
                .filter(Role.role_id == updates["role_id"])
                .first()
            )
            if not role:
                raise HTTPException(status_code=404, detail="Role not found")

        for field, value in updates.items():
            setattr(employee, field, value)

        db.commit()

        row = employee_details(db, employee_id)

        return {
            "status": "success",
            "message": "Employee updated successfully",
            "employee": format_employee(row)
        }

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Email already exists or the update conflicts with existing data"
        )
    finally:
        db.close()


# --------------------------------------------------
# ADMIN: ACTIVATE / DEACTIVATE EMPLOYEE
# --------------------------------------------------

@router.patch("/{employee_id}/status")
def update_employee_status(
    employee_id: int,
    payload: dict,
    admin: Employee = Depends(require_admin)
):
    status = payload.get("employment_status")

    if not isinstance(status, str):
        raise HTTPException(
            status_code=422,
            detail="employment_status is required"
        )

    status = status.strip().capitalize()

    if status not in ("Active", "Inactive"):
        raise HTTPException(
            status_code=422,
            detail="Employment status must be Active or Inactive"
        )

    if employee_id == admin.employee_id and status == "Inactive":
        raise HTTPException(
            status_code=400,
            detail="You cannot deactivate your own administrator account"
        )

    db = SessionLocal()
    try:
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == employee_id)
            .first()
        )

        if not employee:
            raise HTTPException(status_code=404, detail="Employee not found")

        employee.employment_status = status
        db.commit()

        row = employee_details(db, employee_id)

        return {
            "status": "success",
            "message": f"Employee {status.lower()} successfully",
            "employee": format_employee(row)
        }

    except HTTPException:
        db.rollback()
        raise
    finally:
        db.close()


# --------------------------------------------------
# ADMIN: DELETE EMPLOYEE
# --------------------------------------------------

@router.delete("/{employee_id}")
def delete_employee(
    employee_id: int,
    admin: Employee = Depends(require_admin)
):
    if employee_id == admin.employee_id:
        raise HTTPException(
            status_code=400,
            detail="You cannot delete your own administrator account"
        )

    db = SessionLocal()
    try:
        employee = (
            db.query(Employee)
            .filter(Employee.employee_id == employee_id)
            .first()
        )

        if not employee:
            raise HTTPException(status_code=404, detail="Employee not found")

        db.delete(employee)
        db.commit()

        return {
            "status": "success",
            "message": "Employee deleted successfully",
            "employee_id": employee_id
        }

    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Cannot delete this employee because related records exist"
        )
    finally:
        db.close()
