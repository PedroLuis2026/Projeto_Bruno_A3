"""Refatorando DataBase

Revision ID: 187d82e37f13
Revises: f08fb4184c52
Create Date: 2026-12-02 23:18:56.915311

"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "187d82e37f13"
down_revision = "f08fb4184c52"
branch_labels = None
depends_on = None


def upgrade():
    # Renomeia as tabelas preservando todos os dados existentes
    op.rename_table("emails", "email")
    op.rename_table("medicamentos", "medicamento")
    op.rename_table("types", "type")
    op.rename_table("medicos", "medico")
    op.rename_table("usuarios", "usuario")
    op.rename_table("documents", "document")
    op.rename_table("receita_itens", "receita_item")

    # Única alteração estrutural real: constraint UNIQUE em dados_medico.id_medico
    with op.batch_alter_table("dados_medico", schema=None) as batch_op:
        batch_op.create_unique_constraint("uq_dados_medico_id_medico", ["id_medico"])


def downgrade():
    with op.batch_alter_table("dados_medico", schema=None) as batch_op:
        batch_op.drop_constraint("uq_dados_medico_id_medico", type_="unique")

    op.rename_table("receita_item", "receita_itens")
    op.rename_table("document", "documents")
    op.rename_table("usuario", "usuarios")
    op.rename_table("medico", "medicos")
    op.rename_table("type", "types")
    op.rename_table("medicamento", "medicamentos")
    op.rename_table("email", "emails")
    # ### end Alembic commands ###
