# PR media is attached as `user-attachments` videos

Enforced by: review

Agents prove UI work with video clips in a PR comment. Only videos hosted on GitHub's `user-attachments` play inline in a PR, so that is where clips go. `gh` ≥ 2.99 uploads them with `gh pr comment --attach`; in pickup runs it is authenticated with the bot's classic PAT. Each clip is an H.264 `.mp4` under 10 MB.

Fallback: GIFs committed to an orphan `pr-media` branch and embedded as images.

## Considered options

- **Committed or external `.mp4` links**: rejected. They don't play inline.
- **Actions artifacts and per-PR Pages reports**: rejected. They give links only, not inline playback.
- **Argos, Currents, Chromatic**: rejected. Each is another vendor and another token.

## Consequences

- Attachments are public and can't be deleted (only GitHub Support can), so clips only ever show seeded test data, never real data.
- Local runs need `gh` ≥ 2.99.

## Spike result (#262)

Confirmed in a pickup run, as the bot: `gh pr comment --attach` authenticated with `PICKUP_RUN_PAT` (classic PAT, `repo` scope) posted a `user-attachments` video on PR #271. The ADR stands; the fallback is not needed.

Runner tooling as found on `ubuntu-latest`:

- `gh` 2.106.0, already ≥ 2.99. No install needed.
- `ffmpeg`: not preinstalled. Installed for the run with `sudo apt-get install -y ffmpeg` (8.0.1), which worked.

`gh` prints a GraphQL scope warning after the post (the PAT lacks `read:org`), but the comment and attachment are created.
