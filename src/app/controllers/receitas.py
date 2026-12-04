import datetime
from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, request
from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required
from marshmallow import ValidationError

from ..models import (
    AutorizacaoAcesso,
    Documents,
    Emails,
    Medicamentos,
    Receita,
    ReceitaItens,
    User,
    db,
)
from ..services import (
    adicionar_historico,
    parse_int_positivo,
    require_roles,
    verificar_autorizacao_ativa,
)
from ..views import MedicamentosSchema, ReceitaItensSchema, ReceitaSchema
from ..views.schemas import STATUS_FARMACIA_VALIDOS

app = Blueprint("receitas", __name__, url_prefix="/receitas")

STATUS_RECEITA_VALIDOS = ("ativa", "dispensada", "cancelada", "expirada")


def _sincronizar_validade_receita(receita: Receita) -> bool:
    if (
        receita.status == "ativa"
        and receita.data_validade is not None
        and receita.data_validade < datetime.datetime.now()
    ):
        receita.status = "expirada"
        return True
    return False


def _serialize_receita(receita: Receita) -> dict:
    data = ReceitaSchema().dump(receita)
    pac = receita.paciente
    # LGPD (minimização): expõe apenas id e nome do paciente para conferência na dispensação
    data["paciente"] = (
        {"id": pac.id, "name": pac.name} if pac else None
    )
    med = receita.medico
    dm = med.dados_medico if med else None
    data["medico_prescritor"] = (
        {
            "id": med.id,
            "name": med.name,
            "crm": dm.crm if dm else None,
            "uf_crm": dm.uf_crm if dm else None,
            "especialidade": dm.especialidade if dm else None,
        }
        if med
        else None
    )
    return data


@app.route("/medicamentos", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico", "farmacia")
def listar_medicamentos():
    termo = (request.args.get("q") or "").strip()
    stmt = sa.select(Medicamentos).order_by(Medicamentos.name.asc())
    if termo:
        stmt = stmt.where(Medicamentos.name.ilike(f"%{termo}%"))
    meds = db.session.execute(stmt.limit(100)).scalars().all()
    return {"medicamentos": MedicamentosSchema(many=True).dump(meds)}, HTTPStatus.OK


@app.route("/medicamentos", methods=["POST"])
@jwt_required()
@require_roles("medico", "farmacia")
def criar_medicamento():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    try:
        med = MedicamentosSchema(session=db.session).load(dados)
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    db.session.add(med)
    db.session.flush()

    actor_id = int(get_jwt_identity())
    actor_role = get_jwt()["role"]
    adicionar_historico(
        user={"id": actor_id, "type": actor_role},
        categoria="farmacia",
        entidade_nome="medicamento",
        entidade_id=med.id,
        acao="cadastro de medicamento no catálogo",
        detalhes=f"Medicamento #{med.id} adicionado ao catálogo.",
    )
    db.session.commit()

    return {
        "message": "Medicamento cadastrado com sucesso.",
        "medicamento": MedicamentosSchema().dump(med),
    }, HTTPStatus.CREATED


@app.route("", methods=["POST"])
@jwt_required()
@require_roles("medico")
def criar_receita():
    medico_id = int(get_jwt_identity())
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    paciente_id = parse_int_positivo(dados.get("paciente_id"), "paciente_id")
    paciente = db.session.get(User, paciente_id)
    if not paciente or paciente.desativado_em is not None:
        abort(HTTPStatus.NOT_FOUND, description="Paciente não encontrado.")

    verificar_autorizacao_ativa(
        paciente.id,
        medico_id=medico_id,
        escopos_permitidos=("receitas", "prontuario", "completo"),
        acao_tentada="emissão de receita médica",
    )

    document_id = dados.get("document_id")
    document_id_int = None
    if document_id is not None:
        document_id_int = parse_int_positivo(document_id, "document_id")
        doc = db.session.get(Documents, document_id_int)
        if not doc or doc.user_id != paciente.id:
            abort(
                HTTPStatus.BAD_REQUEST,
                description="Documento informado não pertence ao paciente.",
            )

    validade_raw = dados.get("validade_dias")
    validade_dias = (
        parse_int_positivo(validade_raw, "validade_dias")
        if validade_raw is not None
        else 15
    )
    if validade_dias > 180:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="validade_dias deve estar entre 1 e 180 dias.",
        )

    itens_payload = dados.get("itens") or []
    if not isinstance(itens_payload, list):
        abort(HTTPStatus.BAD_REQUEST, description="itens deve ser uma lista.")

    agora = datetime.datetime.now()
    receita = Receita(
        paciente_id=paciente.id,
        medico_id=medico_id,
        document_id=document_id_int,
        status="ativa",
        data_emissao=agora,
        data_validade=agora + datetime.timedelta(days=validade_dias),
    )
    db.session.add(receita)
    db.session.flush()

    for idx, item_data in enumerate(itens_payload, start=1):
        if not isinstance(item_data, dict):
            db.session.rollback()
            abort(HTTPStatus.BAD_REQUEST, description="Item de receita inválido.")
        payload = dict(item_data)
        payload["receita_id"] = receita.id
        payload.setdefault("ordem", idx)
        if payload.get("medicamento_id") is not None:
            med_id = parse_int_positivo(payload["medicamento_id"], "medicamento_id")
            if not db.session.get(Medicamentos, med_id):
                db.session.rollback()
                abort(
                    HTTPStatus.BAD_REQUEST,
                    description=f"Medicamento #{med_id} não encontrado.",
                )
            payload["medicamento_id"] = med_id
        try:
            item_obj = ReceitaItensSchema(session=db.session).load(payload)
        except ValidationError as err:
            db.session.rollback()
            abort(HTTPStatus.BAD_REQUEST, description=str(err))
        db.session.add(item_obj)

    db.session.flush()

    adicionar_historico(
        user={"id": medico_id, "type": "medico"},
        categoria="clinico",
        entidade_nome="receita",
        entidade_id=receita.id,
        acao="emissão de receita digital",
        detalhes=(
            f"Receita #{receita.id} emitida para o paciente #{paciente.id} "
            f"com {len(itens_payload)} item(ns)."
        ),
    )
    db.session.commit()

    return {
        "message": "Receita emitida com sucesso.",
        "receita": _serialize_receita(receita),
    }, HTTPStatus.CREATED


@app.route("/<int:receita_id>/itens", methods=["POST"])
@jwt_required()
@require_roles("medico")
def adicionar_item_receita(receita_id: int):
    medico_id = int(get_jwt_identity())
    receita = db.session.get(Receita, receita_id)
    if not receita or receita.medico_id != medico_id:
        abort(HTTPStatus.NOT_FOUND, description="Receita não encontrada.")

    if _sincronizar_validade_receita(receita):
        db.session.commit()
    if receita.status != "ativa":
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Só é possível adicionar itens a receitas ativas e dentro da validade.",
        )

    verificar_autorizacao_ativa(
        receita.paciente_id,
        medico_id=medico_id,
        escopos_permitidos=("receitas", "prontuario", "completo"),
        acao_tentada="adição de item em receita",
    )

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    proxima_ordem = (
        db.session.execute(
            sa.select(sa.func.coalesce(sa.func.max(ReceitaItens.ordem), 0)).where(
                ReceitaItens.receita_id == receita.id
            )
        ).scalar_one()
        + 1
    )

    payload = dict(dados)
    payload["receita_id"] = receita.id
    payload.setdefault("ordem", proxima_ordem)

    if payload.get("medicamento_id") is not None:
        med_id = parse_int_positivo(payload["medicamento_id"], "medicamento_id")
        if not db.session.get(Medicamentos, med_id):
            abort(HTTPStatus.BAD_REQUEST, description="Medicamento não encontrado.")
        payload["medicamento_id"] = med_id

    try:
        item = ReceitaItensSchema(session=db.session).load(payload)
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    db.session.add(item)
    db.session.flush()

    adicionar_historico(
        user={"id": medico_id, "type": "medico"},
        categoria="clinico",
        entidade_nome="receita",
        entidade_id=receita.id,
        acao="adição de item à receita",
        detalhes=f"Item #{item.id} adicionado à receita #{receita.id}.",
    )
    db.session.commit()

    return {
        "message": "Item adicionado com sucesso.",
        "item": ReceitaItensSchema().dump(item),
    }, HTTPStatus.CREATED


@app.route("", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico", "farmacia")
def listar_receitas():
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]
    status_filtro = (request.args.get("status") or "").strip().lower()
    paciente_id_param = request.args.get("paciente_id", type=int)
    email_param = (request.args.get("email") or "").strip().lower()

    if role == "usuario":
        stmt = sa.select(Receita).where(Receita.paciente_id == actor_id)
    elif role == "medico":
        if paciente_id_param:
            verificar_autorizacao_ativa(
                paciente_id_param,
                medico_id=actor_id,
                escopos_permitidos=("receitas", "prontuario", "completo"),
                acao_tentada="consulta de receitas do paciente",
            )
            stmt = sa.select(Receita).where(Receita.paciente_id == paciente_id_param)
        else:
            stmt = sa.select(Receita).where(Receita.medico_id == actor_id)
    else:  # farmacia
        agora = datetime.datetime.now()
        if email_param and not paciente_id_param:
            email_reg = db.session.execute(
                sa.select(Emails).where(Emails.email_name == email_param)
            ).scalar_one_or_none()
            if not email_reg or not email_reg.usuario_email:
                return {"receitas": []}, HTTPStatus.OK
            paciente_id_param = email_reg.usuario_email.id

        if paciente_id_param:
            verificar_autorizacao_ativa(
                paciente_id_param,
                farmacia_id=actor_id,
                escopos_permitidos=("receitas",),
                acao_tentada="consulta de receitas pela farmácia",
            )
            stmt = sa.select(Receita).where(Receita.paciente_id == paciente_id_param)
        else:
            pacientes_aut = sa.select(AutorizacaoAcesso.paciente_id).where(
                AutorizacaoAcesso.farmacia_id == actor_id,
                AutorizacaoAcesso.status == "ativa",
                AutorizacaoAcesso.escopo == "receitas",
                sa.or_(
                    AutorizacaoAcesso.expira_em.is_(None),
                    AutorizacaoAcesso.expira_em > agora,
                ),
            )
            stmt = sa.select(Receita).where(Receita.paciente_id.in_(pacientes_aut))

    receitas = (
        db.session.execute(stmt.order_by(Receita.data_emissao.desc())).scalars().all()
    )
    alterou_validade = any(_sincronizar_validade_receita(r) for r in receitas)
    if status_filtro:
        receitas = [r for r in receitas if r.status == status_filtro]

    if role in ("medico", "farmacia") and paciente_id_param:
        adicionar_historico(
            user={"id": actor_id, "type": role},
            categoria="farmacia" if role == "farmacia" else "clinico",
            entidade_nome="usuario",
            entidade_id=paciente_id_param,
            acao="consulta de receitas",
            detalhes=f"{role.title()} #{actor_id} consultou receitas do paciente #{paciente_id_param}.",
        )
        db.session.commit()
    elif alterou_validade:
        db.session.commit()

    return {"receitas": [_serialize_receita(r) for r in receitas]}, HTTPStatus.OK


@app.route("/<int:receita_id>", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico", "farmacia")
def obter_receita(receita_id: int):
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    receita = db.session.get(Receita, receita_id)
    if not receita:
        abort(HTTPStatus.NOT_FOUND, description="Receita não encontrada.")

    if role == "usuario" and receita.paciente_id != actor_id:
        abort(HTTPStatus.FORBIDDEN, description="Acesso negado a esta receita.")
    elif role == "medico" and receita.medico_id != actor_id:
        verificar_autorizacao_ativa(
            receita.paciente_id,
            medico_id=actor_id,
            escopos_permitidos=("receitas", "prontuario", "completo"),
            acao_tentada="leitura de receita",
        )
    elif role == "farmacia":
        verificar_autorizacao_ativa(
            receita.paciente_id,
            farmacia_id=actor_id,
            escopos_permitidos=("receitas",),
            acao_tentada="leitura de receita pela farmácia",
        )

    _sincronizar_validade_receita(receita)

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="farmacia" if role == "farmacia" else "clinico",
        entidade_nome="receita",
        entidade_id=receita.id,
        acao="leitura de receita",
        detalhes=f"{role.title()} #{actor_id} visualizou receita #{receita.id}.",
    )
    db.session.commit()

    return {"receita": _serialize_receita(receita)}, HTTPStatus.OK


@app.route("/<int:receita_id>/status", methods=["PATCH"])
@jwt_required()
@require_roles("medico", "farmacia")
def atualizar_status_receita(receita_id: int):
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    receita = db.session.get(Receita, receita_id)
    if not receita:
        abort(HTTPStatus.NOT_FOUND, description="Receita não encontrada.")

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    novo_status = str(dados.get("status") or "").strip().lower()
    if novo_status not in STATUS_RECEITA_VALIDOS:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"Status inválido. Use: {', '.join(STATUS_RECEITA_VALIDOS)}.",
        )

    if role == "medico":
        if receita.medico_id != actor_id:
            abort(
                HTTPStatus.FORBIDDEN,
                description="Apenas o médico prescritor pode alterar o status desta receita.",
            )
    else:
        verificar_autorizacao_ativa(
            receita.paciente_id,
            farmacia_id=actor_id,
            escopos_permitidos=("receitas",),
            acao_tentada="atualização de status da receita",
        )
        if novo_status not in ("dispensada", "ativa"):
            abort(
                HTTPStatus.FORBIDDEN,
                description="Farmácia só pode atualizar receita para 'dispensada' ou 'ativa'.",
            )

    receita.status = novo_status
    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="farmacia" if role == "farmacia" else "clinico",
        entidade_nome="receita",
        entidade_id=receita.id,
        acao="atualização de status da receita",
        detalhes=f"Status da receita #{receita.id} alterado para '{novo_status}'.",
    )
    db.session.commit()

    return {
        "message": "Status da receita atualizado.",
        "receita": _serialize_receita(receita),
    }, HTTPStatus.OK


@app.route("/itens/<int:item_id>/status-farmacia", methods=["PATCH"])
@jwt_required()
@require_roles("farmacia", "medico")
def atualizar_status_farmacia_item(item_id: int):
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    item = db.session.get(ReceitaItens, item_id)
    if not item:
        abort(HTTPStatus.NOT_FOUND, description="Item de receita não encontrado.")

    receita = item.receita
    if _sincronizar_validade_receita(receita):
        db.session.commit()
    if receita.status in ("cancelada", "expirada", "dispensada"):
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"Não é possível alterar itens de uma receita com status '{receita.status}'.",
        )

    if role == "farmacia":
        verificar_autorizacao_ativa(
            receita.paciente_id,
            farmacia_id=actor_id,
            escopos_permitidos=("receitas",),
            acao_tentada="atualização de status na farmácia",
        )
    elif receita.medico_id != actor_id:
        verificar_autorizacao_ativa(
            receita.paciente_id,
            medico_id=actor_id,
            escopos_permitidos=("receitas", "completo"),
            acao_tentada="atualização de status na farmácia",
        )

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    novo_status = str(dados.get("status_farmacia") or "").strip()
    if novo_status not in STATUS_FARMACIA_VALIDOS:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"Status de farmácia inválido. Use: {', '.join(STATUS_FARMACIA_VALIDOS)}.",
        )

    item.status_farmacia = novo_status
    item.status_atualizado_em = datetime.datetime.now()
    if role == "farmacia":
        item.atualizado_por_farmacia_id = actor_id

    if receita.receita_itens and all(
        i.status_farmacia == "Entregue ao paciente" for i in receita.receita_itens
    ):
        receita.status = "dispensada"

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="farmacia",
        entidade_nome="receita",
        entidade_id=receita.id,
        acao="atualização de status na farmácia",
        detalhes=f"Item #{item.id} da receita #{receita.id} atualizado para '{novo_status}'.",
    )
    db.session.commit()

    return {
        "message": "Status na farmácia atualizado com sucesso.",
        "item": ReceitaItensSchema().dump(item),
        "receita_status": receita.status,
    }, HTTPStatus.OK
