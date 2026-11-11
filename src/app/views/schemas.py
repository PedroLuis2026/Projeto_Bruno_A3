from .. import ma
from ..models import User
from marshmallow import fields, validate

class UserSchema(ma.SQLAlchemyAutoSchema):
    class Meta:
        model = User
        fields = ("id", "name", "email", "password")
        unknown = EXCLUDE 
        ordered = True
        

    email = fields.Email(required=True, error_messages={
        "required": "Email obrigatorio.",
        "message": "Email passado no formato incorreto."
    })

    name = ma.auto_field(
        validate[
            validate.Length(min=3),
            validate.Regexp(
                regex=r"^[a-zA-Z]+$",
                error="Apenas é permitido letras maiúsculas e minúsculas."
            )
        ]
    )

    password = ma.auto_field(
        validate[
            validate.Length(min=8),
            validate.Regexp(
                regex=r"^(=?.*[a-z])(?=.*[A-Z])(=?.*0-9)$",
                error="No mínimo deve possuir uma letra maiúscula, uma minúscula e um número."
            )
        ]
    )