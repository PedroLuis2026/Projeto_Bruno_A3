from .. import ma
from ..models import User, Medico, DadosMedico, Rh
from marshmallow import fields, validate

class UserSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = User
        ordered = True
        dump_only = ("id", "created", "atualizado")
        load_only = ("password",)
        load_instance = True   
        unknown = EXCLUDE    

    email = fields.Email(required=True, error_messages={
        "required": "Email obrigatorio.",
        "message": "Email passado no formato incorreto."
    })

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
                regex=r"^(=?.*[a-z])(?=.*[A-Z])(=?.*0-9)$",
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
class MedicSchema(ma.SQLAlchemyAutoSchema):
    dados_medico = ma.Nested(DadosMedicoSchema)
    class Meta:
        model = Medico
        ordered = True
        dump_only = ("id", "created", "atualizado")
        load_only = ("password",)
        load_instance = True
        unknown = EXCLUDE
        
    email = fields.Email(required=True, error_messages={
        "required": "Email obrigatorio.",
        "message": "Email passado no formato incorreto."
    })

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
    class Meta:
        model = Rh
        ordered = True
        dump_only = ("id", "created", "atualizado")
        load_only = ("password",)
        load_instance = True
        unknown = EXCLUDE

    email = fields.Email(required=True, error_messages={
        "required": "Email obrigatorio.",
        "message": "Email passado no formato incorreto."
    })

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