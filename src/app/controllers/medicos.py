import datetime
import re
from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, request
from flask_jwt_extended import get_jwt_identity, jwt_required
from sqlalchemy.exc import IntegrityError

from ..models import (
    AutorizacaoAcesso,
    Emails,
    FichaMedica,
    PacienteAlergia,
    PacienteDiagnostico,
    User,
    db,
    gerar_hash_sensivel,
)
from ..services import (
    adicionar_historico,
    require_roles,
    verificar_autorizacao_ativa,
)
from ..views import (
    FichaMedicaSchema,
    PacienteAlergiaSchema,
    PacienteDiagnosticoSchema,
    UserSchema,
)

app = Blueprint("medicos", __name__, url_prefix="/medicos")

CID10_REGEX = re.compile(r"^[A-Z]\d{2}(\.\d{1,2})?$")
TIPOS_SANGUINEOS_VALIDOS = ("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-")
GRAVIDADES_VALIDAS = ("leve", "moderada", "grave")


@app.route("/pacientes", methods=["GET"])
@jwt_required()
@require_roles("medico")
def listar_pacientes_autorizados():
    """Lista apenas pacientes com autorização ativa para o médico (LGPD Art. 11)."""
    medico_id = int(get_jwt_identity())
    email_busca = (request.args.get("email") or "").strip().lower()
    cns_busca = (request.args.get("cns") or "").strip()

    agora = datetime.datetime.now()
    stmt = (
        sa.select(User, AutorizacaoAcesso)
        .join(AutorizacaoAcesso, AutorizacaoAcesso.paciente_id == User.id)
        .where(
            AutorizacaoAcesso.medico_id == medico_id,
            AutorizacaoAcesso.status == "ativa",
            sa.or_(
                AutorizacaoAcesso.expira_em.is_(None),
                AutorizacaoAcesso.expira_em > agora,
            ),
            User.desativado_em.is_(None),
        )
    )

    if email_busca:
        stmt = stmt.join(Emails, User.email_id == Emails.id).where(
            Emails.email_name == email_busca
        )
    if cns_busca:
        stmt = stmt.join(FichaMedica, FichaMedica.paciente_id == User.id).where(
            FichaMedica.cns_hash == gerar_hash_sensivel(cns_busca)
        )

    rows = db.session.execute(stmt).all()
    pacientes_map = {}
    for user, aut in rows:
        entry = pacientes_map.setdefault(
            user.id,
            {
                "id": user.id,
                "name": user.name,
                "email": user.email.email_name,
                "status": user.status,
                "escopos_autorizados": [],
            },
        )
        if aut.escopo not in entry["escopos_autorizados"]:
            entry["escopos_autorizados"].append(aut.escopo)

    return {"pacientes": list(pacientes_map.values())}, HTTPStatus.OK


@app.route("/pacientes/<int:paciente_id>/ficha", methods=["GET"])
@jwt_required()
@require_roles("medico")
def obter_ficha_paciente(paciente_id: int):
    medico_id = int(get_jwt_identity())
    paciente = db.session.get(User, paciente_id)
    if not paciente or paciente.desativado_em is not None:
        abort(HTTPStatus.NOT_FOUND, description="Paciente não encontrado.")

    verificar_autorizacao_ativa(
        paciente_id,
        medico_id=medico_id,
        escopos_permitidos=("prontuario", "completo"),
        acao_tentada="leitura da ficha médica",
    )

    ficha = db.session.execute(
        sa.select(FichaMedica).where(FichaMedica.paciente_id == paciente_id)
    ).scalar_one_or_none()
    diagnosticos = (
        db.session.execute(
            sa.select(PacienteDiagnostico)
            .where(PacienteDiagnostico.paciente_id == paciente_id)
            .order_by(PacienteDiagnostico.registrado_em.desc())
        )
        .scalars()
        .all()
    )
    alergias = (
        db.session.execute(
            sa.select(PacienteAlergia)
            .where(PacienteAlergia.paciente_id == paciente_id)
            .order_by(PacienteAlergia.registrado_em.desc())
        )
        .scalars()
        .all()
    )

    adicionar_historico(
        user={"id": medico_id, "type": "medico"},
        categoria="clinico",
        entidade_nome="ficha_medica" if ficha else "usuario",
        entidade_id=ficha.id if ficha else paciente_id,
        acao="leitura de ficha médica por profissional",
        detalhes=f"Médico #{medico_id} consultou ficha médica do paciente #{paciente_id}.",
    )
    db.session.commit()

    return {
        "paciente": UserSchema().dump(paciente),
        "ficha_medica": FichaMedicaSchema().dump(ficha) if ficha else None,
        "diagnosticos": PacienteDiagnosticoSchema(many=True).dump(diagnosticos),
        "alergias": PacienteAlergiaSchema(many=True).dump(alergias),
    }, HTTPStatus.OK


@app.route("/pacientes/<int:paciente_id>/ficha", methods=["PUT"])
@jwt_required()
@require_roles("medico")
def atualizar_ficha_paciente(paciente_id: int):
    medico_id = int(get_jwt_identity())
    paciente = db.session.get(User, paciente_id)
    if not paciente or paciente.desativado_em is not None:
        abort(HTTPStatus.NOT_FOUND, description="Paciente não encontrado.")

    verificar_autorizacao_ativa(
        paciente_id,
        medico_id=medico_id,
        escopos_permitidos=("prontuario", "completo"),
        acao_tentada="atualização da ficha médica",
    )

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    ficha = db.session.execute(
        sa.select(FichaMedica).where(FichaMedica.paciente_id == paciente_id)
    ).scalar_one_or_none()
    criada = False
    if not ficha:
        ficha = FichaMedica(paciente_id=paciente_id)
        db.session.add(ficha)
        criada = True

    if "cns" in dados:
        cns_raw = dados["cns"]
        if cns_raw is None or str(cns_raw).strip() == "":
            ficha.definir_cns(None)
        else:
            cns_digits = "".join(ch for ch in str(cns_raw) if ch.isdigit())
            if len(cns_digits) != 15:
                abort(
                    HTTPStatus.BAD_REQUEST,
                    description="O Cartão Nacional de Saúde (CNS) deve conter 15 dígitos numéricos.",
                )
            ficha.definir_cns(cns_digits)

    if "tipo_sanguineo" in dados:
        ts = dados["tipo_sanguineo"]
        if ts is None or str(ts).strip() == "":
            ficha.tipo_sanguineo = None
        else:
            ts_norm = str(ts).strip().upper()
            if ts_norm not in TIPOS_SANGUINEOS_VALIDOS:
                abort(
                    HTTPStatus.BAD_REQUEST,
                    description=f"Tipo sanguíneo inválido. Use: {', '.join(TIPOS_SANGUINEOS_VALIDOS)}.",
                )
            ficha.tipo_sanguineo = ts_norm

    ficha.atualizado_por_medico_id = medico_id
    ficha.atualizado_em = datetime.datetime.now()

    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        abort(HTTPStatus.CONFLICT, description="CNS já vinculado a outro paciente.")

    adicionar_historico(
        user={"id": medico_id, "type": "medico"},
        categoria="clinico",
        entidade_nome="ficha_medica",
        entidade_id=ficha.id,
        acao="criação de ficha médica" if criada else "atualização de ficha médica",
        detalhes=f"Médico #{medico_id} atualizou ficha médica #{ficha.id} do paciente #{paciente_id}.",
    )
    db.session.commit()

    return {
        "message": "Ficha médica salva com sucesso.",
        "ficha_medica": FichaMedicaSchema().dump(ficha),
    }, HTTPStatus.CREATED if criada else HTTPStatus.OK


@app.route("/pacientes/<int:paciente_id>/diagnosticos", methods=["POST"])
@jwt_required()
@require_roles("medico")
def criar_diagnostico(paciente_id: int):
    medico_id = int(get_jwt_identity())
    paciente = db.session.get(User, paciente_id)
    if not paciente or paciente.desativado_em is not None:
        abort(HTTPStatus.NOT_FOUND, description="Paciente não encontrado.")

    verificar_autorizacao_ativa(
        paciente_id,
        medico_id=medico_id,
        escopos_permitidos=("prontuario", "completo"),
        acao_tentada="cadastro de diagnóstico",
    )

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    cid = str(dados.get("cid_codigo") or "").strip().upper()
    descricao = str(dados.get("descricao") or "").strip()
    observacoes = (
        str(dados["observacoes"]).strip()
        if dados.get("observacoes") is not None
        else None
    )

    if not CID10_REGEX.match(cid):
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Código CID-10 inválido (ex: E11 ou E11.9).",
        )
    if len(descricao) < 3:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Descrição do diagnóstico obrigatória (mínimo 3 caracteres).",
        )

    diag = PacienteDiagnostico(
        paciente_id=paciente_id,
        medico_id=medico_id,
        cid_codigo=cid,
        descricao=descricao,
        observacoes=observacoes or None,
        ativo=True,
    )
    db.session.add(diag)
    db.session.flush()

    adicionar_historico(
        user={"id": medico_id, "type": "medico"},
        categoria="clinico",
        entidade_nome="usuario",
        entidade_id=paciente_id,
        acao="registro de diagnóstico clínico",
        detalhes=f"Médico #{medico_id} registrou diagnóstico #{diag.id} no prontuário do paciente #{paciente_id}.",
    )
    db.session.commit()

    return {
        "message": "Diagnóstico registrado com sucesso.",
        "diagnostico": PacienteDiagnosticoSchema().dump(diag),
    }, HTTPStatus.CREATED


@app.route(
    "/pacientes/<int:paciente_id>/diagnosticos/<int:diagnostico_id>", methods=["PATCH"]
)
@jwt_required()
@require_roles("medico")
def atualizar_diagnostico(paciente_id: int, diagnostico_id: int):
    medico_id = int(get_jwt_identity())
    verificar_autorizacao_ativa(
        paciente_id,
        medico_id=medico_id,
        escopos_permitidos=("prontuario", "completo"),
        acao_tentada="atualização de diagnóstico",
    )

    diag = db.session.get(PacienteDiagnostico, diagnostico_id)
    if not diag or diag.paciente_id != paciente_id:
        abort(HTTPStatus.NOT_FOUND, description="Diagnóstico não encontrado.")

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    if "cid_codigo" in dados:
        cid = str(dados["cid_codigo"] or "").strip().upper()
        if not CID10_REGEX.match(cid):
            abort(HTTPStatus.BAD_REQUEST, description="Código CID-10 inválido.")
        diag.cid_codigo = cid
    if "descricao" in dados:
        desc = str(dados["descricao"] or "").strip()
        if len(desc) < 3:
            abort(HTTPStatus.BAD_REQUEST, description="Descrição inválida.")
        diag.descricao = desc
    if "observacoes" in dados:
        diag.observacoes = (
            str(dados["observacoes"]).strip()
            if dados["observacoes"] is not None
            else None
        )
    if "ativo" in dados:
        if not isinstance(dados["ativo"], bool):
            abort(
                HTTPStatus.BAD_REQUEST,
                description="O campo 'ativo' deve ser booleano (true ou false).",
            )
        diag.ativo = dados["ativo"]

    diag.atualizado_em = datetime.datetime.now()

    adicionar_historico(
        user={"id": medico_id, "type": "medico"},
        categoria="clinico",
        entidade_nome="usuario",
        entidade_id=paciente_id,
        acao="atualização de diagnóstico clínico",
        detalhes=f"Médico #{medico_id} atualizou diagnóstico #{diag.id} do paciente #{paciente_id}.",
    )
    db.session.commit()

    return {
        "message": "Diagnóstico atualizado com sucesso.",
        "diagnostico": PacienteDiagnosticoSchema().dump(diag),
    }, HTTPStatus.OK


@app.route("/pacientes/<int:paciente_id>/alergias", methods=["POST"])
@jwt_required()
@require_roles("medico")
def criar_alergia(paciente_id: int):
    medico_id = int(get_jwt_identity())
    paciente = db.session.get(User, paciente_id)
    if not paciente or paciente.desativado_em is not None:
        abort(HTTPStatus.NOT_FOUND, description="Paciente não encontrado.")

    verificar_autorizacao_ativa(
        paciente_id,
        medico_id=medico_id,
        escopos_permitidos=("prontuario", "completo"),
        acao_tentada="cadastro de alergia",
    )

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    substancia = str(dados.get("substancia") or "").strip()
    gravidade = (
        str(dados["gravidade"]).strip().lower()
        if dados.get("gravidade") is not None
        else None
    )
    observacoes = (
        str(dados["observacoes"]).strip()
        if dados.get("observacoes") is not None
        else None
    )

    if len(substancia) < 2:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Substância obrigatória (mínimo 2 caracteres).",
        )
    if gravidade and gravidade not in GRAVIDADES_VALIDAS:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"Gravidade inválida. Use: {', '.join(GRAVIDADES_VALIDAS)}.",
        )

    alergia = PacienteAlergia(
        paciente_id=paciente_id,
        medico_id=medico_id,
        substancia=substancia,
        gravidade=gravidade,
        observacoes=observacoes or None,
        ativa=True,
    )
    db.session.add(alergia)
    db.session.flush()

    adicionar_historico(
        user={"id": medico_id, "type": "medico"},
        categoria="clinico",
        entidade_nome="usuario",
        entidade_id=paciente_id,
        acao="registro de alergia",
        detalhes=f"Médico #{medico_id} registrou alergia #{alergia.id} no prontuário do paciente #{paciente_id}.",
    )
    db.session.commit()

    return {
        "message": "Alergia registrada com sucesso.",
        "alergia": PacienteAlergiaSchema().dump(alergia),
    }, HTTPStatus.CREATED


@app.route(
    "/pacientes/<int:paciente_id>/alergias/<int:alergia_id>", methods=["PATCH"]
)
@jwt_required()
@require_roles("medico")
def atualizar_alergia(paciente_id: int, alergia_id: int):
    medico_id = int(get_jwt_identity())
    verificar_autorizacao_ativa(
        paciente_id,
        medico_id=medico_id,
        escopos_permitidos=("prontuario", "completo"),
        acao_tentada="atualização de alergia",
    )

    alergia = db.session.get(PacienteAlergia, alergia_id)
    if not alergia or alergia.paciente_id != paciente_id:
        abort(HTTPStatus.NOT_FOUND, description="Alergia não encontrada.")

    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    if "substancia" in dados:
        subst = str(dados["substancia"] or "").strip()
        if len(subst) < 2:
            abort(HTTPStatus.BAD_REQUEST, description="Substância inválida.")
        alergia.substancia = subst
    if "gravidade" in dados:
        grav = (
            str(dados["gravidade"]).strip().lower()
            if dados["gravidade"] is not None
            else None
        )
        if grav and grav not in GRAVIDADES_VALIDAS:
            abort(HTTPStatus.BAD_REQUEST, description="Gravidade inválida.")
        alergia.gravidade = grav
    if "observacoes" in dados:
        alergia.observacoes = (
            str(dados["observacoes"]).strip()
            if dados["observacoes"] is not None
            else None
        )
    if "ativa" in dados:
        if not isinstance(dados["ativa"], bool):
            abort(
                HTTPStatus.BAD_REQUEST,
                description="O campo 'ativa' deve ser booleano (true ou false).",
            )
        alergia.ativa = dados["ativa"]

    alergia.atualizado_em = datetime.datetime.now()

    adicionar_historico(
        user={"id": medico_id, "type": "medico"},
        categoria="clinico",
        entidade_nome="usuario",
        entidade_id=paciente_id,
        acao="atualização de alergia",
        detalhes=f"Médico #{medico_id} atualizou alergia #{alergia.id} do paciente #{paciente_id}.",
    )
    db.session.commit()

    return {
        "message": "Alergia atualizada com sucesso.",
        "alergia": PacienteAlergiaSchema().dump(alergia),
    }, HTTPStatus.OK
