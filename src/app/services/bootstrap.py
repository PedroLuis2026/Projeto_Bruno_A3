import os
import re
from typing import Optional

import sqlalchemy as sa

from .. import bcrypt, db
from ..models import AceiteTermo, Emails, Rh, Types
from .utils import adicionar_historico

PERFIS_PADRAO = ("usuario", "medico", "rh", "farmacia")

DEFAULT_DEV_RH_NAME = "RH Administrador Padrao"
DEFAULT_DEV_RH_EMAIL = "rh@verissaude.com.br"
DEFAULT_DEV_RH_PASSWORD = "RhAdmin@2026"
DEFAULT_DEV_RH_MATRICULA = "RH-PADRAO-001"

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
_SENHA_FORTE_RE = re.compile(r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$")
_NOME_VALIDO_RE = re.compile(r"^[A-Za-zÀ-ÖØ-öø-ÿ\s]+$")


def _sanitizar_nome_rh(nome: str) -> str:
    limpo = re.sub(r"[^A-Za-zÀ-ÖØ-öø-ÿ\s]", " ", (nome or "").strip())
    limpo = re.sub(r"\s+", " ", limpo).strip()
    if len(limpo.replace(" ", "")) < 6 or not _NOME_VALIDO_RE.match(limpo):
        raise ValueError(
            "Nome do RH deve conter ao menos 6 letras (apenas letras e espaços)."
        )
    return limpo


def garantir_perfis_padrao() -> dict[str, Types]:
    """Garante de forma idempotente os 4 perfis base na tabela `type`."""
    existentes = {
        t.tipo: t
        for t in db.session.execute(sa.select(Types)).scalars().all()
    }
    criou_algum = False
    for perfil in PERFIS_PADRAO:
        if perfil not in existentes:
            novo_tipo = Types(tipo=perfil)
            db.session.add(novo_tipo)
            existentes[perfil] = novo_tipo
            criou_algum = True

    if criou_algum:
        db.session.flush()
    return existentes


def criar_ou_garantir_rh_padrao(
    *,
    name: Optional[str] = None,
    email: Optional[str] = None,
    password: Optional[str] = None,
    matricula: Optional[str] = None,
    empresa: Optional[str] = None,
) -> tuple[Rh, bool]:
    """Cria (ou retorna se já existir) uma conta RH padrão para a empresa gerenciar credenciais."""
    perfis = garantir_perfis_padrao()
    rh_type = perfis["rh"]

    if name:
        nome_final = _sanitizar_nome_rh(name)
    elif empresa:
        nome_final = _sanitizar_nome_rh(f"RH Administrador {empresa}")
    else:
        nome_final = _sanitizar_nome_rh(
            os.getenv("DEV_RH_NAME", DEFAULT_DEV_RH_NAME)
        )

    email_final = (
        (email or os.getenv("DEV_RH_EMAIL", DEFAULT_DEV_RH_EMAIL))
        .strip()
        .lower()
    )
    if not _EMAIL_RE.match(email_final):
        raise ValueError(f"E-mail inválido para RH padrão: '{email_final}'.")

    senha_final = password or os.getenv("DEV_RH_PASSWORD", DEFAULT_DEV_RH_PASSWORD)
    if not _SENHA_FORTE_RE.match(senha_final):
        raise ValueError(
            "Senha do RH padrão deve ter no mínimo 8 caracteres, "
            "1 maiúscula, 1 minúscula e 1 número."
        )

    matricula_final = (
        (matricula if matricula is not None else os.getenv("DEV_RH_MATRICULA", DEFAULT_DEV_RH_MATRICULA))
        .strip()
        .upper()
        or None
    )

    email_existente = db.session.execute(
        sa.select(Emails).where(Emails.email_name == email_final)
    ).scalar_one_or_none()
    if email_existente:
        if email_existente.rh_email is not None:
            db.session.commit()
            return email_existente.rh_email, False
        raise ValueError(
            f"O e-mail '{email_final}' já está vinculado a outro perfil de usuário."
        )

    if matricula_final:
        rh_por_matricula = db.session.execute(
            sa.select(Rh).where(Rh.matricula == matricula_final)
        ).scalar_one_or_none()
        if rh_por_matricula is not None:
            raise ValueError(
                f"A matrícula '{matricula_final}' já está em uso por outro operador RH."
            )

    novo_email = Emails(email_name=email_final)
    novo_rh = Rh(
        name=nome_final,
        email=novo_email,
        password=bcrypt.generate_password_hash(senha_final).decode("utf-8"),
        type_user_id=rh_type.id,
        matricula=matricula_final,
        status="ativo",
    )
    db.session.add(novo_rh)
    db.session.flush()

    aceite = AceiteTermo(
        rh_id=novo_rh.id,
        confirmado_por_rh_id=novo_rh.id,
        tipo_termo="termos_uso",
        versao_termo="1.0",
        ip_origem="127.0.0.1",
    )
    db.session.add(aceite)

    adicionar_historico(
        user={"id": novo_rh.id, "type": "rh"},
        categoria="administrativo",
        entidade_nome="rh",
        entidade_id=novo_rh.id,
        acao="bootstrap de conta rh padrão",
        detalhes=(
            f"Conta padrão do RH inicializada para gestão de credenciais "
            f"(matrícula: {matricula_final or 'não informada'})."
        ),
    )

    db.session.commit()
    return novo_rh, True


def inicializar_ambiente_desenvolvimento() -> dict:
    """Inicializa perfis base e usuário RH padrão em modo de desenvolvimento."""
    rh_padrao, criado = criar_ou_garantir_rh_padrao()
    return {
        "rh_id": rh_padrao.id,
        "name": rh_padrao.name,
        "email": rh_padrao.email.email_name,
        "matricula": rh_padrao.matricula,
        "criado": criado,
    }
