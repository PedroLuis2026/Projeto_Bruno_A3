import datetime
import io
from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, request, send_file
from flask_jwt_extended import get_jwt, get_jwt_identity, jwt_required

from ..models import (
    Documents,
    Exame,
    PacienteDiagnostico,
    ProcessamentoOcr,
    User,
    db,
)
from ..services import (
    adicionar_historico,
    ler_arquivo_criptografado,
    parse_int_positivo,
    require_roles,
    salvar_arquivo_criptografado,
    verificar_autorizacao_ativa,
)
from ..views import DocumentsSchema, ExameSchema, ProcessamentoOcrSchema

app = Blueprint("documentos", __name__, url_prefix="/documentos")

TIPOS_DOCUMENTO_VALIDOS = ("exame", "atestado", "receita", "comprovante", "outro")


def _parse_data_flexivel(valor: str) -> datetime.datetime:
    texto = valor.strip()
    for fmt in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return datetime.datetime.strptime(texto, fmt)
        except ValueError:
            continue
    try:
        return datetime.datetime.fromisoformat(texto)
    except ValueError:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Data inválida. Use DD/MM/AAAA ou YYYY-MM-DD.",
        )


def _verificar_acesso_documento(
    doc: Documents,
    actor_id: int,
    role: str,
    escopos_medico: tuple[str, ...],
    acao_tentada: str,
) -> None:
    if role == "usuario":
        if doc.user_id != actor_id:
            abort(HTTPStatus.FORBIDDEN, description="Acesso negado a este documento.")
    elif role == "medico":
        if doc.user_id is None:
            if doc.medico_id != actor_id:
                abort(HTTPStatus.FORBIDDEN, description="Acesso negado a este documento.")
        else:
            verificar_autorizacao_ativa(
                doc.user_id,
                medico_id=actor_id,
                escopos_permitidos=escopos_medico,
                acao_tentada=acao_tentada,
            )


@app.route("/upload", methods=["POST"])
@jwt_required()
@require_roles("usuario", "medico")
def upload_documento():
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    file_storage = request.files.get("file")
    tipo_documento = (request.form.get("tipo_documento") or "outro").strip().lower()
    if tipo_documento not in TIPOS_DOCUMENTO_VALIDOS:
        abort(
            HTTPStatus.BAD_REQUEST,
            description=f"tipo_documento inválido. Use: {', '.join(TIPOS_DOCUMENTO_VALIDOS)}.",
        )

    if role == "usuario":
        paciente_id = actor_id
        medico_id = None
    else:
        paciente_id = parse_int_positivo(
            request.form.get("paciente_id"), "paciente_id"
        )
        paciente = db.session.get(User, paciente_id)
        if not paciente or paciente.desativado_em is not None:
            abort(HTTPStatus.NOT_FOUND, description="Paciente não encontrado.")
        verificar_autorizacao_ativa(
            paciente_id,
            medico_id=actor_id,
            escopos_permitidos=("documentos", "exames", "completo"),
            acao_tentada="upload de documento",
        )
        medico_id = actor_id

    diag_raw = request.form.get("diagnostico_id")
    diagnostico_id = (
        parse_int_positivo(diag_raw, "diagnostico_id")
        if diag_raw is not None and str(diag_raw).strip() != ""
        else None
    )
    if diagnostico_id is not None:
        diag = db.session.get(PacienteDiagnostico, diagnostico_id)
        if not diag or diag.paciente_id != paciente_id:
            abort(
                HTTPStatus.BAD_REQUEST,
                description="Diagnóstico informado não pertence ao paciente.",
            )

    data_emissao_raw = request.form.get("data_emissao")
    data_emissao = _parse_data_flexivel(data_emissao_raw) if data_emissao_raw else None

    prefix = "exames" if tipo_documento == "exame" else "documentos"
    meta_arquivo = salvar_arquivo_criptografado(file_storage, prefix=prefix)

    doc = Documents(
        user_id=paciente_id,
        medico_id=medico_id,
        diagnostico_id=diagnostico_id,
        tipo_documento=tipo_documento,
        data_emissao=data_emissao,
        status="ativo",
        **meta_arquivo,
    )
    db.session.add(doc)
    db.session.flush()

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="clinico",
        entidade_nome="document",
        entidade_id=doc.id,
        acao="upload de documento",
        detalhes=f"Documento #{doc.id} ({tipo_documento}) armazenado com criptografia.",
    )
    db.session.commit()

    return {
        "message": "Documento enviado com sucesso.",
        "documento": DocumentsSchema().dump(doc),
    }, HTTPStatus.CREATED


@app.route("", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico")
def listar_documentos():
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]
    tipo_filtro = (request.args.get("tipo_documento") or "").strip().lower()

    if role == "usuario":
        paciente_id = actor_id
    else:
        paciente_id = request.args.get("paciente_id", type=int)
        if not paciente_id:
            abort(
                HTTPStatus.BAD_REQUEST,
                description="Informe paciente_id para consultar documentos.",
            )
        verificar_autorizacao_ativa(
            paciente_id,
            medico_id=actor_id,
            escopos_permitidos=("documentos", "completo"),
            acao_tentada="listagem de documentos",
        )

    stmt = (
        sa.select(Documents)
        .where(Documents.user_id == paciente_id)
        .order_by(Documents.data_envio.desc())
    )
    if tipo_filtro:
        stmt = stmt.where(Documents.tipo_documento == tipo_filtro)

    docs = db.session.execute(stmt).scalars().all()
    return {"documentos": DocumentsSchema(many=True).dump(docs)}, HTTPStatus.OK


@app.route("/<int:doc_id>/download", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico")
def baixar_documento(doc_id: int):
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    doc = db.session.get(Documents, doc_id)
    if not doc:
        abort(HTTPStatus.NOT_FOUND, description="Documento não encontrado.")

    _verificar_acesso_documento(
        doc,
        actor_id,
        role,
        escopos_medico=("documentos", "exames", "completo"),
        acao_tentada="download de documento",
    )

    conteudo = ler_arquivo_criptografado(doc.path_arquivo, doc.sha256)

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="clinico",
        entidade_nome="document",
        entidade_id=doc.id,
        acao="download de documento",
        detalhes=f"{role.title()} #{actor_id} baixou documento #{doc.id}.",
    )
    db.session.commit()

    return send_file(
        io.BytesIO(conteudo),
        mimetype=doc.mime_type,
        as_attachment=True,
        download_name=doc.nome_arquivo,
    )


@app.route("/exames", methods=["POST"])
@jwt_required()
@require_roles("usuario", "medico")
def criar_exame():
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    is_multipart = request.content_type and "multipart/form-data" in request.content_type
    if is_multipart:
        titulo = (request.form.get("titulo") or "").strip()
        data_raw = (request.form.get("data_realizacao") or "").strip()
        paciente_id_raw = request.form.get("paciente_id")
        doc_id_param = request.form.get("document_id")
        file_storage = request.files.get("file")
    else:
        dados = request.get_json(silent=True)
        if not isinstance(dados, dict):
            abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")
        titulo = str(dados.get("titulo") or "").strip()
        data_raw = str(dados.get("data_realizacao") or "").strip()
        paciente_id_raw = dados.get("paciente_id")
        doc_id_param = dados.get("document_id")
        file_storage = None

    if len(titulo) < 3:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Título do exame obrigatório (mínimo 3 caracteres).",
        )
    if not data_raw:
        abort(HTTPStatus.BAD_REQUEST, description="data_realizacao é obrigatória.")
    data_realizacao = _parse_data_flexivel(data_raw)

    if role == "usuario":
        paciente_id = actor_id
        medico_id = None
    else:
        paciente_id = parse_int_positivo(paciente_id_raw, "paciente_id")
        paciente = db.session.get(User, paciente_id)
        if not paciente or paciente.desativado_em is not None:
            abort(HTTPStatus.NOT_FOUND, description="Paciente não encontrado.")
        verificar_autorizacao_ativa(
            paciente_id,
            medico_id=actor_id,
            escopos_permitidos=("exames", "completo"),
            acao_tentada="cadastro de exame",
        )
        medico_id = actor_id

    doc = None
    if file_storage and file_storage.filename:
        meta_arquivo = salvar_arquivo_criptografado(file_storage, prefix="exames")
        doc = Documents(
            user_id=paciente_id,
            medico_id=medico_id,
            tipo_documento="exame",
            data_emissao=data_realizacao,
            status="ativo",
            **meta_arquivo,
        )
        db.session.add(doc)
        db.session.flush()
    elif doc_id_param is not None and str(doc_id_param).strip() != "":
        doc = db.session.get(Documents, parse_int_positivo(doc_id_param, "document_id"))
        if not doc or doc.user_id != paciente_id:
            abort(
                HTTPStatus.BAD_REQUEST,
                description="Documento informado não pertence ao paciente.",
            )

    exame = Exame(
        paciente_id=paciente_id,
        document_id=doc.id if doc else None,
        titulo=titulo,
        data_realizacao=data_realizacao,
        status="guardado",
    )
    db.session.add(exame)
    db.session.flush()

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="clinico",
        entidade_nome="usuario",
        entidade_id=paciente_id,
        acao="cadastro de exame",
        detalhes=f"Exame #{exame.id} registrado para o paciente #{paciente_id}.",
    )
    db.session.commit()

    return {
        "message": "Exame registrado com sucesso.",
        "exame": ExameSchema().dump(exame),
        "documento": DocumentsSchema().dump(doc) if doc else None,
    }, HTTPStatus.CREATED


@app.route("/exames", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico")
def listar_exames():
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    if role == "usuario":
        paciente_id = actor_id
    else:
        paciente_id = request.args.get("paciente_id", type=int)
        if not paciente_id:
            abort(
                HTTPStatus.BAD_REQUEST,
                description="Informe paciente_id para consultar exames.",
            )
        verificar_autorizacao_ativa(
            paciente_id,
            medico_id=actor_id,
            escopos_permitidos=("exames", "completo"),
            acao_tentada="listagem de exames",
        )

    exames = (
        db.session.execute(
            sa.select(Exame)
            .where(Exame.paciente_id == paciente_id)
            .order_by(Exame.data_realizacao.desc())
        )
        .scalars()
        .all()
    )

    payload = []
    for ex in exames:
        item = ExameSchema().dump(ex)
        item["documento"] = DocumentsSchema().dump(ex.document) if ex.document else None
        if ex.document and ex.document.processamentos_ocr:
            ultimo_ocr = max(ex.document.processamentos_ocr, key=lambda o: o.versao)
            item["ultimo_ocr"] = {
                "id": ultimo_ocr.id,
                "versao": ultimo_ocr.versao,
                "motor_ocr": ultimo_ocr.motor_ocr,
                "status": ultimo_ocr.status,
                "confianca": ultimo_ocr.confianca,
                "processado_em": (
                    ultimo_ocr.processado_em.isoformat()
                    if ultimo_ocr.processado_em
                    else None
                ),
            }
        else:
            item["ultimo_ocr"] = None
        payload.append(item)

    return {"exames": payload}, HTTPStatus.OK


@app.route("/<int:doc_id>/ocr", methods=["POST"])
@jwt_required()
@require_roles("usuario", "medico")
def processar_ocr(doc_id: int):
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    doc = db.session.get(Documents, doc_id)
    if not doc:
        abort(HTTPStatus.NOT_FOUND, description="Documento não encontrado.")

    _verificar_acesso_documento(
        doc,
        actor_id,
        role,
        escopos_medico=("exames", "documentos", "completo"),
        acao_tentada="processamento OCR",
    )

    dados = request.get_json(silent=True) or {}
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    motor_ocr = str(dados.get("motor_ocr") or "Tesseract-OCR v5").strip()
    texto_extraido = dados.get("texto_extraido")
    confianca = dados.get("confianca")

    proxima_versao = (
        db.session.execute(
            sa.select(sa.func.coalesce(sa.func.max(ProcessamentoOcr.versao), 0)).where(
                ProcessamentoOcr.document_id == doc.id
            )
        ).scalar_one()
        + 1
    )

    status_ocr = "concluido" if texto_extraido is not None else "pendente"
    if confianca is not None:
        try:
            confianca = float(confianca)
        except (TypeError, ValueError):
            abort(HTTPStatus.BAD_REQUEST, description="confianca deve ser numérica.")
        if confianca < 0 or confianca > 100:
            abort(
                HTTPStatus.BAD_REQUEST,
                description="confianca deve estar entre 0 e 100.",
            )

    ocr = ProcessamentoOcr(
        document_id=doc.id,
        versao=proxima_versao,
        motor_ocr=motor_ocr,
        status=status_ocr,
        confianca=confianca,
        texto_extraido=str(texto_extraido) if texto_extraido is not None else None,
        processado_em=datetime.datetime.now(),
    )
    db.session.add(ocr)

    if status_ocr == "concluido":
        doc.status = "processado"
        for ex in doc.exames:
            ex.status = "processado"
    else:
        for ex in doc.exames:
            ex.status = "ocr_pendente"

    db.session.flush()

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="clinico",
        entidade_nome="document",
        entidade_id=doc.id,
        acao="processamento OCR registrado",
        detalhes=f"OCR v{ocr.versao} ({status_ocr}) registrado para documento #{doc.id}.",
    )
    db.session.commit()

    return {
        "message": "Processamento OCR registrado com sucesso.",
        "ocr": ProcessamentoOcrSchema().dump(ocr),
    }, HTTPStatus.CREATED


@app.route("/<int:doc_id>/ocr", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico")
def listar_ocr_documento(doc_id: int):
    actor_id = int(get_jwt_identity())
    role = get_jwt()["role"]

    doc = db.session.get(Documents, doc_id)
    if not doc:
        abort(HTTPStatus.NOT_FOUND, description="Documento não encontrado.")

    _verificar_acesso_documento(
        doc,
        actor_id,
        role,
        escopos_medico=("exames", "documentos", "completo"),
        acao_tentada="leitura de resultado OCR",
    )

    ocrs = (
        db.session.execute(
            sa.select(ProcessamentoOcr)
            .where(ProcessamentoOcr.document_id == doc.id)
            .order_by(ProcessamentoOcr.versao.desc())
        )
        .scalars()
        .all()
    )

    adicionar_historico(
        user={"id": actor_id, "type": role},
        categoria="clinico",
        entidade_nome="document",
        entidade_id=doc.id,
        acao="leitura de processamento OCR",
        detalhes=f"{role.title()} #{actor_id} consultou OCR do documento #{doc.id}.",
    )
    db.session.commit()

    return {"processamentos_ocr": ProcessamentoOcrSchema(many=True).dump(ocrs)}, HTTPStatus.OK
