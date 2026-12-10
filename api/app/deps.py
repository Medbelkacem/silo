from dataclasses import dataclass
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import Membership, Organization, User
from .security import read_token

Db = Annotated[Session, Depends(get_db)]


def err(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status, detail={"code": code, "message": message})


@dataclass
class Ctx:
    user: User
    org: Organization | None
    db: Session

    def require_org(self, flag: str) -> Organization:
        if not self.org or not getattr(self.org, f"is_{flag}"):
            raise err(403, "forbidden", "Rôle non activé pour cette organisation")
        return self.org


def current(db: Db, silo_access: Annotated[str | None, Cookie()] = None) -> Ctx:
    uid = read_token(silo_access, "access") if silo_access else None
    user = db.get(User, uid) if uid else None
    if not user:
        raise err(401, "unauthenticated", "Connexion requise")
    org = None
    if user.active_org_id:
        m = db.scalar(select(Membership).where(Membership.user_id == user.id, Membership.org_id == user.active_org_id, Membership.role != "COURIER"))
        org = m.org if m else None
    return Ctx(user=user, org=org, db=db)


Auth = Annotated[Ctx, Depends(current)]


def optional(db: Db, silo_access: Annotated[str | None, Cookie()] = None) -> Ctx | None:
    try:
        return current(db, silo_access)
    except HTTPException:
        return None


MaybeAuth = Annotated[Ctx | None, Depends(optional)]
