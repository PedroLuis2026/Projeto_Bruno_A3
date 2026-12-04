import datetime
import secrets
from http import HTTPStatus

import sqlalchemy as sa
from flask import Blueprint, abort, current_app, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_jwt,
    get_jwt_identity,
    jwt_required,
)
from flask_mail import Message
from itsdangerous import BadSignature, SignatureExpired
from marshmallow import ValidationError
from sqlalchemy.exc import IntegrityError

from .. import bcrypt, db, limiter, mail
from ..models import AceiteTermo, Emails, SessaoToken, Types
from ..services import (
    adicionar_historico,
    gerar_hash_codigo,
    gerar_token_senha,
    require_roles,
)
from ..views import (
    FarmaciaSchema,
    LoginSchema,
    MedicoSchema,
    RhSchema,
    UpdateUserPasswordSchema,
    UserSchema,
)

app = Blueprint("auth", __name__, url_prefix="/auth")

USER_SCHEMA_MAP = {
    "usuario": UserSchema,
    "medico": MedicoSchema,
    "rh": RhSchema,
    "farmacia": FarmaciaSchema,
}


@app.route("/register", methods=["POST"])
@jwt_required()
@require_roles("rh")
def register_user():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    complement = dados.get("complement")
    if complement not in USER_SCHEMA_MAP:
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

    try:
        new_user = USER_SCHEMA_MAP[complement](session=db.session).load(dados)
    except ValidationError as err:
        abort(HTTPStatus.BAD_REQUEST, description=str(err))

    rh_operator_id = int(get_jwt_identity())
    new_user.type_user_id = type_obj.id
    new_user.password = bcrypt.generate_password_hash(new_user.password).decode("utf-8")
    if hasattr(new_user, "criado_por_rh_id"):
        new_user.criado_por_rh_id = rh_operator_id

    db.session.add(new_user)
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        abort(
            HTTPStatus.CONFLICT,
            description="Registro duplicado (CRM/CRF, CNPJ, matrícula ou email já cadastrado).",
        )

    if dados.get("aceite_termos"):
        termo_fk = {
            "usuario": "user_id",
            "medico": "medico_id",
            "rh": "rh_id",
            "farmacia": "farmacia_id",
        }[complement]
        aceite = AceiteTermo(
            **{termo_fk: new_user.id},
            confirmado_por_rh_id=rh_operator_id,
            tipo_termo="termos_uso",
            versao_termo=str(dados.get("versao_termo") or "1.0"),
            ip_origem=request.remote_addr,
        )
        db.session.add(aceite)

    identity = {"id": rh_operator_id, "type": get_jwt()["role"]}

    adicionar_historico(
        user=identity,
        categoria="administrativo",
        entidade_id=new_user.id,
        entidade_nome=new_user.__tablename__,
        acao="cadastro de um novo usuário",
        detalhes=(
            f"Cadastro realizado na entidade {new_user.__tablename__} "
            f"(ID #{new_user.id})."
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

    user_logged = email_reg.owner if email_reg else None

    if not user_logged or not bcrypt.check_password_hash(
        user_logged.password, login_dados["password"]
    ):
        abort(HTTPStatus.UNAUTHORIZED, description="Email ou senha inválidos.")

    if user_logged.desativado_em is not None or user_logged.status.lower() not in (
        "ativo",
        "ativa",
    ):
        abort(HTTPStatus.FORBIDDEN, description="Conta de usuário inativa.")

    agora = datetime.datetime.now()
    user_type = user_logged.type.tipo

    access = create_access_token(
        identity=str(user_logged.id), additional_claims={"role": user_type}
    )
    refresh_expires = (
        current_app.config["JWT_REFRESH_TOKEN_EXPIRES"]
        if login_dados["manter_conectado"]
        else datetime.timedelta(hours=12)
    )
    refresh = create_refresh_token(
        identity=str(user_logged.id),
        additional_claims={"role": user_type},
        expires_delta=refresh_expires,
    )
    refresh_payload = decode_token(refresh)

    sessao = SessaoToken(
        jti=refresh_payload["jti"],
        usuario_tipo=user_type,
        usuario_id=user_logged.id,
        manter_conectado=login_dados["manter_conectado"],
        expira_em=datetime.datetime.fromtimestamp(refresh_payload["exp"]),
    )
    db.session.add(sessao)

    adicionar_historico(
        user={"id": user_logged.id, "type": user_type},
        categoria="seguranca",
        entidade_id=user_logged.id,
        entidade_nome=user_logged.__tablename__,
        acao="login efetivado com sucesso",
        detalhes=(
            f"Login autenticado na data {agora.strftime('%d/%m/%Y')} "
            f"às {agora.strftime('%H:%M:%S')}."
        ),
    )
    db.session.commit()

    return {
        "access_token": access,
        "refresh_token": refresh,
        "user": USER_SCHEMA_MAP[user_type]().dump(user_logged),
    }, HTTPStatus.OK


@app.route("/refresh", methods=["POST"])
@jwt_required(refresh=True)
def refresh():
    jwt_data = get_jwt()
    identity = get_jwt_identity()
    user_role = jwt_data.get("role")
    jti = jwt_data.get("jti")

    if not user_role:
        abort(HTTPStatus.UNAUTHORIZED, description="Token inválido.")

    sessao = db.session.execute(
        sa.select(SessaoToken).where(SessaoToken.jti == jti)
    ).scalar_one_or_none()
    if sessao and sessao.revogado_em is not None:
        abort(HTTPStatus.UNAUTHORIZED, description="Sessão encerrada ou revogada.")

    access_token = create_access_token(
        identity=identity, additional_claims={"role": user_role}
    )
    return {"access_token": access_token}, HTTPStatus.OK


@app.route("/logout", methods=["POST"])
@jwt_required(refresh=True)
def logout():
    jwt_data = get_jwt()
    jti = jwt_data.get("jti")
    user_id = int(get_jwt_identity())
    user_role = jwt_data.get("role")

    sessao = db.session.execute(
        sa.select(SessaoToken).where(SessaoToken.jti == jti)
    ).scalar_one_or_none()
    if sessao and sessao.revogado_em is None:
        sessao.revogado_em = datetime.datetime.now()

    if user_role in USER_SCHEMA_MAP:
        adicionar_historico(
            user={"id": user_id, "type": user_role},
            categoria="seguranca",
            entidade_id=user_id,
            entidade_nome=user_role,
            acao="logout realizado",
            detalhes="Sessão encerrada pelo usuário.",
        )

    db.session.commit()
    return {"message": "Logout realizado com sucesso."}, HTTPStatus.OK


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

    user = email_valido.owner if email_valido else None
    serializer = gerar_token_senha()

    if user and user.desativado_em is None:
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

    user = email_valido.owner if email_valido else None

    if not user or user.desativado_em is not None:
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

    agora = datetime.datetime.now()
    user.password = bcrypt.generate_password_hash(
        update_user_dados["new_password"]
    ).decode("utf-8")
    user.atualizado = agora

    # Revoga sessões ativas anteriores após redefinição de senha (LGPD Art. 46)
    db.session.execute(
        sa.update(SessaoToken)
        .where(
            SessaoToken.usuario_tipo == user.type.tipo,
            SessaoToken.usuario_id == user.id,
            SessaoToken.revogado_em.is_(None),
        )
        .values(revogado_em=agora)
    )

    adicionar_historico(
        user={"id": user.id, "type": user.type.tipo},
        categoria="seguranca",
        entidade_id=user.id,
        entidade_nome=user.__tablename__,
        acao="redefinição de senha",
        detalhes=f"Senha redefinida para a entidade {user.__tablename__} (ID #{user.id}).",
    )

    db.session.commit()

    return {"message": "Senha redefinida com sucesso."}, HTTPStatus.OK


@app.route("/me", methods=["GET"])
@jwt_required()
@require_roles("usuario", "medico", "rh", "farmacia")
def me():
    from ..models import Farmacia, Medico, Rh, User

    role = get_jwt()["role"]
    user_id = int(get_jwt_identity())
    model_map = {"usuario": User, "medico": Medico, "rh": Rh, "farmacia": Farmacia}
    user = db.session.get(model_map[role], user_id)
    if not user:
        abort(HTTPStatus.UNAUTHORIZED, description="Usuário não encontrado.")

    return {"user": USER_SCHEMA_MAP[role]().dump(user)}, HTTPStatus.OK


@app.route("/aceite_termos", methods=["POST"])
@jwt_required()
@require_roles("usuario", "medico", "rh", "farmacia")
def aceitar_termos():
    dados = request.get_json(silent=True)
    if not isinstance(dados, dict):
        abort(HTTPStatus.BAD_REQUEST, description="Corpo da requisição inválido.")

    tipo_termo = dados.get("tipo_termo")
    versao_termo = str(dados.get("versao_termo") or "").strip()
    if tipo_termo not in ("termos_uso", "politica_privacidade") or not versao_termo:
        abort(
            HTTPStatus.BAD_REQUEST,
            description="Informe tipo_termo ('termos_uso' ou 'politica_privacidade') e versao_termo.",
        )

    role = get_jwt()["role"]
    user_id = int(get_jwt_identity())
    termo_fk = {
        "usuario": "user_id",
        "medico": "medico_id",
        "rh": "rh_id",
        "farmacia": "farmacia_id",
    }[role]

    aceite = AceiteTermo(
        **{termo_fk: user_id},
        tipo_termo=tipo_termo,
        versao_termo=versao_termo,
        ip_origem=request.remote_addr,
    )
    db.session.add(aceite)
    db.session.flush()

    adicionar_historico(
        user={"id": user_id, "type": role},
        categoria="consentimento",
        entidade_nome="aceite_termo",
        entidade_id=aceite.id,
        acao="aceite de termo registrado",
        detalhes=f"Aceite registrado para {tipo_termo} versão {versao_termo}.",
    )
    db.session.commit()

    return {
        "message": "Aceite registrado com sucesso.",
        "id": aceite.id,
        "tipo_termo": tipo_termo,
        "versao_termo": versao_termo,
    }, HTTPStatus.CREATED
