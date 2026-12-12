# Project Vision

## Overview
Cockpit is a self-hosted personal platform that consolidates Tasks, Budget, Notes and a CV into one Dashboard, and exposes them to external Agents through an MCP server — deployed at home on a Raspberry Pi.

## Current State
- **Status**: Active development — existing apps being extended, infrastructure stable
- **Users**: Single-user (personal productivity platform). The User/Role/Permission model is kept on purpose so multi-user stays possible ([ADR 0002](../../adr/0002-keep-multi-user-model-for-single-owner.md))
- **Tech Stack**: FastAPI + PostgreSQL backend; React frontend on Nx; Docker on Raspberry Pi
- **Architecture**: Fullstack monorepo — clean layer separation, enforced module boundaries, type-safe API bridge

## Purpose
Cockpit exists to replace fragmented third-party tools with a self-hosted, tightly integrated platform. Instead of juggling separate apps for tasks (Vikunja), finance (Actual Budget), and notes, everything is accessible from one interface — owned, controlled, and extensible by the developer.

AI use means external Agents (Claude Code, etc.) calling the API's MCP server, which gives them natural language access to the integrated services. The Agent is not a Cockpit component.

## Goals (Active)
1. **Add features to existing apps** — Extend the Dashboard, CV, Store and Habits Apps with new capabilities
2. **Improve test coverage** — Write unit tests for backend services and frontend components; integrate coverage reporting in CI
3. **Improve observability** — Langfuse Cloud, fed by the Claude Code Stop hook and by the MCP server (one trace per MCP tool call), for AI/LLM observability; structured logging (JSON) and error tracking for application layer
4. **Stabilize and maintain** — Keep the platform reliable; harden error handling; document environment setup

## Evolution
The project started as separate submodules and was recently consolidated into a unified monorepo. The monorepo structure brings shared type safety, unified CI/CD, and cleaner cross-app library sharing.

Next evolution: more MCP tools for external Agents, more integrated services, and a hardened production setup suitable for long-running unattended operation on Raspberry Pi.
