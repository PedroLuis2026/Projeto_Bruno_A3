import hashlib
import hmac
from functools import wraps
from http import HTTPStatus

from flask import abort, current_app
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request
from itsdangerous import URLSafeTimedSerializer
from marshmallow import ValidationError

from ..models import Medico, Rh, User, db
from ..views import HistoricoSchema


def require_roles(*args):
    def func(f):
        @wraps(f)
        def warped(*args_func, **kwargs):
            verify_jwt_in_request()
            user_id = int(get_jwt_identity())
            user_type = get_jwt().get("role")

            if not user_type or user_type not in args:
                abort(HTTPStatus.FORBIDDEN, description="Usuário não possui permissão.")

            models = {
                "usuario": User,
                "medico": Medico,
                "rh": Rh,
            }

            model = models.get(user_type)
            if not model:
                abort(
                    HTTPStatus.BAD_REQUEST,
                    description="Modelo de usuário não encontrado.",
                )

            user = db.get_or_404(model, user_id)
            if user.status.lower() not in ("ativo", "ativa"):
                abort(HTTPStatus.FORBIDDEN, description="Conta de usuário inativa.")

            return f(*args_func, **kwargs)

        return warped

    return func


def adicionar_historico(**kwargs):
    try:
        new_historic = HistoricoSchema(session=db.session).load(kwargs)
    except ValidationError as err:
        abort(HTTPStatus.INTERNAL_SERVER_ERROR, description=str(err))

    db.session.add(new_historic)


def gerar_token_senha():
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"])


def gerar_hash_codigo(email: str, codigo: str) -> str:
    secret = current_app.config["SECRET_KEY"].encode("utf-8")
    payload = f"{email.strip().lower()}:{codigo.strip()}".encode("utf-8")
    return hmac.new(secret, payload, hashlib.sha256).hexdigest()
