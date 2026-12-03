from marshmallow import EXCLUDE, ValidationError, fields, pre_load, validate

from .. import ma
from ..models import DadosMedico, Emails, Historico, Medico, Rh, User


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

    class Meta:
        model = User
        ordered = True
        dump_only = ("id", "created", "atualizado")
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
            validate.Length(min=4, max=6),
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
            validate.Length(min=2, max=40),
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

    class Meta:
        model = Medico
        ordered = True
        dump_only = ("id", "created", "atualizado")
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

    class Meta:
        model = Rh
        ordered = True
        dump_only = ("id", "created", "atualizado")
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


class HistoricoSchema(ma.SQLAlchemyAutoSchema):
    author = fields.Method("get_author", dump_only=True)

    class Meta:
        model = Historico
        ordered = True
        load_instance = True
        include_fk = True
        dump_only = ("id", "data_hora")
        load_only = ("user_id", "medico_id", "rh_id")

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

        if user_info["type"] == "rh":
            dados["rh_id"] = user_info["id"]
        elif user_info["type"] == "medico":
            dados["medico_id"] = user_info["id"]
        elif user_info["type"] == "usuario":
            dados["user_id"] = user_info["id"]
        else:
            raise ValidationError("Tipo de autor inválido.")

        return dados

    def get_author(self, obj):
        if obj.rh:
            return {
                "id": obj.rh.id,
                "name": obj.rh.name,
                "type": obj.rh.type.tipo
            }
        if obj.medico:
            return {
                "id": obj.medico.id,
                "name": obj.medico.name,
                "type": obj.medico.type.tipo,
            }
        if obj.user:
            return {
                "id": obj.user.id,
                "name": obj.user.name,
                "type": obj.user.type.tipo,
            }
        return None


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
