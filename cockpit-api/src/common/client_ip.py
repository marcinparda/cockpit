"""Client IP detection that cannot be spoofed through request headers."""

import ipaddress
from collections.abc import Iterable
from functools import lru_cache
from typing import Union

from fastapi import Request

from src.core.config import settings

Network = Union[ipaddress.IPv4Network, ipaddress.IPv6Network]


@lru_cache(maxsize=8)
def _parse_networks(cidrs: tuple[str, ...]) -> tuple[Network, ...]:
    """Parse trusted-proxy CIDRs once per distinct setting value; invalid entries are skipped."""
    nets: list[Network] = []
    for cidr in cidrs:
        try:
            nets.append(ipaddress.ip_network(cidr.strip(), strict=False))
        except ValueError:
            continue
    return tuple(nets)


def _is_trusted(ip: str, networks: Iterable[Network]) -> bool:
    """True when `ip` is a valid address inside one of `networks`."""
    try:
        addr = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return any(addr in net for net in networks)


def _is_valid_ip(value: str) -> bool:
    """True when `value` parses as an IP address."""
    try:
        ipaddress.ip_address(value)
    except ValueError:
        return False
    return True


def get_client_ip(request: Request) -> str:
    """Return the real client IP.

    A peer outside `TRUSTED_PROXIES` is the client; every forwarded header is ignored. For a
    trusted peer: `CF-Connecting-IP` (set by Cloudflare), then `X-Forwarded-For` (right-most
    entry that is not itself a trusted proxy), then `X-Real-IP`, then the peer.
    """
    peer = request.client.host if request.client else "unknown"
    networks = _parse_networks(tuple(settings.TRUSTED_PROXIES))
    if not _is_trusted(peer, networks):
        return peer

    cf_ip = request.headers.get("CF-Connecting-IP", "").strip()
    if _is_valid_ip(cf_ip):
        return cf_ip

    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        for candidate in reversed([p.strip() for p in forwarded_for.split(",") if p.strip()]):
            if not _is_trusted(candidate, networks):
                return candidate

    real_ip = request.headers.get("X-Real-IP", "").strip()
    if _is_valid_ip(real_ip):
        return real_ip

    return peer
