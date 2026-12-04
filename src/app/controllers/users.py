import datetime
from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from ..models import (
    AutorizacaoAcesso,
    DadosFarmacia,
    DadosMedico,
    Documents,
    Exame,
    Farmacia,
    FichaMedica,
    Historico,
    Medico,
    PacienteAlergia,
    PacienteDiagnostico,
    ProcessamentoOcr,
    Receita,
    ReceitaItens,
    User,
    db,
)
from ..services import (
    adicionar_historico,
    parse_int_positivo,
    parse_iso_datetime_naive,
    require_roles,
)
from ..views import (
    FichaMedicaSchema,
    HistoricoSchema,
    PacienteAlergiaSchema,
    PacienteDiagnosticoSchema,
    UserSchema,
)

app = Blueprint("users", __name__, url_prefix="/users")

ESCOPOS_MEDICO = ("prontuario", "receitas", "exames", "documentos", "completo")
ESCOPOS_FARMACIA = ("receitas",)


def _serialize_autorizacao(aut: AutorizacaoAcesso) -> dict:
    destinatario = None
    if aut.medico:
        dm = aut.medico.dados_medico
        destinatario = {
            "id": aut.medico.id,
            "tipo": "medico",
            "name": aut.medico.name,
            "registro": f"CRM {dm.crm}-{dm.uf_crm}" if dm else None,
            "especialidade": dm.especialidade if dm else None,
        }
    elif aut.farmacia:
        df = aut.farmacia.dados_farmacia
        destinatario = {
            "id": aut.farmacia.id,
            "tipo": "farmacia",
            "name": aut.farmacia.name,
            "estabelecimento": df.nome_estabelecimento if df else None,
            "registro": f"CRF {df.crf}-{df.uf_crf}" if df else None,
        }

    return {
        "id": aut.id,
        "escopo": aut.escopo,
        "status": aut.status,
        "concedida_em": aut.concedida_em.isoformat() if aut.concedida_em else None,
        "expira_em": aut.expira_em.isoformat() if aut.expira_em else None,
        "revogada_em": aut.revogada_em.isoformat() if aut.revogada_em else None,
        "destinatario": destinatario,
    }


def _atualizar_autorizacoes_expiradas(autorizacoes: list[AutorizacaoAcesso]) -> bool:
    agora = datetime.datetime.now()
    alterou = False
    for aut in autorizacoes:
        if aut.status == "ativa" and aut.expira_em is not None and aut.expira_em <= agora:
            aut.status = "expirada"
            alterou = True
    return alterou


@app.route("/dashboard", methods=["GET"])
@jwt_required()
@require_roles("usuario")
def dashboard():
    """Resumo seguro da tela inicial sem exposição de dados clínicos sensíveis (LGPD)."""
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)

    total_receitas_ativas = (
        db.session.execute(
            sa.select(sa.func.count(Receita.id)).where(
                Receita.paciente_id == user_id, Receita.status == "ativa"
            )
        ).scalar_one()
        or 0
    )

    ultimo_item = db.session.execute(
        sa.select(ReceitaItens)
        .join(Receita, ReceitaItens.receita_id == Receita.id)
        .where(Receita.paciente_id == user_id)
        .order_by(ReceitaItens.id.desc())
        .limit(1)
    ).scalar_one_or_none()

    total_itens = (
        db.session.execute(
            sa.select(sa.func.count(ReceitaItens.id))
            .join(Receita, ReceitaItens.receita_id == Receita.id)
            .where(Receita.paciente_id == user_id)
        ).scalar_one()
        or 0
    )

    total_exames = (
        db.session.execute(
            sa.select(sa.func.count(Exame.id)).where(Exame.paciente_id == user_id)
        ).scalar_one()
        or 0
    )

    total_documentos = (
        db.session.execute(
            sa.select(sa.func.count(Documents.id)).where(Documents.user_id == user_id)
        ).scalar_one()
        or 0
    )

    total_ocr = (
        db.session.execute(
            sa.select(sa.func.count(ProcessamentoOcr.id))
            .join(Documents, ProcessamentoOcr.document_id == Documents.id)
            .where(Documents.user_id == user_id)
        ).scalar_one()
        or 0
    )

    autorizacoes = (
        db.session.execute(
            sa.select(AutorizacaoAcesso).where(
                AutorizacaoAcesso.paciente_id == user_id,
                AutorizacaoAcesso.status == "ativa",
            )
        )
        .scalars()
        .all()
    )
    if _atualizar_autorizacoes_expiradas(autorizacoes):
        db.session.commit()
    autorizacoes_ativas = [a for a in autorizacoes if a.status == "ativa"]

    return {
        "conta": {
            "id": user.id,
            "name": user.name,
            "status": user.status,
        },
        "resumo": {
            "status_farmacia_atual": (
                ultimo_item.status_farmacia if ultimo_item else "Sem prescrições"
            ),
            "receitas_ativas": total_receitas_ativas,
            "itens_prescritos": total_itens,
            "exames_registrados": total_exames,
            "processamentos_ocr": total_ocr,
            "documentos_arquivados": total_documentos,
            "autorizacoes_ativas_total": len(autorizacoes_ativas),
        },
        "autorizacoes_ativas": [_serialize_autorizacao(a) for a in autorizacoes_ativas],
    }, HTTPStatus.OK


@app.route("/ficha", methods=["GET"])
@jwt_required()
@require_roles("usuario")
def list_ficha():
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)

    ficha = db.session.execute(
        sa.select(FichaMedica).where(FichaMedica.paciente_id == user_id)
    ).scalar_one_or_none()

    diagnosticos = (
        db.session.execute(
            sa.select(PacienteDiagnostico)
            .where(
                PacienteDiagnostico.paciente_id == user_id,
                PacienteDiagnostico.ativo.is_(True),
            )
            .order_by(PacienteDiagnostico.registrado_em.desc())
        )
        .scalars()
        .all()
    )

    alergias = (
        db.session.execute(
            sa.select(PacienteAlergia)
            .where(
                PacienteAlergia.paciente_id == user_id,
                PacienteAlergia.ativa.is_(True),
            )
            .order_by(PacienteAlergia.registrado_em.desc())
        )
        .scalars()
        .all()
    )

    adicionar_historico(
        user={"id": user_id, "type": "usuario"},
        categoria="clinico",
        entidade_nome="ficha_medica" if ficha else "usuario",
        entidade_id=ficha.id if ficha else user_id,
        acao="leitura da ficha médica pelo titular",
        detalhes=f"Paciente #{user_id} consultou sua ficha médica.",
    )
    db.session.commit()

    return {
        "paciente": UserSchema().dump(user),
        "ficha_medica": FichaMedicaSchema().dump(ficha) if ficha else None,
        "diagnosticos": PacienteDiagnosticoSchema(many=True).dump(diagnosticos),
        "alergias": PacienteAlergiaSchema(many=True).dump(alergias),
    }, HTTPStatus.OK


@app.route("/profissionais", methods=["GET"])
@jwt_required()
@require_roles("usuario")
def buscar_profissionais():
    """Lista pública mínima de médicos/farmácias ativos para concessão de consentimento."""
    tipo = (request.args.get("tipo") or "").strip().lower()
    registro = (request.args.get("registro") or "").strip()
    uf = (request.args.get("uf") or "").strip().upper()
    termo = (request.args.get("q") or "").strip()

    if tipo and tipo not in ("medico", "farmacia"):
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Parâmetro tipo deve ser 'medico' ou 'farmacia'.",
        )

    resultados = []

    if not tipo or tipo == "medico":
        stmt = (
            sa.select(Medico)
            .join(DadosMedico, Medico.id == DadosMedico.id_medico)
            .where(
                Medico.desativado_em.is_(None),
                sa.func.lower(Medico.status).in_(("ativo", "ativa")),
            )
        )
        if registro:
            stmt = stmt.where(DadosMedico.crm == registro)
        if uf:
            stmt = stmt.where(DadosMedico.uf_crm == uf)
        if termo:
            termo_digitos = "".join(ch for ch in termo if ch.isdigit())
            filtros_q = [Medico.name.ilike(f"%{termo}%")]
            if termo_digitos:
                filtros_q.append(DadosMedico.crm.ilike(f"%{termo_digitos}%"))
            stmt = stmt.where(sa.or_(*filtros_q))

        for med in db.session.execute(stmt.limit(50)).scalars().all():
            dm = med.dados_medico
            resultados.append(
                {
                    "id": med.id,
                    "tipo": "medico",
                    "name": med.name,
                    "crm": dm.crm,
                    "uf_crm": dm.uf_crm,
                    "registro": f"CRM {dm.crm}-{dm.uf_crm}",
                    "especialidade": dm.especialidade,
                }
            )

    if not tipo or tipo == "farmacia":
        stmt = (
            sa.select(Farmacia)
            .join(DadosFarmacia, Farmacia.id == DadosFarmacia.id_farmacia)
            .where(
                Farmacia.desativado_em.is_(None),
                sa.func.lower(Farmacia.status).in_(("ativo", "ativa")),
            )
        )
        if registro:
            stmt = stmt.where(DadosFarmacia.crf == registro)
        if uf:
            stmt = stmt.where(DadosFarmacia.uf_crf == uf)
        if termo:
            termo_digitos = "".join(ch for ch in termo if ch.isdigit())
            filtros_q = [
                Farmacia.name.ilike(f"%{termo}%"),
                DadosFarmacia.nome_estabelecimento.ilike(f"%{termo}%"),
            ]
            if termo_digitos:
                filtros_q.append(DadosFarmacia.crf.ilike(f"%{termo_digitos}%"))
            stmt = stmt.where(sa.or_(*filtros_q))

        for farm in db.session.execute(stmt.limit(50)).scalars().all():
            df = farm.dados_farmacia
            resultados.append(
                {
                    "id": farm.id,
                    "tipo": "farmacia",
                    "name": farm.name,
                    "crf": df.crf,
                    "uf_crf": df.uf_crf,
                    "registro": f"CRF {df.crf}-{df.uf_crf}",
                    "nome_estabelecimento": df.nome_estabelecimento,
                }
            )

    return {"profissionais": resultados}, HTTPStatus.OK


@app.route("/autorizacoes", methods=["GET"])
@jwt_required()
@require_roles("usuario")
def listar_autorizacoes():
    user_id = int(get_jwt_identity())
    status_filtro = (request.args.get("status") or "").strip().lower()

    stmt = (
        sa.select(AutorizacaoAcesso)
        .where(AutorizacaoAcesso.paciente_id == user_id)
        .order_by(AutorizacaoAcesso.concedida_em.desc())
    )
    autorizacoes = db.session.execute(stmt).scalars().all()
    if _atualizar_autorizacoes_expiradas(autorizacoes):
        db.session.commit()

    if status_filtro:
        autorizacoes = [a for a in autorizacoes if a.status == status_filtro]

    return {
        "autorizacoes": [_serialize_autorizacao(a) for a in autorizacoes]
    }, HTTPStatus.OK


@app.route("/autorizacoes", methods=["POST"])
@jwt_required()
@require_roles("usuario")
def conceder_autorizacao():
    user_id = int(get_jwt_identity())
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    medico_id = dados.get("medico_id")
    farmacia_id = dados.get("farmacia_id")
    crm = str(dados.get("crm") or "").strip()
    uf_crm = str(dados.get("uf_crm") or "").strip().upper()
    crf = str(dados.get("crf") or "").strip()
    uf_crf = str(dados.get("uf_crf") or "").strip().upper()

    target_medico = None
    target_farmacia = None

    if medico_id is not None or (crm and uf_crm):
        if medico_id is not None:
            target_medico = db.session.get(
                Medico, parse_int_positivo(medico_id, "medico_id")
            )
        else:
            target_medico = db.session.execute(
                sa.select(Medico)
                .join(DadosMedico, Medico.id == DadosMedico.id_medico)
                .where(DadosMedico.crm == crm, DadosMedico.uf_crm == uf_crm)
            ).scalar_one_or_none()
        if not target_medico or target_medico.desativado_em is not None:
            abort(HTTPStatus.NOT_FOUND, description="Médico não encontrado ou inativo.")

    if farmacia_id is not None or (crf and uf_crf):
        if farmacia_id is not None:
            target_farmacia = db.session.get(
                Farmacia, parse_int_positivo(farmacia_id, "farmacia_id")
            )
        else:
            target_farmacia = db.session.execute(
                sa.select(Farmacia)
                .join(DadosFarmacia, Farmacia.id == DadosFarmacia.id_farmacia)
                .where(DadosFarmacia.crf == crf, DadosFarmacia.uf_crf == uf_crf)
            ).scalar_one_or_none()
        if not target_farmacia or target_farmacia.desativado_em is not None:
            abort(HTTPStatus.NOT_FOUND, description="Farmácia não encontrada ou inativa.")

    if bool(target_medico) == bool(target_farmacia):
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Informe exatamente um médico (medico_id ou crm+uf_crm) OU uma farmácia (farmacia_id ou crf+uf_crf).",
        )

    escopo = str(dados.get("escopo") or ("receitas" if target_farmacia else "completo")).strip().lower()
    if target_farmacia and escopo not in ESCOPOS_FARMACIA:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Farmácias só podem receber autorização no escopo 'receitas' (LGPD).",
        )
    if target_medico and escopo not in ESCOPOS_MEDICO:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"Escopo inválido. Use um de: {', '.join(ESCOPOS_MEDICO)}.",
        )

    expira_em = None
    if dados.get("expira_em"):
        expira_em = parse_iso_datetime_naive(dados["expira_em"], "expira_em")
        if expira_em <= datetime.datetime.now():
            abort(
                HTTPStatus.BAD_REQUEST,
                description="A data de expiração deve estar no futuro.",
            )

    dup_stmt = sa.select(AutorizacaoAcesso).where(
        AutorizacaoAcesso.paciente_id == user_id,
        AutorizacaoAcesso.status == "ativa",
        AutorizacaoAcesso.escopo == escopo,
    )
    if target_medico:
        dup_stmt = dup_stmt.where(AutorizacaoAcesso.medico_id == target_medico.id)
    else:
        dup_stmt = dup_stmt.where(AutorizacaoAcesso.farmacia_id == target_farmacia.id)

    existente = db.session.execute(dup_stmt).scalar_one_or_none()
    if existente:
        if existente.expira_em and existente.expira_em <= datetime.datetime.now():
            existente.status = "expirada"
        else:
            abort(
                HTTPStatus.CONFLICT,
                description="Já existe uma autorização ativa para este destinatário e escopo.",
            )

    nova_aut = AutorizacaoAcesso(
        paciente_id=user_id,
        medico_id=target_medico.id if target_medico else None,
        farmacia_id=target_farmacia.id if target_farmacia else None,
        escopo=escopo,
        status="ativa",
        expira_em=expira_em,
    )
    db.session.add(nova_aut)
    db.session.flush()

    alvo_desc = (
        f"medico #{target_medico.id}" if target_medico else f"farmacia #{target_farmacia.id}"
    )
    adicionar_historico(
        user={"id": user_id, "type": "usuario"},
        categoria="consentimento",
        entidade_nome="autorizacao_acesso",
        entidade_id=nova_aut.id,
        acao="concessão de autorização de acesso",
        detalhes=f"Paciente #{user_id} autorizou {alvo_desc} no escopo '{escopo}'.",
    )
    db.session.commit()

    return {
        "message": "Autorização concedida com sucesso.",
        "autorizacao": _serialize_autorizacao(nova_aut),
    }, HTTPStatus.CREATED


@app.route("/autorizacoes/<int:autorizacao_id>", methods=["DELETE"])
@jwt_required()
@require_roles("usuario")
def revogar_autorizacao(autorizacao_id: int):
    user_id = int(get_jwt_identity())
    aut = db.session.get(AutorizacaoAcesso, autorizacao_id)
    if not aut or aut.paciente_id != user_id:
        abort(HTTPStatus.NOT_FOUND, description="Autorização não encontrada.")

    if aut.status != "ativa":
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Esta autorização já não está ativa.",
        )

    aut.status = "revogada"
    aut.revogada_em = datetime.datetime.now()

    adicionar_historico(
        user={"id": user_id, "type": "usuario"},
        categoria="consentimento",
        entidade_nome="autorizacao_acesso",
        entidade_id=aut.id,
        acao="revogação de autorização de acesso",
        detalhes=f"Paciente #{user_id} revogou autorização #{aut.id}.",
    )
    db.session.commit()

    return {
        "message": "Autorização revogada com sucesso.",
        "autorizacao": _serialize_autorizacao(aut),
    }, HTTPStatus.OK


@app.route("/historico", methods=["GET"])
@jwt_required()
@require_roles("usuario")
def historico_titular():
    """Transparência LGPD (Art. 18): permite ao paciente auditar acessos aos seus dados."""
    user_id = int(get_jwt_identity())
    limit = min(max(request.args.get("limit", default=50, type=int), 1), 200)
    offset = max(request.args.get("offset", default=0, type=int), 0)

    ficha_id = db.session.execute(
        sa.select(FichaMedica.id).where(FichaMedica.paciente_id == user_id)
    ).scalar_one_or_none()

    aut_ids = (
        db.session.execute(
            sa.select(AutorizacaoAcesso.id).where(AutorizacaoAcesso.paciente_id == user_id)
        )
        .scalars()
        .all()
    )
    receita_ids = (
        db.session.execute(sa.select(Receita.id).where(Receita.paciente_id == user_id))
        .scalars()
        .all()
    )
    doc_ids = (
        db.session.execute(sa.select(Documents.id).where(Documents.user_id == user_id))
        .scalars()
        .all()
    )

    condicoes = [
        Historico.user_id == user_id,
        sa.and_(Historico.entidade_nome == "usuario", Historico.entidade_id == user_id),
    ]
    if ficha_id:
        condicoes.append(
            sa.and_(Historico.entidade_nome == "ficha_medica", Historico.entidade_id == ficha_id)
        )
    if aut_ids:
        condicoes.append(
            sa.and_(
                Historico.entidade_nome == "autorizacao_acesso",
                Historico.entidade_id.in_(aut_ids),
            )
        )
    if receita_ids:
        condicoes.append(
            sa.and_(
                Historico.entidade_nome == "receita",
                Historico.entidade_id.in_(receita_ids),
            )
        )
    if doc_ids:
        condicoes.append(
            sa.and_(
                Historico.entidade_nome == "document",
                Historico.entidade_id.in_(doc_ids),
            )
        )

    eventos = (
        db.session.execute(
            sa.select(Historico)
            .where(sa.or_(*condicoes))
            .order_by(Historico.data_hora.desc())
            .limit(limit)
            .offset(offset)
        )
        .scalars()
        .all()
    )

    return {
        "historico": HistoricoSchema(many=True).dump(eventos),
        "limit": limit,
        "offset": offset,
    }, HTTPStatus.OK
