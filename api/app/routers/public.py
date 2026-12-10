from fastapi import APIRouter
from sqlalchemy import select

from ..deps import Db, MaybeAuth, err
from ..models import Category, Parcel, Space
from ..ref import km
from ..schemas import space_public
from ..search import provider
from ..security import delivery_code

router = APIRouter(tags=["public"])


def _dest(ctx, to: int | None) -> int | None:
    return to or (ctx.org.wilaya if ctx and ctx.org else None)


@router.get("/categories")
def categories(db: Db):
    return [{"id": c.id, "fr": c.fr, "ar": c.ar} for c in db.scalars(select(Category).order_by(Category.fr))]


@router.get("/search/spaces")
def search_spaces(
    db: Db, ctx: MaybeAuth,
    q: str = "", wilaya: int | None = None, commune: str = "", surfaceMin: int | None = None,
    palletsMin: int | None = None, type: str | None = None, priceMax: int | None = None, services: str = "",
    minTermMax: int | None = None, availableBy: str | None = None, sort: str | None = None, to: int | None = None,
):
    f = {"q": q, "wilaya": wilaya, "commune": commune, "surfaceMin": surfaceMin, "palletsMin": palletsMin, "type": type,
         "priceMax": priceMax, "services": services, "minTermMax": minTermMax, "sort": sort, "to": _dest(ctx, to)}
    ids, total = provider.space_ids(db, f)
    spaces = {s.id: s for s in db.scalars(select(Space).where(Space.id.in_(ids)))}
    dest = f["to"]
    items = [{**space_public(spaces[i]), "distanceKm": km(dest, spaces[i].wilaya)} for i in ids]
    if sort == "distance" and dest:
        items.sort(key=lambda h: (h["distanceKm"] is None, h["distanceKm"] or 0))
        items = items[:50]
    return {"items": items, "total": total}


@router.get("/spaces/{sid}")
def space(sid: str, db: Db):
    s = db.get(Space, sid)
    if not s or s.status != "PUBLISHED" or s.host.verification != "VERIFIED":
        raise err(404, "not_found", "Espace introuvable")
    from .records import org_rating
    return {**space_public(s), "hostRating": org_rating(db, s.host_org_id)}


@router.get("/track/{token}")
def track(token: str, db: Db):
    p = db.scalar(select(Parcel).where(Parcel.tracking_token == token))
    if not p:
        raise err(404, "not_found", "Suivi introuvable")
    o = p.order
    from ..models import Event
    events = db.scalars(select(Event).where(Event.entity == "parcel", Event.entity_id == p.id).order_by(Event.at)).all()
    return {
        "trackingCode": p.tracking_code, "status": p.status, "failedAttempts": p.failed_attempts,
        "recipientName": o.recipient_name.split(" ")[0], "commune": o.commune, "wilaya": o.wilaya,
        "codDa": p.cod_amount_da, "company": o.company.name,
        "courier": p.courier.name.split(" ")[0] if p.courier and p.status == "OUT_FOR_DELIVERY" else None,
        # Rule 5: the code is shown only while the parcel is out for delivery.
        "code": delivery_code(p.id, p.failed_attempts + 1)
        if not p.code_locked and (p.status == "AT_PICKUP_POINT" or (p.status == "OUT_FOR_DELIVERY" and not o.pickup_point_id)) else None,
        "pickupPoint": {"name": o.pickup_point.name, "address": o.pickup_point.address, "commune": o.pickup_point.commune,
                        "wilaya": o.pickup_point.wilaya, "hours": o.pickup_point.hours, "phone": o.pickup_point.phone or None}
        if o.pickup_point else None,
        "events": [{"action": e.action, "at": e.at.isoformat()} for e in events],
    }
