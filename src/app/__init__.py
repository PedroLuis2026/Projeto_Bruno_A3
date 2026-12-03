import os

from dotenv import load_dotenv
from flask import Flask, json
from flask_bcrypt import Bcrypt
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_marshmallow import Marshmallow
from flask_limiter import Limiter
from .models import db
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from http import HTTPStatus
from werkzeug.exceptions import HTTPException 
from flask_mail import Mail

cors = CORS()
bcrypt = Bcrypt()
jwt = JWTManager()
ma = Marshmallow()
limiter = Limiter(key_func=get_remote_address)
migrate = Migrate()
mail = Mail()

def create_app(environment=os.environ["ENVIRONMENT"]):
    load_dotenv()

    app = Flask(__name__)   
    app.config.from_object(f"app.config.{environment.title()}Config")

    cors.init_app(app)
    bcrypt.init_app(app)
    mail.init_app(app)
    db.init_app(app)
    ma.init_app(app)
    jwt.init_app(app)
    limiter.init_app(app)
    migrate.init_app(app, db)

    from .routes.auth import app as auth_bp

    app.register_blueprint(auth_bp)

    @app.errorhandler(429)
    def handle_excess_requests(e):
        return {
            "code": 429,
            "description": "Muitas tentativas detectadas. Tente novamente mais tarde.",
        }, HTTPStatus.TOO_MANY_REQUESTS

    @app.errorhandler(HTTPException)
    def handle_exception(e):
        response = e.get_response()
        response.data = json.dumps(
            {"code": e.code, "name": e.name, "description": e.description}
        )
        response.content_type = "application/json"
        return response

    return app