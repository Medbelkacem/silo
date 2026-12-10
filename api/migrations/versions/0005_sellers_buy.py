"""Three kinds of account: buying moves into the seller account.

Revision ID: 0005
"""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Former buyer-only organizations become sellers; every seller can buy.
    op.execute("UPDATE organizations SET is_seller = true WHERE is_buyer AND NOT (is_seller OR is_host OR is_company)")
    op.execute("UPDATE organizations SET is_buyer = true WHERE is_seller")


def downgrade() -> None:
    pass
