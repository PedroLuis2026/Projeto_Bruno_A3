from marshmallow import EXCLUDE, ValidationError, fields, pre_load, validate

from .. import ma
from ..models import (
    AceiteTermo,
    AutorizacaoAcesso,
    ChamadoSuporte,
    DadosFarmacia,
    DadosMedico,
    Documents,
    Emails,
    Exame,
    Farmacia,
    FichaMedica,
    Historico,
    Medicamentos,
    Medico,
    PacienteAlergia,
    PacienteDiagnostico,
    ProcessamentoOcr,
    Receita,
    ReceitaItens,
    Rh,
    User,
)

STATUS_FARMACIA_VALIDOS = (
    "Aguardando separação",
    "Em separação na farmácia",
    "Disponível para retirada",
    "Entregue ao paciente",
)


def _normalize_user_payload(data):
    if not isinstance(data, dict):
        return data

    dados = dict(data)
    if isinstance(dados.get("name"), str):
        dados["name"] = dados["name"].strip()

    email_val = dados.get("email")
    if isinstance(email_val, str):
        dados["email"] = {"email_name": email_val.strip().lower()}
    elif isinstance(email_val, dict) and isinstance(email_val.get("email_name"), str):
        dados["email"] = {
            **email_val,
            "email_name": email_val["email_name"].strip().lower(),
        }

    return dados


def _get_user_type(obj):
    return obj.type.tipo if getattr(obj, "type", None) else None


class EmailsSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = Emails
        ordered = True
        load_instance = True
        dump_only = ("id",)

    email_name = fields.Email(
        required=True,
        error_messages={
            "required": "Email obrigatório.",
            "invalid": "Email passado no formato incorreto.",
        },
    )

    @pre_load
    def normalize_email(self, data, **kwargs):
        if isinstance(data, dict) and isinstance(data.get("email_name"), str):
            data = dict(data)
            data["email_name"] = data["email_name"].strip().lower()
        return data


class UserSchema(ma.SQLAlchemyAutoSchema):
    email = ma.Nested(EmailsSchema, required=True)
    type = fields.Function(_get_user_type, dump_only=True)

    class Meta:
        model = User
        ordered = True
        dump_only = (
            "id",
            "created",
            "atualizado",
            "desativado_em",
            "anonimizado_em",
        )
        load_only = ("password",)
        load_instance = True
        unknown = EXCLUDE

    name = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=6),
            validate.Regexp(
                regex=r"^[a-zA-ZÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas.",
            ),
        ],
    )

    password = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número.",
            ),
        ],
    )

    status = ma.auto_field(load_default="ativo")

    @pre_load
    def normalize_payload(self, data, **kwargs):
        return _normalize_user_payload(data)


class DadosMedicoSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = DadosMedico
        load_instance = True
        dump_only = ("id",)
        unknown = EXCLUDE

    crm = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=4, max=10),
            validate.Regexp(
                regex=r"^[0-9]+$",
                error="Apenas é permitido números.",
            ),
        ],
    )

    uf_crm = ma.auto_field(
        required=True,
        validate=[
            validate.Length(equal=2),
            validate.Regexp(
                regex=r"^[A-Z]{2}$",
                error="Informe uma UF válida com 2 letras maiúsculas.",
            ),
        ],
    )

    especialidade = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=2, max=60),
            validate.Regexp(
                regex=r"^[A-Za-zÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas.",
            ),
        ],
    )

    @pre_load
    def normalize_dados_medico(self, data, **kwargs):
        if not isinstance(data, dict):
            return data
        dados = dict(data)
        if isinstance(dados.get("crm"), str):
            dados["crm"] = dados["crm"].strip()
        if isinstance(dados.get("uf_crm"), str):
            dados["uf_crm"] = dados["uf_crm"].strip().upper()
        if isinstance(dados.get("especialidade"), str):
            dados["especialidade"] = dados["especialidade"].strip()
        return dados


class MedicoSchema(ma.SQLAlchemyAutoSchema):
    dados_medico = ma.Nested(DadosMedicoSchema, required=True)
    email = ma.Nested(EmailsSchema, required=True)
    type = fields.Function(_get_user_type, dump_only=True)

    class Meta:
        model = Medico
        ordered = True
        dump_only = (
            "id",
            "created",
            "atualizado",
            "desativado_em",
            "anonimizado_em",
        )
        load_only = ("password",)
        load_instance = True
        unknown = EXCLUDE

    name = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=6),
            validate.Regexp(
                regex=r"^[a-zA-ZÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas.",
            ),
        ],
    )

    password = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número.",
            ),
        ],
    )

    status = ma.auto_field(load_default="ativo")

    @pre_load
    def normalize_payload(self, data, **kwargs):
        return _normalize_user_payload(data)


class DadosFarmaciaSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = DadosFarmacia
        load_instance = True
        dump_only = ("id",)
        unknown = EXCLUDE

    crf = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=4, max=10),
            validate.Regexp(
                regex=r"^[0-9]+$",
                error="Apenas é permitido números no CRF.",
            ),
        ],
    )

    uf_crf = ma.auto_field(
        required=True,
        validate=[
            validate.Length(equal=2),
            validate.Regexp(
                regex=r"^[A-Z]{2}$",
                error="Informe uma UF válida com 2 letras maiúsculas.",
            ),
        ],
    )

    cnpj = ma.auto_field(
        required=False,
        allow_none=True,
        validate=[
            validate.Length(equal=14),
            validate.Regexp(
                regex=r"^[0-9]{14}$",
                error="O CNPJ deve conter exatamente 14 dígitos numéricos.",
            ),
        ],
    )

    nome_estabelecimento = ma.auto_field(
        required=True,
        validate=[validate.Length(min=3, max=120)],
    )

    @pre_load
    def normalize_dados_farmacia(self, data, **kwargs):
        if not isinstance(data, dict):
            return data
        dados = dict(data)
        if isinstance(dados.get("crf"), str):
            dados["crf"] = dados["crf"].strip()
        if isinstance(dados.get("uf_crf"), str):
            dados["uf_crf"] = dados["uf_crf"].strip().upper()
        if isinstance(dados.get("cnpj"), str):
            digits = "".join(ch for ch in dados["cnpj"] if ch.isdigit())
            dados["cnpj"] = digits or None
        if isinstance(dados.get("nome_estabelecimento"), str):
            dados["nome_estabelecimento"] = dados["nome_estabelecimento"].strip()
        return dados


class FarmaciaSchema(ma.SQLAlchemyAutoSchema):
    dados_farmacia = ma.Nested(DadosFarmaciaSchema, required=True)
    email = ma.Nested(EmailsSchema, required=True)
    type = fields.Function(_get_user_type, dump_only=True)

    class Meta:
        model = Farmacia
        ordered = True
        dump_only = (
            "id",
            "created",
            "atualizado",
            "desativado_em",
            "anonimizado_em",
        )
        load_only = ("password",)
        load_instance = True
        unknown = EXCLUDE

    name = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=6),
            validate.Regexp(
                regex=r"^[a-zA-ZÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas.",
            ),
        ],
    )

    password = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número.",
            ),
        ],
    )

    status = ma.auto_field(load_default="ativo")

    @pre_load
    def normalize_payload(self, data, **kwargs):
        return _normalize_user_payload(data)


class RhSchema(ma.SQLAlchemyAutoSchema):
    email = ma.Nested(EmailsSchema, required=True)
    type = fields.Function(_get_user_type, dump_only=True)

    class Meta:
        model = Rh
        ordered = True
        dump_only = (
            "id",
            "created",
            "atualizado",
            "desativado_em",
            "anonimizado_em",
        )
        load_only = ("password",)
        load_instance = True
        unknown = EXCLUDE

    name = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=6),
            validate.Regexp(
                regex=r"^[a-zA-ZÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas.",
            ),
        ],
    )

    password = ma.auto_field(
        required=True,
        validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número.",
            ),
        ],
    )

    matricula = ma.auto_field(required=False, allow_none=True)
    status = ma.auto_field(load_default="ativo")

    @pre_load
    def normalize_payload(self, data, **kwargs):
        dados = _normalize_user_payload(data)
        if isinstance(dados, dict) and isinstance(dados.get("matricula"), str):
            dados["matricula"] = dados["matricula"].strip().upper() or None
        return dados


class HistoricoSchema(ma.SQLAlchemyAutoSchema):
    author = fields.Method("get_author", dump_only=True)

    class Meta:
        model = Historico
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "data_hora")
        load_only = ("user_id", "medico_id", "rh_id", "farmacia_id")

    @pre_load
    def author_map(self, data, **kwargs):
        dados = dict(data)
        user_info = dados.pop("user", None)

        if user_info is None:
            return dados

        if (
            not isinstance(user_info, dict)
            or "id" not in user_info
            or "type" not in user_info
        ):
            raise ValidationError("Dados do autor não foram passados corretamente.")

        role_fk_map = {
            "rh": "rh_id",
            "medico": "medico_id",
            "usuario": "user_id",
            "farmacia": "farmacia_id",
        }
        fk_field = role_fk_map.get(user_info["type"])
        if not fk_field:
            raise ValidationError("Tipo de autor inválido.")

        dados[fk_field] = user_info["id"]
        return dados

    def get_author(self, obj):
        for actor in (obj.rh, obj.medico, obj.farmacia, obj.user):
            if actor:
                return {
                    "id": actor.id,
                    "name": actor.name,
                    "type": actor.type.tipo,
                }
        return None


class FichaMedicaSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = FichaMedica
        ordered = True
        load_instance = True
        include_fk = True
        exclude = ("cns_hash",)
        dump_only = ("id", "criado_em", "atualizado_em", "retencao_ate")
        unknown = EXCLUDE


class PacienteDiagnosticoSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = PacienteDiagnostico
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "registrado_em", "atualizado_em")
        unknown = EXCLUDE


class PacienteAlergiaSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = PacienteAlergia
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "registrado_em", "atualizado_em")
        unknown = EXCLUDE


class AutorizacaoAcessoSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = AutorizacaoAcesso
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "concedida_em", "revogada_em")
        unknown = EXCLUDE

    status = ma.auto_field(
        load_default="ativa",
        validate=validate.OneOf(["ativa", "revogada", "expirada"]),
    )


class DocumentsSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = Documents
        ordered = True
        load_instance = True
        include_fk = True
        exclude = ("path_arquivo", "prefix")
        dump_only = ("id", "data_envio", "retencao_ate")
        unknown = EXCLUDE


class ExameSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = Exame
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "enviado_em")
        unknown = EXCLUDE


class ProcessamentoOcrSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = ProcessamentoOcr
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "processado_em")
        unknown = EXCLUDE


class MedicamentosSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = Medicamentos
        ordered = True
        load_instance = True
        dump_only = ("id",)
        unknown = EXCLUDE


class ReceitaItensSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = ReceitaItens
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "status_atualizado_em")
        unknown = EXCLUDE

    status_farmacia = ma.auto_field(
        load_default="Aguardando separação",
        validate=validate.OneOf(STATUS_FARMACIA_VALIDOS),
    )


class ReceitaSchema(ma.SQLAlchemyAutoSchema):
    receita_itens = ma.Nested(ReceitaItensSchema, many=True, dump_only=True)

    class Meta:
        model = Receita
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "data_emissao", "data_validade")
        unknown = EXCLUDE


class AceiteTermoSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = AceiteTermo
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "aceito_em")
        unknown = EXCLUDE


class ChamadoSuporteSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = ChamadoSuporte
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "criado_em", "encerrado_em", "anonimizado_em")
        unknown = EXCLUDE

    email_contato = fields.Email(required=True)
    assunto = ma.auto_field(required=True, validate=validate.Length(min=3, max=150))
    mensagem = ma.auto_field(required=True, validate=validate.Length(min=5, max=2000))

    @pre_load
    def normalize_chamado(self, data, **kwargs):
        if not isinstance(data, dict):
            return data
        dados = dict(data)
        for campo in ("email_contato", "assunto", "mensagem"):
            if isinstance(dados.get(campo), str):
                dados[campo] = dados[campo].strip()
        if isinstance(dados.get("email_contato"), str):
            dados["email_contato"] = dados["email_contato"].lower()
        return dados


class LoginSchema(ma.Schema):
    class Meta:
        ordered = True
        unknown = EXCLUDE

    email = fields.Email(
        required=True,
        error_messages={
            "required": "Email obrigatório.",
            "invalid": "Email passado no formato incorreto.",
        },
    )

    password = fields.Str(
        required=True,
        error_messages={"required": "Senha obrigatória."},
    )

    manter_conectado = fields.Bool(load_default=False)

    @pre_load
    def normalize_login(self, data, **kwargs):
        if not isinstance(data, dict):
            return data
        dados = dict(data)
        if "password" not in dados and "senha" in dados:
            dados["password"] = dados.pop("senha")
        if isinstance(dados.get("email"), str):
            dados["email"] = dados["email"].strip().lower()
        return dados


class UpdateUserPasswordSchema(ma.Schema):
    class Meta:
        fields = ("email", "codigo", "verification_token", "new_password")
        ordered = True
        unknown = EXCLUDE

    email = fields.Email(
        required=True,
        error_messages={
            "required": "Email obrigatório.",
            "invalid": "O email não foi passado ou não foi passado corretamente.",
        },
    )

    codigo = fields.Str(
        required=True,
        validate=[
            validate.Length(equal=6),
            validate.Regexp(
                regex=r"^\d{6}$",
                error="O código deve conter exatamente 6 dígitos numéricos.",
            ),
        ],
    )

    verification_token = fields.Str(required=True)

    new_password = fields.Str(
        required=True,
        validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número.",
            ),
        ],
    )

    @pre_load
    def normalize_update(self, data, **kwargs):
        if not isinstance(data, dict):
            return data
        dados = dict(data)
        if isinstance(dados.get("email"), str):
            dados["email"] = dados["email"].strip().lower()
        if isinstance(dados.get("codigo"), str):
            dados["codigo"] = dados["codigo"].strip()
        return dados
