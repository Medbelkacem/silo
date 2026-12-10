"""Full MVP: requests, offers, bookings, transfers, settlements, disputes, ratings, notifications, saved searches.

Revision ID: 0003
"""

import sqlalchemy as sa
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
    op.add_column("spaces", sa.Column("address", sa.String(240), nullable=False, server_default=""))
    op.add_column("stock_locations", sa.Column("space_id", sa.String(32), sa.ForeignKey("spaces.id"), nullable=True))
    bind = op.get_bind()
    Base.metadata.create_all(bind, tables=[Base.metadata.tables[t] for t in NEW])
    _ = models


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind, tables=[Base.metadata.tables[t] for t in reversed(NEW)])
    op.drop_column("stock_locations", "space_id")
    op.drop_column("spaces", "address")
