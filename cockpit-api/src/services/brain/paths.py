"""Vault path safety: every user-supplied path goes through here."""

import os
from collections.abc import Iterator
from pathlib import Path

from src.services.brain.errors import BrainError

TRASH_DIR = ".trash"
INDEX_DIR = ".index"


def _invalid(path: str, reason: str) -> BrainError:
    """Build the `invalid_path` error for `path` with a human-readable reason."""
    return BrainError("invalid_path", f"Invalid path {path!r}: {reason}", {"path": path, "reason": reason})


def normalize_rel(path: str) -> str:
    """Validate a vault-relative path and return it normalized with forward slashes and `.md` suffix."""
    if not isinstance(path, str) or not path.strip():
        raise _invalid(str(path), "empty path")
    if "\x00" in path:
        raise _invalid(path, "NUL byte")
    p = path.replace("\\", "/")
    if p.startswith("/") or (len(p) > 1 and p[1] == ":"):
        raise _invalid(path, "absolute paths are not allowed")
    parts = [s for s in p.split("/") if s not in ("", ".")]
    if not parts:
        raise _invalid(path, "empty path")
    for seg in parts:
        if seg == "..":
            raise _invalid(path, "'..' traversal is not allowed")
        if seg.startswith("."):
            raise _invalid(
                path, f"hidden/system folder or file {seg!r} is not allowed (.git, .obsidian, .trash, .index)"
            )
    rel = "/".join(parts)
    if not rel.endswith(".md"):
        rel += ".md"
    return rel


def normalize_folder(folder: str) -> str:
    """Validate a folder prefix. Returns '' for the vault root."""
    f = (folder or "").replace("\\", "/").strip()
    if f.startswith("/") or "\x00" in f:
        raise _invalid(folder, "absolute paths are not allowed")
    parts = [s for s in f.split("/") if s not in ("", ".")]
    for seg in parts:
        if seg == ".." or seg.startswith("."):
            raise _invalid(folder, "traversal or hidden folders are not allowed")
    return "/".join(parts)


def resolve_note(root: str, path: str) -> tuple[Path, str]:
    """Return (absolute file path, normalized rel path); rejects symlink escapes."""
    rel = normalize_rel(path)
    real_root = Path(os.path.realpath(root))
    full = real_root / rel
    real_full = Path(os.path.realpath(full))
    try:
        real_full.relative_to(real_root)
    except ValueError:
        raise _invalid(path, "resolves outside the notes root (symlink escape)")
    return full, rel


def iter_note_files(root: str) -> Iterator[tuple[Path, str]]:
    """Yield (abs path, rel path) of every *.md in the vault; skips dot-dirs and escaping symlinks."""
    real_root = os.path.realpath(root)
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith("."))
        for name in sorted(filenames):
            if not name.endswith(".md") or name.startswith("."):
                continue
            full = os.path.join(dirpath, name)
            if os.path.islink(full):
                target = os.path.realpath(full)
                if not (target == real_root or target.startswith(real_root + os.sep)):
                    continue
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            yield Path(full), rel


def iter_unwritable(root: str) -> Iterator[str]:
    """Yield rel paths (`.` for the root) the Brain writes to but this process can't.

    Covers the root, every non-hidden folder, `.trash/` and `.index/`, the notes in them and the index files.
    Other hidden folders (`.git`, `.obsidian`, ...), non-note files and symlinks are not the Brain's and are skipped.
    """
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        rel_dir = os.path.relpath(dirpath, root).replace(os.sep, "/")
        at_root = rel_dir == "."
        in_index = rel_dir == INDEX_DIR or rel_dir.startswith(INDEX_DIR + "/")
        if not os.access(dirpath, os.W_OK | os.X_OK):
            yield rel_dir
        dirnames[:] = sorted(
            d
            for d in dirnames
            if not os.path.islink(os.path.join(dirpath, d))
            and (not d.startswith(".") or (at_root and d in (TRASH_DIR, INDEX_DIR)))
        )
        for name in sorted(filenames):
            full = os.path.join(dirpath, name)
            if os.path.islink(full):
                continue
            is_brain_file = in_index or (name.endswith(".md") and not name.startswith("."))
            if is_brain_file and not os.access(full, os.W_OK):
                yield name if at_root else f"{rel_dir}/{name}"
