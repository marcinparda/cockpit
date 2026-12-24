# meeple-ui

Presentational Meeple components.

| Component      | Purpose                                                                 |
| -------------- | ----------------------------------------------------------------------- |
| `HelperGrid`   | Grid of helper cards, one link per entry (`to`, `title`, `description`) |
| `SettingsView` | The Settings screen: sound switch and the App's version                 |

Tags: `scope:meeple`, `type:ui`. Pure: imports only `type:ui` and `type:util` libs, never data-access ([ADR 0005](../../../../docs/adr/0005-ui-libs-are-pure-in-every-scope.md)).

## Running unit tests

Run `nx test meeple-ui`.
