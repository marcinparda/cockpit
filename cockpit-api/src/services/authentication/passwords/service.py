"""Re-export kept for deployed migration a1b2c3d4e5f6 (seed demo users), which imports `hash_password` from
here. Deployed migrations are never changed (docs/standards/backend/migrations.md). New code imports
`passwords.hashing`."""

from src.services.authentication.passwords.hashing import hash_password

__all__ = ["hash_password"]
