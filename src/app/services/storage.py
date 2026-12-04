import hashlib
import os
import uuid
from http import HTTPStatus

from cryptography.fernet import InvalidToken
from flask import abort, current_app
from werkzeug.utils import secure_filename

from ..models.crypto import _get_fernet

ALLOWED_SIGNATURES = {
    "application/pdf": (b"%PDF-",),
    "image/png": (b"\x89PNG\r\n\x1a\n",),
    "image/jpeg": (b"\xff\xd8\xff",),
}

EXTENSION_TO_MIME = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}

ALLOWED_PREFIXES = ("privado", "exames", "documentos", "receitas")


def _get_upload_root() -> str:
    root = current_app.config.get("UPLOAD_FOLDER") or os.path.join(
        current_app.instance_path, "uploads"
    )
    os.makedirs(root, exist_ok=True)
    return os.path.abspath(root)


def salvar_arquivo_criptografado(file_storage, prefix: str = "privado") -> dict:
    """Valida tipo real do arquivo (magic bytes), calcula SHA-256 e salva criptografado em disco."""
    if not file_storage or not file_storage.filename:
        abort(HTTPStatus.BAD_REQUEST, description="Arquivo obrigatório.")

    safe_prefix = prefix.strip().lower()
    if safe_prefix not in ALLOWED_PREFIXES:
        abort(HTTPStatus.BAD_REQUEST, description="Prefixo de armazenamento inválido.")

    raw_filename = os.path.basename(file_storage.filename.strip())
    _, ext = os.path.splitext(raw_filename.lower())
    expected_mime = EXTENSION_TO_MIME.get(ext)
    if not expected_mime:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Formato de arquivo não permitido. Use PDF, PNG ou JPG.",
        )

    original_name = secure_filename(raw_filename)
    if not original_name or not original_name.lower().endswith(ext):
        original_name = f"documento{ext}"

    raw_bytes = file_storage.read()
    if not raw_bytes:
        abort(HTTPStatus.BAD_REQUEST, description="Arquivo enviado está vazio.")

    max_size = current_app.config.get("MAX_CONTENT_LENGTH", 10 * 1024 * 1024)
    if len(raw_bytes) > max_size:
        abort(
            HTTPStatus.REQUEST_ENTITY_TOO_LARGE,
            description="Arquivo excede o tamanho máximo permitido.",
        )

    valid_sigs = ALLOWED_SIGNATURES[expected_mime]
    if not any(raw_bytes.startswith(sig) for sig in valid_sigs):
        abort(
            HTTPStatus.BAD_REQUEST,
            description="O conteúdo do arquivo não corresponde ao formato informado.",
        )

    sha256_hash = hashlib.sha256(raw_bytes).hexdigest()
    encrypted_bytes = _get_fernet().encrypt(raw_bytes)

    upload_root = _get_upload_root()
    target_dir = os.path.join(upload_root, safe_prefix)
    os.makedirs(target_dir, exist_ok=True)

    storage_name = f"{uuid.uuid4().hex}.enc"
    rel_path = os.path.join(safe_prefix, storage_name).replace("\\", "/")
    full_path = os.path.abspath(os.path.join(upload_root, safe_prefix, storage_name))

    if os.path.commonpath([upload_root, full_path]) != upload_root:
        abort(HTTPStatus.INTERNAL_SERVER_ERROR, description="Caminho de arquivo inválido.")

    with open(full_path, "wb") as fp:
        fp.write(encrypted_bytes)

    return {
        "nome_arquivo": original_name,
        "path_arquivo": rel_path,
        "prefix": safe_prefix,
        "mime_type": expected_mime,
        "tamanho": float(len(raw_bytes)),
        "sha256": sha256_hash,
    }


def salvar_bytes_criptografados(
    raw_bytes: bytes,
    nome_arquivo: str,
    prefix: str = "documentos",
    mime_type: str = "application/pdf",
) -> dict:
    """Salva bytes gerados pelo servidor (ex.: PDF de receita/prontuário) criptografados em disco."""
    safe_prefix = prefix.strip().lower()
    if safe_prefix not in ALLOWED_PREFIXES:
        abort(HTTPStatus.BAD_REQUEST, description="Prefixo de armazenamento inválido.")

    safe_name = secure_filename(nome_arquivo) or "documento.pdf"
    sha256_hash = hashlib.sha256(raw_bytes).hexdigest()
    encrypted_bytes = _get_fernet().encrypt(raw_bytes)

    upload_root = _get_upload_root()
    target_dir = os.path.join(upload_root, safe_prefix)
    os.makedirs(target_dir, exist_ok=True)

    storage_name = f"{uuid.uuid4().hex}.enc"
    rel_path = os.path.join(safe_prefix, storage_name).replace("\\", "/")
    full_path = os.path.abspath(os.path.join(upload_root, safe_prefix, storage_name))

    if os.path.commonpath([upload_root, full_path]) != upload_root:
        abort(HTTPStatus.INTERNAL_SERVER_ERROR, description="Caminho de arquivo inválido.")

    with open(full_path, "wb") as fp:
        fp.write(encrypted_bytes)

    return {
        "nome_arquivo": safe_name,
        "path_arquivo": rel_path,
        "prefix": safe_prefix,
        "mime_type": mime_type,
        "tamanho": float(len(raw_bytes)),
        "sha256": sha256_hash,
    }


def ler_arquivo_criptografado(path_arquivo: str, expected_sha256: str) -> bytes:
    """Lê arquivo criptografado do storage privado, descriptografa e valida integridade SHA-256."""
    upload_root = _get_upload_root()
    full_path = os.path.abspath(os.path.join(upload_root, path_arquivo))

    if os.path.commonpath([upload_root, full_path]) != upload_root:
        abort(HTTPStatus.FORBIDDEN, description="Acesso ao arquivo negado.")

    if not os.path.isfile(full_path):
        abort(HTTPStatus.NOT_FOUND, description="Arquivo físico não encontrado.")

    with open(full_path, "rb") as fp:
        encrypted_bytes = fp.read()

    try:
        plain_bytes = _get_fernet().decrypt(encrypted_bytes)
    except InvalidToken:
        abort(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            description="Falha ao descriptografar o documento (arquivo corrompido ou chave divergente).",
        )

    actual_sha256 = hashlib.sha256(plain_bytes).hexdigest()
    if actual_sha256 != expected_sha256:
        abort(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            description="Falha na verificação de integridade do documento.",
        )

    return plain_bytes
