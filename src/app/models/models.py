from .base import db
import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime

class User(db.Model):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String, nullable=False)
    email: Mapped[str] = mapped_column(sa.String, nullable=False, unique=True)
    password: Mapped[str] = mapped_column(sa.Strign, nullable=False)
    type_user_id: Mapped[int] = mapped_column(sa.ForeignKey("types.id"))
    status: Mapped[str] = mapped_column(sa.String, nullable=False)
    created: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado: Mapped[datetime] = mapped_column(sa.Datetime, nullable=True)

    type: Mapped["Types"] = relationship(back_populates="users")
    documents: Mapped[list["Documents"]] = relationship(back_populates="user")

class Types(db.Model):
    __tablename__ = "types"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    tipo: Mapped[str] = mapped_column(sa.String, nullable=False)

    users: Mapped[list["User"]] = relationship(back_populates="type")

class Documents(db.Model):
    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(sa.ForeignKey, nullable=False)
    nome_arquivo: Mapped[str] = mapped_column(sa.String, nullable=False)
    path_arquivo: Mapped[str] = mapped_column(sa.String, nullable=False)
    prefix: Mapped[str] = mapped_column(sa.String, nullable=False)
    tamanho: Mapped[float] = mapped_column(sa.Float, nullable=False)
    data_envio: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())

    