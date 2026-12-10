"""SMS outbox.

Revision ID: 0004
"""

from alembic import op

from app.db import Base

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(op.get_bind(), tables=[Base.metadata.tables["sms_messages"]])


def downgrade() -> None:
    op.drop_table("sms_messages")
