from sqlalchemy.orm import Session

from .models import Event


def record(db: Session, entity: str, entity_id: str, action: str, actor: str | None, data: dict | None = None) -> None:
    """Append one event. Never updated or deleted (DB trigger enforces it)."""
    db.add(Event(entity=entity, entity_id=entity_id, action=action, actor_user_id=actor, data=data))
