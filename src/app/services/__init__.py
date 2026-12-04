from .bootstrap import (
    DEFAULT_DEV_RH_EMAIL,
    DEFAULT_DEV_RH_MATRICULA,
    DEFAULT_DEV_RH_NAME,
    DEFAULT_DEV_RH_PASSWORD,
    PERFIS_PADRAO,
    criar_ou_garantir_rh_padrao,
    garantir_perfis_padrao,
    inicializar_ambiente_desenvolvimento,
)
from .pdf_generator import (
    gerar_pdf_auditoria_rh,
    gerar_pdf_exame_ocr,
    gerar_pdf_prontuario,
    gerar_pdf_receita,
)
from .storage import (
    ler_arquivo_criptografado,
    salvar_arquivo_criptografado,
    salvar_bytes_criptografados,
)
from .utils import (
    adicionar_historico,
    gerar_hash_codigo,
    gerar_hash_sensivel,
    gerar_token_senha,
    parse_int_positivo,
    parse_iso_datetime_naive,
    require_roles,
    verificar_autorizacao_ativa,
)

__all__ = [
    "PERFIS_PADRAO",
    "DEFAULT_DEV_RH_NAME",
    "DEFAULT_DEV_RH_EMAIL",
    "DEFAULT_DEV_RH_PASSWORD",
    "DEFAULT_DEV_RH_MATRICULA",
    "garantir_perfis_padrao",
    "criar_ou_garantir_rh_padrao",
    "inicializar_ambiente_desenvolvimento",
    "parse_int_positivo",
    "parse_iso_datetime_naive",
    "require_roles",
    "adicionar_historico",
    "verificar_autorizacao_ativa",
    "gerar_token_senha",
    "gerar_hash_codigo",
    "gerar_hash_sensivel",
    "salvar_arquivo_criptografado",
    "salvar_bytes_criptografados",
    "ler_arquivo_criptografado",
    "gerar_pdf_receita",
    "gerar_pdf_prontuario",
    "gerar_pdf_exame_ocr",
    "gerar_pdf_auditoria_rh",
]
