"""Full MVP: requests, offers, bookings, transfers, settlements, disputes, ratings, notifications, saved searches.

Revision ID: 0003
"""

from alembic import op

from app import models
from app.db import Base

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

NEW = ["requests", "request_matches", "offers", "bookings", "stock_transfers", "transfer_items",
       "settlement_lines", "disputes", "ratings", "notifications", "saved_searches"]


def upgrade() -> None:
    # Idempotent: on a fresh database 0001 already created these columns from the current models.
    op.execute("ALTER TABLE spaces ADD COLUMN IF NOT EXISTS address varchar(240) NOT NULL DEFAULT ''")
    op.execute("ALTER TABLE stock_locations ADD COLUMN IF NOT EXISTS space_id varchar(32) REFERENCES spaces(id)")
    bind = op.get_bind()
    Base.metadata.create_all(bind, tables=[Base.metadata.tables[t] for t in NEW])
    _ = models


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind, tables=[Base.metadata.tables[t] for t in reversed(NEW)])
    op.drop_column("stock_locations", "space_id")
    op.drop_column("spaces", "address")
