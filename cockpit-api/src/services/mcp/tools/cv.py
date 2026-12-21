from datetime import UTC
from typing import Any, cast

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations
from redis.asyncio import Redis

from src.services.authorization.permissions.enums import Actions, Features
from src.services.mcp.permissions import requires

READ = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
WEB_READ = ToolAnnotations(readOnlyHint=True, openWorldHint=True)
DESTRUCTIVE_IDEMPOTENT = ToolAnnotations(
    readOnlyHint=False, destructiveHint=True, idempotentHint=True, openWorldHint=False
)

CV_SECTIONS = ["header", "summary", "skills", "achievements", "experience", "education", "projects", "courses"]


def register_cv_tools(mcp: FastMCP) -> None:
    from src.core.config import settings

    def _get_redis() -> Redis:
        from src.services.mcp import server

        # redis_client is set in the app lifespan before any tool runs; its stub type is Redis | None
        return cast(Redis, server.redis_client)

    @mcp.tool(annotations=WEB_READ)
    @requires(Features.CV, Actions.READ)
    async def search_company(query: str) -> Any:
        """Search the web for company culture, values, tech stack, and buzzwords to tailor CV language.

        Returns {results: [...]} with up to 5 Google results as {title, description, url} snippets, not page content.

        Args:
            query: Search query, e.g. 'Stripe engineering culture values tech stack'
        """
        import httpx

        url = "https://google.serper.dev/search"
        headers = {"Content-Type": "application/json", "X-API-KEY": settings.SERPER_API_KEY}
        payload = {"q": query, "num": 5}

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()

        return {
            "results": [
                {"title": item.get("title", ""), "description": item.get("snippet", ""), "url": item.get("link", "")}
                for item in data.get("organic", [])
            ]
        }

    @mcp.tool(annotations=READ)
    @requires(Features.CV, Actions.READ)
    async def get_cv_base_preset() -> Any:
        """Read the user's base CV preset: a dict keyed by section (header, summary, skills, achievements, experience,
        education, projects, courses) holding each section's data; absent sections are omitted."""
        from src.services.redis_store import repository as redis_repo

        redis_client = _get_redis()
        sections: dict[str, Any] = {}
        for section in CV_SECTIONS:
            redis_key = f"base:cv:{section}"
            envelope = await redis_repo.get_key(redis_client, redis_key)
            if envelope is not None:
                sections[section] = envelope.data
        return sections

    @mcp.tool(annotations=READ)
    @requires(Features.CV, Actions.READ)
    async def preview_cv_preset(name: str, sections: dict[str, Any]) -> Any:
        """Preview a tailored CV preset based on the job offer WITHOUT saving it.
        Call this first, show the result to the user, and ask for confirmation before calling save_cv_preset.

        Valid section keys: header, summary, skills, achievements, experience, education, projects, courses.
        Any other key is shown here but dropped on save.

        Args:
            name: Preset name, e.g. 'Stripe - Senior Backend 2026-04-28'
            sections: CV sections dict keyed by the section keys above. Omit sections to exclude them from this preset.
        """
        return {
            "preview": True,
            "preset_name": name,
            "sections": _sanitize_sections(sections),
            "message": "Review the preset above. Confirm to save with save_cv_preset.",
        }

    @mcp.tool(annotations=DESTRUCTIVE_IDEMPOTENT)
    @requires(Features.CV, Actions.CREATE)
    async def save_cv_preset(name: str, sections: dict[str, Any]) -> Any:
        """Save a CV preset to storage. Only call after the user has confirmed the preview from preview_cv_preset.

        The preset ID is a slug of `name`; a name whose slug matches an existing preset overwrites that preset's
        sections, so warn the user before reusing a name. Unknown section keys are dropped.

        Args:
            name: Preset name
            sections: CV sections dict to persist
        """
        from datetime import date, datetime

        from src.services.redis_store import repository as redis_repo
        from src.services.redis_store.schemas import StoreEnvelope, StoreKeyCreate, StoreMeta

        redis_client = _get_redis()
        preset_id = _name_to_id(name)
        sections = _sanitize_sections(sections)
        now = datetime.now(UTC)

        for section_key, data in sections.items():
            if section_key not in CV_SECTIONS:
                continue
            redis_key = f"{preset_id}:cv:{section_key}"
            body = StoreKeyCreate(type="cv_section", tags=["cv", section_key], data=data)
            envelope = StoreEnvelope(
                meta=StoreMeta(
                    key=redis_key, type=body.type, version=1, created_at=now, updated_at=now, tags=body.tags
                ),
                data=data,
            )
            await redis_repo.set_key(redis_client, redis_key, envelope)

        registry_key = "registry:cv:presets"
        existing = await redis_repo.get_key(redis_client, registry_key)
        registry: list[dict] = existing.data if existing and isinstance(existing.data, list) else []
        if not any(p.get("id") == preset_id for p in registry):
            registry.append({"id": preset_id, "label": name, "created_at": date.today().isoformat(), "archived": False})
            body_reg = StoreKeyCreate(type="cv_registry", tags=["cv", "presets"], data=registry)
            envelope_reg = StoreEnvelope(
                meta=StoreMeta(
                    key=registry_key, type=body_reg.type, version=1, created_at=now, updated_at=now, tags=body_reg.tags
                ),
                data=registry,
            )
            await redis_repo.set_key(redis_client, registry_key, envelope_reg)

        return {"success": True, "preset_id": preset_id, "preset_name": name}


def _name_to_id(name: str) -> str:
    import re

    slug = re.sub(r"[^a-z0-9]+", "-", name.lower())
    return slug.strip("-")


def _coerce_str_list(val: Any) -> list[str]:
    if isinstance(val, list):
        return [str(item) for item in val if item is not None]
    if isinstance(val, str) and val.strip():
        return [val]
    return []


def _sanitize_sections(sections: dict[str, Any]) -> dict[str, Any]:
    result: dict[str, object] = {}
    for key, data in sections.items():
        if key in ("summary", "courses"):
            result[key] = _coerce_str_list(data)
        elif key in ("experience", "projects"):
            items = data if isinstance(data, list) else []
            result[key] = [
                {**item, "description": _coerce_str_list(item.get("description", []))}
                if isinstance(item, dict)
                else item
                for item in items
            ]
        elif key in ("skills", "achievements", "education"):
            result[key] = data if isinstance(data, list) else []
        else:
            result[key] = data
    return result
