"""Magic link endpoints through the ASGI client, with a fake mailer and an in-memory request store."""

import re
from datetime import timedelta
from itertools import count
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient

from src.common.mailer import FakeMailer, get_mailer
from src.services.authentication.magic_links import service
from src.services.authentication.sessions import service as sessions_service
from src.tests.factories import make_user

_ips = count(1)
BASE = "/api/v1/authentication/sessions/magic-link"
USER_AGENT = "TestBrowser/1.0"


class InMemoryRepository:
    """Stands in for magic_links.repository: same functions, a list instead of Postgres."""

    def __init__(self):
        self.rows: list[SimpleNamespace] = []

    async def create(self, db, user_id, token_hash, code_hash, redirect_uri, expires_at):
        row = SimpleNamespace(
            id=uuid4(),
            user_id=user_id,
            token_hash=token_hash,
            code_hash=code_hash,
            wrong_code_count=0,
            redirect_uri=redirect_uri,
            expires_at=expires_at,
            is_used=False,
            is_cancelled=False,
            created_at=service._now(),
        )
        self.rows.append(row)
        return row

    async def get_by_id(self, db, request_id):
        return next((r for r in self.rows if r.id == request_id), None)

    async def get_by_token_hash(self, db, token_hash):
        return next((r for r in self.rows if r.token_hash == token_hash), None)

    async def count_created_since(self, db, user_id, since):
        return sum(1 for r in self.rows if r.user_id == user_id and r.created_at >= since)

    async def cancel_open_for_user(self, db, user_id):
        for r in self.rows:
            if r.user_id == user_id and not r.is_used:
                r.is_cancelled = True

    async def mark_used(self, db, request_id):
        row = await self.get_by_id(db, request_id)
        if row.is_used or row.is_cancelled:
            return False
        row.is_used = True
        return True

    async def record_wrong_code(self, db, request_id):
        row = await self.get_by_id(db, request_id)
        row.wrong_code_count += 1
        return row.wrong_code_count

    async def cancel(self, db, request_id):
        (await self.get_by_id(db, request_id)).is_cancelled = True

    async def delete_expired(self, db, before_date):
        before = len(self.rows)
        self.rows = [r for r in self.rows if r.expires_at > before_date]
        return before - len(self.rows)


@pytest.fixture
def ip():
    """A fresh client IP per test: the app's per-IP rate limit store outlives a test."""
    return f"198.51.{(n := next(_ips)) // 250}.{n % 250 + 1}"


@pytest.fixture
def store():
    repo = InMemoryRepository()
    with patch.object(service, "repository", repo):
        yield repo


@pytest.fixture
def mailer():
    return FakeMailer()


@pytest.fixture
def user():
    return make_user(email="owner@parda.me", is_active=True)


@pytest.fixture
async def client(store, mailer, user, ip):
    from src.core.database import get_db
    from src.main import app

    async def _get_db():
        yield AsyncMock()

    async def find_user(db, email):
        return user if email == "owner@parda.me" else None

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_mailer] = lambda: mailer
    with (
        patch.object(service.users_service, "get_user_by_email", find_user),
        patch.object(service.users_service, "get_user_by_id", AsyncMock(return_value=user)),
        patch.object(
            service.tokens_service, "create_tokens_with_storage", AsyncMock(return_value=("acc", "ref"))
        ) as create_tokens,
    ):
        async with AsyncClient(
            transport=ASGITransport(app=app, client=(ip, 5000)),
            base_url="http://test",
            headers={"user-agent": USER_AGENT},
        ) as c:
            c.create_tokens = create_tokens  # type: ignore[attr-defined]  # dynamic attribute for the tests
            yield c
    app.dependency_overrides.clear()


def _emailed(mailer: FakeMailer) -> tuple[str, str]:
    """The link token and the code from the only email sent."""
    assert len(mailer.sent) == 1
    token = re.search(r"/magic-link\?token=([^\s\"]+)", mailer.sent[0].text)
    code = re.search(r"code on the device that asked: (\d{6})", mailer.sent[0].text)
    assert token and code
    return token.group(1), code.group(1)


async def _request(client, email="owner@parda.me", redirect_uri=None):
    return await client.post(f"{BASE}/request", json={"email": email, "redirect_uri": redirect_uri})


class TestRequest:
    async def test_sends_one_email_to_an_active_user_with_link_code_expiry_ip_and_browser(self, client, mailer, ip):
        response = await _request(client)

        assert response.status_code == 200
        email = mailer.sent[0]
        assert email.to == "owner@parda.me"
        token, code = _emailed(mailer)
        assert f"/magic-link?token={token}" in email.text and f"/magic-link?token={token}" in email.html
        assert code in email.html
        assert "15 minutes" in email.text
        assert ip in email.text and USER_AGENT in email.text
        assert "ignore this email" in email.text

    async def test_unknown_email_gets_the_same_response_and_no_email(self, client, mailer):
        known = (await _request(client)).json()
        mailer.sent.clear()

        unknown = await _request(client, email="nobody@example.com")

        assert unknown.status_code == 200
        assert unknown.json()["detail"] == known["detail"]
        assert set(unknown.json()) == set(known)
        assert mailer.sent == []

    async def test_inactive_user_gets_the_same_response_and_no_email(self, client, mailer, user):
        user.is_active = False

        response = await _request(client)

        assert response.status_code == 200
        assert response.json()["detail"] == service.REQUESTED_DETAIL
        assert mailer.sent == []

    async def test_stores_only_hashes(self, client, mailer, store):
        await _request(client)
        token, code = _emailed(mailer)

        row = store.rows[0]
        assert row.token_hash == service._hash(token) != token
        assert row.code_hash == service._hash(code) != code

    async def test_a_newer_request_cancels_the_previous_one(self, client, mailer, store):
        await _request(client)
        first_token, _ = _emailed(mailer)
        await _request(client)

        response = await client.post(f"{BASE}/redeem", json={"token": first_token})

        assert response.status_code == 410
        assert response.json()["detail"] == service.LINK_CANCELLED

    async def test_fourth_email_to_one_address_in_the_window_is_not_sent(self, client, mailer):
        for _ in range(3):
            await _request(client)
        response = await _request(client)

        assert response.status_code == 200
        assert response.json()["detail"] == service.REQUESTED_DETAIL
        assert len(mailer.sent) == 3

    async def test_an_address_past_the_cap_can_still_use_the_password_login(self, client, mailer):
        for _ in range(4):
            await _request(client)
        with patch.object(
            sessions_service, "authenticate_user", AsyncMock(return_value=make_user(email="owner@parda.me"))
        ):
            login = await client.post(
                "/api/v1/authentication/sessions/login", json={"email": "owner@parda.me", "password": "pw"}
            )
        assert login.status_code == 200


class TestRedeemLink:
    async def test_sets_session_cookies_and_returns_the_allow_listed_redirect(self, client, mailer):
        await _request(client, redirect_uri="http://localhost:4204/cv")
        token, _ = _emailed(mailer)

        response = await client.post(f"{BASE}/redeem", json={"token": token})

        assert response.status_code == 200
        assert response.json()["redirect_uri"] == "http://localhost:4204/cv"
        assert response.cookies.get("access_token") == "acc"
        assert response.cookies.get("refresh_token") == "ref"

    async def test_a_redirect_outside_the_allow_list_is_dropped(self, client, mailer):
        await _request(client, redirect_uri="https://evil.example.com/")
        token, _ = _emailed(mailer)

        response = await client.post(f"{BASE}/redeem", json={"token": token})

        assert response.json()["redirect_uri"] is None

    async def test_works_once(self, client, mailer):
        await _request(client)
        token, _ = _emailed(mailer)
        await client.post(f"{BASE}/redeem", json={"token": token})

        again = await client.post(f"{BASE}/redeem", json={"token": token})

        assert again.status_code == 410
        assert again.json()["detail"] == service.LINK_USED
        assert client.create_tokens.await_count == 1

    async def test_using_the_link_uses_up_the_code_too(self, client, mailer, store):
        await _request(client)
        token, code = _emailed(mailer)
        await client.post(f"{BASE}/redeem", json={"token": token})

        response = await client.post(f"{BASE}/redeem-code", json={"request_id": str(store.rows[0].id), "code": code})

        assert response.status_code == 410
        assert response.json()["detail"] == service.LINK_USED

    async def test_expires_after_15_minutes(self, client, mailer, store):
        await _request(client)
        token, _ = _emailed(mailer)
        store.rows[0].expires_at = service._now() - timedelta(seconds=1)

        response = await client.post(f"{BASE}/redeem", json={"token": token})

        assert response.status_code == 410
        assert response.json()["detail"] == service.LINK_EXPIRED

    async def test_expiry_is_15_minutes_from_the_request(self, client, mailer, store):
        await _request(client)
        assert timedelta(minutes=14, seconds=50) < store.rows[0].expires_at - service._now() <= timedelta(minutes=15)

    async def test_unknown_token_is_invalid(self, client):
        response = await client.post(f"{BASE}/redeem", json={"token": "nope"})

        assert response.status_code == 410
        assert response.json()["detail"] == service.LINK_INVALID


class TestRateLimit:
    async def test_requests_are_throttled_per_ip(self, client):
        statuses = [(await _request(client)).status_code for _ in range(6)]

        assert statuses[:5] == [200] * 5
        assert statuses[5] == 429


class TestRedirectAllowList:
    @pytest.mark.parametrize(
        ("environment", "uri", "allowed"),
        [
            ("production", "https://parda.me/x", True),
            ("production", "https://habits.parda.me/stats?x=1#top", True),
            ("production", "http://habits.parda.me/", False),
            ("production", "https://evil-parda.me/", False),
            ("production", "https://parda.me.evil.com/", False),
            ("production", "https://user:pw@parda.me/", False),
            ("production", "http://localhost:4204/", False),
            ("production", None, False),
            ("development", "http://localhost:4204/cv", True),
            ("development", "https://localhost:4204/", False),
            ("development", "https://habits.parda.me/", False),
            ("development", "not a url", False),
        ],
    )
    def test_matches_the_login_apps_allow_list(self, environment, uri, allowed):
        with patch.object(service, "settings", MagicMock(is_production=environment == "production")):
            assert service.is_allowed_redirect_uri(uri) is allowed


class TestPreviewLink:
    async def test_shows_a_masked_email_and_does_not_use_the_link_up(self, client, mailer):
        await _request(client)
        token, _ = _emailed(mailer)

        preview = await client.post(f"{BASE}/preview", json={"token": token})
        redeem = await client.post(f"{BASE}/redeem", json={"token": token})

        assert preview.json() == {"email_hint": "o…@…"}
        assert "access_token" not in preview.cookies
        assert redeem.status_code == 200

    async def test_says_when_the_link_is_used(self, client, mailer):
        await _request(client)
        token, _ = _emailed(mailer)
        await client.post(f"{BASE}/redeem", json={"token": token})

        response = await client.post(f"{BASE}/preview", json={"token": token})

        assert response.status_code == 410
        assert response.json()["detail"] == service.LINK_USED

    async def test_unknown_token_is_invalid(self, client):
        response = await client.post(f"{BASE}/preview", json={"token": "nope"})

        assert response.status_code == 410
        assert response.json()["detail"] == service.LINK_INVALID


class TestRedeemCode:
    async def test_right_code_sets_the_session(self, client, mailer):
        request_id = (await _request(client, redirect_uri="http://localhost:4204/")).json()["request_id"]
        _, code = _emailed(mailer)

        response = await client.post(f"{BASE}/redeem-code", json={"request_id": request_id, "code": code})

        assert response.status_code == 200
        assert response.json()["redirect_uri"] == "http://localhost:4204/"
        assert response.cookies.get("access_token") == "acc"

    async def test_wrong_code_is_rejected_without_a_session(self, client, mailer):
        request_id = (await _request(client)).json()["request_id"]
        _, code = _emailed(mailer)
        wrong = "000000" if code != "000000" else "111111"

        response = await client.post(f"{BASE}/redeem-code", json={"request_id": request_id, "code": wrong})

        assert response.status_code == 400
        assert response.json()["detail"] == service.CODE_WRONG
        assert "access_token" not in response.cookies

    async def test_the_fifth_wrong_code_cancels_the_request(self, client, mailer):
        request_id = (await _request(client)).json()["request_id"]
        _, code = _emailed(mailer)
        wrong = "000000" if code != "000000" else "111111"

        statuses = [
            (await client.post(f"{BASE}/redeem-code", json={"request_id": request_id, "code": wrong})).status_code
            for _ in range(5)
        ]
        right_after = await client.post(f"{BASE}/redeem-code", json={"request_id": request_id, "code": code})

        assert statuses == [400, 400, 400, 400, 410]
        assert right_after.status_code == 410
        assert right_after.json()["detail"] == service.LINK_CANCELLED

    async def test_code_works_once(self, client, mailer):
        request_id = (await _request(client)).json()["request_id"]
        _, code = _emailed(mailer)
        await client.post(f"{BASE}/redeem-code", json={"request_id": request_id, "code": code})

        again = await client.post(f"{BASE}/redeem-code", json={"request_id": request_id, "code": code})

        assert again.status_code == 410
        assert again.json()["detail"] == service.LINK_USED

    async def test_the_id_from_an_unknown_email_never_redeems(self, client):
        request_id = (await _request(client, email="nobody@example.com")).json()["request_id"]

        response = await client.post(f"{BASE}/redeem-code", json={"request_id": request_id, "code": "123456"})

        assert response.status_code == 400
        assert response.json()["detail"] == service.CODE_WRONG


class TestAvailability:
    async def test_available_when_a_mailer_exists(self, client):
        response = await client.get(f"{BASE}/availability")

        assert response.json() == {"available": True}

    async def test_unavailable_in_production_without_smtp_host(self, client):
        from src.main import app

        app.dependency_overrides.pop(get_mailer)
        with patch("src.common.mailer.settings", MagicMock(SMTP_HOST="", is_production=True)):
            availability = await client.get(f"{BASE}/availability")
            refused = await _request(client)

        assert availability.json() == {"available": False}
        assert refused.status_code == 503

    async def test_available_in_development_without_smtp_host_and_the_email_is_logged(self, client, caplog):
        from src.main import app

        app.dependency_overrides.pop(get_mailer)
        caplog.set_level("INFO")
        with patch("src.common.mailer.settings", MagicMock(SMTP_HOST="", is_production=False)):
            availability = await client.get(f"{BASE}/availability")
            await _request(client)

        assert availability.json() == {"available": True}
        assert "/magic-link?token=" in caplog.text

    async def test_available_in_production_with_smtp_host(self, client):
        from src.main import app

        app.dependency_overrides.pop(get_mailer)
        with patch("src.common.mailer.settings", MagicMock(SMTP_HOST="smtp.example.com", is_production=True)):
            availability = await client.get(f"{BASE}/availability")

        assert availability.json() == {"available": True}


class TestCleanup:
    async def test_expired_requests_are_deleted(self, client, mailer, store):
        await _request(client)
        store.rows[0].expires_at = service._now() - timedelta(minutes=1)

        assert await service.delete_expired(AsyncMock()) == 1
        assert store.rows == []
