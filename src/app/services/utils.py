from functools import wraps
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from ..models import db, User, Rh, Medico
from flask import abort
from http import HTTPStatus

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
    pass #Fazer isso em casa.