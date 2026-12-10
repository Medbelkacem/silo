import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from .config import settings

_ph = PasswordHasher()


def hash_password(pw: str) -> str:
    return _ph.hash(pw)


def verify_password(pw: str, h: str) -> bool:
    try:
        return _ph.verify(h, pw)
    except (VerifyMismatchError, InvalidHashError):
        return False


def make_token(user_id: str, kind: str) -> str:
    s = settings()
    life = timedelta(minutes=s.access_minutes) if kind == "access" else timedelta(days=s.refresh_days)
    now = datetime.now(UTC)
    return jwt.encode({"sub": user_id, "typ": kind, "iat": now, "exp": now + life}, s.jwt_secret, algorithm="HS256")


def read_token(token: str, kind: str) -> str | None:
    try:
        data = jwt.decode(token, settings().jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    return data["sub"] if data.get("typ") == kind else None


# ---- delivery code -------------------------------------------------------------
# The 4-digit code is derived (HMAC) from the parcel id and attempt number, so no
# plaintext is stored: the database keeps only a hash for verification, and the
# public tracking page re-derives it only while the parcel is OUT_FOR_DELIVERY.

def delivery_code(parcel_id: str, attempt: int) -> str:
    mac = hmac.new(settings().code_secret.encode(), f"{parcel_id}:{attempt}".encode(), hashlib.sha256).digest()
    return f"{int.from_bytes(mac[:4], 'big') % 10000:04d}"


def code_hash(parcel_id: str, code: str) -> str:
    return hashlib.sha256(f"{parcel_id}:{code}:{settings().code_secret}".encode()).hexdigest()


def tracking_token() -> str:
    return secrets.token_urlsafe(16)[:22]


def tracking_code() -> str:
    a = secrets.randbelow(10000)
    b = secrets.randbelow(10000)
    return f"SLO-{a:04d}-{b:04d}"


def order_number() -> str:
    return f"CMD-{secrets.randbelow(10**6):06d}"
