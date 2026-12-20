"""add_consultation_messages

Revision ID: f2a9c4d18b02
Revises: e718b52c0001
Create Date: 2026-12-20 19:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = 'f2a9c4d18b02'
down_revision: Union[str, None] = 'e718b52c0001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'consultation_messages',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('appointment_id', sa.UUID(), nullable=False),
        sa.Column('sender_user_id', sa.UUID(), nullable=False),
        sa.Column('sender_role', sa.String(length=20), nullable=False),
        sa.Column('message_text', sa.Text(), nullable=False),
        sa.Column('read_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(['appointment_id'], ['consultation_appointments.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['sender_user_id'], ['users.user_id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_consultation_messages_appointment_id'), 'consultation_messages', ['appointment_id'], unique=False)
    op.create_index(op.f('ix_consultation_messages_sender_user_id'), 'consultation_messages', ['sender_user_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_consultation_messages_sender_user_id'), table_name='consultation_messages')
    op.drop_index(op.f('ix_consultation_messages_appointment_id'), table_name='consultation_messages')
    op.drop_table('consultation_messages')
