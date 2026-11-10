from flask_jwt_extended import create_access_token, create_refresh_token, get_jwt_identity
from flask import Blueprint, abort
from .. import bcrypt, ma, db
from ..models import  User

app = Blueprint("auth", __name__, "/auth")

@app.route("/register", methods=["POST"])
def register_user():
    