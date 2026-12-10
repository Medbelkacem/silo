"""Pluggable SMS provider. `console` (default) logs and keeps the message in the outbox table, which the
admin can read in /a/sms. A real provider implements `send()` and is selected with SILO_SMS_PROVIDER."""

import logging
from typing import Protocol

from sqlalchemy.orm import Session

from .config import settings
from .models import SmsMessage

log = logging.getLogger("silo.sms")


class SmsProvider(Protocol):
    name: str

    def send(self, to: str, body: str) -> bool: ...


class ConsoleProvider:
    name = "console"

    def send(self, to: str, body: str) -> bool:
        log.warning("[SMS console] to %s: %s", to, body)
        return True


PROVIDERS: dict[str, SmsProvider] = {"console": ConsoleProvider()}


def send_sms(db: Session, to: str, body: str, kind: str, parcel_id: str | None = None) -> None:
    p = PROVIDERS.get(settings().sms_provider, PROVIDERS["console"])
    ok = p.send(to, body)
    db.add(SmsMessage(to_phone=to, body=body[:480], kind=kind, provider=p.name, status="SENT" if ok else "FAILED", parcel_id=parcel_id))


def tracking_url(token: str) -> str:
    return f"{settings().web_origin.rstrip('/')}/track/{token}"
