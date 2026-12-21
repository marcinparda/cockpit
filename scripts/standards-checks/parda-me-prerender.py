#!/usr/bin/env python3
"""ADR 0010: parda.me prerenders with SSR off, and nginx answers unknown paths with a real 404."""

import re

from standards_lib import ROOT, finish, rel

failures: list[str] = []

config = ROOT / "cockpit-app/apps/parda-me/react-router.config.ts"
config_text = re.sub(r"//.*", "", config.read_text())
if not re.search(r"\bssr:\s*false\b", config_text):
    failures.append(f"{rel(config)}: must set `ssr: false`")
if not re.search(r"\bprerender\b", config_text):
    failures.append(f"{rel(config)}: must configure `prerender`")

nginx = ROOT / "cockpit-app/apps/parda-me/nginx/parda-me.conf"
nginx_text = re.sub(r"#.*", "", nginx.read_text())
if "try_files $uri $uri/index.html =404" not in nginx_text:
    failures.append(f"{rel(nginx)}: `location /` must use `try_files $uri $uri/index.html =404`")
if "/index.html;" in nginx_text.replace("$uri/index.html", ""):
    failures.append(f"{rel(nginx)}: no SPA fallback to /index.html")
if "error_page 404 /__spa-fallback.html" not in nginx_text:
    failures.append(f"{rel(nginx)}: a 404 must serve `/__spa-fallback.html`")

finish("parda-me-prerender", failures)
