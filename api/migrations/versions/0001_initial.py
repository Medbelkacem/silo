"""Initial schema, search extensions, append-only events, reference categories.

Revision ID: 0001
"""

from alembic import op

from app import models  # noqa: F401
from app.db import Base

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

CATEGORIES = [
    ("alimentation", "Alimentation", "مواد غذائية"), ("boissons", "Boissons", "مشروبات"),
    ("hygiene-beaute", "Hygiène et beauté", "نظافة وتجميل"), ("entretien", "Produits d'entretien", "مواد التنظيف"),
    ("electromenager", "Électroménager", "أجهزة كهرومنزلية"), ("electronique", "Électronique", "إلكترونيات"),
    ("telephonie", "Téléphonie et accessoires", "هواتف وملحقات"), ("informatique", "Informatique", "إعلام آلي"),
    ("textile", "Textile et habillement", "نسيج وملابس"), ("chaussures", "Chaussures", "أحذية"),
    ("maison", "Maison et cuisine", "المنزل والمطبخ"), ("quincaillerie", "Bricolage et quincaillerie", "أدوات وخردوات"),
    ("construction", "Matériaux de construction", "مواد البناء"), ("agricole", "Agricole", "فلاحة"),
    ("auto", "Pièces auto et moto", "قطع غيار"), ("papeterie", "Papeterie et fournitures", "أدوات مكتبية"),
    ("jouets", "Jouets et puériculture", "ألعاب ومستلزمات الأطفال"), ("parapharmacie", "Parapharmacie", "شبه صيدلية"),
    ("emballage", "Emballage", "تغليف"),
]


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    op.execute("""
        CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text
        LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS $$ SELECT public.unaccent('public.unaccent', $1) $$
    """)
    Base.metadata.create_all(op.get_bind())
    op.execute("""
        CREATE OR REPLACE FUNCTION events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'events is append-only'; END $$
    """)
    op.execute("CREATE TRIGGER events_no_update BEFORE UPDATE OR DELETE ON events FOR EACH ROW EXECUTE FUNCTION events_append_only()")
    op.execute("CREATE INDEX products_name_trgm ON products USING gin (f_unaccent(lower(name)) gin_trgm_ops)")
    op.execute("CREATE INDEX spaces_commune_trgm ON spaces USING gin (f_unaccent(lower(commune)) gin_trgm_ops)")
    for cid, fr, ar in CATEGORIES:
        op.execute(f"INSERT INTO categories (id, fr, ar) VALUES ('{cid}', $${fr}$$, $${ar}$$)")


def downgrade() -> None:
    Base.metadata.drop_all(op.get_bind())
    op.execute("DROP FUNCTION IF EXISTS events_append_only")
    op.execute("DROP FUNCTION IF EXISTS f_unaccent")
