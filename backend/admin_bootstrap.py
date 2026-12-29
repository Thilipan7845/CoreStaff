
from getpass import getpass
import re

from pwdlib import PasswordHash
from sqlalchemy.exc import IntegrityError

from database import SessionLocal
from models import Employee, EmployeeCodeSequence, Role


password_hash = PasswordHash.recommended()


def main():
    db = SessionLocal()

    try:
        # Find the existing Admin role.
        admin_role = (
            db.query(Role)
            .filter(Role.role_name.ilike("Admin"))
            .first()
        )

        if not admin_role:
            print("ERROR: Admin role was not found in the roles table.")
            print("Create the Admin role before running this script.")
            return

        # Prevent accidental creation of multiple initial Admin accounts.
        existing_admin = (
            db.query(Employee)
            .filter(Employee.role_id == admin_role.role_id)
            .first()
        )

        if existing_admin:
            print("An Admin account already exists.")
            print(
                f"Employee ID: {existing_admin.employee_id}"
            )
            print(f"Email: {existing_admin.email}")
            print("No changes were made.")
            return

        print("=== Initial EMS Admin Account Setup ===")

        full_name = input("Admin full name: ").strip()
        email = input("Admin email: ").strip().lower()

        if not full_name:
            print("ERROR: Full name cannot be empty.")
            return

        if not re.fullmatch(
            r"[^@\s]+@[^@\s]+\.[^@\s]+",
            email,
        ):
            print("ERROR: Enter a valid email address.")
            return

        existing_email = (
            db.query(Employee)
            .filter(Employee.email == email)
            .first()
        )

        if existing_email:
            print("ERROR: This email is already registered.")
            print("No account was created or modified.")
            return

        password = getpass("Admin password (minimum 12 characters): ")
        confirm_password = getpass("Confirm Admin password: ")

        if len(password) < 12:
            print("ERROR: Password must contain at least 12 characters.")
            return

        if password != confirm_password:
            print("ERROR: Passwords do not match.")
            return

        # Reserve an employee code using the existing sequence.
        sequence = (
            db.query(EmployeeCodeSequence)
            .filter(EmployeeCodeSequence.id == 1)
            .with_for_update()
            .first()
        )

        if not sequence:
            print("ERROR: Employee code sequence is not configured.")
            print("No account was created.")
            return

        code_number = sequence.next_value
        sequence.next_value = code_number + 1
        employee_code = f"EMPID{code_number:03d}"

        admin = Employee(
            employee_code=employee_code,
            full_name=full_name,
            email=email,
            password_hash=password_hash.hash(password),
            role_id=admin_role.role_id,
            employment_status="Active",
        )

        db.add(admin)
        db.commit()
        db.refresh(admin)

        print("\nAdmin account created successfully.")
        print(f"Employee ID: {admin.employee_id}")
        print(f"Employee Code: {admin.employee_code}")
        print(f"Name: {admin.full_name}")
        print(f"Email: {admin.email}")
        print("Role: Admin")
        print(f"Account Status: {admin.employment_status}")
        print("\nYou can now use the existing /auth/login endpoint.")

    except IntegrityError:
        db.rollback()
        print("ERROR: A database uniqueness conflict occurred.")
        print("No duplicate account was created.")

    except Exception as error:
        db.rollback()
        print("Admin account setup failed.")
        print(f"Error: {error}")

    finally:
        db.close()


if __name__ == "__main__":
    main()
