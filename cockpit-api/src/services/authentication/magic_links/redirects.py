"""Which redirect URIs a magic link may carry back to the Login App. Pure function, no I/O."""

from urllib.parse import urlsplit

from src.core.config import settings

PRODUCTION_DOMAIN = "parda.me"


def is_allowed_redirect_uri(raw: str | None) -> bool:
    """The same allow-list as the Login App's `resolveRedirectTarget`.

    Production: https on parda.me or a subdomain. Otherwise: http on localhost. No credentials in the URL.
    """
    if not raw:
        return False
    try:
        url = urlsplit(raw)
        hostname = url.hostname
    except ValueError:
        return False
    if url.username or url.password or not hostname:
        return False
    if settings.is_production:
        return url.scheme == "https" and (hostname == PRODUCTION_DOMAIN or hostname.endswith(f".{PRODUCTION_DOMAIN}"))
    return url.scheme == "http" and hostname == "localhost"
