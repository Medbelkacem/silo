"""Independent couriers: users.is_courier.

Revision ID: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("is_courier", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute("UPDATE users SET is_courier = true WHERE id IN (SELECT user_id FROM memberships WHERE role = 'COURIER')")


def downgrade() -> None:
    op.drop_column("users", "is_courier")
