"""Which audio a recording is: told from its first bytes, never from the type the browser sent."""

from typing import Literal, NamedTuple

Container = Literal["mpeg", "mp4", "wav", "ogg", "webm", "flac"]


class AudioFormat(NamedTuple):
    """The type stored for an extension, and the container its bytes must show."""

    content_type: str
    container: Container


_EXTENSIONS: dict[str, AudioFormat] = {
    ".mp3": AudioFormat("audio/mpeg", "mpeg"),
    ".aac": AudioFormat("audio/aac", "mpeg"),
    ".m4a": AudioFormat("audio/mp4", "mp4"),
    ".mp4": AudioFormat("audio/mp4", "mp4"),
    ".3gp": AudioFormat("audio/3gpp", "mp4"),
    ".wav": AudioFormat("audio/wav", "wav"),
    ".ogg": AudioFormat("audio/ogg", "ogg"),
    ".oga": AudioFormat("audio/ogg", "ogg"),
    ".opus": AudioFormat("audio/ogg", "ogg"),
    ".webm": AudioFormat("audio/webm", "webm"),
    ".flac": AudioFormat("audio/flac", "flac"),
}

ACCEPTED = sorted(_EXTENSIONS)


def _container(head: bytes) -> Container | None:
    if head.startswith(b"ID3") or (len(head) > 1 and head[0] == 0xFF and head[1] & 0xE0 == 0xE0):
        return "mpeg"  # MP3 frames or ADTS AAC, optionally behind an ID3 tag
    if head[4:8] == b"ftyp":
        return "mp4"
    if head.startswith(b"RIFF") and head[8:12] == b"WAVE":
        return "wav"
    if head.startswith(b"OggS"):
        return "ogg"
    if head.startswith(b"\x1a\x45\xdf\xa3"):
        return "webm"
    if head.startswith(b"fLaC"):
        return "flac"
    return None


def audio_type(extension: str, data: bytes) -> str | None:
    """The type to store for a file with this extension and these bytes, or None when it is not that audio."""
    expected = _EXTENSIONS.get(extension)
    if expected is None or _container(data[:16]) != expected.container:
        return None
    return expected.content_type
