from __future__ import annotations

import ipaddress
import hmac
import json
from typing import Any

from fastapi import Request

from app.config import Settings


class AuthoringAccessError(RuntimeError):
    def __init__(self, code: str, message: str, status_code: int = 403):
        self.code = code
        self.status_code = status_code
        super().__init__(message)


def validate_authoring_settings(settings: Settings) -> None:
    if settings.authoring_enabled and (
        settings.authoring_token is None or len(settings.authoring_token.get_secret_value()) < 32
    ):
        raise ValueError(
            "BJJDL_AUTHORING_TOKEN must contain at least 32 characters when authoring is enabled"
        )
    for item in settings.authoring_trusted_networks.split(","):
        ipaddress.ip_network(item.strip(), strict=False)


def authorize_request(request: Request, settings: Settings) -> None:
    if not settings.authoring_enabled:
        raise AuthoringAccessError("AUTHORING_DISABLED", "Authoring is disabled", 403)
    remote_host = request.client.host if request.client else ""
    try:
        address = ipaddress.ip_address(remote_host)
    except ValueError as exc:
        raise AuthoringAccessError("FORBIDDEN", "Request source is not trusted", 403) from exc
    trusted = any(
        address in ipaddress.ip_network(network.strip(), strict=False)
        for network in settings.authoring_trusted_networks.split(",")
        if network.strip()
    )
    if not trusted:
        raise AuthoringAccessError("FORBIDDEN", "Request source is not trusted", 403)
    expected = settings.authoring_token.get_secret_value() if settings.authoring_token else ""
    supplied = request.headers.get("authorization", "")
    if not supplied.startswith("Bearer ") or not hmac.compare_digest(supplied[7:], expected):
        raise AuthoringAccessError(
            "UNAUTHENTICATED", "A valid authoring bearer token is required", 401
        )


class GraphQLRequestSizeLimit:
    """Reject oversized GraphQL POST bodies, including chunked requests."""

    def __init__(self, app: Any, max_bytes: int):
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope["type"] != "http" or scope.get("path") not in {"/graphql", "/graphql/"}:
            await self.app(scope, receive, send)
            return
        if scope.get("method") == "GET":
            if len(scope.get("query_string", b"")) > self.max_bytes:
                payload = json.dumps(
                    {"errors": [{"message": "GraphQL request is too large"}]}
                ).encode()
                await send(
                    {
                        "type": "http.response.start",
                        "status": 414,
                        "headers": [(b"content-type", b"application/json")],
                    }
                )
                await send({"type": "http.response.body", "body": payload})
                return
            await self.app(scope, receive, send)
            return
        if scope.get("method") != "POST":
            await self.app(scope, receive, send)
            return
        body = bytearray()
        more = True
        while more:
            message = await receive()
            if message["type"] == "http.disconnect":
                return
            body.extend(message.get("body", b""))
            if len(body) > self.max_bytes:
                payload = json.dumps(
                    {"errors": [{"message": "GraphQL request is too large"}]}
                ).encode()
                await send(
                    {
                        "type": "http.response.start",
                        "status": 413,
                        "headers": [(b"content-type", b"application/json")],
                    }
                )
                await send({"type": "http.response.body", "body": payload})
                return
            more = bool(message.get("more_body", False))
        replayed = False

        async def replay_receive() -> dict[str, Any]:
            nonlocal replayed
            if replayed:
                return {"type": "http.disconnect"}
            replayed = True
            return {"type": "http.request", "body": bytes(body), "more_body": False}

        await self.app(scope, replay_receive, send)
