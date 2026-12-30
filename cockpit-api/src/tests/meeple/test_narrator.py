"""The Narrator's endpoints: managing needs the `meeple` Permission, listening only a session."""

import io
import struct
import wave
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient

from src.services.meeple import storage

BASE = "/api/v1/meeple/narrator/games"


def beep() -> bytes:
    """A generated test sound: a tenth of a second of silence."""
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as sound:
        sound.setnchannels(1)
        sound.setsampwidth(2)
        sound.setframerate(8000)
        sound.writeframes(struct.pack("<800h", *([0] * 800)))
    return buffer.getvalue()


async def make_game(client: AsyncClient, name: str = "Catan") -> dict:
    response = await client.post(BASE, json={"name": name})
    assert response.status_code == 201
    return response.json()


async def upload(client: AsyncClient, game_id: str, filename: str = "intro.wav", content=None, kind="audio/wav"):
    return await client.post(
        f"{BASE}/{game_id}/recordings",
        files={"file": (filename, beep() if content is None else content, kind)},
    )


async def test_owner_uploads_two_recordings_and_they_list_in_order(api, recordings_dir: Path):
    game = await make_game(api.client)

    await upload(api.client, game["id"], "first.wav")
    response = await upload(api.client, game["id"], "second.wav")

    assert response.status_code == 201
    games = (await api.client.get(BASE)).json()
    assert [r["name"] for r in games[0]["recordings"]] == ["first", "second"]
    assert len(list(recordings_dir.iterdir())) == 2


async def test_a_recording_keeps_the_duration_the_browser_measured(api):
    game = await make_game(api.client)

    response = await api.client.post(
        f"{BASE}/{game['id']}/recordings",
        files={"file": ("intro.wav", beep(), "audio/wav")},
        data={"duration_seconds": "14.2"},
    )

    assert response.status_code == 201
    assert response.json()["recordings"][0]["duration_seconds"] == 14.2


async def test_a_recording_without_a_measured_duration_has_none(api):
    game = await make_game(api.client)

    response = await upload(api.client, game["id"])

    assert response.json()["recordings"][0]["duration_seconds"] is None


@pytest.mark.parametrize("duration", ["0", "-3", "21601", "long"])
async def test_an_impossible_duration_is_rejected_and_nothing_is_added(api, recordings_dir: Path, duration: str):
    game = await make_game(api.client)

    response = await api.client.post(
        f"{BASE}/{game['id']}/recordings",
        files={"file": ("intro.wav", beep(), "audio/wav")},
        data={"duration_seconds": duration},
    )

    assert response.status_code == 422
    assert (await api.client.get(BASE)).json()[0]["recordings"] == []
    assert not recordings_dir.exists() or list(recordings_dir.iterdir()) == []


async def test_a_user_plays_a_recording_without_any_permission(api):
    game = await make_game(api.client)
    recording = (await upload(api.client, game["id"])).json()["recordings"][0]
    listener = api.as_user(api.make_user())

    listed = await listener.get(BASE)
    audio = await listener.get(f"{BASE}/{game['id']}/recordings/{recording['id']}/audio")

    assert listed.status_code == 200
    assert audio.status_code == 200
    assert audio.content == beep()
    assert audio.headers["content-type"] == "audio/wav"


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("POST", BASE),
        ("PATCH", f"{BASE}/00000000-0000-0000-0000-000000000001"),
        ("DELETE", f"{BASE}/00000000-0000-0000-0000-000000000001"),
        ("PUT", f"{BASE}/00000000-0000-0000-0000-000000000001/order"),
        ("POST", f"{BASE}/00000000-0000-0000-0000-000000000001/recordings"),
        ("PATCH", f"{BASE}/00000000-0000-0000-0000-000000000001/recordings/00000000-0000-0000-0000-000000000002"),
        ("DELETE", f"{BASE}/00000000-0000-0000-0000-000000000001/recordings/00000000-0000-0000-0000-000000000002"),
    ],
)
async def test_a_user_without_the_permission_cannot_manage(api, method, path):
    listener = api.as_user(api.make_user())

    response = await listener.request(method, path, json={"name": "x", "recording_ids": []})

    assert response.status_code == 403


async def test_requests_without_a_session_are_rejected(api):
    from src.main import app

    app.dependency_overrides.pop(
        __import__("src.services.authentication.dependencies", fromlist=["x"]).get_current_user
    )
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as anonymous:
        listing = await anonymous.get(BASE)
        creating = await anonymous.post(BASE, json={"name": "Catan"})

    assert listing.status_code == 401
    assert creating.status_code == 401


async def test_a_file_that_is_not_audio_is_rejected_and_nothing_is_added(api, recordings_dir: Path):
    game = await make_game(api.client)

    response = await upload(api.client, game["id"], "notes.txt", b"hello", "text/plain")
    disguised = await upload(api.client, game["id"], "notes.mp3", b"hello", "text/plain")

    assert response.status_code == 415
    assert "audio" in response.json()["detail"].lower()
    assert disguised.status_code == 415
    assert (await api.client.get(BASE)).json()[0]["recordings"] == []
    assert not recordings_dir.exists() or list(recordings_dir.iterdir()) == []


async def test_audio_is_recognised_by_its_bytes_not_by_the_type_the_browser_sent(api):
    game = await make_game(api.client)

    response = await upload(api.client, game["id"], "intro.wav", kind="application/octet-stream")

    assert response.status_code == 201
    recording = response.json()["recordings"][0]
    audio = await api.client.get(f"{BASE}/{game['id']}/recordings/{recording['id']}/audio")
    assert audio.headers["content-type"] == "audio/wav"


async def test_a_file_that_claims_to_be_audio_but_is_not_is_rejected(api, recordings_dir: Path):
    game = await make_game(api.client)

    renamed = await upload(api.client, game["id"], "notes.mp3", b"just some text", "audio/mpeg")
    mismatched = await upload(api.client, game["id"], "intro.flac", kind="audio/flac")

    assert renamed.status_code == 415
    assert mismatched.status_code == 415
    assert (await api.client.get(BASE)).json()[0]["recordings"] == []
    assert not recordings_dir.exists() or list(recordings_dir.iterdir()) == []


@pytest.mark.parametrize(
    ("filename", "head"),
    [
        ("a.mp3", b"ID3\x04\x00"),
        ("a.mp3", b"\xff\xfb\x90\x00"),
        ("a.aac", b"\xff\xf1\x50\x80"),
        ("a.m4a", b"\x00\x00\x00\x20ftypM4A "),
        ("a.ogg", b"OggS\x00\x02"),
        ("a.opus", b"OggS\x00\x02"),
        ("a.webm", b"\x1a\x45\xdf\xa3\x01"),
        ("a.flac", b"fLaC\x00"),
    ],
)
async def test_each_accepted_format_is_recognised(api, filename: str, head: bytes):
    game = await make_game(api.client)

    response = await upload(api.client, game["id"], filename, head + b"\x00" * 64, "application/octet-stream")

    assert response.status_code == 201


async def test_a_file_over_the_size_limit_is_rejected(api, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(storage, "MAX_RECORDING_BYTES", 100)
    game = await make_game(api.client)

    response = await upload(api.client, game["id"], content=b"0" * 101)

    assert response.status_code == 413
    assert (await api.client.get(BASE)).json()[0]["recordings"] == []


async def test_recordings_are_renamed_reordered_and_deleted(api, recordings_dir: Path):
    game = await make_game(api.client)
    await upload(api.client, game["id"], "a.wav")
    first, second = (await upload(api.client, game["id"], "b.wav")).json()["recordings"]

    renamed = await api.client.patch(f"{BASE}/{game['id']}/recordings/{first['id']}", json={"name": "Rules"})
    reordered = await api.client.put(f"{BASE}/{game['id']}/order", json={"recording_ids": [second["id"], first["id"]]})
    deleted = await api.client.delete(f"{BASE}/{game['id']}/recordings/{second['id']}")

    assert renamed.status_code == 200
    assert [r["name"] for r in reordered.json()["recordings"]] == ["b", "Rules"]
    assert deleted.status_code == 204
    assert [r["name"] for r in (await api.client.get(BASE)).json()[0]["recordings"]] == ["Rules"]
    assert len(list(recordings_dir.iterdir())) == 1


async def test_an_order_that_misses_a_recording_is_rejected(api):
    game = await make_game(api.client)
    await upload(api.client, game["id"])

    response = await api.client.put(f"{BASE}/{game['id']}/order", json={"recording_ids": []})

    assert response.status_code == 422


async def test_deleting_a_game_removes_its_files(api, recordings_dir: Path):
    game = await make_game(api.client)
    await upload(api.client, game["id"])

    response = await api.client.delete(f"{BASE}/{game['id']}")

    assert response.status_code == 204
    assert (await api.client.get(BASE)).json() == []
    assert list(recordings_dir.iterdir()) == []


async def test_a_game_is_renamed_and_an_unknown_one_is_not_found(api):
    game = await make_game(api.client)

    renamed = await api.client.patch(f"{BASE}/{game['id']}", json={"name": "Carcassonne"})
    missing = await api.client.patch(f"{BASE}/00000000-0000-0000-0000-000000000009", json={"name": "x"})

    assert renamed.json()["name"] == "Carcassonne"
    assert missing.status_code == 404


GAME = f"{BASE}/00000000-0000-0000-0000-000000000001"
RECORDING = f"{GAME}/recordings/00000000-0000-0000-0000-000000000002"
# Each managing route, the action of the `meeple` Permission it needs, and its answer once that is held
# (unknown ids give 404, which shows the check was passed).
MANAGING_ROUTES = [
    ("create", "POST", BASE, 201),
    ("update", "PATCH", GAME, 404),
    ("delete", "DELETE", GAME, 404),
    ("create", "POST", f"{GAME}/recordings", 404),
    ("update", "PUT", f"{GAME}/order", 404),
    ("update", "PATCH", RECORDING, 404),
    ("delete", "DELETE", RECORDING, 404),
]
ACTIONS = ["create", "update", "delete"]


async def _manage(client: AsyncClient, method: str, path: str):
    if path.endswith("/recordings"):
        return await client.post(path, files={"file": ("intro.wav", beep(), "audio/wav")})
    return await client.request(method, path, json={"name": "x", "recording_ids": []})


@pytest.mark.parametrize(("action", "method", "path", "allowed"), MANAGING_ROUTES)
async def test_each_managing_route_is_open_with_its_own_action(api, action, method, path, allowed):
    manager = api.as_user(api.make_user(), permissions={("meeple", action)})

    response = await _manage(manager, method, path)

    assert response.status_code == allowed


@pytest.mark.parametrize(
    ("held", "method", "path"),
    [(held, method, path) for action, method, path, _ in MANAGING_ROUTES for held in ACTIONS if held != action],
)
async def test_each_managing_route_is_closed_with_only_another_action(api, held, method, path):
    manager = api.as_user(api.make_user(), permissions={("meeple", held)})

    response = await _manage(manager, method, path)

    assert response.status_code == 403


async def test_deleting_a_recording_closes_the_gap_in_the_order(api):
    game = await make_game(api.client)
    for name in ("a.wav", "b.wav", "c.wav"):
        first = (await upload(api.client, game["id"], name)).json()["recordings"][0]

    await api.client.delete(f"{BASE}/{game['id']}/recordings/{first['id']}")

    remaining = api.store.games[0].recordings
    assert [(r.name, r.position) for r in remaining] == [("b", 0), ("c", 1)]


async def test_a_failed_save_leaves_no_file_and_no_recording(
    api, recordings_dir: Path, monkeypatch: pytest.MonkeyPatch
):
    game = await make_game(api.client)

    def broken_save(recording_id, extension, data) -> None:
        recordings_dir.mkdir(parents=True, exist_ok=True)
        storage.path_of(recording_id, extension).write_bytes(data[:10])
        raise OSError("disk full")

    monkeypatch.setattr(storage, "save", broken_save)

    response = await upload(api.client, game["id"])

    assert response.status_code == 500
    assert (await api.client.get(BASE)).json()[0]["recordings"] == []
    assert not recordings_dir.exists() or list(recordings_dir.iterdir()) == []
