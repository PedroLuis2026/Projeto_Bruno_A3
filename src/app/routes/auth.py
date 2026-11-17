import datetime
import secrets
from http import HTTPStatus
import sqlalchemy as sa
from flask_mail import Message
from itsdangerous import SignatureExpired, BadSignature
from flask import Blueprint, abort, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    get_jwt_identity,
    jwt_required,
)
from marshmallow import ValidationError

from .. import bcrypt, db, mail
from ..models import Emails, Medico, Rh, Types, User
from ..services import adicionar_historico, require_roles, gerar_token_senha
from ..views import MedicoSchema, RhSchema, UserSchema, UpdateUserPasswordSchema

app = Blueprint("auth", __name__, "/auth")


@app.route("/register", methods=["POST"])
@jwt_required()
@require_roles("rh")
def register_user():

    dados = request.json
    complement = dados.get("complement")

    if (
        not complement
        or "usuarios" not in complement
        or "medicos" not in complement
        or "rh" not in complement
    ):
        abort(HTTPStatus.BAD_REQUEST, description="Não passou dados o suficiente.")

    type = db.session.execute(
        sa.select(Types).where(Types.tipo == complement)
    ).scalar_one_or_none()
    if not type:
        abort(
            HTTPStatus.INTERNAL_SERVER_ERROR,
            description="Ocorreu um erro interno no servidor.",
        )

    try:
        if complement == "usuario":
            new_user = UserSchema(session=db.session).load(dados)
            new_user.type_user_id = type.id

        elif complement == "medico":
            new_user = MedicoSchema(session=db.session).load(dados)
            new_user.type_user_id = type.id

        elif complement == "rh":
            new_user = RhSchema(session=db.session).load(dados)
            new_user.type_user_id = type.id
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    email = db.session.execute(
        sa.select(Emails).where(Emails.email_name == dados["email"])
    ).scalar_one_or_none()
    if not email:
        abort(HTTPStatus.NOT_FOUND, description="Email não localizado.")

    new_user.email_id = email.id
    new_user.password = bcrypt.generate_password_hash(dados["password"]).decode("utf-8")

    db.session.add(new_user)
    db.session.flush()

    identity = get_jwt_identity()

    adicionar_historico(
        user=identity,
        entidade_id=new_user.id,
        entidade_nome=new_user.__tablename__,
        acao="cadastro de um novo usuário",
        detalhes=f"foi feito o cadastro de um usuário na entidade {new_user.__tablename__} no email de {new_user.email.email_name}",
    )

    db.session.commit()

    return {"message": "usuário criado com sucesso"}, HTTPStatus.CREATED


@app.route("/login", methods=["POST"])
def login():
    dados = request.json

    if not dados or "email" not in dados or "senha" not in dados:
        abort(HTTPStatus.BAD_REQUEST, description="Não passou dados o suficiente.")

    user_common = db.session.execute(
        sa.select(User).join(User.email).where(Emails.email_name == dados["email"])
    ).scalar_one_or_none()
    user_medico = db.session.execute(
        sa.select(Medico).join(Medico.email).where(Emails.email_name == dados["email"])
    ).scalar_one_or_none()
    user_rh = db.session.execute(
        sa.select(Rh).join(Rh.email).where(Emails.email_name == dados["email"])
    ).scalar_one_or_none()

    user_logged = user_common or user_medico or user_rh

    if not user_logged:
        abort(HTTPStatus.BAD_REQUEST, description="Nenhum usuário encontrado.")

    identity_jwt = {"id": str(user_logged.id), "type": str(user_logged.__tablename__)}

    adicionar_historico(
        entidade_id=user_logged.id,
        entidade_nome=user_logged.__tablename__,
        acao="login efetivado com sucesso",
        detalhes=f"O login foi feito por {user_logged.name} na data {datetime.datetime.now().date()} na hora {datetime.datetime.now().time()}",
    )

    access = create_access_token(identity=identity_jwt)
    refresh = create_refresh_token(identity=identity_jwt)

    return {"access_token": access, "refresh_token": refresh}, HTTPStatus.CREATED


@app.route("/refresh", methods=["POST"])
@jwt_required(refresh=True)
def refresh():

    identity = get_jwt_identity()
    access_token = create_access_token(identity=identity)
    return {"access_token": access_token}, HTTPStatus.OK


@app.route("/recover", methods=["POST"])
def generate_code():
    dados = request.get_json()
    email = dados.get("email")
    if not email:
        abort(HTTPStatus.BAD_REQUEST, description="Email obrigatorio.")

    email_valido = db.session.execute(
        sa.select(Emails).where(Emails.email_name == email)
    ).scalar_one_or_none()

    user = None
    if email_valido:
        user = (
            email_valido.medicos_emails
            or email_valido.rh_emails
            or email_valido.usuarios_emails
        )

    serializer = gerar_token_senha()

    if user:
        codigo = f"{secrets.randbelow(1_000_000):06d}"

        verification_token = serializer.dumps({
            "email": email_valido.email_name, "codigo": codigo
        }, salt=user.password) 

        msg = Message(
            subject="Código para troca de senha",
            recipients=[email_valido.email_name],
            body=f"Seu código de verificação é: {codigo}.\nPossui uma válidade de 10 minutos."
        )

        mail.send(msg)

    else:
        verification_token = serializer.dumps(
            {"email": email_valido.email_name, "codigo": "000000"},
            salt=secrets.token_hex(16)
        )

    return {
        "message": "Se o email foi posto corretamente, enviaremos um código de verificação para a troca da senha",
        "verification_token": verification_token
    }, HTTPStatus.OK

@app.route("/update_password", methods=["PATCH"])
def update_password():
    try:
        update_user_dados = UpdateUserPasswordSchema().load(request.json)
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    email_valido = db.session.execute(sa.select(Emails).where(Emails.email_name == update_user_dados["email"])).scalar_one_or_none()

    user = (email_valido.rh_emails or email_valido.medicos_emails or email_valido.usuarios_emails) if email_valido else None

    if not user:
        abort(HTTPStatus.BAD_REQUEST, description="Código inválido ou expirado.")

    serializer = gerar_token_senha()

    try:
        headers = serializer.loads(
            update_user_dados["verification_token"],
            salt=user.password,
            max_age=600
        )

    except SignatureExpired:
        abort(HTTPStatus.BAD_REQUEST, description="O código expirou. Solicite um novo código.")
    except BadSignature:
        abort(HTTPStatus.BAD_REQUEST, description="O código é inválido ou já foi utilizado.")

    if headers["email"] != update_user_dados["email"] or not secrets.compare_digest(headers.get("codigo", ""), update_user_dados["codigo"]):
        abort(HTTPStatus.BAD_REQUEST, description="Código de verificação incorreto.")

    user.password = bcrypt.generate_password_hash(update_user_dados["new_password"]).decode('utf-8')
    db.session.commit()

    return{
        "message": "Senha redefinida por sucesso"
    }, HTTPStatus.OK