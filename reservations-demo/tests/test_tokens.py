import uuid

from app import tokens


def test_a_token_verifies_until_it_expires() -> None:
    user_id = uuid.uuid4()
    token, expires_at = tokens.issue(user_id, "secret", ttl_seconds=60, now=1000)
    assert expires_at == 1060
    assert tokens.verify(token, "secret", now=1059) == user_id
    assert tokens.verify(token, "secret", now=1060) is None


def test_a_tampered_token_does_not_verify() -> None:
    token, _ = tokens.issue(uuid.uuid4(), "secret", ttl_seconds=60, now=1000)
    assert tokens.verify(token + "0", "secret", now=1001) is None
    assert tokens.verify("not.a.token", "secret", now=1001) is None
    assert tokens.verify("", "secret", now=1001) is None
