from .. import ma
from ..models import User, Medico, DadosMedico, Rh, Emails, Historico
from marshmallow import fields, validate, pre_load

class EmailsSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = Emails
        ordered = True
        dump_only = ("id",)

    email_name = fields.Email(required=True, error_messages={
        "required": "Email obrigatorio.",
        "message": "Email passado no formato incorreto."
    })

class UserSchema(ma.SQLAlchemyAutoSchema):
    email = ma.Nested(EmailsSchema)
    class Meta:
        model = User
        ordered = True
        dump_only = ("id", "created", "atualizado")
        load_only = ("password",)
        load_instance = True   
        unknown = EXCLUDE    

    name = ma.auto_field(
        validate=[
            validate.Length(min=3),
            validate.Regexp(
                regex=r"^[a-zA-ZÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas."
            )
        ]
    )

    password = ma.auto_field(
        validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número."
            )
        ]
    )
class DadosMedicoSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = DadosMedico
        load_instance = True
        include_fk = True
        dump_only = ("id",)

    crm = ma.auto_field(
        validate=[
            validate.Length(max=6),
            validate.Regexp(
                regex=r"^[0-9]+$",
                error="Apenas é permitido números."
            )
        ]
    )

    uf_crm = ma.auto_field(
        validate=[
            validate.Length(max=2),
            validate.Regexp(
                regex=r"^[A-Z]+$",
                error="Apenas é permitido letras maiúsculas."
            )
        ]
    )

    especialidade = ma.auto_field(
        validate=[
            validate.Length(max=40),
            validate.Regexp(
                regex=r"^[A-Za-zÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas."
            )
        ]
    )    
class MedicoSchema(ma.SQLAlchemyAutoSchema):
    dados_medico = ma.Nested(DadosMedicoSchema)
    email = ma.Nested(EmailsSchema)
    class Meta:
        model = Medico
        ordered = True
        dump_only = ("id", "created", "atualizado")
        load_only = ("password",)
        load_instance = True
        unknown = EXCLUDE
        
    name = ma.auto_field(
        validate=[
            validate.Length(min=3),
            validate.Regexp(
                regex=r"^[a-zA-ZÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas."
            )
        ]
    )

    password = ma.auto_field(
        validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número."
            )
        ]
    )      

class RhSchema(ma.SQLAlchemyAutoSchema):
    email = ma.Nested(EmailsSchema)
    class Meta:
        model = Rh
        ordered = True
        dump_only = ("id", "created", "atualizado")
        load_only = ("password",)
        load_instance = True
        unknown = EXCLUDE

    name = ma.auto_field(
        validate=[
            validate.Length(min=3),
            validate.Regexp(
                regex=r"^[a-zA-ZÀ-ÿ\s]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas."
            )
        ]
    )

    password = ma.auto_field(
        validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número."
            )
        ]
    )        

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

        if not isinstance(user_info, dict) or "id" not in user_info or "type" not in user_info:
            raise ValueError("Dados não foram passados corretamente.")

        if user_info["type"] == "rh":
            dados["rh_id"] = user_info["id"]
        
        elif user_info["type"] == "medicos":
            dados["medico_id"] = user_info["id"]
        
        elif user_info["type"] == "usuarios":
            dados["user_id"] = user_info["id"] 

        else:
            raise ValueError("Dados não foram passados corretamente.")

        return dados

    def get_author(self, obj):
        
        if obj.rh:
            return {"id": obj.rh.id, "name": obj.rh.name, "type": obj.rh.type.tipo}

        elif obj.medico:
            return {"id": obj.medico.id, "name": obj.medico.name, "type": obj.medico.type.tipo}

        elif obj.user:
            return {"id": obj.user.id, "name": obj.user.name, "type": obj.user.type.tipo}

        else:
            None

class UpdateUserPasswordSchema(ma.Schema):
    class Meta:
        fields=("email", "codigo", "verification_token", "new_password")
        ordered = True
        load_instance = True

    email = fields.Email(required=True, error_messages={
        "required": "Email obrigatório",
        "message": "O email não foi passado ou não foi passado corretamente"
    })

    codigo = fields.Str(required=True, validate=validate.Length(equal=6))

    verification_token = fields.Str(required=True)

    new_password = fields.Str(validate=[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).*$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número."
            )
        ]
    ) 
    