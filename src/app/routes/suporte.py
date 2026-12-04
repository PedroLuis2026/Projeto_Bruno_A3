import datetime
from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, request
from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required
from marshmallow import ValidationError

from .. import limiter
from ..models import ChamadoSuporte, db
from ..services import adicionar_historico, require_roles
from ..views import ChamadoSuporteSchema

app = Blueprint("suporte", __name__, url_prefix="/suporte")

CATEGORIAS_SUPORTE = ("acesso", "status_farmacia", "lgpd_titular", "tecnico", "outro")
STATUS_SUPORTE = ("Aberto", "Em atendimento", "Resolvido", "Encerrado")


@app.route("/chamados", methods=["POST"])
@limiter.limit("5 per minute")
@jwt_required(optional=True)
def abrir_chamado():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    categoria = str(dados.get("categoria") or "").strip().lower()
    if categoria not in CATEGORIAS_SUPORTE:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"Categoria inválida. Use: {', '.join(CATEGORIAS_SUPORTE)}.",
        )

    payload = dict(dados)
    payload["categoria"] = categoria
    payload["status"] = "Aberto"
    payload.pop("user_id", None)

    identity = get_jwt_identity()
    role = get_jwt().get("role") if identity else None
    if identity and role == "usuario":
        payload["user_id"] = int(identity)

    try:
        chamado = ChamadoSuporteSchema(session=db.session).load(payload)
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    db.session.add(chamado)
    db.session.flush()

    if identity and role in ("usuario", "medico", "rh", "farmacia"):
        adicionar_historico(
            user={"id": int(identity), "type": role},
            categoria="administrativo",
            entidade_nome="chamado_suporte",
            entidade_id=chamado.id,
            acao="abertura de chamado de suporte",
            detalhes=f"Chamado #{chamado.id} aberto na categoria '{categoria}'.",
        )

    db.session.commit()

    return {
        "message": "Chamado aberto com sucesso.",
        "chamado": ChamadoSuporteSchema().dump(chamado),
    }, HTTPStatus.CREATED


@app.route("/chamados", methods=["GET"])
@jwt_required()
@require_roles("usuario", "rh")
def listar_chamados():
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]
    status_filtro = (request.args.get("status") or "").strip()
    categoria_filtro = (request.args.get("categoria") or "").strip().lower()

    stmt = sa.select(ChamadoSuporte).order_by(ChamadoSuporte.criado_em.desc())
    if role == "usuario":
        stmt = stmt.where(ChamadoSuporte.user_id == actor_id)
    if status_filtro:
        stmt = stmt.where(ChamadoSuporte.status == status_filtro)
    if categoria_filtro:
        stmt = stmt.where(ChamadoSuporte.categoria == categoria_filtro)

    chamados = db.session.execute(stmt).scalars().all()
    return {"chamados": ChamadoSuporteSchema(many=True).dump(chamados)}, HTTPStatus.OK


@app.route("/chamados/<int:chamado_id>", methods=["PATCH"])
@jwt_required()
@require_roles("rh")
def atualizar_chamado(chamado_id: int):
    rh_id = int(get_jwt_identity())
    chamado = db.session.get(ChamadoSuporte, chamado_id)
    if not chamado:
        abort(HTTPStatus.NOT_FOUND, description="Chamado não encontrado.")

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    novo_status = str(dados.get("status") or "").strip()
    if novo_status not in STATUS_SUPORTE:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"Status inválido. Use: {', '.join(STATUS_SUPORTE)}.",
        )

    chamado.status = novo_status
    if novo_status in ("Resolvido", "Encerrado"):
        chamado.encerrado_em = datetime.datetime.now()
    else:
        chamado.encerrado_em = None

    adicionar_historico(
        user={"id": rh_id, "type": "rh"},
        categoria="administrativo",
        entidade_nome="chamado_suporte",
        entidade_id=chamado.id,
        acao="atualização de chamado de suporte",
        detalhes=f"Status do chamado #{chamado.id} alterado para '{novo_status}'.",
    )
    db.session.commit()

    return {
        "message": "Chamado atualizado com sucesso.",
        "chamado": ChamadoSuporteSchema().dump(chamado),
    }, HTTPStatus.OK
