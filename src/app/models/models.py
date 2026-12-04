from datetime import datetime, timedelta
from typing import Optional

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, declared_attr, mapped_column, relationship

from .base import db
from .crypto import EncryptedText, gerar_hash_sensivel


def _retencao_prontuario_padrao() -> datetime:
    # Lei nº 13.787/2018 e Resolução CFM nº 1.821/2007 (guarda mínima de 20 anos)
    return datetime.now() + timedelta(days=365 * 20)


class UserBaseMixin:
    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String, nullable=False)
    email_id: Mapped[int] = mapped_column(
        sa.ForeignKey("email.id"), nullable=False, unique=True
    )
    password: Mapped[str] = mapped_column(sa.String, nullable=False)
    type_user_id: Mapped[int] = mapped_column(sa.ForeignKey("type.id"), nullable=False)
    status: Mapped[str] = mapped_column(sa.String(20), nullable=False, default="ativo")
    created: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True, onupdate=sa.func.now()
    )
    desativado_em: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True
    )
    anonimizado_em: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True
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
    email_name: Mapped[str] = mapped_column(sa.String(255), nullable=False, unique=True)

    usuario_email: Mapped[Optional["User"]] = relationship(
        back_populates="email", uselist=False
    )
    medico_email: Mapped[Optional["Medico"]] = relationship(
        back_populates="email", uselist=False
    )
    rh_email: Mapped[Optional["Rh"]] = relationship(
        back_populates="email", uselist=False
    )
    farmacia_email: Mapped[Optional["Farmacia"]] = relationship(
        back_populates="email", uselist=False
    )

    @property
    def owner(self):
        return (
            self.usuario_email
            or self.medico_email
            or self.rh_email
            or self.farmacia_email
        )


class Types(db.Model):
    __tablename__ = "type"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    tipo: Mapped[str] = mapped_column(sa.String(30), nullable=False, unique=True)

    usuario: Mapped[list["User"]] = relationship(back_populates="type")
    medico: Mapped[list["Medico"]] = relationship(back_populates="type")
    rh: Mapped[list["Rh"]] = relationship(back_populates="type")
    farmacia: Mapped[list["Farmacia"]] = relationship(back_populates="type")


class Rh(UserBaseMixin, db.Model):
    __tablename__ = "rh"

    matricula: Mapped[Optional[str]] = mapped_column(
        sa.String(30), nullable=True, unique=True
    )

    historico: Mapped[list["Historico"]] = relationship(back_populates="rh")
    usuarios_criados: Mapped[list["User"]] = relationship(
        back_populates="criado_por_rh", foreign_keys="User.criado_por_rh_id"
    )
    medicos_criados: Mapped[list["Medico"]] = relationship(
        back_populates="criado_por_rh", foreign_keys="Medico.criado_por_rh_id"
    )
    farmacias_criadas: Mapped[list["Farmacia"]] = relationship(
        back_populates="criado_por_rh", foreign_keys="Farmacia.criado_por_rh_id"
    )
    aceites_termo: Mapped[list["AceiteTermo"]] = relationship(
        back_populates="rh", foreign_keys="AceiteTermo.rh_id"
    )
    termos_confirmados: Mapped[list["AceiteTermo"]] = relationship(
        back_populates="confirmado_por_rh",
        foreign_keys="AceiteTermo.confirmado_por_rh_id",
    )


class User(UserBaseMixin, db.Model):
    __tablename__ = "usuario"

    criado_por_rh_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("rh.id"), nullable=True
    )

    criado_por_rh: Mapped[Optional["Rh"]] = relationship(
        back_populates="usuarios_criados", foreign_keys=[criado_por_rh_id]
    )
    ficha_medica: Mapped[Optional["FichaMedica"]] = relationship(
        back_populates="paciente", uselist=False
    )
    diagnosticos: Mapped[list["PacienteDiagnostico"]] = relationship(
        back_populates="paciente"
    )
    alergias: Mapped[list["PacienteAlergia"]] = relationship(back_populates="paciente")
    autorizacoes: Mapped[list["AutorizacaoAcesso"]] = relationship(
        back_populates="paciente"
    )
    exames: Mapped[list["Exame"]] = relationship(back_populates="paciente")
    documents: Mapped[list["Documents"]] = relationship(back_populates="user")
    historico: Mapped[list["Historico"]] = relationship(back_populates="user")
    receitas: Mapped[list["Receita"]] = relationship(back_populates="paciente")
    aceites_termo: Mapped[list["AceiteTermo"]] = relationship(back_populates="user")
    chamados_suporte: Mapped[list["ChamadoSuporte"]] = relationship(
        back_populates="user"
    )


class Medico(UserBaseMixin, db.Model):
    __tablename__ = "medico"

    criado_por_rh_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("rh.id"), nullable=True
    )

    criado_por_rh: Mapped[Optional["Rh"]] = relationship(
        back_populates="medicos_criados", foreign_keys=[criado_por_rh_id]
    )
    dados_medico: Mapped[Optional["DadosMedico"]] = relationship(
        back_populates="medico", uselist=False
    )
    documents: Mapped[list["Documents"]] = relationship(back_populates="medico")
    historico: Mapped[list["Historico"]] = relationship(back_populates="medico")
    receitas: Mapped[list["Receita"]] = relationship(back_populates="medico")
    fichas_atualizadas: Mapped[list["FichaMedica"]] = relationship(
        back_populates="atualizado_por_medico"
    )
    diagnosticos_registrados: Mapped[list["PacienteDiagnostico"]] = relationship(
        back_populates="medico"
    )
    alergias_registradas: Mapped[list["PacienteAlergia"]] = relationship(
        back_populates="medico"
    )
    autorizacoes_recebidas: Mapped[list["AutorizacaoAcesso"]] = relationship(
        back_populates="medico"
    )
    aceites_termo: Mapped[list["AceiteTermo"]] = relationship(back_populates="medico")


class DadosMedico(db.Model):
    __tablename__ = "dados_medico"
    __table_args__ = (
        sa.UniqueConstraint("crm", "uf_crm", name="uq_dados_medico_crm_uf"),
    )

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    id_medico: Mapped[int] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=False, unique=True
    )
    crm: Mapped[str] = mapped_column(sa.String(10), nullable=False)
    uf_crm: Mapped[str] = mapped_column(sa.String(2), nullable=False)
    especialidade: Mapped[str] = mapped_column(sa.String(60), nullable=False)

    medico: Mapped["Medico"] = relationship(back_populates="dados_medico")


class Farmacia(UserBaseMixin, db.Model):
    __tablename__ = "farmacia"

    criado_por_rh_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("rh.id"), nullable=True
    )

    criado_por_rh: Mapped[Optional["Rh"]] = relationship(
        back_populates="farmacias_criadas", foreign_keys=[criado_por_rh_id]
    )
    dados_farmacia: Mapped[Optional["DadosFarmacia"]] = relationship(
        back_populates="farmacia", uselist=False
    )
    historico: Mapped[list["Historico"]] = relationship(back_populates="farmacia")
    autorizacoes_recebidas: Mapped[list["AutorizacaoAcesso"]] = relationship(
        back_populates="farmacia"
    )
    itens_atualizados: Mapped[list["ReceitaItens"]] = relationship(
        back_populates="atualizado_por_farmacia"
    )
    aceites_termo: Mapped[list["AceiteTermo"]] = relationship(
        back_populates="farmacia"
    )


class DadosFarmacia(db.Model):
    __tablename__ = "dados_farmacia"
    __table_args__ = (
        sa.UniqueConstraint("crf", "uf_crf", name="uq_dados_farmacia_crf_uf"),
    )

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    id_farmacia: Mapped[int] = mapped_column(
        sa.ForeignKey("farmacia.id"), nullable=False, unique=True
    )
    crf: Mapped[str] = mapped_column(sa.String(10), nullable=False)
    uf_crf: Mapped[str] = mapped_column(sa.String(2), nullable=False)
    cnpj: Mapped[Optional[str]] = mapped_column(
        sa.String(14), nullable=True, unique=True
    )
    nome_estabelecimento: Mapped[str] = mapped_column(sa.String(120), nullable=False)

    farmacia: Mapped["Farmacia"] = relationship(back_populates="dados_farmacia")


class FichaMedica(db.Model):
    """Dados clínicos sensíveis segregados da tabela usuario (LGPD Art. 5º II e Art. 46)."""

    __tablename__ = "ficha_medica"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    paciente_id: Mapped[int] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=False, unique=True
    )
    cns: Mapped[Optional[str]] = mapped_column(
        "cns_encrypted", EncryptedText, nullable=True
    )
    cns_hash: Mapped[Optional[str]] = mapped_column(
        sa.String(64), nullable=True, unique=True, index=True
    )
    tipo_sanguineo: Mapped[Optional[str]] = mapped_column(
        "tipo_sanguineo_encrypted", EncryptedText, nullable=True
    )
    atualizado_por_medico_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=True
    )
    criado_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado_em: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True, onupdate=sa.func.now()
    )
    retencao_ate: Mapped[datetime] = mapped_column(
        sa.DateTime, default=_retencao_prontuario_padrao
    )

    paciente: Mapped["User"] = relationship(back_populates="ficha_medica")
    atualizado_por_medico: Mapped[Optional["Medico"]] = relationship(
        back_populates="fichas_atualizadas"
    )

    def definir_cns(self, cns: Optional[str]) -> None:
        if cns:
            cns_limpo = cns.strip()
            self.cns = cns_limpo
            self.cns_hash = gerar_hash_sensivel(cns_limpo)
        else:
            self.cns = None
            self.cns_hash = None


class PacienteDiagnostico(db.Model):
    __tablename__ = "paciente_diagnostico"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    paciente_id: Mapped[int] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=False, index=True
    )
    medico_id: Mapped[int] = mapped_column(sa.ForeignKey("medico.id"), nullable=False)
    cid_codigo: Mapped[str] = mapped_column(sa.String(10), nullable=False)
    descricao: Mapped[str] = mapped_column(
        "descricao_encrypted", EncryptedText, nullable=False
    )
    observacoes: Mapped[Optional[str]] = mapped_column(
        "observacoes_encrypted", EncryptedText, nullable=True
    )
    ativo: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=True)
    registrado_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado_em: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True, onupdate=sa.func.now()
    )

    paciente: Mapped["User"] = relationship(back_populates="diagnosticos")
    medico: Mapped["Medico"] = relationship(back_populates="diagnosticos_registrados")
    documents: Mapped[list["Documents"]] = relationship(back_populates="diagnostico")


class PacienteAlergia(db.Model):
    __tablename__ = "paciente_alergia"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    paciente_id: Mapped[int] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=False, index=True
    )
    medico_id: Mapped[int] = mapped_column(sa.ForeignKey("medico.id"), nullable=False)
    substancia: Mapped[str] = mapped_column(
        "substancia_encrypted", EncryptedText, nullable=False
    )
    gravidade: Mapped[Optional[str]] = mapped_column(sa.String(30), nullable=True)
    observacoes: Mapped[Optional[str]] = mapped_column(
        "observacoes_encrypted", EncryptedText, nullable=True
    )
    ativa: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=True)
    registrado_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    atualizado_em: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True, onupdate=sa.func.now()
    )

    paciente: Mapped["User"] = relationship(back_populates="alergias")
    medico: Mapped["Medico"] = relationship(back_populates="alergias_registradas")


class AutorizacaoAcesso(db.Model):
    """Consentimento granular e revogável do paciente para médicos e farmácias (LGPD Art. 8º e 11)."""

    __tablename__ = "autorizacao_acesso"
    __table_args__ = (
        sa.CheckConstraint(
            "(medico_id IS NOT NULL AND farmacia_id IS NULL) OR "
            "(medico_id IS NULL AND farmacia_id IS NOT NULL)",
            name="ck_autorizacao_destinatario_unico",
        ),
    )

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    paciente_id: Mapped[int] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=False, index=True
    )
    medico_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=True, index=True
    )
    farmacia_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("farmacia.id"), nullable=True, index=True
    )
    escopo: Mapped[str] = mapped_column(
        sa.String(50), nullable=False, default="prontuario"
    )
    status: Mapped[str] = mapped_column(sa.String(20), nullable=False, default="ativa")
    concedida_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    expira_em: Mapped[Optional[datetime]] = mapped_column(sa.DateTime, nullable=True)
    revogada_em: Mapped[Optional[datetime]] = mapped_column(sa.DateTime, nullable=True)

    paciente: Mapped["User"] = relationship(back_populates="autorizacoes")
    medico: Mapped[Optional["Medico"]] = relationship(
        back_populates="autorizacoes_recebidas"
    )
    farmacia: Mapped[Optional["Farmacia"]] = relationship(
        back_populates="autorizacoes_recebidas"
    )


class Documents(db.Model):
    __tablename__ = "document"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=True, index=True
    )
    medico_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=True
    )
    diagnostico_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("paciente_diagnostico.id"), nullable=True
    )
    tipo_documento: Mapped[str] = mapped_column(
        sa.String(40), nullable=False, default="outro"
    )
    nome_arquivo: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    path_arquivo: Mapped[str] = mapped_column(sa.String(512), nullable=False)
    prefix: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    mime_type: Mapped[str] = mapped_column(
        sa.String(100), nullable=False, default="application/pdf"
    )
    tamanho: Mapped[float] = mapped_column(sa.Float, nullable=False)
    sha256: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    status: Mapped[str] = mapped_column(sa.String(30), nullable=False, default="ativo")
    data_emissao: Mapped[Optional[datetime]] = mapped_column(sa.DateTime, nullable=True)
    data_envio: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    retencao_ate: Mapped[datetime] = mapped_column(
        sa.DateTime, default=_retencao_prontuario_padrao
    )

    user: Mapped[Optional["User"]] = relationship(back_populates="documents")
    medico: Mapped[Optional["Medico"]] = relationship(back_populates="documents")
    diagnostico: Mapped[Optional["PacienteDiagnostico"]] = relationship(
        back_populates="documents"
    )
    receitas: Mapped[list["Receita"]] = relationship(back_populates="document")
    exames: Mapped[list["Exame"]] = relationship(back_populates="document")
    processamentos_ocr: Mapped[list["ProcessamentoOcr"]] = relationship(
        back_populates="document"
    )


class Exame(db.Model):
    __tablename__ = "exame"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    paciente_id: Mapped[int] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=False, index=True
    )
    document_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("document.id"), nullable=True
    )
    titulo: Mapped[str] = mapped_column(sa.String(150), nullable=False)
    data_realizacao: Mapped[datetime] = mapped_column(sa.DateTime, nullable=False)
    status: Mapped[str] = mapped_column(
        sa.String(30), nullable=False, default="guardado"
    )
    enviado_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())

    paciente: Mapped["User"] = relationship(back_populates="exames")
    document: Mapped[Optional["Documents"]] = relationship(back_populates="exames")


class ProcessamentoOcr(db.Model):
    __tablename__ = "processamento_ocr"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    document_id: Mapped[int] = mapped_column(
        sa.ForeignKey("document.id"), nullable=False, index=True
    )
    versao: Mapped[int] = mapped_column(sa.Integer, nullable=False, default=1)
    motor_ocr: Mapped[str] = mapped_column(
        sa.String(60), nullable=False, default="Tesseract-OCR"
    )
    status: Mapped[str] = mapped_column(
        sa.String(30), nullable=False, default="pendente"
    )
    confianca: Mapped[Optional[float]] = mapped_column(sa.Float, nullable=True)
    texto_extraido: Mapped[Optional[str]] = mapped_column(
        "texto_extraido_encrypted", EncryptedText, nullable=True
    )
    processado_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())

    document: Mapped["Documents"] = relationship(back_populates="processamentos_ocr")


class Historico(db.Model):
    """Auditoria imutável (LGPD Art. 37). Nunca gravar dados clínicos sensíveis em detalhes."""

    __tablename__ = "historico"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=True
    )
    medico_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=True
    )
    rh_id: Mapped[Optional[int]] = mapped_column(sa.ForeignKey("rh.id"), nullable=True)
    farmacia_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("farmacia.id"), nullable=True
    )
    categoria: Mapped[str] = mapped_column(
        sa.String(30), nullable=False, default="administrativo", index=True
    )
    entidade_nome: Mapped[str] = mapped_column(sa.String(60), nullable=False)
    entidade_id: Mapped[int] = mapped_column(sa.Integer, nullable=False)
    acao: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    sucesso: Mapped[bool] = mapped_column(sa.Boolean, nullable=False, default=True)
    ip_origem: Mapped[Optional[str]] = mapped_column(sa.String(45), nullable=True)
    data_hora: Mapped[datetime] = mapped_column(
        sa.DateTime, default=sa.func.now(), index=True
    )
    detalhes: Mapped[str] = mapped_column(sa.String(500), nullable=False)

    user: Mapped[Optional["User"]] = relationship(back_populates="historico")
    medico: Mapped[Optional["Medico"]] = relationship(back_populates="historico")
    rh: Mapped[Optional["Rh"]] = relationship(back_populates="historico")
    farmacia: Mapped[Optional["Farmacia"]] = relationship(back_populates="historico")


class AceiteTermo(db.Model):
    """Prova de ciência/consentimento dos Termos de Uso e Política de Privacidade (LGPD Art. 8º § 2º)."""

    __tablename__ = "aceite_termo"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=True
    )
    medico_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=True
    )
    rh_id: Mapped[Optional[int]] = mapped_column(sa.ForeignKey("rh.id"), nullable=True)
    farmacia_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("farmacia.id"), nullable=True
    )
    confirmado_por_rh_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("rh.id"), nullable=True
    )
    tipo_termo: Mapped[str] = mapped_column(sa.String(40), nullable=False)
    versao_termo: Mapped[str] = mapped_column(sa.String(20), nullable=False)
    ip_origem: Mapped[Optional[str]] = mapped_column(sa.String(45), nullable=True)
    aceito_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())

    user: Mapped[Optional["User"]] = relationship(back_populates="aceites_termo")
    medico: Mapped[Optional["Medico"]] = relationship(back_populates="aceites_termo")
    rh: Mapped[Optional["Rh"]] = relationship(
        back_populates="aceites_termo", foreign_keys=[rh_id]
    )
    farmacia: Mapped[Optional["Farmacia"]] = relationship(
        back_populates="aceites_termo"
    )
    confirmado_por_rh: Mapped[Optional["Rh"]] = relationship(
        back_populates="termos_confirmados", foreign_keys=[confirmado_por_rh_id]
    )


class SessaoToken(db.Model):
    """Controle de sessões/refresh tokens para logout efetivo e revogação (LGPD Art. 46)."""

    __tablename__ = "sessao_token"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    jti: Mapped[str] = mapped_column(
        sa.String(64), nullable=False, unique=True, index=True
    )
    usuario_tipo: Mapped[str] = mapped_column(sa.String(20), nullable=False)
    usuario_id: Mapped[int] = mapped_column(sa.Integer, nullable=False, index=True)
    manter_conectado: Mapped[bool] = mapped_column(
        sa.Boolean, nullable=False, default=False
    )
    criado_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    expira_em: Mapped[datetime] = mapped_column(sa.DateTime, nullable=False)
    revogado_em: Mapped[Optional[datetime]] = mapped_column(sa.DateTime, nullable=True)


class ChamadoSuporte(db.Model):
    __tablename__ = "chamado_suporte"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=True
    )
    email_contato: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    categoria: Mapped[str] = mapped_column(sa.String(50), nullable=False)
    assunto: Mapped[str] = mapped_column(sa.String(150), nullable=False)
    mensagem: Mapped[str] = mapped_column(sa.Text, nullable=False)
    status: Mapped[str] = mapped_column(sa.String(30), nullable=False, default="Aberto")
    criado_em: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    encerrado_em: Mapped[Optional[datetime]] = mapped_column(sa.DateTime, nullable=True)
    anonimizado_em: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True
    )

    user: Mapped[Optional["User"]] = relationship(back_populates="chamados_suporte")


class Medicamentos(db.Model):
    __tablename__ = "medicamento"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(sa.String(150), nullable=False)
    concentracao: Mapped[str] = mapped_column(sa.String(60), nullable=False)
    forma_farmaceutica: Mapped[str] = mapped_column(sa.String(60), nullable=False)

    receita_itens: Mapped[list["ReceitaItens"]] = relationship(
        back_populates="medicamento"
    )


class Receita(db.Model):
    __tablename__ = "receita"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    paciente_id: Mapped[int] = mapped_column(
        sa.ForeignKey("usuario.id"), nullable=False, index=True
    )
    medico_id: Mapped[int] = mapped_column(
        sa.ForeignKey("medico.id"), nullable=False, index=True
    )
    document_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("document.id"), nullable=True
    )
    status: Mapped[str] = mapped_column(sa.String(30), nullable=False, default="ativa")
    data_emissao: Mapped[datetime] = mapped_column(sa.DateTime, default=sa.func.now())
    data_validade: Mapped[datetime] = mapped_column(
        sa.DateTime, default=lambda: datetime.now() + timedelta(days=15)
    )

    paciente: Mapped["User"] = relationship(back_populates="receitas")
    medico: Mapped["Medico"] = relationship(back_populates="receitas")
    document: Mapped[Optional["Documents"]] = relationship(back_populates="receitas")
    receita_itens: Mapped[list["ReceitaItens"]] = relationship(
        back_populates="receita"
    )


class ReceitaItens(db.Model):
    __tablename__ = "receita_item"

    id: Mapped[int] = mapped_column(sa.Integer, primary_key=True, autoincrement=True)
    medicamento_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("medicamento.id"), nullable=True
    )
    receita_id: Mapped[int] = mapped_column(
        sa.ForeignKey("receita.id"), nullable=False, index=True
    )
    descricao_original: Mapped[str] = mapped_column(sa.String(200), nullable=False)
    dosagem: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    via_administracao: Mapped[str] = mapped_column(sa.String(60), nullable=False)
    frequencia: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    duracao: Mapped[str] = mapped_column(sa.String(60), nullable=False)
    quantidade: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    orientacoes: Mapped[Optional[str]] = mapped_column(
        "orientacoes_encrypted", EncryptedText, nullable=True
    )
    ordem: Mapped[int] = mapped_column(sa.Integer, nullable=False, default=1)
    status_farmacia: Mapped[str] = mapped_column(
        sa.String(50), nullable=False, default="Aguardando separação"
    )
    status_atualizado_em: Mapped[Optional[datetime]] = mapped_column(
        sa.DateTime, nullable=True
    )
    atualizado_por_farmacia_id: Mapped[Optional[int]] = mapped_column(
        sa.ForeignKey("farmacia.id"), nullable=True
    )

    medicamento: Mapped[Optional["Medicamentos"]] = relationship(
        back_populates="receita_itens"
    )
    receita: Mapped["Receita"] = relationship(back_populates="receita_itens")
    atualizado_por_farmacia: Mapped[Optional["Farmacia"]] = relationship(
        back_populates="itens_atualizados"
    )
