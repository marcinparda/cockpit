# CockpitApp

A React monorepo built with Nx: five React 19 applications sharing libraries and a type-safe API integration.

## 🚀 Applications

- **[Cockpit Dashboard](apps/cockpit/README.md)** - React + React Query (✅ **Deployment Ready**)
- **[Login System](apps/login/README.md)** - React (✅ **Deployment Ready**)
- **[CV Portfolio](apps/cv/README.md)** - React + Redis store (✅ **Deployment Ready**)
- **[Habits](../docs/projects/habits/README.md)** - React + React Query habit tracker
- **[Store](../docs/projects/store/README.md)** - React + React Query key-value store browser

### Component Documentation

- **Storybook** - UI component library docs for `@cockpit-app/shared-react-ui` (port 4207)

## 🔗 External Services (Raspberry Pi)

Self-hosted services running on Raspberry Pi via Docker. Not part of this codebase — see READMEs for API integration reference.

- **TwoDo** — [Vikunja](https://vikunja.io) task management. REST API + JWT auth + OpenAPI spec.
- **Budget** — [Actual Budget](https://actualbudget.org) personal finance. Node.js API (`@actual-app/api`).

## Architecture

### Monorepo Structure

```
cockpit-app/
├── apps/                    # Applications
│   ├── cockpit/           # React Dashboard
│   ├── cv/                # React Portfolio
│   ├── habits/            # React Habit tracker
│   ├── login/             # React Auth
│   └── store/             # React Redis Store admin UI
├── libs/                   # Shared Libraries
│   ├── shared/
│   │   ├── types/api-types # Auto-generated OpenAPI types
│   │   ├── ui/react        # React UI components
│   │   ├── data-access/    # Shared data layers (common + React)
│   │   ├── feature/react   # Shared React features (auth guards, user menu)
│   │   └── utils/          # Shared utilities
```

### Module Boundaries & Future-Proofing

The architecture follows domain-driven design principles with clear separation of concerns:

- **Shared UI library** - React components reused across apps
- **Specialized data-access layers** - Business logic separation
- **Auto-generated API types** - Type-safe integration across all apps
- **Domain-specific libraries** - Ready for microservices extraction

_Future: Nx module boundaries will be enforced to maintain architectural integrity._

## Technology Stack

### Frontend Framework

- **React 19** - Modern hooks, React Query for state management

### Build & Development

- **Nx 24** - Monorepo management, build caching, task orchestration
- **Vite 6** - Fast builds and HMR across all applications
- **TypeScript 5.8** - Strict mode enabled, comprehensive type safety
- **TailwindCSS 4** - Utility-first styling with custom configurations

### API Integration

- **OpenAPI TypeScript Generation** - Auto-generated from live API specification
- **Type-safe HTTP clients** - Shared React Query data-access layers
- **Centralized API types** - Shared across all applications (`@cockpit-app/api-types`)

## Development

### Quick Start

```bash
# Install dependencies
npm install

# Start all applications in development
npm start

# Start specific application
nx serve cockpit
```

### API Type Management

```bash
# Update API types from live specification
npm run update:types

# Generate types from OpenAPI specification
npm run generate:types

# Fetch latest OpenAPI spec
npm run fetch-openapi

# Validate generated types
npm run validate:types
```

### Core Commands

```bash
# Build all projects
npm run build

# Watch mode for builds (development)
npm run watch

# Run tests
npm test

# Lint all projects
nx run-many -t lint

# Type check all projects
nx run-many -t typecheck

# Storybook (react-ui component docs)
nx run react-ui:storybook
```

## Testing Strategy

Current implementation includes unit and end-to-end tests:

- **React**: Vitest + React Testing Library
- **E2E**: Playwright

_Planned: Migration to testing pyramid structure as applications mature from "move fast, break things" to production-ready._

## Deployment

### Development

Local development uses Nx serve commands with hot reload and fast builds via Vite.

### Production

Docker containerization with multi-stage builds for optimized production images.

**Raspberry Pi Deployment Showcase:**

- Repository: [nx-docker-rpi-deployment](https://github.com/marcinparda/nx-docker-rpi-deployment)
- Article: [Nx Docker RPi Deployment Guide](https://www.parda.me/blog/nx-docker-rpi-deployment/)

Each application includes its own Dockerfile with production-optimized builds.

## Documentation

- **API Documentation** - Auto-generated from OpenAPI specification
- **Architecture Decisions** - Documented in individual project READMEs
- **Development Workflows** - Nx-powered task orchestration and caching

## Key Features

- **Type Safety First** - End-to-end TypeScript with auto-generated API types
- **Shared Libraries** - Apps reuse UI, data-access and feature libraries
- **Developer Experience** - Fast builds, hot reload, comprehensive tooling
- **Production Ready** - Docker deployment, testing infrastructure
- **Scalable Architecture** - Ready for DDD/microservices transition

---

_Built with modern development practices and architectural patterns for scalable, maintainable web applications._
