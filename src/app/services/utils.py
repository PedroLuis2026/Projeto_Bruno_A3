import datetime
import hashlib
import hmac
from functools import wraps
from http import HTTPStatus

import sqlalchemy as sa
from flask import abort, current_app, has_request_context, request
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request
from itsdangerous import URLSafeTimedSerializer
from marshmallow import ValidationError

from ..models import (
    AutorizacaoAcesso,
    Farmacia,
    Medico,
    Rh,
    User,
    db,
    gerar_hash_sensivel,
)
from ..views import HistoricoSchema


def parse_int_positivo(valor, nome_campo: str) -> int:
    """Converte valor para inteiro positivo ou retorna 400 Bad Request."""
    if isinstance(valor, bool) or valor is None:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"O campo '{nome_campo}' deve ser um número inteiro positivo.",
        )
    try:
        numero = int(valor)
    except (TypeError, ValueError):
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"O campo '{nome_campo}' deve ser um número inteiro positivo.",
        )
    if numero <= 0:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"O campo '{nome_campo}' deve ser maior que zero.",
        )
    return numero


def parse_iso_datetime_naive(valor: str, nome_campo: str = "data") -> datetime.datetime:
    """Converte string ISO 8601 (incluindo sufixo 'Z' ou offset) para datetime local naive."""
    texto = str(valor or "").strip()
    if texto.endswith("Z"):
        texto = texto[:-1] + "+00:00"
    try:
        dt = datetime.datetime.fromisoformat(texto)
    except ValueError:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"'{nome_campo}' deve estar no formato ISO 8601 (ex: 2026-12-31T23:59:59).",
        )
    if dt.tzinfo is not None:
        dt = dt.astimezone().replace(tzinfo=None)
    return dt


def require_roles(*args):
    def func(f):
        @wraps(f)
        def warped(*args_func, **kwargs):
            verify_jwt_in_request()
            user_id = int(get_jwt_identity())
            user_type = get_jwt().get("role")

            if not user_type or user_type not in args:
                abort(HTTPStatus.FORBIDDEN, description="Usuário não possui permissão.")

            models = {
                "usuario": User,
                "medico": Medico,
                "rh": Rh,
                "farmacia": Farmacia,
            }

            model = models.get(user_type)
            if not model:
                abort(
                    HTTPStatus.BAD_REQUEST,
                    description="Modelo de usuário não encontrado.",
                )

            user = db.session.get(model, user_id)
            if not user:
                abort(HTTPStatus.UNAUTHORIZED, description="Usuário não encontrado.")

            if user.desativado_em is not None or user.status.lower() not in (
                "ativo",
                "ativa",
            ):
                abort(HTTPStatus.FORBIDDEN, description="Conta de usuário inativa.")

            return f(*args_func, **kwargs)

        return warped

    return func


def adicionar_historico(**kwargs):
    dados = dict(kwargs)
    if "ip_origem" not in dados and has_request_context():
        dados["ip_origem"] = request.remote_addr

    try:
        new_historic = HistoricoSchema(session=db.session).load(dados)
    except ValidationError as err:
        abort(HTTPStatus.INTERNAL_SERVER_ERROR, description=str(err))

    db.session.add(new_historic)


def verificar_autorizacao_ativa(
    paciente_id: int,
    *,
    medico_id: int | None = None,
    farmacia_id: int | None = None,
    escopos_permitidos: tuple[str, ...] = ("completo",),
    acao_tentada: str = "acesso a dados do paciente",
) -> AutorizacaoAcesso:
    """Valida consentimento LGPD ativo (Art. 11). Registra tentativa bloqueada se negado."""
    if bool(medico_id) == bool(farmacia_id):
        abort(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            description="Destinatário de autorização inválido.",
        )

    stmt = sa.select(AutorizacaoAcesso).where(
        AutorizacaoAcesso.paciente_id == paciente_id,
        AutorizacaoAcesso.status == "ativa",
    )
    if medico_id is not None:
        stmt = stmt.where(AutorizacaoAcesso.medico_id == medico_id)
        actor = {"id": medico_id, "type": "medico"}
    else:
        stmt = stmt.where(AutorizacaoAcesso.farmacia_id == farmacia_id)
        actor = {"id": farmacia_id, "type": "farmacia"}

    autorizacoes = db.session.execute(stmt).scalars().all()
    agora = datetime.datetime.now()
    expirou_alguma = False

    for aut in autorizacoes:
        if aut.expira_em is not None and aut.expira_em <= agora:
            aut.status = "expirada"
            expirou_alguma = True
            continue

        if farmacia_id is not None:
            if aut.escopo == "receitas" and "receitas" in escopos_permitidos:
                if expirou_alguma:
                    db.session.flush()
                return aut
        else:
            if aut.escopo == "completo" or aut.escopo in escopos_permitidos:
                if expirou_alguma:
                    db.session.flush()
                return aut

    adicionar_historico(
        user=actor,
        categoria="seguranca",
        entidade_nome="usuario",
        entidade_id=paciente_id,
        acao=f"acesso negado: {acao_tentada}",
        sucesso=False,
        detalhes=(
            f"Tentativa bloqueada por ausência de autorização LGPD ativa "
            f"para o paciente #{paciente_id}."
        ),
    )
    db.session.commit()
    abort(
        HTTPStatus.FORBIDDEN,
        description="O paciente não concedeu autorização ativa para este acesso.",
    )


def gerar_token_senha():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"])


def gerar_hash_codigo(email: str, codigo: str) -> str:
    secret = current_app.config["SECRET_KEY"].encode("utf-8")
    payload = f"{email.strip().lower()}:{codigo.strip()}".encode("utf-8")
    return hmac.new(secret, payload, hashlib.sha256).hexdigest()


__all__ = [
    "parse_int_positivo",
    "parse_iso_datetime_naive",
    "require_roles",
    "adicionar_historico",
    "verificar_autorizacao_ativa",
    "gerar_token_senha",
    "gerar_hash_codigo",
    "gerar_hash_sensivel",
]
