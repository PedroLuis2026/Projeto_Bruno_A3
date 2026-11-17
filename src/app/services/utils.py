from functools import wraps
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from ..models import db, User, Rh, Medico, Historico
from flask import abort, current_app
from http import HTTPStatus
from marshmallow import ValidationError
from ..views import HistoricoSchema
from itsdangerous import URLSafeTimedSerializer

def require_roles(*args):
    def func(f):
        @wraps(f)
        def warped(*args_func, **kwargs):
            verify_jwt_in_request()
            identity = get_jwt_identity()

            user_id = int(identity["id"])
            user_type = identity["type"]

            if user_type not in args:
                abort(HTTPStatus.FORBIDDEN, description="Usuário não possui permissão.")
            
            if user_type == "usuarios":
                user = db.session.get(User, user_id)

            elif user_type == "medico":
                user = db.session.get(Medico, user_id)

            elif user_type == "rh":
                user = db.session.get(Rh, user_id)

            if not user:
                abort(HTTPStatus.NOT_FOUND, description="Usuário não encrontrado.")

            return f(*args_func, **kwargs)
        return warped
    return func

def adicionar_historico(**kwargs):
    try:
        new_historic = HistoricoSchema(session=db.session).load(**kwargs)
    except ValidationError as err:
        abort(HTTPStatus.INTERNAL_SERVER_ERROR, description=str(err))

    db.session.add(new_historic)

    return

def gerar_token_senha():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"])