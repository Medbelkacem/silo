from sqlalchemy.orm import Session

from .models import Notification


def notify(db: Session, title: str, link: str = "", *, org_id: str | None = None, user_id: str | None = None, kind: str = "info") -> None:
    """In-app notification for an organization (all its members) or one user."""
    db.add(Notification(org_id=org_id, user_id=user_id, kind=kind, title=title[:200], link=link[:200]))
