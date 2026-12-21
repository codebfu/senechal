import asyncio
import math
import random

from aiohttp import web
from aiohttp_security import authorized_userid, forget, remember

from ... import stats
from ...auth import get_authorized_user
from ...config import cfg
from ...db.db import db
from ...db.models.user import User
from ...logs import logger
from ...mail import send_mail
from ...senechal import ratelimit
from ...state.auth import auth_state


async def is_authed(request):
    user = await get_authorized_user(request)

    if user is None:
        data = {"auth": False, "username": ""}
    else:
        data = {"auth": True, "username": user.name, "email": user.email}
        user.update_last_login()
    return web.json_response(data)


async def login(request):
    try:
        user = await get_authorized_user(request)
    except web.HTTPUnauthorized:
        pass
    else:
        return web.json_response({"email": user.email})

    data = await request.json()
    username = data["username"]
    password = data["password"]

    # Sénéchal (C8) : 5 échecs en 15 minutes bloquent l'adresse IP et le compte pour le reste de la fenêtre
    ip = ratelimit.request_ip(request)
    keys = (ratelimit.ip_key(ip), ratelimit.account_key(username))
    wait = ratelimit.login_limiter.retry_after(keys)
    if wait > 0:
        logger.warning(f"Login blocked for {username!r} from {ip}")
        minutes = math.ceil(wait / 60)
        return web.HTTPTooManyRequests(
            text=f"429: Trop de tentatives de connexion, réessayez dans {minutes} minute{'s' if minutes > 1 else ''}",
            headers={"Retry-After": str(math.ceil(wait))},
        )

    u = User.by_name(username)
    if u is None or not u.check_password(password):
        ratelimit.login_limiter.failure(keys)
        logger.warning(f"Failed login for {username!r} from {ip}")
        return web.HTTPUnauthorized(
            reason="Username and/or Password do not match",
            text="401: Nom d'utilisateur ou mot de passe incorrect",
        )
    # Seul le compteur du compte repart de zéro : celui de l'adresse IP continue de freiner les essais sur d'autres comptes
    ratelimit.login_limiter.success(keys[1:])
    response = web.json_response({"email": u.email})
    u.update_last_login()
    await remember(request, response, username)
    return response


async def register(request):
    if not cfg().general.allow_signups:
        return web.HTTPForbidden()

    if await authorized_userid(request) is not None:
        return web.HTTPOk()

    data = await request.json()
    username = data["username"]
    password = data["password"]
    email = data.get("email", None)
    if User.by_name(username):
        return web.HTTPConflict(reason="Username already taken")
    elif not username:
        return web.HTTPBadRequest(reason="Please provide a username")
    elif not password:
        return web.HTTPBadRequest(reason="Please provide a password")
    else:
        try:
            with db.atomic():
                user = User.create_new(username, password, email)
                stats.events.user_created(user.id)
        except:
            return web.HTTPServerError(
                reason="An unexpected error occured on the server during account creation.  Operation reverted."
            )
        response = web.HTTPOk()
        user.update_last_login()
        await remember(request, response, username)
        return response


async def logout(request):
    response = web.HTTPOk()
    await forget(request, response)
    return response


async def forgot_password(request):
    data = await request.json()
    email = data["email"]
    user = User.by_email(email)

    # If the email is not found,
    # we just return a 200 to avoid leaking information
    if user is None:
        await asyncio.sleep(random.randint(1, 5))
        return web.HTTPOk()

    reset_token = auth_state.add_reset_token(user.id)

    reset_url = f"{cfg().general.client_url}/auth/login?resetToken={reset_token}"

    # Send the email
    if not send_mail(
        "Password reset request",
        f"A password reset for the PlanarAlly account associated with this email address was requested. Visit {reset_url} to reset your password. If you did not do this, please ignore this email.",
        f"A password reset for the PlanarAlly account associated with this email address was requested. Visit <a href='{reset_url}'>{reset_url}</a> to reset your password.<br><br>If you did not do this, please ignore this email.",
        [email],
    ):
        return web.HTTPInternalServerError(reason="Failed to send email - check with your administrator")

    return web.HTTPOk()


async def reset_password(request):
    data = await request.json()
    token = data["token"]
    password = data["password"]

    uid = auth_state.get_uid_from_token(token)
    if uid is None:
        return web.HTTPNotFound()

    user = User.get_by_id(uid)
    user.set_password(password)
    user.save()

    return web.HTTPOk()
