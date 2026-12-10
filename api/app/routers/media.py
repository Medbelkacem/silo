"""Photo upload (spaces, products). The browser resizes before sending; the server checks type, magic bytes and size."""

import re

from fastapi import APIRouter, Response, UploadFile
from sqlalchemy import func, select

from ..deps import Auth, Db, err
from ..models import Media

router = APIRouter(tags=["media"])

MAX_BYTES = 2_000_000
MAX_PER_USER = 300
MAGIC = {"image/jpeg": (b"\xff\xd8\xff",), "image/png": (b"\x89PNG\r\n\x1a\n",), "image/webp": (b"RIFF",)}
URL_RE = re.compile(r"^/api/media/([0-9a-f]{32})$")


@router.post("/media")
async def upload(file: UploadFile, ctx: Auth):
    ctype = (file.content_type or "").lower()
    if ctype not in MAGIC:
        raise err(415, "bad_type", "Formats acceptés : JPEG, PNG, WebP")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise err(413, "too_large", "Image trop lourde (2 Mo maximum)")
    if not any(data.startswith(m) for m in MAGIC[ctype]) or (ctype == "image/webp" and data[8:12] != b"WEBP"):
        raise err(415, "bad_content", "Le fichier n'est pas une image valide")
    if (ctx.db.scalar(select(func.count()).select_from(Media).where(Media.owner_user_id == ctx.user.id)) or 0) >= MAX_PER_USER:
        raise err(429, "quota", "Trop d'images envoyées")
    m = Media(owner_user_id=ctx.user.id, content_type=ctype, size=len(data), data=data)
    ctx.db.add(m)
    ctx.db.commit()
    return {"id": m.id, "url": f"/api/media/{m.id}"}


@router.get("/media/{mid}")
def serve(mid: str, db: Db):
    m = db.get(Media, mid) if re.fullmatch(r"[0-9a-f]{32}", mid) else None
    if not m:
        raise err(404, "not_found", "Image introuvable")
    return Response(m.data, media_type=m.content_type, headers={"Cache-Control": "public, max-age=31536000, immutable"})


def check_urls(ctx, urls: list[str]) -> list[str]:
    """Only images uploaded by the current user can be attached."""
    out = []
    for u in urls:
        mt = URL_RE.match(u or "")
        m = ctx.db.get(Media, mt.group(1)) if mt else None
        if not m or m.owner_user_id != ctx.user.id:
            raise err(422, "bad_photo", "Photo inconnue")
        out.append(u)
    return out
