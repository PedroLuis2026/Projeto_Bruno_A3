from flask_jwt_extended import create_access_token, create_refresh_token, get_jwt_identity, jwt_required
from flask import Blueprint, abort, request
from .. import bcrypt, ma, db
from ..models import  User
from ..views import UserSchema
from http import HTTPStatus
from marshmallow import ValidationError

app = Blueprint("auth", __name__, "/auth")

@app.route("/register", methods=["POST"])
@jwt_required()
def register_user():
    rh = db.session.get(User, int(get_jwt_identity()))
    if not rh or rh.type.tipo != "RH":
        abort(HTTPStatus.FORBIDDEN, description="O usuário não possui permissão.")
    try:
        dados = UserSchema(session=db.session).load(request.json())
    except ValidationError:
        abort(HTTPStatus.BAD_REQUEST, description="O usuário mandou informações erradas/incompletas.")

    dados_complementares = request.json()
    

