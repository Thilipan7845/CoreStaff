import base64
import io
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import text

from database import get_db
from models import AuditLog, CompanySettings, Employee, UserPreference
from routers.auth import get_current_employee, is_admin_employee, require_admin

router = APIRouter(prefix="/settings", tags=["Settings"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
UPLOAD_BASE = Path(__file__).resolve().parent.parent / "uploads"
PROFILE_PHOTO_DIR = UPLOAD_BASE / "profile_photos"
COMPANY_LOGO_DIR = UPLOAD_BASE / "company_logos"
ALLOWED_IMAGE_FORMATS = {
    "JPEG": ("jpg", "image/jpeg"),
    "PNG": ("png", "image/png"),
    "WEBP": ("webp", "image/webp"),
}


class ImageUploadPayload(BaseModel):
    content_base64: str = Field(min_length=1, max_length=10_000_000)


class UserPreferencesUpdate(BaseModel):
    notify_leave: bool = True
    notify_payroll: bool = True
    notify_training: bool = True
    notify_tasks: bool = True
    notify_announcements: bool = True
    language: Literal["English"] = "English"
    date_format: Literal["YYYY-MM-DD", "DD/MM/YYYY", "MM/DD/YYYY"] = "YYYY-MM-DD"
    time_format: Literal["12h", "24h"] = "12h"


class CompanySettingsUpdate(BaseModel):
    company_name: str | None = Field(default=None, max_length=150)
    company_email: EmailStr | None = None
    contact_number: str | None = Field(default=None, max_length=30)
    office_address: str | None = Field(default=None, max_length=1000)
    website: str | None = Field(default=None, max_length=200)
    notify_leave_default: bool = True
    notify_payroll_default: bool = True
    notify_training_default: bool = True
    notify_tasks_default: bool = True
    notify_announcements_default: bool = True


def _record_audit(
    db,
    actor_id: int | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    details: str | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_employee_id=actor_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details=details,
        )
    )


def _validate_and_save_image(raw: bytes, dest_dir: Path, max_dim: int = 512) -> str:
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds the maximum allowed size of 5 MB.",
        )

    try:
        with Image.open(io.BytesIO(raw)) as img:
            img.verify()
        with Image.open(io.BytesIO(raw)) as img:
            fmt = (img.format or "").upper()
            if fmt not in ALLOWED_IMAGE_FORMATS:
                raise HTTPException(
                    status_code=400,
                    detail="Only JPEG, PNG, and WebP images are supported.",
                )
            ext, _ = ALLOWED_IMAGE_FORMATS[fmt]
            if fmt == "JPEG" and img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            elif fmt in ("PNG", "WEBP") and img.mode not in ("RGB", "RGBA"):
                img = img.convert("RGBA")

            if img.width > max_dim or img.height > max_dim:
                img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

            dest_dir.mkdir(parents=True, exist_ok=True)
            filename = f"{uuid4().hex}.{ext}"
            target = (dest_dir / filename).resolve()
            if target.parent != dest_dir.resolve():
                raise HTTPException(status_code=400, detail="Invalid storage path.")

            save_kwargs = {"optimize": True}
            if fmt == "JPEG":
                save_kwargs["quality"] = 88
            elif fmt == "WEBP":
                save_kwargs["quality"] = 88
            img.save(target, format=fmt, **save_kwargs)
            return filename
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="Invalid or corrupted image file. Upload a valid JPEG, PNG, or WebP.",
        )


def _safe_delete_file(base_dir: Path, filename: str | None) -> None:
    if not filename:
        return
    try:
        root = base_dir.resolve()
        target = (root / Path(filename).name).resolve()
        if target.parent == root and target.is_file():
            target.unlink()
    except OSError:
        pass


def _read_safe_image(base_dir: Path, filename: str | None) -> tuple[bytes, str]:
    if not filename:
        raise HTTPException(status_code=404, detail="Image not found.")
    root = base_dir.resolve()
    target = (root / Path(filename).name).resolve()
    if target.parent != root or not target.is_file():
        raise HTTPException(status_code=404, detail="Image not found.")
    ext = target.suffix.lower()
    media = (
        "image/png"
        if ext == ".png"
        else "image/webp"
        if ext == ".webp"
        else "image/jpeg"
    )
    return target.read_bytes(), media


def _serialize_preferences(pref: UserPreference) -> dict:
    return {
        "employee_id": pref.employee_id,
        "notify_leave": bool(pref.notify_leave),
        "notify_payroll": bool(pref.notify_payroll),
        "notify_training": bool(pref.notify_training),
        "notify_tasks": bool(pref.notify_tasks),
        "notify_announcements": bool(pref.notify_announcements),
        "language": pref.language,
        "date_format": pref.date_format,
        "time_format": pref.time_format,
        "updated_at": pref.updated_at,
    }


def _serialize_company(company: CompanySettings) -> dict:
    return {
        "company_name": company.company_name,
        "company_email": company.company_email,
        "contact_number": company.contact_number,
        "office_address": company.office_address,
        "website": company.website,
        "has_logo": bool(company.company_logo_path),
        "company_logo_url": (
            "/settings/company/logo" if company.company_logo_path else None
        ),
        "notify_leave_default": bool(company.notify_leave_default),
        "notify_payroll_default": bool(company.notify_payroll_default),
        "notify_training_default": bool(company.notify_training_default),
        "notify_tasks_default": bool(company.notify_tasks_default),
        "notify_announcements_default": bool(company.notify_announcements_default),
        "updated_at": company.updated_at,
    }


@router.get("/me/preferences")
def get_my_preferences(
    current_employee: Employee = Depends(get_current_employee),
    db=Depends(get_db),
):
    pref = (
        db.query(UserPreference)
        .filter(UserPreference.employee_id == current_employee.employee_id)
        .first()
    )
    if not pref:
        pref = UserPreference(employee_id=current_employee.employee_id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return {"status": "success", "preferences": _serialize_preferences(pref)}


@router.put("/me/preferences")
def update_my_preferences(
    payload: UserPreferencesUpdate,
    current_employee: Employee = Depends(get_current_employee),
    db=Depends(get_db),
):
    pref = (
        db.query(UserPreference)
        .filter(UserPreference.employee_id == current_employee.employee_id)
        .first()
    )
    if not pref:
        pref = UserPreference(employee_id=current_employee.employee_id)
        db.add(pref)

    for key, val in payload.model_dump().items():
        setattr(pref, key, val)

    _record_audit(
        db,
        current_employee.employee_id,
        "UPDATE_PREFERENCES",
        "user_preferences",
        str(current_employee.employee_id),
        "Updated notification & appearance preferences",
    )
    db.commit()
    db.refresh(pref)
    return {
        "status": "success",
        "message": "Preferences saved.",
        "preferences": _serialize_preferences(pref),
    }


def _decode_base64_image(content_base64: str) -> bytes:
    raw_str = content_base64.strip()
    if raw_str.startswith("data:") and "," in raw_str:
        raw_str = raw_str.split(",", 1)[1]
    try:
        return base64.b64decode(raw_str, validate=True)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image payload.")


@router.post("/me/photo")
def upload_my_photo(
    payload: ImageUploadPayload,
    current_employee: Employee = Depends(get_current_employee),
    db=Depends(get_db),
):
    raw = _decode_base64_image(payload.content_base64)
    filename = _validate_and_save_image(raw, PROFILE_PHOTO_DIR, max_dim=512)

    employee = (
        db.query(Employee)
        .filter(Employee.employee_id == current_employee.employee_id)
        .first()
    )
    if not employee:
        _safe_delete_file(PROFILE_PHOTO_DIR, filename)
        raise HTTPException(status_code=404, detail="Employee not found.")

    old_file = employee.profile_photo_path
    employee.profile_photo_path = filename
    _record_audit(
        db,
        current_employee.employee_id,
        "UPLOAD_PROFILE_PHOTO",
        "employee",
        str(current_employee.employee_id),
        "Updated profile photo",
    )
    db.commit()
    _safe_delete_file(PROFILE_PHOTO_DIR, old_file)

    return {
        "status": "success",
        "message": "Profile photo updated.",
        "profile_photo_url": f"/settings/profile-photo/{current_employee.employee_id}",
    }


@router.delete("/me/photo")
def delete_my_photo(
    current_employee: Employee = Depends(get_current_employee),
    db=Depends(get_db),
):
    employee = (
        db.query(Employee)
        .filter(Employee.employee_id == current_employee.employee_id)
        .first()
    )
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found.")

    old_file = employee.profile_photo_path
    employee.profile_photo_path = None
    _record_audit(
        db,
        current_employee.employee_id,
        "REMOVE_PROFILE_PHOTO",
        "employee",
        str(current_employee.employee_id),
        "Removed profile photo",
    )
    db.commit()
    _safe_delete_file(PROFILE_PHOTO_DIR, old_file)
    return {"status": "success", "message": "Profile photo removed."}


@router.get("/profile-photo/{employee_id}")
def get_profile_photo(
    employee_id: int,
    current_employee: Employee = Depends(get_current_employee),
    db=Depends(get_db),
):
    if employee_id != current_employee.employee_id and not is_admin_employee(db, current_employee):
        raise HTTPException(
            status_code=403,
            detail="You can only access your own profile photo.",
        )

    employee = (
        db.query(Employee)
        .filter(Employee.employee_id == employee_id)
        .first()
    )
    if not employee or not employee.profile_photo_path:
        raise HTTPException(status_code=404, detail="Profile photo not found.")

    content, media = _read_safe_image(PROFILE_PHOTO_DIR, employee.profile_photo_path)
    return Response(
        content=content,
        media_type=media,
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.get("/admin/company")
def get_company_settings(
    admin: Employee = Depends(require_admin),
    db=Depends(get_db),
):
    company = db.query(CompanySettings).filter(CompanySettings.id == 1).first()
    if not company:
        company = CompanySettings(id=1)
        db.add(company)
        db.commit()
        db.refresh(company)
    return {"status": "success", "company": _serialize_company(company)}


@router.put("/admin/company")
def update_company_settings(
    payload: CompanySettingsUpdate,
    admin: Employee = Depends(require_admin),
    db=Depends(get_db),
):
    company = db.query(CompanySettings).filter(CompanySettings.id == 1).first()
    if not company:
        company = CompanySettings(id=1)
        db.add(company)

    data = payload.model_dump()
    for field in ("company_name", "contact_number", "office_address", "website"):
        if data.get(field) is not None:
            data[field] = data[field].strip() or None
    for key, val in data.items():
        setattr(company, key, val)
    company.updated_by = admin.employee_id

    _record_audit(
        db,
        admin.employee_id,
        "UPDATE_COMPANY_SETTINGS",
        "company_settings",
        "1",
        "Updated company profile and notification configuration",
    )
    db.commit()
    db.refresh(company)
    return {
        "status": "success",
        "message": "Company settings saved.",
        "company": _serialize_company(company),
    }


@router.post("/admin/company/logo")
def upload_company_logo(
    payload: ImageUploadPayload,
    admin: Employee = Depends(require_admin),
    db=Depends(get_db),
):
    raw = _decode_base64_image(payload.content_base64)
    filename = _validate_and_save_image(raw, COMPANY_LOGO_DIR, max_dim=512)

    company = db.query(CompanySettings).filter(CompanySettings.id == 1).first()
    if not company:
        company = CompanySettings(id=1)
        db.add(company)

    old_logo = company.company_logo_path
    company.company_logo_path = filename
    company.updated_by = admin.employee_id
    _record_audit(
        db,
        admin.employee_id,
        "UPLOAD_COMPANY_LOGO",
        "company_settings",
        "1",
        "Updated company logo",
    )
    db.commit()
    _safe_delete_file(COMPANY_LOGO_DIR, old_logo)

    return {
        "status": "success",
        "message": "Company logo updated.",
        "company_logo_url": "/settings/company/logo",
    }


@router.delete("/admin/company/logo")
def delete_company_logo(
    admin: Employee = Depends(require_admin),
    db=Depends(get_db),
):
    company = db.query(CompanySettings).filter(CompanySettings.id == 1).first()
    if not company:
        return {"status": "success", "message": "No company logo configured."}

    old_logo = company.company_logo_path
    company.company_logo_path = None
    company.updated_by = admin.employee_id
    _record_audit(
        db,
        admin.employee_id,
        "REMOVE_COMPANY_LOGO",
        "company_settings",
        "1",
        "Removed company logo",
    )
    db.commit()
    _safe_delete_file(COMPANY_LOGO_DIR, old_logo)
    return {"status": "success", "message": "Company logo removed."}


@router.get("/company/logo")
def get_company_logo(
    current_employee: Employee = Depends(get_current_employee),
    db=Depends(get_db),
):
    company = db.query(CompanySettings).filter(CompanySettings.id == 1).first()
    if not company or not company.company_logo_path:
        raise HTTPException(status_code=404, detail="Company logo not found.")
    content, media = _read_safe_image(COMPANY_LOGO_DIR, company.company_logo_path)
    return Response(
        content=content,
        media_type=media,
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.get("/admin/audit-logs")
def get_audit_logs(
    limit: int = Query(default=40, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    action: str | None = Query(default=None, max_length=80),
    admin: Employee = Depends(require_admin),
    db=Depends(get_db),
):
    sql = """
        SELECT
            a.id,
            a.actor_employee_id,
            e.full_name AS actor_name,
            e.employee_code AS actor_code,
            a.action,
            a.resource_type,
            a.resource_id,
            a.details,
            a.created_at
        FROM audit_logs a
        LEFT JOIN employees e ON e.employee_id = a.actor_employee_id
        WHERE 1 = 1
    """
    params: dict = {"limit": limit, "offset": offset}
    if action and action.strip():
        sql += " AND a.action = :action"
        params["action"] = action.strip()

    sql += " ORDER BY a.created_at DESC, a.id DESC LIMIT :limit OFFSET :offset"
    rows = db.execute(text(sql), params).mappings().all()
    return {
        "status": "success",
        "logs": [
            {
                "id": r["id"],
                "actor_employee_id": r["actor_employee_id"],
                "actor_name": r["actor_name"],
                "actor_code": r["actor_code"],
                "action": r["action"],
                "resource_type": r["resource_type"],
                "resource_id": r["resource_id"],
                "details": r["details"],
                "created_at": r["created_at"],
            }
            for r in rows
        ],
    }
