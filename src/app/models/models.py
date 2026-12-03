from datetime import datetime, timedelta
from typing import Optional

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, declared_attr, mapped_column, relationship

from .base import db


class UserBaseMixin:
    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String, nullable=False)
    email_id: Mapped[int] = mapped_column(
        sa.ForeignKey("email.id"), nullable=False, unique=True
    )
    password: Mapped[str] = mapped_column(sa.String, nullable=False)
    type_user_id: Mapped[int] = mapped_column(sa.ForeignKey("type.id"), nullable=False)
    status: Mapped[str] = mapped_column(sa.String, nullable=False, default="ativo")
    created: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True, onupdate=sa.func.now()
    )

    @declared_attr
    def type(cls) -> Mapped["Types"]:
        return relationship("Types", back_populates=f"{cls.__tablename__}")

    @declared_attr
    def email(cls) -> Mapped["Emails"]:
        return relationship("Emails", back_populates=f"{cls.__tablename__}_email")


class Emails(db.Model):
    __tablename__ = "email"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    email_name: Mapped[str] = mapped_column(sa.String, nullable=False, unique=True)

    usuario_email: Mapped[Optional["User"]] = relationship(
        back_populates="email", uselist=False
    )
    medico_email: Mapped[Optional["Medico"]] = relationship(
        back_populates="email", uselist=False
    )
    rh_email: Mapped[Optional["Rh"]] = relationship(
        back_populates="email", uselist=False
    )


class Types(db.Model):
    __tablename__ = "type"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    tipo: Mapped[str] = mapped_column(sa.String, nullable=False, unique=True)

    usuario: Mapped[list["User"]] = relationship(back_populates="type")
    medico: Mapped[list["Medico"]] = relationship(back_populates="type")
    rh: Mapped[list["Rh"]] = relationship(back_populates="type")


class User(UserBaseMixin, db.Model):
    __tablename__ = "usuario"

    documents: Mapped[list["Documents"]] = relationship(back_populates="user")
    historico: Mapped[list["Historico"]] = relationship(back_populates="user")
    receitas: Mapped[list["Receita"]] = relationship(back_populates="paciente")


class Medico(UserBaseMixin, db.Model):
    __tablename__ = "medico"

    documents: Mapped[list["Documents"]] = relationship(back_populates="medico")
    historico: Mapped[list["Historico"]] = relationship(back_populates="medico")
    receitas: Mapped[list["Receita"]] = relationship(back_populates="medico")
    dados_medico: Mapped[Optional["DadosMedico"]] = relationship(
        back_populates="medico", uselist=False
    )


class DadosMedico(db.Model):
    __tablename__ = "dados_medico"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    id_medico: Mapped[int] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=False, unique=True
    )
    crm: Mapped[str] = mapped_column(sa.String, nullable=False)
    uf_crm: Mapped[str] = mapped_column(sa.String(2), nullable=False)
    especialidade: Mapped[str] = mapped_column(sa.String, nullable=False)

    medico: Mapped["Medico"] = relationship(back_populates="dados_medico")


class Rh(UserBaseMixin, db.Model):
    __tablename__ = "rh"

    historico: Mapped[list["Historico"]] = relationship(back_populates="rh")


class Documents(db.Model):
    __tablename__ = "document"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=True
    )
    medico_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=True
    )
    nome_arquivo: Mapped[str] = mapped_column(sa.String, nullable=False)
    path_arquivo: Mapped[str] = mapped_column(sa.String, nullable=False)
    prefix: Mapped[str] = mapped_column(sa.String, nullable=False)
    tamanho: Mapped[float] = mapped_column(sa.Float, nullable=False)
    data_envio: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())

    user: Mapped[Optional["User"]] = relationship(back_populates="documents")
    medico: Mapped[Optional["Medico"]] = relationship(back_populates="documents")
    receitas: Mapped[list["Receita"]] = relationship(back_populates="document")


class Historico(db.Model):
    __tablename__ = "historico"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=True
    )
    medico_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=True
    )
    rh_id: Mapped[Optional[int]] = mapped_column(sa.ForeignKey("rh.id"), nullable=True)
    entidade_nome: Mapped[str] = mapped_column(sa.String, nullable=False)
    entidade_id: Mapped[int] = mapped_column(sa.Integer, nullable=False)
    acao: Mapped[str] = mapped_column(sa.String, nullable=False)
    data_hora: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    detalhes: Mapped[str] = mapped_column(sa.String, nullable=False)

    user: Mapped[Optional["User"]] = relationship(back_populates="historico")
    medico: Mapped[Optional["Medico"]] = relationship(back_populates="historico")
    rh: Mapped[Optional["Rh"]] = relationship(back_populates="historico")


class Medicamentos(db.Model):
    __tablename__ = "medicamento"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String, nullable=False)
    concentracao: Mapped[str] = mapped_column(sa.String, nullable=False)
    forma_farmaceutica: Mapped[str] = mapped_column(sa.String, nullable=False)

    receita_itens: Mapped[list["ReceitaItens"]] = relationship(
        back_populates="medicamento"
    )


class ReceitaItens(db.Model):
    __tablename__ = "receita_item"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    medicamento_id: Mapped[int] = mapped_column(
        sa.ForeignKey("medicamento.id"), nullable=False
    )
    receita_id: Mapped[int] = mapped_column(sa.ForeignKey("receita.id"), nullable=False)
    dosagem: Mapped[str] = mapped_column(sa.String, nullable=False)
    frequencia: Mapped[str] = mapped_column(sa.String, nullable=False)
    quantidade: Mapped[str] = mapped_column(sa.String, nullable=False)
    orientacoes: Mapped[Optional[str]] = mapped_column(sa.String, nullable=True)
    ordem: Mapped[str] = mapped_column(sa.String, nullable=False)

    medicamento: Mapped["Medicamentos"] = relationship(back_populates="receita_itens")
    receita: Mapped["Receita"] = relationship(back_populates="receita_itens")


class Receita(db.Model):
    __tablename__ = "receita"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    paciente_id: Mapped[int] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=False
    )
    medico_id: Mapped[int] = mapped_column(sa.ForeignKey("medico.id"), nullable=False)
    document_id: Mapped[int] = mapped_column(
        sa.ForeignKey("document.id"), nullable=False
    )
    data_emissao: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    data_validade: Mapped[datetime] = mapped_column(
        sa.DateTime, default=lambda: datetime.now() + timedelta(days=15)
    )

    paciente: Mapped["User"] = relationship(back_populates="receitas")
    medico: Mapped["Medico"] = relationship(back_populates="receitas")
    document: Mapped["Documents"] = relationship(back_populates="receitas")
    receita_itens: Mapped[list["ReceitaItens"]] = relationship(
        back_populates="receita"
    )
