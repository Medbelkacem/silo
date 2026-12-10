import time
from collections import defaultdict

from fastapi import APIRouter, Request, Response
from sqlalchemy import func, select

from ..config import settings
from ..deps import Auth, Db, err
from ..events import record
from ..models import Membership, Organization, User
from ..schemas import In, Login, Register, Role, org_out, user_out
from ..security import hash_password, make_token, read_token, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])
orgs = APIRouter(prefix="/orgs", tags=["orgs"])

_attempts: dict[str, list[float]] = defaultdict(list)  # in-process limiter (Redis later)


def _set_cookies(resp: Response, user_id: str) -> None:
    s = settings()
    common = {"httponly": True, "secure": s.cookie_secure, "samesite": "lax"}
    resp.set_cookie("silo_access", make_token(user_id, "access"), max_age=s.access_minutes * 60, path="/", **common)
    resp.set_cookie("silo_refresh", make_token(user_id, "refresh"), max_age=s.refresh_days * 86400, path="/api/auth", **common)


def session_out(db, user: User) -> dict:
    ms = db.scalars(select(Membership).where(Membership.user_id == user.id)).all()
    org = next((m.org for m in ms if m.org_id == user.active_org_id and m.role != "COURIER"), None)
    return {
        "user": user_out(user),
        "org": org_out(org),
        "memberships": [{"orgId": m.org_id, "orgName": m.org.name, "role": m.role} for m in ms],
    }


@router.post("/register")
def register(body: Register, db: Db, resp: Response):
    email = body.email.lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise err(409, "email_taken", "Un compte existe déjà avec cet email")
    org_roles = [r for r in body.roles if r != "courier"]
    if org_roles and (not body.org_name or not body.wilaya):
        raise err(422, "org_required", "Nom de l'organisation et wilaya requis")
    user = User(email=email, password_hash=hash_password(body.password), name=body.name)
    db.add(user)
    db.flush()
    if org_roles:
        org = Organization(name=body.org_name, wilaya=body.wilaya, **{f"is_{r}": True for r in org_roles})
        db.add(org)
        db.flush()
        db.add(Membership(user_id=user.id, org_id=org.id, role="OWNER"))
        user.active_org_id = org.id
        record(db, "organization", org.id, "CREATED", user.id, {"roles": org_roles})
    record(db, "user", user.id, "REGISTERED", user.id)
    db.commit()
    _set_cookies(resp, user.id)
    return session_out(db, user)


@router.post("/login")
def login(body: Login, db: Db, req: Request, resp: Response):
    key = f"{body.email.lower()}|{req.client.host if req.client else ''}"
    now = time.monotonic()
    _attempts[key] = [t for t in _attempts[key] if now - t < 900]
    if len(_attempts[key]) >= settings().login_max_attempts:
        raise err(429, "rate_limited", "Trop d'essais. Réessayez dans 15 minutes.")
    user = db.scalar(select(User).where(func.lower(User.email) == body.email.lower()))
    if not user or not verify_password(body.password, user.password_hash):
        _attempts[key].append(now)
        raise err(401, "bad_credentials", "Email ou mot de passe incorrect")
    _attempts.pop(key, None)
    _set_cookies(resp, user.id)
    return session_out(db, user)


@router.post("/refresh")
def refresh(req: Request, resp: Response, db: Db):
    uid = read_token(req.cookies.get("silo_refresh", ""), "refresh")
    user = db.get(User, uid) if uid else None
    if not user:
        raise err(401, "unauthenticated", "Session expirée")
    _set_cookies(resp, user.id)
    return {"ok": True}


@router.post("/logout")
def logout(resp: Response):
    resp.delete_cookie("silo_access", path="/")
    resp.delete_cookie("silo_refresh", path="/api/auth")
    return {"ok": True}


@router.get("/session")
def session(ctx: Auth):
    return session_out(ctx.db, ctx.user)


class ActiveIn(In):
    org_id: str


class RoleIn(In):
    role: Role


@orgs.post("/active")
def set_active(body: ActiveIn, ctx: Auth):
    m = ctx.db.get(Membership, (ctx.user.id, body.org_id))
    if not m or m.role == "COURIER":
        raise err(403, "forbidden", "Accès refusé")
    ctx.user.active_org_id = body.org_id
    ctx.db.commit()
    return session_out(ctx.db, ctx.user)


@orgs.post("/current/roles")
def add_role(body: RoleIn, ctx: Auth):
    if not ctx.org or body.role == "courier":
        raise err(409, "no_org", "Aucune organisation active")
    setattr(ctx.org, f"is_{body.role}", True)
    record(ctx.db, "organization", ctx.org.id, "ROLE_ADDED", ctx.user.id, {"role": body.role})
    ctx.db.commit()
    return session_out(ctx.db, ctx.user)
