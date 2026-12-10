from fastapi import APIRouter
from sqlalchemy import select

from ..deps import Auth, err
from ..events import record
from ..models import Event, Organization, User
from ..schemas import org_out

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
