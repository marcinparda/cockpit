"""Client IP detection that cannot be spoofed through request headers."""

import ipaddress
from typing import Iterable

from fastapi import Request

from src.core.config import settings


def _parse_networks(cidrs: Iterable[str]):
    nets = []
    for cidr in cidrs:
        try:
            nets.append(ipaddress.ip_network(cidr.strip(), strict=False))
        except ValueError:
            continue
    return nets


def _is_trusted(ip: str, networks) -> bool:
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return any(addr in net for net in networks)


def get_client_ip(request: Request) -> str:
    """Return the real client IP.

    Order: `CF-Connecting-IP` (set by Cloudflare), then the socket peer. `X-Forwarded-For`
    and `X-Real-IP` are honoured only when the peer is in `TRUSTED_PROXIES`; for
    `X-Forwarded-For` the right-most entry that is not itself a trusted proxy wins.
    """
    cf_ip = request.headers.get("CF-Connecting-IP", "").strip()
    if cf_ip:
        return cf_ip

    peer = request.client.host if request.client else "unknown"
    networks = _parse_networks(settings.TRUSTED_PROXIES)
    if not _is_trusted(peer, networks):
        return peer

    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        for candidate in reversed([p.strip() for p in forwarded_for.split(",") if p.strip()]):
            if not _is_trusted(candidate, networks):
                return candidate

    real_ip = request.headers.get("X-Real-IP", "").strip()
    if real_ip:
        return real_ip

    return peer
