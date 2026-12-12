---
name: pr-evidence
description: "Put proof on an open PR: clips of the journey tests (or of the changed screens) and screenshots of the changed screens in one Journeys comment, compared with the issue's designs. Use after /pr opens the PR, when review rounds changed the code, or when the user asks for PR videos or screenshots."
---

Post one **Journeys** comment on a PR: video of each journey path, screenshots of the changed screens. A PR whose issue lists no Journeys but whose diff changes a screen still gets video: a **screen walk** of each changed screen. `$ARGUMENTS` is the PR number (default: the PR of the current branch) and optionally the App (default: the one the diff touches).

Media goes up as `user-attachments` videos ([ADR 0008](../../../docs/adr/0008-pr-media-via-user-attachments.md)). Attachments are public and can't be deleted, so only seeded test data ever appears on screen. Tiers and run commands: [`docs/standards/testing/test-writing.md`](../../../docs/standards/testing/test-writing.md).

## 1. Check the tools

Run `gh --version` and `ffmpeg -version`. `gh` must be ≥ 2.99 (`--attach` arrived there) and `ffmpeg` present.

Done when both pass. When one fails, stop and print which tool, the version found and the version needed; post nothing.

## 2. Collect the Journeys

Take the journeys from the issue's Agent Brief (latest one) or ticket body: **Journeys** under Test seams. Map each path to its spec file by name and tier suffix, in the App's `<app>-e2e` project.

Done when each path has its spec file and tier.

**No Journeys.** When the diff changes a screen, write one throwaway **screen walk** per changed screen instead: a Playwright spec that logs in with seeded data (as the `<app>-e2e` login helpers do, e.g. `apps/store-e2e/src/login.ts`), opens the screen and uses each control the diff changed (pick values, open menus, save), one `test.step` per action. Name it `<screen>.walk.spec.ts`. When the diff changes no screen either, post nothing and report that the PR has no visual change.

## 3. Record the clips

A journey test fills an input in one frame and a mocked API answers in the next, so a plain recording flashes past: the reviewer can't see what was typed or clicked. The recording config paces and captions every action instead.

1. Write a throwaway `playwright.video.config.ts` beside the App's `playwright.config.ts`: import the base config, spread it, set `outputDir` to a fresh directory under `<scratchpad>`, and in `use`:

```ts
viewport: { width: 1280, height: 720 },
video: {
  mode: 'on',
  size: { width: 1280, height: 720 }, // the default shrinks the clip to fit 800x800
  show: {
    actions: { duration: 1000, position: 'top-right' }, // captions each action and holds it 1 s
    test: { level: 'step', position: 'top-left' },
  },
},
```

   Screen walks: put the config and the walk specs in `cockpit-app/` instead (the App may have no e2e project), with `testDir: '.'`, `testMatch: '*.walk.spec.ts'`, the `use` block above and no base config to spread.
   Delete every throwaway file when the run ends.
2. Run the journey tests with it: `cd cockpit-app && npx nx e2e <app>-e2e -- --config=playwright.video.config.ts` (Nx runs Playwright from the project folder, so the path is relative to it). Run each tier. An E2E tier needs a fresh stack first: `make e2e-stack` (it wipes the local dev volumes; that data is disposable, so run it without asking); a Mocked E2E tier mocks the API and needs none. Screen walks run with `cd cockpit-app && npx playwright test --config=playwright.video.config.ts`, against `make e2e-stack` and the App's dev servers started as in step 4. When Playwright reports a missing browser, run `npx playwright install --with-deps chromium` once.
3. Each test leaves a `video.webm` in its `outputDir` folder, named after the test. Convert every one into `<scratchpad>/clips/<journey>-<success|failure>.mp4` (a screen walk: `<scratchpad>/clips/<screen>.mp4`), holding the last frame 2 s so the final screen is readable:

```
ffmpeg -y -i video.webm -vf tpad=stop_mode=clone:stop_duration=2 -c:v libx264 -pix_fmt yuv420p -movflags +faststart -an <name>.mp4
```

4. A clip over 10 MB is re-encoded with a higher `-crf` (start at 28) and `scale=-2:720` appended to the `-vf` chain until it fits.

Done when every journey path, or every changed screen without Journeys, has an `.mp4` under 10 MB that captions each action and ends on a held final screen, and every journey test passed. A failing journey test is a failing PR: stop, report it, post nothing. A failing screen walk is a broken walk: fix the walk, or report the screen as broken.

## 4. Screenshots

Start the App's dev servers (the Playwright `webServer` entries show how) and log in with seeded data. For each screen the diff changed, capture a PNG at desktop (1280 wide) and mobile (390 wide), plus light and dark where the screen has both themes. Playwright's `page.screenshot` in a throwaway script under `<scratchpad>` does it. Skip screenshots when the diff changes no screen.

Done when each changed screen has its PNGs, named `<screen>-<width>-<theme>.png`.

## 5. Compare with the designs

Find designs on the issue and its parent: attached images, mockups, Claude Design links. Judge each screenshot against its design by eye: layout, spacing, hierarchy, missing or extra elements, responsiveness. Fix each difference in the code, commit, re-capture and judge again.

Done when each screenshot matches its design on those five points, or no design exists. State in the comment which screens had a design.

## 6. Post the comment

Write `<scratchpad>/journeys-comment.md`:

- `## Journeys` heading.
- Per journey, a `### <journey name>` heading. Under it the success clip then the failure clip, each **alone in its own paragraph**, labelled with its path and tier (`Success path (E2E):`, `Failure path (Mocked E2E):`) on the line above, then a placeholder paragraph (`CLIP1`, `CLIP2`, ...).
- `### Screenshots`: each PNG labelled with screen, width and theme, then a placeholder (`SHOT1`, ...).
- Without Journeys: per changed screen, a `### <screen>` heading with its clip labelled `Screen walk:`, then the screenshots part.

`gh pr comment <pr> --body-file <scratchpad>/journeys-comment.md --attach <file> ...` (one `--attach` per clip and screenshot, absolute paths) appends every attachment at the end of the body, so it does not fill the placeholders. Post it, then read the comment with `gh api repos/marcinparda/cockpit/issues/<pr>/comments`, take each `user-attachments` URL, and PATCH the comment body with `gh api -X PATCH repos/marcinparda/cockpit/issues/comments/<id> -F body=@<file>`: each placeholder becomes its bare clip URL (it plays inline) or `![name](url)` for a PNG, and the appended URLs are dropped. `gh` may print a GraphQL scope warning after the post; the comment is still created. `gh` uploads at most 16 attachments per comment and drops the rest silently: count the URLs against the files, and upload each missing file through a throwaway comment (`gh pr comment <pr> --body-file <tmp> --attach <file>`), take its URL, then delete that comment with `gh api -X DELETE repos/marcinparda/cockpit/issues/comments/<id>`.

Done when the comment shows the clips and screenshots in that order.

## 7. Supersede the previous comment

When an earlier Journeys comment by the bot exists (review rounds changed the code), post the new one first, then edit the old one to the single line `Superseded by <link to the new comment>`, with `gh api -X PATCH repos/marcinparda/cockpit/issues/comments/<id> -f body=...`. Attachments stay on GitHub; the edit only drops them from the page.

Done when exactly one Journeys comment carries media, and every older one is that single superseded line.
