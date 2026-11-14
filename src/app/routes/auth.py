from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    get_jwt_identity,
    jwt_required,
)
from marshmallow import ValidationError

from .. import bcrypt, db
from ..models import Medico, Rh, Types, User, Emails
from ..views import MedicSchema, RhSchema, UserSchema
from ..services import require_roles, adicionar_historico

app = Blueprint("auth", __name__, "/auth")

@app.route("/register", methods=["POST"])
@jwt_required()
@require_roles("rh")
def register_user():

    dados = request.json
    complement = dados.get("complement")

    if not complement or "usuarios" not in complement or "medicos" not in complement or "rh" not in complement:
        abort(HTTPStatus.BAD_REQUEST, description="Não passou dados o suficiente.")
    
    type = db.session.execute(sa.select(Types).where(Types.tipo == complement)).scalar_one_or_none()
    if not type:
        abort(HTTPStatus.INTERNAL_SERVER_ERROR, description="Ocorreu um erro interno no servidor.")

    try:
        if complement == "usuario": 
            new_user = UserSchema(session=db.session).load(dados)
            new_user.type_user_id = type.id

        elif complement == "medico":
            new_user = MedicSchema(session=db.session).load(dados)
            new_user.type_user_id = type.id

        elif complement == "rh":
            new_user = RhSchema(session=db.session).load(dados)
            new_user.type_user_id = type.id
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))
    
    email = db.session.execute(sa.select(Emails).where(Emails.email_name == dados["email"])).scalar_one_or_none()
    if not email:
        abort(HTTPStatus.NOT_FOUND, description="Email não localizado.")
    
    new_user.email_id = email.id
    new_user.password = bcrypt.generate_password_hash(dados["password"]).decode('utf-8')

    db.session.add(new_user)
    db.session.flush()
    
    identity = get_jwt_identity()

    adicionar_historico(user=identity, entidade_id=new_user.id, entidade_nome=new_user.__tablename__, acao="cadastro de um novo usuário", detalhes=f"foi feito o cadastro de um usuário na entidade {new_user.__tablename__} no email de {new_user.email.email_name}")    
    
    
    db.session.commit()

    return {
        "message": "usuário criado com sucesso"
    }, HTTPStatus.CREATED

@app.route("/login", methods=["POST"])
def login():
    dados = request.json

    if not dados or "email" not in dados or "senha" not in dados:
        abort(HTTPStatus.BAD_REQUEST, description="Não passou dados o suficiente.")

    user_common = db.session.execute(sa.select(User).join(User.email).where(Emails.email_name == dados["email"])).scalar_one_or_none()
    user_medico = db.session.execute(sa.select(Medico).join(Medico.email).where(Emails.email_name == dados["email"])).scalar_one_or_none()
    user_rh = db.session.execute(sa.select(Rh).join(Rh.email).where(Emails.email_name == dados["email"])).scalar_one_or_none()

    if user_common and not user_medico and not user_rh:
        identity_jwt = {
            "id": str(user_common.id),
            "type": str(user_common.__tablename__)
        }
    
    elif user_medico and not user_common and not user_rh:
        identity_jwt = {
            "id": str(user_medico.id),
            "type": str(user_medico.__tablename__)
        }

    elif user_rh and not user_medico and not user_common:
        identity_jwt = {
            "id": str(user_rh.id),
            "type": str(user_rh.__tablename__)
        }

    else:
        abort(HTTPStatus.BAD_REQUEST, description="Nenhum usuário encontrado.")

    access = create_access_token(identity=identity_jwt)
    refresh = create_refresh_token(identity=identity_jwt)

    return {
        "access_token": access,
        "refresh_token": refresh
    }, HTTPStatus.CREATED

@app.route("/refresh", methods=["POST"])
@jwt_required(refresh=True)
def refresh():
    identity = get_jwt_identity()
    access_token = create_access_token(identity=identity)
    return {
        "access_token": access_token
    }, HTTPStatus.OK
