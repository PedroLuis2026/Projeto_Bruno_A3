import datetime
import secrets
from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    get_jwt,
    get_jwt_identity,
    jwt_required,
)
from flask_mail import Message
from itsdangerous import BadSignature, SignatureExpired
from marshmallow import ValidationError

from .. import bcrypt, db, limiter, mail
from ..models import Emails, Types
from ..services import (
    adicionar_historico,
    gerar_hash_codigo,
    gerar_token_senha,
    require_roles,
)
from ..views import (
    LoginSchema,
    MedicoSchema,
    RhSchema,
    UpdateUserPasswordSchema,
    UserSchema,
)

app = Blueprint("auth", __name__, url_prefix="/auth")


@app.route("/register", methods=["POST"])
@jwt_required()
@require_roles("rh")
def register_user():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    complement = dados.get("complement")
    if complement not in ("usuario", "medico", "rh"):
        abort(HTTPStatus.BAD_REQUEST, description="Tipo de usuário inválido ou ausente.")

    type_obj = db.session.execute(
        sa.select(Types).where(Types.tipo == complement)
    ).scalar_one_or_none()
    if not type_obj:
        abort(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            description="Ocorreu um erro interno no servidor.",
        )

    email_data = dados.get("email")
    if isinstance(email_data, str):
        email_str = email_data.strip().lower()
    elif isinstance(email_data, dict) and isinstance(email_data.get("email_name"), str):
        email_str = email_data["email_name"].strip().lower()
    else:
        email_str = None

    if not email_str:
        abort(HTTPStatus.BAD_REQUEST, description="Email obrigatório.")

    existing_email = db.session.execute(
        sa.select(Emails).where(Emails.email_name == email_str)
    ).scalar_one_or_none()
    if existing_email:
        abort(HTTPStatus.CONFLICT, description="Email já está sendo utilizado.")

    schema_map = {
        "usuario": UserSchema,
        "medico": MedicoSchema,
        "rh": RhSchema,
    }

    try:
        new_user = schema_map[complement](session=db.session).load(dados)
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    new_user.type_user_id = type_obj.id
    new_user.password = bcrypt.generate_password_hash(new_user.password).decode("utf-8")

    db.session.add(new_user)
    db.session.flush()

    identity = {"id": int(get_jwt_identity()), "type": get_jwt()["role"]}

    adicionar_historico(
        user=identity,
        entidade_id=new_user.id,
        entidade_nome=new_user.__tablename__,
        acao="cadastro de um novo usuário",
        detalhes=(
            f"Foi feito o cadastro de um usuário na entidade {new_user.__tablename__} "
            f"no email de {new_user.email.email_name}"
        ),
    )

    db.session.commit()

    return {
        "message": "Usuário criado com sucesso.",
        "id": new_user.id,
        "type": complement,
    }, HTTPStatus.CREATED


@app.route("/login", methods=["POST"])
@limiter.limit("10 per minute")
def login():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    try:
        login_dados = LoginSchema().load(dados)
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    email_reg = db.session.execute(
        sa.select(Emails).where(Emails.email_name == login_dados["email"])
    ).scalar_one_or_none()

    user_logged = (
        (email_reg.usuario_email or email_reg.medico_email or email_reg.rh_email)
        if email_reg
        else None
    )

    if not user_logged or not bcrypt.check_password_hash(
        user_logged.password, login_dados["password"]
    ):
        abort(HTTPStatus.UNAUTHORIZED, description="Email ou senha inválidos.")

    if user_logged.status.lower() not in ("ativo", "ativa"):
        abort(HTTPStatus.FORBIDDEN, description="Conta de usuário inativa.")

    agora = datetime.datetime.now()
    user_type = user_logged.type.tipo

    adicionar_historico(
        user={"id": user_logged.id, "type": user_type},
        entidade_id=user_logged.id,
        entidade_nome=user_logged.__tablename__,
        acao="login efetivado com sucesso",
        detalhes=(
            f"O login foi feito por {user_logged.name} na data "
            f"{agora.strftime('%d/%m/%Y')} na hora {agora.strftime('%H:%M:%S')}"
        ),
    )
    db.session.commit()

    access = create_access_token(
        identity=str(user_logged.id), additional_claims={"role": user_type}
    )
    refresh = create_refresh_token(
        identity=str(user_logged.id), additional_claims={"role": user_type}
    )

    return {
        "access_token": access,
        "refresh_token": refresh,
        "user": UserSchema().dump(user_logged),
    }, HTTPStatus.OK


@app.route("/refresh", methods=["POST"])
@jwt_required(refresh=True)
def refresh():
    identity = get_jwt_identity()
    user_role = get_jwt().get("role")
    if not user_role:
        abort(HTTPStatus.UNAUTHORIZED, description="Token inválido.")

    access_token = create_access_token(
        identity=identity, additional_claims={"role": user_role}
    )
    return {"access_token": access_token}, HTTPStatus.OK


@app.route("/recover", methods=["POST"])
@limiter.limit("5 per minute")
def generate_code():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    email_raw = dados.get("email")
    email = email_raw.strip().lower() if isinstance(email_raw, str) else ""
    if not email:
        abort(HTTPStatus.BAD_REQUEST, description="Email obrigatório.")

    email_valido = db.session.execute(
        sa.select(Emails).where(Emails.email_name == email)
    ).scalar_one_or_none()

    user = (
        (
            email_valido.medico_email
            or email_valido.rh_email
            or email_valido.usuario_email
        )
        if email_valido
        else None
    )

    serializer = gerar_token_senha()

    if user:
        codigo = f"{secrets.randbelow(1_000_000):06d}"
        codigo_hash = gerar_hash_codigo(email_valido.email_name, codigo)

        verification_token = serializer.dumps(
            {"email": email_valido.email_name, "codigo_hash": codigo_hash},
            salt=user.password,
        )

        msg = Message(
            subject="Código para troca de senha",
            recipients=[email_valido.email_name],
            body=(
                f"Seu código de verificação é: {codigo}.\n"
                "Possui uma validade de 10 minutos."
            ),
        )

        mail.send(msg)
    else:
        verification_token = serializer.dumps(
            {"email": email, "codigo_hash": secrets.token_hex(32)},
            salt=secrets.token_hex(16),
        )

    return {
        "message": (
            "Se o email foi posto corretamente, enviaremos um código de verificação "
            "para a troca da senha."
        ),
        "verification_token": verification_token,
    }, HTTPStatus.OK


@app.route("/update_password", methods=["PATCH"])
@limiter.limit("5 per minute")
def update_password():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    try:
        update_user_dados = UpdateUserPasswordSchema().load(dados)
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    email_valido = db.session.execute(
        sa.select(Emails).where(Emails.email_name == update_user_dados["email"])
    ).scalar_one_or_none()

    user = (
        (
            email_valido.rh_email
            or email_valido.medico_email
            or email_valido.usuario_email
        )
        if email_valido
        else None
    )

    if not user:
        abort(HTTPStatus.BAD_REQUEST, description="Código inválido ou expirado.")

    serializer = gerar_token_senha()

    try:
        headers = serializer.loads(
            update_user_dados["verification_token"], salt=user.password, max_age=600
        )
    except SignatureExpired:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="O código expirou. Solicite um novo código.",
        )
    except BadSignature:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="O código é inválido ou já foi utilizado.",
        )

    expected_hash = gerar_hash_codigo(
        update_user_dados["email"], update_user_dados["codigo"]
    )
    if headers.get("email") != update_user_dados["email"] or not secrets.compare_digest(
        headers.get("codigo_hash", ""), expected_hash
    ):
        abort(HTTPStatus.BAD_REQUEST, description="Código de verificação incorreto.")

    user.password = bcrypt.generate_password_hash(
        update_user_dados["new_password"]
    ).decode("utf-8")
    user.atualizado = datetime.datetime.now()

    adicionar_historico(
        user={"id": user.id, "type": user.type.tipo},
        entidade_id=user.id,
        entidade_nome=user.__tablename__,
        acao="redefinição de senha",
        detalhes=(
            f"A senha do usuário {user.name} ({user.email.email_name}) "
            "foi redefinida."
        ),
    )

    db.session.commit()

    return {"message": "Senha redefinida com sucesso."}, HTTPStatus.OK
