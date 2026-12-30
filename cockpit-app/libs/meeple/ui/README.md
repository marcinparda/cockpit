# meeple-ui

Presentational Meeple components.

| Component                                                                          | Purpose                                                                                         |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `HelperTable`                                                                      | The home screen: helpers as objects on the mat with wooden labels, one link each                |
| `Mat`, `PaperSheet`, `TableTab`, `WoodButton`, `WoodLink`, `WoodAnchor`            | The "On the table" parts every screen is built from                                             |
| `SettingsView`                                                                     | The Settings paper sheet: sound switch, version, link to Cockpit                                |
| `TimerSetupView`, `TimerPlayView`, `TimerSummaryView`                              | The Turn timer screens                                                                          |
| `DiceSetupView`, `DiceRollView`, `DieFace`, `EventDieFace`                         | The Dice screens and the dice drawn for them                                                    |
| `SpySetupView`, `SpyPassView`, `SpyRoleView`, `SpyDiscussionView`, `SpyRevealView` | The Spy screens (setup, pass the phone, hold-to-see role, discussion, reveal)                   |
| `NarratorGamesView`, `NarratorGameView`, `NarratorArt`                             | The Narrator screens: the games, and one game with its player and the owner's managing controls |
| `DiceStyleButton`, `canUse3D`                                                      | The Wood/Resin/Ink button; whether dice can be thrown in 3D (lazy `DiceTable3D`)                |

Tags: `scope:meeple`, `type:ui`. Pure: imports only `type:ui` and `type:util` libs, never data-access ([ADR 0005](../../../../docs/adr/0005-ui-libs-are-pure-in-every-scope.md)).

## Running unit tests

Run `nx test meeple-ui`.
