"""SearchProvider for storage spaces: PostgreSQL unaccent + trigram typo tolerance + synonyms for v1.
Swap for Meilisearch/Typesense by implementing the same two methods."""

from typing import Protocol

from sqlalchemy import bindparam, text
from sqlalchemy.orm import Session

from .synonyms import expand


class SearchProvider(Protocol):
    def space_ids(self, db: Session, f: dict) -> tuple[list[str], int]: ...


SPACE_SQL = """
SELECT s.id, count(*) OVER () AS total FROM spaces s
JOIN organizations o ON o.id = s.host_org_id
WHERE s.status = 'PUBLISHED' AND o.verification = 'VERIFIED'
  AND (:q = '' OR EXISTS (SELECT 1 FROM unnest(CAST(:qs AS text[])) AS v
       WHERE f_unaccent(lower(concat_ws(' ', s.title, s.description, s.commune))) LIKE '%' || v || '%'
          OR word_similarity(v, f_unaccent(lower(concat_ws(' ', s.title, s.commune)))) > 0.45))
  AND (:wilaya = 0 OR s.wilaya = :wilaya)
  AND (:commune = '' OR f_unaccent(lower(s.commune)) LIKE '%' || :commune || '%')
  AND (:surface_min = 0 OR coalesce(s.surface_m2, 0) >= :surface_min)
  AND (:pallets_min = 0 OR coalesce(s.pallet_positions, 0) >= :pallets_min)
  AND (:type = '' OR s.type = :type)
  AND (:price_max = 0 OR s.price_per_month_da <= :price_max)
  AND (:min_term_max = 0 OR s.min_term_months <= :min_term_max)
  AND s.services @> CAST(:services AS varchar[])
ORDER BY
  CASE WHEN :sort = 'price' THEN s.price_per_month_da END ASC,
  CASE WHEN :sort = 'surface' THEN s.surface_m2 END DESC NULLS LAST,
  s.created_at DESC
LIMIT :limit OFFSET :offset
"""


def _norm(db: Session, q: str) -> str:
    q = (q or "").strip()[:100]
    return db.scalar(text("SELECT f_unaccent(lower(:q))"), {"q": q}) if q else ""


def _variants(db: Session, q: str) -> list[str]:
    """The normalized query plus its synonyms (French / Arabic / darija), each unaccented like the documents."""
    return [_norm(db, v) for v in expand(q)] or [""]


class PgSearch:
    def space_ids(self, db: Session, f: dict) -> tuple[list[str], int]:
        services = [s for s in (f.get("services") or "").split(",") if s]
        stmt = text(SPACE_SQL).bindparams(bindparam("services", value=services), bindparam("qs", value=_variants(db, f.get("q", ""))))
        rows = db.execute(stmt, {
            "q": _norm(db, f.get("q", "")), "wilaya": f.get("wilaya") or 0, "commune": _norm(db, f.get("commune", "")),
            "surface_min": f.get("surfaceMin") or 0, "pallets_min": f.get("palletsMin") or 0, "type": f.get("type") or "",
            "price_max": f.get("priceMax") or 0, "min_term_max": f.get("minTermMax") or 0,
            "sort": f.get("sort") or "relevance", "to": f.get("to") or 0, "limit": 200 if f.get("sort") == "distance" else 50, "offset": 0,
        }).all()
        return [r.id for r in rows], (rows[0].total if rows else 0)


provider: SearchProvider = PgSearch()
