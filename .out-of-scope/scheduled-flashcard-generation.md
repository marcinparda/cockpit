# Scheduled flashcard generation

Cockpit does not generate flashcards automatically, whether on a schedule, from a queued Obsidian note, through an API endpoint or through an MCP tool.

## Why this is out of scope

Making flashcards on demand in the Claude app is already the better workflow. The `flashcards` skill turns the current topic or note into a Brainscape-format CSV right away, while the material is fresh.

The proposed pipeline is longer:

- write the points into a dedicated note, with per-point instructions
- wait for a daily job to process them
- collect the generated cards and import them

There is no need to store material for later card generation, so the queue note, the scheduler job and the backend LLM call would add moving parts without saving any effort. Brainscape also has no public import API, so the import step stays manual either way.

## Prior requests

- #98: "feat(api): daily Brainscape flashcard generation from an Obsidian note"
