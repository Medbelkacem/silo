"""SearchProvider: PostgreSQL full-text (unaccent) + trigram typo tolerance for v1.
Swap for Meilisearch/Typesense by implementing the same two methods."""

from typing import Protocol

from sqlalchemy import bindparam, text
from sqlalchemy.orm import Session

from .synonyms import expand


class SearchProvider(Protocol):
    def product_ids(self, db: Session, f: dict) -> tuple[list[str], int]: ...
    def space_ids(self, db: Session, f: dict) -> tuple[list[str], int]: ...


PRODUCT_SQL = """
WITH base AS (
  SELECT p.id, p.created_at,
    f_unaccent(lower(concat_ws(' ', p.name, p.brand, p.sku, p.description, p.contents, c.fr, c.ar))) AS doc,
    f_unaccent(lower(p.name)) AS nm,
    (SELECT min(t.unit_price_da) FROM price_tiers t WHERE t.product_id = p.id) AS min_price,
    (SELECT coalesce(sum(s.stock_qty - s.reserved_qty), 0) FROM stock_levels s WHERE s.product_id = p.id) AS avail,
    (SELECT coalesce(min(s.low_stock_at), 20) FROM stock_levels s WHERE s.product_id = p.id) AS low,
    EXISTS (SELECT 1 FROM stock_levels s JOIN stock_locations l ON l.id = s.location_id
            WHERE s.product_id = p.id AND l.wilaya = :to) AS local
  FROM products p
  JOIN categories c ON c.id = p.category_id
  JOIN organizations o ON o.id = p.seller_org_id
  WHERE p.status = 'PUBLISHED' AND o.verification = 'VERIFIED'
    AND (:category = '' OR p.category_id = :category)
    AND (:min_order_max = 0 OR p.min_order_qty <= :min_order_max)
    AND (:wilaya = 0 OR EXISTS (SELECT 1 FROM stock_levels s JOIN stock_locations l ON l.id = s.location_id
                                WHERE s.product_id = p.id AND l.wilaya = :wilaya))
), scored AS (
  SELECT *,
    CASE WHEN :q = '' THEN 0 ELSE
      (SELECT max(ts_rank(to_tsvector('simple', doc), plainto_tsquery('simple', v)) * 2 + word_similarity(v, nm) + similarity(v, nm)
                  - CASE WHEN v = :q THEN 0 ELSE 0.05 END)
       FROM unnest(CAST(:qs AS text[])) AS v) END AS score,
    CASE WHEN avail <= 0 THEN 'OUT' WHEN avail < low THEN 'LIMITED' ELSE 'AVAILABLE' END AS band
  FROM base
  WHERE :q = '' OR EXISTS (
    SELECT 1 FROM unnest(CAST(:qs AS text[])) AS v
    WHERE to_tsvector('simple', doc) @@ plainto_tsquery('simple', v) OR word_similarity(v, doc) > 0.45 OR doc LIKE '%' || v || '%')
)
SELECT id, count(*) OVER () AS total FROM scored
WHERE (:price_min = 0 OR min_price >= :price_min) AND (:price_max = 0 OR min_price <= :price_max)
  AND (:band = '' OR band = :band)
ORDER BY
  CASE WHEN :sort = 'price' THEN min_price END ASC,
  CASE WHEN :sort = 'availability' THEN avail END DESC,
  score DESC, (band <> 'OUT') DESC, created_at DESC
LIMIT :limit OFFSET :offset
"""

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
    def product_ids(self, db: Session, f: dict) -> tuple[list[str], int]:
        stmt = text(PRODUCT_SQL).bindparams(bindparam("qs", value=_variants(db, f.get("q", ""))))
        rows = db.execute(stmt, {
            "q": _norm(db, f.get("q", "")), "category": f.get("category") or "", "wilaya": f.get("wilaya") or 0,
            "min_order_max": f.get("minOrderMax") or 0, "price_min": f.get("priceMin") or 0,
            "price_max": f.get("priceMax") or 0, "band": f.get("band") or "", "sort": f.get("sort") or "relevance",
            "to": f.get("to") or 0, "limit": 200 if f.get("sort") == "distance" else 50, "offset": 0,
        }).all()
        return [r.id for r in rows], (rows[0].total if rows else 0)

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
