"""Pickup points, uploaded photos.

Revision ID: 0006
"""

from alembic import op

from app.db import Base

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind, tables=[Base.metadata.tables["media"], Base.metadata.tables["pickup_points"]])
    # Idempotent: on a fresh database 0001 already created these columns from the current models.
    op.execute("ALTER TABLE orders ADD COLUMN IF NOT EXISTS pickup_point_id varchar(32) REFERENCES pickup_points(id)")
    op.execute("ALTER TABLE parcels ADD COLUMN IF NOT EXISTS collected_by_org_id varchar(32) REFERENCES organizations(id)")
    op.execute("ALTER TABLE spaces ADD COLUMN IF NOT EXISTS photos varchar(80)[] NOT NULL DEFAULT '{}'")


def downgrade() -> None:
    op.execute("ALTER TABLE spaces DROP COLUMN IF EXISTS photos")
    op.execute("ALTER TABLE parcels DROP COLUMN IF EXISTS collected_by_org_id")
    op.execute("ALTER TABLE orders DROP COLUMN IF EXISTS pickup_point_id")
    op.drop_table("pickup_points")
    op.drop_table("media")
