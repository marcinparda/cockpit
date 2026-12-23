"""Magic link endpoints through the ASGI client, with a fake mailer and an in-memory request store."""

import asyncio
import hmac
import re
from datetime import timedelta
from itertools import count
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import UUID, uuid4

import pytest
from fastapi import BackgroundTasks, HTTPException, Response
from httpx import ASGITransport, AsyncClient

from src.common.mailer import FakeMailer, get_mailer
from src.services.authentication.magic_links import redirects, service
from src.services.authentication.magic_links.decoys import Decoys
from src.services.authentication.magic_links.repository import CodeAttempt
from src.services.authentication.sessions import service as sessions_service
from src.tests.factories import make_user

_ips = count(1)
BASE = "/api/v1/authentication/sessions/magic-link"
USER_AGENT = "TestBrowser/1.0"


class InMemoryRepository:
    """Stands in for magic_links.repository: same functions, a list instead of Postgres.

    Each function first yields to the event loop, as a query would, so parallel callers interleave.
    Like a single SQL statement, each one then runs whole.
    """

    def __init__(self):
        self.rows: list[SimpleNamespace] = []

    def __getattribute__(self, name):
        attribute = super().__getattribute__(name)
        if not asyncio.iscoroutinefunction(attribute):
            return attribute

        async def after_io(*args, **kwargs):
            await asyncio.sleep(0)
            return await attribute(*args, **kwargs)

        return after_io

    async def create(self, db, user_id, token_hash, code_hash, redirect_uri, expires_at):
        row = SimpleNamespace(
            id=uuid4(),
            user_id=user_id,
            token_hash=token_hash,
            code_hash=code_hash,
            code_attempt_count=0,
            redirect_uri=redirect_uri,
            expires_at=expires_at,
            is_used=False,
            is_cancelled=False,
            created_at=service._now(),
        )
        self.rows.append(row)
        return row

    async def get_by_id(self, db, request_id):
        return self._find(request_id)

    def _find(self, request_id):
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
        row = self._find(request_id)
        if row.is_used or row.is_cancelled:
            return False
        row.is_used = True
        return True

    async def take_code_attempt(self, db, request_id, max_attempts):
        row = self._find(request_id)
        if not row or row.code_attempt_count >= max_attempts:
            return None
        row.code_attempt_count += 1
        return CodeAttempt(row.code_attempt_count, row.is_used, row.is_cancelled, row.expires_at)

    async def cancel(self, db, request_id):
        self._find(request_id).is_cancelled = True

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


@pytest.fixture(autouse=True)
def decoys():
    """Fresh decoys per test: the service's own outlive a test."""
    fresh = Decoys(lifetime=timedelta(minutes=service.EXPIRY_MINUTES), max_per_window=service.MAX_EMAILS_PER_WINDOW)
    with patch.object(service, "decoys", fresh):
        yield fresh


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


async def _request_id(client, email="owner@parda.me") -> str:
    return (await _request(client, email=email)).json()["request_id"]


def _wrong_code(mailer: FakeMailer) -> str:
    """A code that none of the emails sent so far holds."""
    sent = " ".join(email.text for email in mailer.sent)
    return next(code for code in ("000000", "111111", "222222") if code not in sent)


async def _redeem_code(client, request_id, code):
    return await client.post(f"{BASE}/redeem-code", json={"request_id": request_id, "code": code})


def _answer(response) -> tuple[int, str]:
    return response.status_code, response.json()["detail"]


# Every way a request answers: the emailed User's, and those of addresses that get no email.
KINDS = ["active user", "unknown address", "inactive user", "past the cap"]


async def _request_id_of(kind: str, client, user, mailer) -> str:
    """A request_id as `kind` gets it; past the cap means the 4th request for the User in the window."""
    if kind == "unknown address":
        return await _request_id(client, email="nobody@example.com")
    if kind == "inactive user":
        user.is_active = False
    if kind == "past the cap":
        for _ in range(service.MAX_EMAILS_PER_WINDOW):
            await _request(client)
    return await _request_id(client)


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
        with patch.object(redirects, "settings", MagicMock(is_production=environment == "production")):
            assert redirects.is_allowed_redirect_uri(uri) is allowed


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
        request_id = await _request_id(client, email="nobody@example.com")

        response = await _redeem_code(client, request_id, "123456")

        assert _answer(response) == (400, service.CODE_WRONG)

    async def test_an_id_that_was_never_issued_is_a_wrong_code(self, client):
        response = await _redeem_code(client, str(uuid4()), "123456")

        assert _answer(response) == (400, service.CODE_WRONG)

    async def test_parallel_guesses_check_no_more_than_five_codes(self, client, mailer):
        request_id = UUID(await _request_id(client))
        _, code = _emailed(mailer)
        guesses = [_wrong_code(mailer)] * 9 + [code]

        with patch.object(service.hmac, "compare_digest", wraps=hmac.compare_digest) as compare:
            outcomes = await asyncio.gather(
                *(service.redeem_code(AsyncMock(), request_id, guess, Response()) for guess in guesses),
                return_exceptions=True,
            )

        assert compare.call_count == service.MAX_WRONG_CODES
        assert [(o.status_code, o.detail) for o in outcomes if isinstance(o, HTTPException)] == [
            (400, service.CODE_WRONG)
        ] * 4 + [(410, service.LINK_CANCELLED)] * 6
        assert client.create_tokens.await_count == 0


class TestEveryRequestIdAnswersAlike:
    """Codes tried against a request_id must not show whether its address got an email."""

    @pytest.mark.parametrize("kind", KINDS)
    async def test_the_fifth_wrong_code_cancels_and_it_stays_cancelled(self, kind, client, user, mailer):
        request_id = await _request_id_of(kind, client, user, mailer)
        wrong = _wrong_code(mailer)

        answers = [_answer(await _redeem_code(client, request_id, wrong)) for _ in range(7)]

        assert answers == [(400, service.CODE_WRONG)] * 4 + [(410, service.LINK_CANCELLED)] * 3

    @pytest.mark.parametrize("kind", ["active user", "unknown address", "inactive user"])
    async def test_a_newer_request_cancels_the_older_one(self, kind, client, user, mailer):
        older = await _request_id_of(kind, client, user, mailer)
        await _request_id_of(kind, client, user, mailer)

        response = await _redeem_code(client, older, _wrong_code(mailer))

        assert _answer(response) == (410, service.LINK_CANCELLED)

    @pytest.mark.parametrize("email", ["owner@parda.me", "nobody@example.com"])
    async def test_a_request_past_the_cap_cancels_nothing(self, email, client, mailer):
        ids = [await _request_id(client, email=email) for _ in range(service.MAX_EMAILS_PER_WINDOW + 1)]

        answers = [_answer(await _redeem_code(client, request_id, _wrong_code(mailer))) for request_id in ids]

        assert answers == [(410, service.LINK_CANCELLED)] * 2 + [(400, service.CODE_WRONG)] * 2

    @pytest.mark.parametrize("kind", KINDS)
    async def test_expires_after_15_minutes(self, kind, client, user, mailer):
        request_id = await _request_id_of(kind, client, user, mailer)
        later = service._now() + timedelta(minutes=service.EXPIRY_MINUTES, seconds=1)

        with patch.object(service, "_now", return_value=later):
            response = await _redeem_code(client, request_id, _wrong_code(mailer))

        assert _answer(response) == (410, service.LINK_EXPIRED)

    @pytest.mark.parametrize("kind", KINDS)
    async def test_after_the_cleanup_it_is_unknown(self, kind, client, user, mailer):
        request_id = await _request_id_of(kind, client, user, mailer)
        later = service._now() + timedelta(minutes=service.EXPIRY_MINUTES, seconds=1)

        with patch.object(service, "_now", return_value=later):
            await service.delete_expired(AsyncMock())
            response = await _redeem_code(client, request_id, _wrong_code(mailer))

        assert _answer(response) == (400, service.CODE_WRONG)


class TestEmailIsSentAfterTheAnswer:
    async def test_the_answer_is_ready_before_the_email_is_sent(self, client, mailer, user):
        tasks = BackgroundTasks()
        with patch.object(service.users_service, "get_user_by_email", AsyncMock(return_value=user)):
            answer = await service.request_link(AsyncMock(), mailer, tasks, "owner@parda.me", None, "1.2.3.4", "UA")

        assert answer.detail == service.REQUESTED_DETAIL
        assert mailer.sent == []

        await tasks()

        assert len(mailer.sent) == 1

    async def test_a_failing_mailer_is_logged_and_the_answer_is_unchanged(self, client, caplog):
        failing = MagicMock(send=AsyncMock(side_effect=OSError("SMTP down")))
        from src.main import app

        app.dependency_overrides[get_mailer] = lambda: failing

        response = await _request(client)

        assert response.status_code == 200
        assert response.json()["detail"] == service.REQUESTED_DETAIL
        assert "Sending the magic link email failed" in caplog.text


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
