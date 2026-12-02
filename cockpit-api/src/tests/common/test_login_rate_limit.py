"""Rate limit, failure backoff and client IP detection for password logins."""
import time
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from src.common.login_throttle import login_throttle
from src.common.middleware.rate_limit import RateLimitMiddleware
from src.common.client_ip import get_client_ip
from src.core.database import get_db
from src.services.authentication.sessions import service
from src.services.oauth.router import router

FORM = {
    "client_id": "cid", "redirect_uri": "https://e.com/cb", "response_type": "code",
    "code_challenge": "ch", "email": "a@b.c", "password": "pw",
}
AUTH = "src.services.oauth.router.sessions_service.authenticate_user"
VALIDATE = "src.services.oauth.router.oauth_service.validate_authorize_request"
CODE = "src.services.oauth.router.oauth_service.create_auth_code"


@pytest.fixture(autouse=True)
def _reset_throttle():
    login_throttle.reset()
    yield
    login_throttle.reset()


@pytest.fixture
def client():
    app = FastAPI()
    app.add_middleware(RateLimitMiddleware)
    app.include_router(router)
    app.dependency_overrides[get_db] = lambda: MagicMock()
    return TestClient(app, follow_redirects=False, client=TRUSTED_PEER)


TRUSTED_PEER = ("172.18.0.2", 50000)


def _post(client, headers=None):
    return client.post("/oauth/authorize", data=FORM, headers=headers or {})


def _bad():
    return patch(AUTH, AsyncMock(return_value=None))


def _good():
    user = MagicMock(id="11111111-1111-1111-1111-111111111111")
    return patch(AUTH, AsyncMock(return_value=user))


class TestAuthorizeRateLimit:
    def test_sixth_bad_post_is_429(self, client):
        with patch(VALIDATE, AsyncMock()), _bad():
            codes = [_post(client).status_code for _ in range(6)]
        assert codes[:5] == [200] * 5
        assert codes[5] == 429

    def test_changing_x_forwarded_for_does_not_reset_limit(self, client):
        client = TestClient(client.app, follow_redirects=False, client=("8.8.8.8", 50000))
        with patch(VALIDATE, AsyncMock()), _bad():
            codes = [_post(client, {"X-Forwarded-For": f"9.9.9.{i}"}).status_code
                     for i in range(6)]
        assert codes[5] == 429

    def test_different_cf_connecting_ip_limited_separately(self, client):
        with patch(VALIDATE, AsyncMock()), _bad():
            for _ in range(5):
                _post(client, {"CF-Connecting-IP": "1.1.1.1"})
            blocked = _post(client, {"CF-Connecting-IP": "1.1.1.1"})
            other = _post(client, {"CF-Connecting-IP": "2.2.2.2"})
        assert blocked.status_code == 429
        assert other.status_code == 200


class TestFailureBackoff:
    def test_correct_password_refused_until_backoff_ends_then_success_resets(self, client):
        headers = {"CF-Connecting-IP": "3.3.3.3"}
        t0 = time.time()
        with patch(VALIDATE, AsyncMock()), patch(CODE, AsyncMock(return_value="C")):
            with _bad(), patch("time.time", return_value=t0):
                for _ in range(5):
                    _post(client, headers)
            # Past the 1/min window, still inside the backoff.
            with _good(), patch("time.time", return_value=t0 + 10):
                resp = _post(client, headers)
            assert resp.status_code == 429
            assert int(resp.headers["Retry-After"]) > 0
            # After the backoff (30s) and the 60s rate window a correct password works and clears the counter.
            with _good(), patch("time.time", return_value=t0 + 61):
                assert _post(client, headers).status_code == 302
            assert login_throttle.retry_after("3.3.3.3") is None
            # Counter was reset: a fresh failure does not block.
            with _bad(), patch("time.time", return_value=t0 + 300):
                _post(client, headers)
            assert login_throttle.retry_after("3.3.3.3") is None

    def test_backoff_doubles_and_is_capped(self):
        with patch("time.time", return_value=1000.0):
            for _ in range(5):
                login_throttle.record_failure("ip")
            assert login_throttle.retry_after("ip") == 30
            login_throttle.record_failure("ip")
            assert login_throttle.retry_after("ip") == 60
            for _ in range(20):
                login_throttle.record_failure("ip")
            assert login_throttle.retry_after("ip") == 900

    async def test_session_login_failures_feed_same_counter(self):
        with patch("src.services.authentication.sessions.service.authenticate_user",
                   AsyncMock(return_value=None)):
            for _ in range(5):
                with pytest.raises(HTTPException):
                    await service.login_user(MagicMock(), "a@b.c", "x", MagicMock(),
                                             client_ip="4.4.4.4")
        assert login_throttle.retry_after("4.4.4.4")


class TestClientIp:
    def _req(self, peer, headers):
        req = MagicMock()
        req.client.host = peer
        req.headers = headers
        return get_client_ip(req)

    def test_untrusted_peer_ignores_forwarded_headers(self):
        assert self._req("8.8.8.8", {"X-Forwarded-For": "1.2.3.4", "X-Real-IP": "5.6.7.8"}) == "8.8.8.8"

    def test_trusted_peer_uses_rightmost_untrusted_forwarded_entry(self):
        assert self._req("172.18.0.2", {"X-Forwarded-For": "6.6.6.6, 7.7.7.7, 10.0.0.5"}) == "7.7.7.7"

    def test_invalid_cf_connecting_ip_falls_back_to_peer(self):
        assert self._req("8.8.8.8", {"CF-Connecting-IP": "not-an-ip"}) == "8.8.8.8"

    def test_forged_cf_connecting_ip_from_untrusted_peer_is_ignored(self):
        assert self._req("8.8.8.8", {"CF-Connecting-IP": "9.9.9.9"}) == "8.8.8.8"

    def test_cf_connecting_ip_wins(self):
        assert self._req("172.18.0.2", {"CF-Connecting-IP": "9.9.9.9", "X-Forwarded-For": "1.1.1.1"}) == "9.9.9.9"


class TestBackoffIsolatedFromRateWindow:
    def test_backoff_alone_blocks_correct_password(self):
        app = FastAPI()
        app.add_middleware(RateLimitMiddleware, rate_limit_rules={
            "POST:/oauth/authorize": {"window": 60, "max_requests": 1000}})
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: MagicMock()
        client = TestClient(app, follow_redirects=False, client=TRUSTED_PEER)
        headers = {"CF-Connecting-IP": "5.5.5.5"}
        with patch(VALIDATE, AsyncMock()), patch(CODE, AsyncMock(return_value="C")):
            with _bad():
                for _ in range(5):
                    _post(client, headers)
            with _good():
                resp = _post(client, headers)
        assert resp.status_code == 429
        assert 0 < int(resp.headers["Retry-After"]) <= 30
