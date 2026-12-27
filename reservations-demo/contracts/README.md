# Event contracts

The messages Reservations and Payments exchange through RabbitMQ. One golden example per contract and version, shared by both services: `<type>.v<version>.json`. Each message is an envelope (`message_id`, `type`, `version`, `occurred_at`, `data`).

- The **publisher** tests that the event its code builds equals the example.
- The **consumer** tests that its parser reads the example.

So renaming a field on one side without the other, or bumping a version, fails a test. A breaking change gets a new version file next to the old one; consumers ignore versions they don't know.

Every envelope also carries `request_id`: the identifier the gateway gave the request that caused the event (`null` when no request did). Consumers log under it, so one reservation can be followed through every service's logs.
