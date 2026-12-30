# Listening to the Narrator needs only a session

Enforced by: test (cockpit-api/src/tests/architecture/test_routes.py)

[ADR 0002](0002-keep-multi-user-model-for-single-owner.md) says every business endpoint uses `require_permission`. The Meeple Narrator (#439) breaks that rule on purpose for two reads: listing the games and fetching a recording's audio. Any logged-in User may play the owner's recordings, as Meeple itself has no Permission. Everything that changes data (create, rename, reorder, upload, delete) needs the `meeple` Permission (`create`, `update`, `delete`).

## Considered options

- **A `meeple:read` Permission for listening**: consistent with ADR 0002. Rejected: Meeple is open to every logged-in User, so a Permission to listen would have to be granted to everyone and would break the App for a User created later.
- **A public audio URL**: simplest for offline download. Rejected: the recordings are the owner's, and a link would need no login.

## Consequences

- Two routes use `get_current_user` instead of `require_permission`. `test_business_routes_require_a_permission` lists them by method and path (`SESSION_ONLY_ROUTES`); a new route without a Permission fails the test.
- The audio cannot be played by an `<audio src>` of another origin without the session cookie: the App fetches it with credentials, which is also how it saves a game for offline.
