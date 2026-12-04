import datetime
import hashlib
import io
from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, request, send_file
from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required

from ..models import (
    Documents,
    Exame,
    FichaMedica,
    Historico,
    PacienteAlergia,
    PacienteDiagnostico,
    ProcessamentoOcr,
    Receita,
    ReceitaItens,
    Rh,
    User,
    db,
)
from ..services import (
    adicionar_historico,
    gerar_pdf_auditoria_rh,
    gerar_pdf_exame_ocr,
    gerar_pdf_prontuario,
    gerar_pdf_receita,
    ler_arquivo_criptografado,
    parse_int_positivo,
    require_roles,
    salvar_bytes_criptografados,
    verificar_autorizacao_ativa,
)

app = Blueprint("impressao", __name__, url_prefix="/impressao")

CATEGORIAS_AUDITORIA_RH = ("administrativo", "seguranca")


def _flag_salvar_query() -> bool:
    return (request.args.get("salvar") or "").strip().lower() in ("1", "true", "sim")


def _resposta_pdf(pdf_bytes: bytes, nome_arquivo: str, doc_id: int | None = None):
    sha256 = hashlib.sha256(pdf_bytes).hexdigest()
    response = send_file(
        io.BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=nome_arquivo,
    )
    response.headers["X-Document-SHA256"] = sha256
    if doc_id is not None:
        response.headers["X-Saved-Document-Id"] = str(doc_id)
    return response


def _gerar_resposta_receita(receita_id: int, actor_id: int, role: str, salvar: bool = False):
    if role not in ("usuario", "medico", "farmacia"):
        abort(HTTPStatus.FORBIDDEN, description="Perfil sem permissão para imprimir receita.")

    receita = db.session.get(Receita, receita_id)
    if not receita:
        abort(HTTPStatus.NOT_FOUND, description="Receita não encontrada.")

    if role == "usuario":
        if receita.paciente_id != actor_id:
            abort(HTTPStatus.FORBIDDEN, description="Acesso negado a esta receita.")
    elif role == "medico":
        if receita.medico_id != actor_id:
            verificar_autorizacao_ativa(
                receita.paciente_id,
                medico_id=actor_id,
                escopos_permitidos=("receitas", "prontuario", "completo"),
                acao_tentada="impressão de receita",
            )
    else:  # farmacia
        verificar_autorizacao_ativa(
            receita.paciente_id,
            farmacia_id=actor_id,
            escopos_permitidos=("receitas",),
            acao_tentada="impressão de receita pela farmácia",
        )

    if (
        receita.status == "ativa"
        and receita.data_validade is not None
        and receita.data_validade < datetime.datetime.now()
    ):
        receita.status = "expirada"

    pdf_bytes = gerar_pdf_receita(receita)
    nome_arquivo = f"receita_{receita.id}.pdf"
    saved_doc_id = None

    if salvar and role in ("usuario", "medico"):
        meta = salvar_bytes_criptografados(
            pdf_bytes, nome_arquivo=nome_arquivo, prefix="receitas"
        )
        doc = Documents(
            user_id=receita.paciente_id,
            medico_id=receita.medico_id,
            tipo_documento="receita",
            data_emissao=receita.data_emissao,
            status="ativo",
            **meta,
        )
        db.session.add(doc)
        db.session.flush()
        if receita.document_id is None:
            receita.document_id = doc.id
        saved_doc_id = doc.id

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="farmacia" if role == "farmacia" else "clinico",
        entidade_nome="receita",
        entidade_id=receita.id,
        acao="geração de PDF da receita",
        detalhes=f"{role.title()} #{actor_id} gerou PDF da receita #{receita.id}.",
    )
    db.session.commit()

    return _resposta_pdf(pdf_bytes, nome_arquivo, doc_id=saved_doc_id)


def _gerar_resposta_prontuario(
    paciente_id: int, actor_id: int, role: str, salvar: bool = False
):
    if role not in ("usuario", "medico"):
        abort(
            HTTPStatus.FORBIDDEN,
            description="Apenas o titular ou um médico autorizado pode gerar PDF do prontuário.",
        )

    paciente = db.session.get(User, paciente_id)
    if not paciente or paciente.desativado_em is not None:
        abort(HTTPStatus.NOT_FOUND, description="Paciente não encontrado.")

    if role == "usuario":
        if paciente_id != actor_id:
            abort(HTTPStatus.FORBIDDEN, description="Acesso negado a este prontuário.")
    else:
        verificar_autorizacao_ativa(
            paciente_id,
            medico_id=actor_id,
            escopos_permitidos=("prontuario", "completo"),
            acao_tentada="geração de PDF do prontuário",
        )

    ficha = db.session.execute(
        sa.select(FichaMedica).where(FichaMedica.paciente_id == paciente_id)
    ).scalar_one_or_none()
    diagnosticos = (
        db.session.execute(
            sa.select(PacienteDiagnostico)
            .where(
                PacienteDiagnostico.paciente_id == paciente_id,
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
                PacienteAlergia.paciente_id == paciente_id,
                PacienteAlergia.ativa.is_(True),
            )
            .order_by(PacienteAlergia.registrado_em.desc())
        )
        .scalars()
        .all()
    )
    receitas = (
        db.session.execute(
            sa.select(Receita)
            .where(Receita.paciente_id == paciente_id)
            .order_by(Receita.data_emissao.desc())
            .limit(15)
        )
        .scalars()
        .all()
    )

    pdf_bytes = gerar_pdf_prontuario(
        paciente=paciente,
        ficha=ficha,
        diagnosticos=diagnosticos,
        alergias=alergias,
        receitas=receitas,
    )
    nome_arquivo = f"prontuario_paciente_{paciente.id}.pdf"
    saved_doc_id = None

    if salvar:
        meta = salvar_bytes_criptografados(
            pdf_bytes, nome_arquivo=nome_arquivo, prefix="documentos"
        )
        doc = Documents(
            user_id=paciente.id,
            medico_id=actor_id if role == "medico" else None,
            tipo_documento="outro",
            data_emissao=datetime.datetime.now(),
            status="ativo",
            **meta,
        )
        db.session.add(doc)
        db.session.flush()
        saved_doc_id = doc.id

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="clinico",
        entidade_nome="ficha_medica" if ficha else "usuario",
        entidade_id=ficha.id if ficha else paciente.id,
        acao="geração de PDF do prontuário",
        detalhes=f"{role.title()} #{actor_id} gerou PDF do prontuário do paciente #{paciente.id}.",
    )
    db.session.commit()

    return _resposta_pdf(pdf_bytes, nome_arquivo, doc_id=saved_doc_id)


def _gerar_resposta_exame(exame_id: int, actor_id: int, role: str):
    if role not in ("usuario", "medico"):
        abort(HTTPStatus.FORBIDDEN, description="Perfil sem permissão para imprimir exame.")

    exame = db.session.get(Exame, exame_id)
    if not exame:
        abort(HTTPStatus.NOT_FOUND, description="Exame não encontrado.")

    if role == "usuario":
        if exame.paciente_id != actor_id:
            abort(HTTPStatus.FORBIDDEN, description="Acesso negado a este exame.")
    else:
        verificar_autorizacao_ativa(
            exame.paciente_id,
            medico_id=actor_id,
            escopos_permitidos=("exames", "documentos", "completo"),
            acao_tentada="impressão de exame",
        )

    doc = exame.document
    ultimo_ocr = (
        max(doc.processamentos_ocr, key=lambda o: o.versao)
        if doc and doc.processamentos_ocr
        else None
    )

    pdf_bytes = gerar_pdf_exame_ocr(
        paciente=exame.paciente, exame=exame, documento=doc, ocr=ultimo_ocr
    )

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="clinico",
        entidade_nome="usuario",
        entidade_id=exame.paciente_id,
        acao="geração de PDF de exame",
        detalhes=f"{role.title()} #{actor_id} gerou PDF do exame #{exame.id}.",
    )
    db.session.commit()

    return _resposta_pdf(pdf_bytes, f"exame_{exame.id}.pdf")


def _gerar_resposta_ocr(ocr_id: int, actor_id: int, role: str):
    if role not in ("usuario", "medico"):
        abort(HTTPStatus.FORBIDDEN, description="Perfil sem permissão para imprimir OCR.")

    ocr = db.session.get(ProcessamentoOcr, ocr_id)
    if not ocr or not ocr.document:
        abort(HTTPStatus.NOT_FOUND, description="Processamento OCR não encontrado.")

    doc = ocr.document
    if not doc.user_id:
        abort(HTTPStatus.BAD_REQUEST, description="Documento OCR sem titular associado.")

    if role == "usuario":
        if doc.user_id != actor_id:
            abort(HTTPStatus.FORBIDDEN, description="Acesso negado a este OCR.")
    else:
        verificar_autorizacao_ativa(
            doc.user_id,
            medico_id=actor_id,
            escopos_permitidos=("exames", "documentos", "completo"),
            acao_tentada="impressão de resultado OCR",
        )

    exame = doc.exames[0] if doc.exames else None
    pdf_bytes = gerar_pdf_exame_ocr(
        paciente=doc.user, exame=exame, documento=doc, ocr=ocr
    )

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="clinico",
        entidade_nome="document",
        entidade_id=doc.id,
        acao="geração de PDF de OCR",
        detalhes=f"{role.title()} #{actor_id} gerou PDF do OCR #{ocr.id} (documento #{doc.id}).",
    )
    db.session.commit()

    return _resposta_pdf(pdf_bytes, f"ocr_{ocr.id}_doc_{doc.id}.pdf")


def _gerar_resposta_auditoria_rh(
    rh_id: int, categoria_param: str = "", limit: int = 100
):
    if categoria_param and categoria_param not in CATEGORIAS_AUDITORIA_RH:
        abort(
            HTTPStatus.FORBIDDEN,
            description="RH só pode imprimir eventos administrativos e de segurança (LGPD).",
        )

    operador = db.session.get(Rh, rh_id)
    categorias = (categoria_param,) if categoria_param else CATEGORIAS_AUDITORIA_RH
    limit_clamped = min(max(limit, 1), 500)

    eventos = (
        db.session.execute(
            sa.select(Historico)
            .where(Historico.categoria.in_(categorias))
            .order_by(Historico.data_hora.desc())
            .limit(limit_clamped)
        )
        .scalars()
        .all()
    )

    pdf_bytes = gerar_pdf_auditoria_rh(eventos=eventos, operador_rh=operador)

    adicionar_historico(
        user={"id": rh_id, "type": "rh"},
        categoria="administrativo",
        entidade_nome="historico",
        entidade_id=rh_id,
        acao="geração de PDF de auditoria RH",
        detalhes=f"Operador RH #{rh_id} gerou relatório PDF com {len(eventos)} evento(s).",
    )
    db.session.commit()

    return _resposta_pdf(pdf_bytes, "auditoria_rh.pdf")


@app.route("/receita/<int:receita_id>", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico", "farmacia")
def imprimir_receita(receita_id: int):
    return _gerar_resposta_receita(
        receita_id=receita_id,
        actor_id=int(get_jwt_identity()),
        role=get_jwt()["role"],
        salvar=_flag_salvar_query(),
    )


@app.route("/prontuario", methods=["GET"])
@jwt_required()
@require_roles("usuario")
def imprimir_meu_prontuario():
    user_id = int(get_jwt_identity())
    return _gerar_resposta_prontuario(
        paciente_id=user_id,
        actor_id=user_id,
        role="usuario",
        salvar=_flag_salvar_query(),
    )


@app.route("/prontuario/<int:paciente_id>", methods=["GET"])
@jwt_required()
@require_roles("medico")
def imprimir_prontuario_paciente(paciente_id: int):
    return _gerar_resposta_prontuario(
        paciente_id=paciente_id,
        actor_id=int(get_jwt_identity()),
        role="medico",
        salvar=_flag_salvar_query(),
    )


@app.route("/exame/<int:exame_id>", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico")
def imprimir_exame(exame_id: int):
    return _gerar_resposta_exame(
        exame_id=exame_id,
        actor_id=int(get_jwt_identity()),
        role=get_jwt()["role"],
    )


@app.route("/ocr/<int:ocr_id>", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico")
def imprimir_ocr(ocr_id: int):
    return _gerar_resposta_ocr(
        ocr_id=ocr_id,
        actor_id=int(get_jwt_identity()),
        role=get_jwt()["role"],
    )


@app.route("/auditoria-rh", methods=["GET"])
@jwt_required()
@require_roles("rh")
def imprimir_auditoria_rh():
    categoria = (request.args.get("categoria") or "").strip().lower()
    limit = request.args.get("limit", default=100, type=int)
    return _gerar_resposta_auditoria_rh(
        rh_id=int(get_jwt_identity()),
        categoria_param=categoria,
        limit=limit,
    )


@app.route("/gerar", methods=["POST"])
@jwt_required()
@require_roles("usuario", "medico", "farmacia", "rh")
def gerar_impressao_unificada():
    """Rota unificada de impressão PDF alinhada ao solicitarImpressao() do front-end."""
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    entidade = str(dados.get("entidade") or "").strip().lower()
    entidade_id = dados.get("entidade_id")
    salvar = bool(dados.get("salvar", False))
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    if entidade in ("laudo_inss", "inss"):
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Geração de laudo oficial do INSS não faz parte dos requisitos do sistema.",
        )

    if entidade == "receita":
        return _gerar_resposta_receita(
            parse_int_positivo(entidade_id, "entidade_id"),
            actor_id=actor_id,
            role=role,
            salvar=salvar,
        )

    if entidade in ("receita_itens", "receita_item"):
        item_id = parse_int_positivo(entidade_id, "entidade_id")
        item = db.session.get(ReceitaItens, item_id)
        if not item:
            abort(HTTPStatus.NOT_FOUND, description="Item de receita não encontrado.")
        return _gerar_resposta_receita(
            item.receita_id,
            actor_id=actor_id,
            role=role,
            salvar=salvar,
        )

    if entidade in ("prontuario", "ficha_medica"):
        target_paciente_id = (
            actor_id
            if role == "usuario"
            else parse_int_positivo(entidade_id, "entidade_id")
        )
        return _gerar_resposta_prontuario(
            paciente_id=target_paciente_id,
            actor_id=actor_id,
            role=role,
            salvar=salvar,
        )

    if entidade == "exame":
        return _gerar_resposta_exame(
            parse_int_positivo(entidade_id, "entidade_id"),
            actor_id=actor_id,
            role=role,
        )

    if entidade in ("processamentos_ocr", "processamento_ocr"):
        return _gerar_resposta_ocr(
            parse_int_positivo(entidade_id, "entidade_id"),
            actor_id=actor_id,
            role=role,
        )

    if entidade in ("documentos", "document"):
        if role not in ("usuario", "medico"):
            abort(
                HTTPStatus.FORBIDDEN,
                description="Perfil sem permissão para imprimir documento.",
            )
        doc_id = parse_int_positivo(entidade_id, "entidade_id")
        doc = db.session.get(Documents, doc_id)
        if not doc:
            abort(HTTPStatus.NOT_FOUND, description="Documento não encontrado.")
        if role == "usuario" and doc.user_id != actor_id:
            abort(HTTPStatus.FORBIDDEN, description="Acesso negado a este documento.")
        if role == "medico" and doc.user_id is not None:
            verificar_autorizacao_ativa(
                doc.user_id,
                medico_id=actor_id,
                escopos_permitidos=("documentos", "exames", "completo"),
                acao_tentada="impressão de documento",
            )
        conteudo = ler_arquivo_criptografado(doc.path_arquivo, doc.sha256)
        adicionar_historico(
            user={"id": actor_id, "type": role},
            categoria="clinico",
            entidade_nome="document",
            entidade_id=doc.id,
            acao="impressão de documento",
            detalhes=f"{role.title()} #{actor_id} solicitou impressão do documento #{doc.id}.",
        )
        db.session.commit()
        return send_file(
            io.BytesIO(conteudo),
            mimetype=doc.mime_type,
            as_attachment=True,
            download_name=doc.nome_arquivo,
        )

    if entidade == "relatorio_auditoria_rh":
        if role != "rh":
            abort(
                HTTPStatus.FORBIDDEN,
                description="Apenas o RH pode emitir o relatório de auditoria.",
            )
        return _gerar_resposta_auditoria_rh(
            rh_id=actor_id,
            categoria_param=str(dados.get("categoria") or "").strip().lower(),
            limit=parse_int_positivo(dados["limit"], "limit")
            if dados.get("limit") is not None
            else 100,
        )

    abort(
        HTTPStatus.BAD_REQUEST,
        description=(
            "Entidade de impressão inválida. Use: receita, receita_item, prontuario, "
            "exame, processamento_ocr, document ou relatorio_auditoria_rh."
        ),
    )
