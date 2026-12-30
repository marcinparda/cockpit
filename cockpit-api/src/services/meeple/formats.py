"""Which audio a recording is: told from its first bytes, never from the type the browser sent."""

# The stored type for each accepted extension, and the container its bytes must show.
_EXTENSIONS: dict[str, tuple[str, str]] = {
    ".mp3": ("audio/mpeg", "mpeg"),
    ".aac": ("audio/aac", "mpeg"),
    ".m4a": ("audio/mp4", "mp4"),
    ".mp4": ("audio/mp4", "mp4"),
    ".3gp": ("audio/3gpp", "mp4"),
    ".wav": ("audio/wav", "wav"),
    ".ogg": ("audio/ogg", "ogg"),
    ".oga": ("audio/ogg", "ogg"),
    ".opus": ("audio/ogg", "ogg"),
    ".webm": ("audio/webm", "webm"),
    ".flac": ("audio/flac", "flac"),
}

ACCEPTED = sorted(_EXTENSIONS)


def _container(head: bytes) -> str | None:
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
    if expected is None or _container(data[:16]) != expected[1]:
        return None
    return expected[0]
