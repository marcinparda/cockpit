# shared-e2e-login

Test-only library: the login steps and the seeded admin's credentials that the journey tests of every App share (`cockpit-e2e`, `cv-e2e`, `habits-e2e`, `meeple-e2e`, `store-e2e`, `year-goals-e2e`). No App imports it, so none ships it.

`logInAsAdmin(page, { startUrl, landsOn, visible })` opens `startUrl`, fills in and submits the real Login form, waits for `landsOn` and, when given, for `visible` to show.
