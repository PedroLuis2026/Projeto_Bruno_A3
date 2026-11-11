from .base import db
import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship
from datetime import datetime
from datetime import timedelta

class User(db.Model):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String, nullable=False)
    email: Mapped[str] = mapped_column(sa.String, nullable=False, unique=True)
    password: Mapped[str] = mapped_column(sa.String, nullable=False)
    type_user_id: Mapped[int] = mapped_column(sa.ForeignKey("types.id"))
    status: Mapped[str] = mapped_column(sa.String, nullable=False)
    created: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado: Mapped[datetime] = mapped_column(sa.DateTime, nullable=True)

    type: Mapped["Types"] = relationship(back_populates="users")
    documents: Mapped[list["Documents"]] = relationship(back_populates="user")
    historico: Mapped[list["Historico"]] = relationship(back_populates="user")
    receitas: Mapped[list["Receita"]] = relationship(back_populates="paciente")

class Medico(db.Model):
    __tablename__ = "medico"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String, nullable=False)
    email: Mapped[str] = mapped_column(sa.String, nullable=False, unique=True)
    password: Mapped[str] = mapped_column(sa.String, nullable=False)
    type_user_id: Mapped[int] = mapped_column(sa.ForeignKey("types.id"))
    status: Mapped[str] = mapped_column(sa.String, nullable=False)
    created: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado: Mapped[datetime] = mapped_column(sa.DateTime, nullable=True)
    
    type: Mapped["Types"] = relationship(back_populates="users")
    documents: Mapped[list["Documents"]] = relationship(back_populates="user")
    historico: Mapped[list["Historico"]] = relationship(back_populates="user")
    receitas: Mapped[list["Receita"]] = relationship(back_populates="medico")
    dados_medico: Mapped["DadosMedico"] = relationship(back_populates="medico")
 
class DadosMedico(db.Model):

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    id_medico: Mapped[int] = mapped_column(sa.ForeignKey, nullable=False)
    crm: Mapped[str] = mapped_column(sa.Stirng, nullable=False)
    uf_crm: Mapped[str] = mapped_column(sa.String(2), nullable=False)
    especialidade: Mapped[str] = mapped_column(sa.String, nullable=False)
    
    medico: Mapped["Medico"] = relationship(back_populates="dados_medico")

class Rh(db.Model):

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String, nullable=False)
    email: Mapped[str] = mapped_column(sa.String, nullable=False, unique=True)
    password: Mapped[str] = mapped_column(sa.String, nullable=False)
    type_user_id: Mapped[int] = mapped_column(sa.ForeignKey("types.id"))
    status: Mapped[str] = mapped_column(sa.String, nullable=False)
    created: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado: Mapped[datetime] = mapped_column(sa.DateTime, nullable=True)
    
    type: Mapped["Types"] = relationship(back_populates="users")
    historico: Mapped[list["Historico"]] = relationship(back_populates="user")

class Types(db.Model):
    __tablename__ = "types"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    tipo: Mapped[str] = mapped_column(sa.String, nullable=False)

    users: Mapped[list["User"]] = relationship(back_populates="type")

class Documents(db.Model):
    __tablename__ = "documents"
    
    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(sa.ForeignKey, nullable=False)
    nome_arquivo: Mapped[str] = mapped_column(sa.String, nullable=False)
    path_arquivo: Mapped[str] = mapped_column(sa.String, nullable=False)
    prefix: Mapped[str] = mapped_column(sa.String, nullable=False)
    tamanho: Mapped[float] = mapped_column(sa.Float, nullable=False)
    data_envio: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())

    user = Mapped["User"] = relationship(back_populates="documents")

class Historico(db.Model):
    __tablename__ = "historico"
    
    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(sa.ForeignKey, nullable=True)
    entidade_id: Mapped[int] = mapped_column(sa.ForeignKey, nullable=False)
    acao: Mapped[str] = mapped_column(sa.String, nullable=False)
    data_hora: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    detalhes: Mapped[str] = mapped_column(sa.String, nullable=False)

    user = Mapped["User"] = relationship(back_populates="historico")

class Medicamentos(db.Model):
    __tablename__ = "medicamentos"
    
    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String, nullable=False)
    concentracao: Mapped[str] = mapped_column(sa.String, nullable=False)
    forma_farmaceutica: Mapped[str] = mapped_column(sa.String, nullable=False)


class ReceitaItens(db.Model):
    __tablename__ = "receita_itens"
    
    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    medicamento_id: Mapped[int] = mapped_column(sa.ForeignKey, nullable=False)
    dosagem: Mapped[str] = mapped_column(sa.String, nullable=False)
    frequencia: Mapped[str] = mapped_column(sa.String, nullable=False)
    quantidade: Mapped[str] = mapped_column(sa.String, nullable=False)
    orientacoes: Mapped[str] = mapped_column(sa.String, nullable=True)
    ordem: Mapped[int] = mapped_column(sa.String, nullable=False)

    medicamento = Mapped["Medicamentos"] = relationship("Medicamentos")

class Receita(db.Model):
    __tablename__ = "receita"
    
    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    paciente_id: Mapped[int] = mapped_column(sa.ForeignKey, nullable=False)
    medico_id: Mapped[int] = mapped_column(sa.ForeignKey, nullable=False)
    document_id: Mapped[int] = mapped_column(sa.ForeignKey, nullable=False)
    data_emissao: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    data_validade: Mapped[datetime] = mapped_column(sa.Datetime, default=lambda:datetime.now() + timedelta(days=15))

    paciente: Mapped["User"] = relationship(back_populates="receitas")
    medico: Mapped["Medico"] = relationship(back_populates="receitas")

    