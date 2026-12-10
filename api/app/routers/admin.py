from fastapi import APIRouter
from sqlalchemy import select

from ..deps import Auth, err
from ..events import record
from ..models import Category, Event, Organization, Product, SmsMessage, Space, User
from ..notify import notify
from ..schemas import In, org_out

router = APIRouter(prefix="/admin", tags=["admin"])
orgs = APIRouter(prefix="/orgs", tags=["orgs"])


def _admin(ctx):
    if not ctx.user.is_admin:
        raise err(403, "forbidden", "Réservé à l'équipe Silo")


@orgs.post("/current/verification-request")
def request_verification(ctx: Auth):
    if not ctx.org:
        raise err(409, "no_org", "Aucune organisation active")
    if ctx.org.verification in ("UNVERIFIED", "REJECTED"):
        ctx.org.verification = "PENDING"
        record(ctx.db, "organization", ctx.org.id, "VERIFICATION_REQUESTED", ctx.user.id)
        ctx.db.commit()
    return org_out(ctx.org)


@router.get("/verifications")
def verifications(ctx: Auth):
    _admin(ctx)
    rows = ctx.db.scalars(select(Organization).where(Organization.verification == "PENDING").order_by(Organization.created_at)).all()
    return {"items": [org_out(o) for o in rows], "total": len(rows)}


@router.post("/orgs/{oid}/{decision}")
def decide(oid: str, decision: str, ctx: Auth):
    _admin(ctx)
    o = ctx.db.get(Organization, oid)
    if not o or decision not in ("verify", "reject"):
        raise err(404, "not_found", "Introuvable")
    o.verification = "VERIFIED" if decision == "verify" else "REJECTED"
    record(ctx.db, "organization", o.id, o.verification, ctx.user.id)
    notify(ctx.db, "Organisation vérifiée : vous pouvez publier" if decision == "verify" else "Vérification refusée", "", org_id=o.id, kind="verification")
    ctx.db.commit()
    return org_out(o)


@router.get("/users")
def users(ctx: Auth):
    _admin(ctx)
    rows = ctx.db.scalars(select(User).order_by(User.created_at.desc()).limit(500)).all()
    return {"items": [{"id": u.id, "name": u.name, "email": u.email, "isAdmin": u.is_admin, "createdAt": u.created_at.isoformat()} for u in rows], "total": len(rows)}


@router.get("/audit")
def audit(ctx: Auth):
    _admin(ctx)
    rows = ctx.db.scalars(select(Event).order_by(Event.id.desc()).limit(300)).all()
    return {"items": [{"id": str(e.id), "at": e.at.isoformat(), "entity": e.entity, "entityId": e.entity_id, "action": e.action,
                       "actor": e.actor_user_id, "data": e.data} for e in rows], "total": len(rows)}


@router.get("/listings")
def listings(ctx: Auth):
    _admin(ctx)
    ps = ctx.db.scalars(select(Product).order_by(Product.created_at.desc()).limit(200)).all()
    ss = ctx.db.scalars(select(Space).order_by(Space.created_at.desc()).limit(200)).all()
    items = [{"id": p.id, "kind": "product", "title": p.name, "org": p.seller.name, "status": p.status, "isDemo": p.is_demo} for p in ps]
    items += [{"id": s.id, "kind": "space", "title": s.title, "org": s.host.name, "status": s.status, "isDemo": s.is_demo} for s in ss]
    return {"items": items, "total": len(items)}


@router.post("/listings/{kind}/{lid}/takedown")
def takedown(kind: str, lid: str, ctx: Auth):
    _admin(ctx)
    obj = ctx.db.get(Product if kind == "product" else Space, lid)
    if not obj:
        raise err(404, "not_found", "Annonce introuvable")
    obj.status = "ARCHIVED"
    org_id = obj.seller_org_id if kind == "product" else obj.host_org_id
    record(ctx.db, kind, obj.id, "TAKEN_DOWN", ctx.user.id)
    notify(ctx.db, f"Annonce retirée par la modération : {getattr(obj, 'name', None) or obj.title}", "", org_id=org_id, kind="moderation")
    ctx.db.commit()
    return {"ok": True}


class CategoryIn(In):
    id: str
    fr: str
    ar: str


@router.post("/categories")
def upsert_category(body: CategoryIn, ctx: Auth):
    _admin(ctx)
    c = ctx.db.get(Category, body.id) or Category(id=body.id)
    c.fr, c.ar = body.fr, body.ar
    ctx.db.add(c)
    record(ctx.db, "category", body.id, "UPSERTED", ctx.user.id)
    ctx.db.commit()
    return {"id": c.id, "fr": c.fr, "ar": c.ar}


@router.delete("/categories/{cid}")
def delete_category(cid: str, ctx: Auth):
    _admin(ctx)
    if ctx.db.scalar(select(Product.id).where(Product.category_id == cid).limit(1)):
        raise err(409, "in_use", "Catégorie utilisée par des produits")
    c = ctx.db.get(Category, cid)
    if c:
        ctx.db.delete(c)
        record(ctx.db, "category", cid, "DELETED", ctx.user.id)
        ctx.db.commit()
    return {"ok": True}


@router.get("/sms")
def sms_outbox(ctx: Auth):
    _admin(ctx)
    rows = ctx.db.scalars(select(SmsMessage).order_by(SmsMessage.id.desc()).limit(200)).all()
    return {"items": [{"id": str(m.id), "to": m.to_phone, "body": m.body, "kind": m.kind, "provider": m.provider, "status": m.status,
                       "createdAt": m.created_at.isoformat()} for m in rows], "total": len(rows)}
