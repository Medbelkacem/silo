"""Independent couriers: users.is_courier.

Revision ID: 0002
"""

from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Idempotent: 0001 builds tables from the current models, so on a fresh database the column already exists.
    op.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_courier boolean NOT NULL DEFAULT false")
    op.execute("UPDATE users SET is_courier = true WHERE id IN (SELECT user_id FROM memberships WHERE role = 'COURIER')")


def downgrade() -> None:
    op.drop_column("users", "is_courier")
