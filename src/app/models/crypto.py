import base64
import hashlib
import hmac

import sqlalchemy as sa
from cryptography.fernet import Fernet
from flask import current_app


def _get_fernet() -> Fernet:
    raw_key = current_app.config.get("LGPD_ENCRYPTION_KEY")
    if not raw_key:
        raise RuntimeError(
            "LGPD_ENCRYPTION_KEY não configurada. Defina a chave antes de armazenar dados sensíveis."
        )

    key_bytes = raw_key.encode("utf-8") if isinstance(raw_key, str) else raw_key
    try:
        return Fernet(key_bytes)
    except (ValueError, TypeError):
        derived = base64.urlsafe_b64encode(hashlib.sha256(key_bytes).digest())
        return Fernet(derived)


def gerar_hash_sensivel(valor: str) -> str:
    """Gera HMAC-SHA256 determinístico para busca/unicidade de identificadores sensíveis (ex.: CNS)."""
    pepper = current_app.config.get("LGPD_HASH_PEPPER") or current_app.config.get(
        "LGPD_ENCRYPTION_KEY"
    )
    if not pepper:
        raise RuntimeError(
            "LGPD_HASH_PEPPER/LGPD_ENCRYPTION_KEY não configurada."
        )

    pepper_bytes = pepper.encode("utf-8") if isinstance(pepper, str) else pepper
    normalized = valor.strip().lower().encode("utf-8")
    return hmac.new(pepper_bytes, normalized, hashlib.sha256).hexdigest()


class EncryptedText(sa.TypeDecorator):
    """Tipo SQLAlchemy que criptografa dados sensíveis (LGPD) em repouso usando Fernet (AES + HMAC)."""

    impl = sa.Text
    cache_ok = True

    @property
    def python_type(self):
        return str

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        return _get_fernet().encrypt(str(value).encode("utf-8")).decode("utf-8")

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        return _get_fernet().decrypt(value.encode("utf-8")).decode("utf-8")
