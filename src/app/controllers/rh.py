import datetime
import os
from http import HTTPStatus

import click
import sqlalchemy as sa
from flask import Blueprint, abort, current_app, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from ..models import Farmacia, Historico, Medico, Rh, SessaoToken, User, db
from ..services import (
    DEFAULT_DEV_RH_EMAIL,
    DEFAULT_DEV_RH_MATRICULA,
    DEFAULT_DEV_RH_PASSWORD,
    adicionar_historico,
    criar_ou_garantir_rh_padrao,
    inicializar_ambiente_desenvolvimento,
    require_roles,
)
from ..views import (
    FarmaciaSchema,
    HistoricoSchema,
    MedicoSchema,
    RhSchema,
    UserSchema,
)

app = Blueprint("rh", __name__, url_prefix="/rh")

CONTA_MODEL_MAP = {
    "usuario": (User, UserSchema),
    "medico": (Medico, MedicoSchema),
    "farmacia": (Farmacia, FarmaciaSchema),
    "rh": (Rh, RhSchema),
}

CATEGORIAS_AUDITORIA_RH = ("administrativo", "seguranca")


@app.before_app_request
def _garantir_rh_padrao_em_desenvolvimento():
    """Em modo development, garante perfis base e conta RH padrão no primeiro request."""
    if os.environ.get("ENVIRONMENT", "").strip().lower() != "development":
        return
    if current_app.config.get("TESTING", False):
        return
    if current_app.extensions.get("dev_rh_bootstrapped"):
        return

    try:
        inicializar_ambiente_desenvolvimento()
        current_app.extensions["dev_rh_bootstrapped"] = True
    except Exception:
        db.session.rollback()


@app.cli.command("init-dev")
@click.option(
    "--empresa",
    default=None,
    help="Nome da empresa para compor o nome da conta RH padrão (ex: 'Clinica Vida').",
)
@click.option(
    "--name",
    default=None,
    help="Nome completo do operador RH padrão (sobrescreve --empresa).",
)
@click.option(
    "--email",
    default=None,
    help=f"E-mail do RH padrão (padrão: {DEFAULT_DEV_RH_EMAIL}).",
)
@click.option(
    "--password",
    default=None,
    help=f"Senha do RH padrão (padrão em dev: {DEFAULT_DEV_RH_PASSWORD}).",
)
@click.option(
    "--matricula",
    default=None,
    help=f"Matrícula única do RH padrão (padrão: {DEFAULT_DEV_RH_MATRICULA}).",
)
def cli_init_dev(empresa, name, email, password, matricula):
    """Cria os 4 perfis base e a conta padrão do RH da empresa para gestão de credenciais."""
    try:
        rh_user, criado = criar_ou_garantir_rh_padrao(
            name=name,
            email=email,
            password=password,
            matricula=matricula,
            empresa=empresa,
        )
    except ValueError as err:
        raise click.ClickException(str(err))

    status_msg = "criada com sucesso" if criado else "já existia (mantida sem alterações)"
    click.echo(f"Conta RH padrão {status_msg}:")
    click.echo(f"  ID:        {rh_user.id}")
    click.echo(f"  Nome:      {rh_user.name}")
    click.echo(f"  E-mail:    {rh_user.email.email_name}")
    click.echo(f"  Matrícula: {rh_user.matricula or '-'}")
    if criado:
        senha_info = password or os.getenv("DEV_RH_PASSWORD", DEFAULT_DEV_RH_PASSWORD)
        click.echo(f"  Senha:     {senha_info}")
        click.echo(
            "  Dica: faça login com esta conta no portal para cadastrar pacientes, médicos, farmácias e outros operadores RH."
        )


@app.route("/contas", methods=["GET"])
@jwt_required()
@require_roles("rh")
def listar_contas():
    """Lista apenas dados cadastrais/administrativos das contas (sem dados clínicos - LGPD)."""
    tipo_filtro = (request.args.get("tipo") or "").strip().lower()
    status_filtro = (request.args.get("status") or "").strip().lower()

    if tipo_filtro and tipo_filtro not in CONTA_MODEL_MAP:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Parâmetro tipo inválido. Use: usuario, medico, farmacia ou rh.",
        )

    tipos_busca = [tipo_filtro] if tipo_filtro else list(CONTA_MODEL_MAP.keys())
    contas = []

    for tipo in tipos_busca:
        model, schema_cls = CONTA_MODEL_MAP[tipo]
        stmt = sa.select(model).order_by(model.created.desc())
        if status_filtro:
            stmt = stmt.where(sa.func.lower(model.status) == status_filtro)
        itens = db.session.execute(stmt).scalars().all()
        contas.extend(schema_cls(many=True).dump(itens))

    return {"contas": contas, "total": len(contas)}, HTTPStatus.OK


@app.route("/contas/<string:tipo>/<int:conta_id>/status", methods=["PATCH"])
@jwt_required()
@require_roles("rh")
def alterar_status_conta(tipo: str, conta_id: int):
    rh_id = int(get_jwt_identity())
    tipo_norm = tipo.strip().lower()
    if tipo_norm not in CONTA_MODEL_MAP:
        abort(HTTPStatus.BAD_REQUEST, description="Tipo de conta inválido.")

    if tipo_norm == "rh" and conta_id == rh_id:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Um operador do RH não pode alterar o status da própria conta.",
        )

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    novo_status = str(dados.get("status") or "").strip().lower()
    if novo_status not in ("ativo", "inativo"):
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Status deve ser 'ativo' ou 'inativo'.",
        )

    model, schema_cls = CONTA_MODEL_MAP[tipo_norm]
    conta = db.session.get(model, conta_id)
    if not conta:
        abort(HTTPStatus.NOT_FOUND, description="Conta não encontrada.")

    agora = datetime.datetime.now()
    conta.status = novo_status
    conta.atualizado = agora

    if novo_status == "inativo":
        conta.desativado_em = agora
        # Revoga imediatamente todas as sessões ativas da conta desativada (LGPD Art. 46)
        db.session.execute(
            sa.update(SessaoToken)
            .where(
                SessaoToken.usuario_tipo == tipo_norm,
                SessaoToken.usuario_id == conta.id,
                SessaoToken.revogado_em.is_(None),
            )
            .values(revogado_em=agora)
        )
    else:
        conta.desativado_em = None

    adicionar_historico(
        user={"id": rh_id, "type": "rh"},
        categoria="administrativo",
        entidade_nome=conta.__tablename__,
        entidade_id=conta.id,
        acao="alteração de status de conta",
        detalhes=f"Status da conta {conta.__tablename__} #{conta.id} alterado para '{novo_status}'.",
    )
    db.session.commit()

    return {
        "message": f"Conta alterada para '{novo_status}' com sucesso.",
        "conta": schema_cls().dump(conta),
    }, HTTPStatus.OK


@app.route("/auditoria", methods=["GET"])
@jwt_required()
@require_roles("rh")
def listar_auditoria():
    """Auditoria administrativa/segurança para RH. Bloqueia acesso a logs clínicos (LGPD)."""
    categoria_param = (request.args.get("categoria") or "").strip().lower()
    acao_param = (request.args.get("acao") or "").strip()
    limit = min(max(request.args.get("limit", default=50, type=int), 1), 200)
    offset = max(request.args.get("offset", default=0, type=int), 0)

    if categoria_param and categoria_param not in CATEGORIAS_AUDITORIA_RH:
        abort(
            HTTPStatus.FORBIDDEN,
            description="RH só tem permissão para auditar eventos administrativos e de segurança (LGPD).",
        )

    categorias = (categoria_param,) if categoria_param else CATEGORIAS_AUDITORIA_RH
    stmt = (
        sa.select(Historico)
        .where(Historico.categoria.in_(categorias))
        .order_by(Historico.data_hora.desc())
    )
    if acao_param:
        stmt = stmt.where(Historico.acao.ilike(f"%{acao_param}%"))

    total = (
        db.session.execute(
            sa.select(sa.func.count()).select_from(stmt.subquery())
        ).scalar_one()
        or 0
    )
    eventos = db.session.execute(stmt.limit(limit).offset(offset)).scalars().all()

    return {
        "auditoria": HistoricoSchema(many=True).dump(eventos),
        "total": total,
        "limit": limit,
        "offset": offset,
    }, HTTPStatus.OK
