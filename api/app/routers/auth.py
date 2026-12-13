from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User
from ..schemas import TokenOut, UserOut
from ..security import create_access_token, get_current_user, verify_password
from ..services.audit import write_audit

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)) -> TokenOut:
    ident = (form.username or "").strip()
    ident_l = ident.lower()
    user = (
        db.query(User)
        .filter(
            or_(
                User.username == ident_l,
                User.email == ident_l,
                User.email == ident,
                User.name == ident,
            )
        )
        .first()
    )
    if not user or not user.is_active or not verify_password(form.password, user.hashed_password):
        write_audit(
            db,
            action="auth.login_failed",
            detail={"username": ident_l[:64]},
            commit=True,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
        )
    write_audit(
        db,
        action="auth.login",
        actor_id=user.id,
        resource_type="user",
        resource_id=user.id,
        detail={"username": user.username or user.email},
        commit=True,
    )
    return TokenOut(access_token=create_access_token(user.id))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> User:
    return user
