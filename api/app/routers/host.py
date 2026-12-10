from typing import Literal

from fastapi import APIRouter
from pydantic import Field
from sqlalchemy import select

from ..deps import Auth, err
from ..events import record
from ..models import Space
from ..schemas import In, space_public
from .records import alert_new_listing

router = APIRouter(prefix="/host", tags=["host"])

SERVICES = {"RECEPTION", "PICKING", "DELIVERY", "CCTV", "ACCESS_24_7"}


class SpaceIn(In):
    title: str = Field(min_length=4, max_length=160)
    description: str = Field(default="", max_length=4000)
    photo_url: str | None = Field(default=None, max_length=500, pattern=r"^https://")
    wilaya: int = Field(ge=1, le=58)
    commune: str = Field(min_length=2, max_length=80)
    address: str = Field(default="", max_length=240)
    type: Literal["AMBIENT", "CHILLED", "FROZEN", "SECURE", "OUTDOOR"]
    surface_m2: int | None = Field(default=None, gt=0)
    pallet_positions: int | None = Field(default=None, gt=0)
    price_per_month_da: int = Field(ge=0, le=10**9)
    services: list[str] = Field(default_factory=list)
    photos: list[str] = Field(default_factory=list, max_length=8)
    min_term_months: int = Field(default=1, ge=1, le=120)
    publish: bool = True


def out(s: Space) -> dict:
    return {**space_public(s), "status": s.status}


@router.get("/spaces")
def spaces(ctx: Auth):
    org = ctx.require_org("host")
    rows = ctx.db.scalars(select(Space).where(Space.host_org_id == org.id).order_by(Space.created_at.desc())).all()
    return {"items": [out(s) for s in rows], "total": len(rows)}


@router.post("/spaces")
def create(body: SpaceIn, ctx: Auth):
    org = ctx.require_org("host")
    if not body.surface_m2 and not body.pallet_positions:
        raise err(422, "size_required", "Indiquez une surface ou un nombre de palettes")
    if set(body.services) - SERVICES:
        raise err(422, "bad_service", "Service inconnu")
    from .media import check_urls

    data = body.model_dump(exclude={"publish"})
    data["photos"] = check_urls(ctx, body.photos)
    s = Space(host_org_id=org.id, status="PUBLISHED" if body.publish and org.verification == "VERIFIED" else "DRAFT", **data)
    ctx.db.add(s)
    ctx.db.flush()
    record(ctx.db, "space", s.id, "CREATED", ctx.user.id, {"status": s.status})
    if s.status == "PUBLISHED":
        alert_new_listing(ctx.db, space=s)
    ctx.db.commit()
    return out(s)


class StatusIn(In):
    status: Literal["PUBLISHED", "DRAFT", "ARCHIVED"]


@router.post("/spaces/{sid}/status")
def status(sid: str, body: StatusIn, ctx: Auth):
    org = ctx.require_org("host")
    s = ctx.db.get(Space, sid)
    if not s or s.host_org_id != org.id:
        raise err(404, "not_found", "Espace introuvable")
    if body.status == "PUBLISHED" and org.verification != "VERIFIED":
        raise err(403, "unverified", "Votre organisation doit être vérifiée pour publier")
    record(ctx.db, "space", s.id, body.status, ctx.user.id)
    if body.status == "PUBLISHED" and s.status != "PUBLISHED":
        alert_new_listing(ctx.db, space=s)
    s.status = body.status
    ctx.db.commit()
    return out(s)


class PhotosIn(In):
    photos: list[str] = Field(max_length=8)


@router.post("/spaces/{sid}/photos")
def set_photos(sid: str, body: PhotosIn, ctx: Auth):
    from .media import check_urls

    org = ctx.require_org("host")
    s = ctx.db.get(Space, sid)
    if not s or s.host_org_id != org.id:
        raise err(404, "not_found", "Espace introuvable")
    s.photos = check_urls(ctx, body.photos)
    record(ctx.db, "space", s.id, "PHOTOS_UPDATED", ctx.user.id, {"count": len(s.photos)})
    ctx.db.commit()
    return out(s)
