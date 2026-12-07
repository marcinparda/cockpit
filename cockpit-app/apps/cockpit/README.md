# Cockpit Dashboard

**Status: ✅ Deployment Ready** - Main dashboard application for managing multiple services

A React-based dashboard application providing a central hub for accessing and managing various applications and services within the CockpitApp ecosystem.

## Tech Stack

- **React 19** - Latest React with modern hooks and concurrent features
- **React Query** - Server state management and data synchronization
- **React Router** - Client-side routing for single-page application
- **TypeScript** - Full type safety across components and hooks
- **Vite** - Fast development server and optimized production builds
- **Tailwind CSS** - Utility-first styling with custom design system

## Current Features

### Core Components

- 🏠 **App shell** - Shared `AppShell` (`@cockpit-app/shared-react-ui`) with `appName="Dashboard"` and no nav items
- 👤 **User** - `RequireUser` redirects to Login without a session; `UserMenu` shows the email and Logout once, in the shell
- 📱 **Apps Overview** - App launcher cards (`AppCard` from `@cockpit-app/cockpit-ui`), filtered by Permission

### Architecture Patterns

- **Provider Pattern** - Centralized providers for React Query and routing
- **Shared Components** - Leverages `@cockpit-app/cockpit-ui` library
- **Type-safe API** - Integration with `@cockpit-app/api-types`

## Project Structure

```
apps/cockpit/src/
├── app/
│   ├── app.tsx              # RequireUser + AppShell + UserMenu around the launcher
│   ├── providers.tsx        # React Query and other providers
│   └── apps/
│       └── apps.tsx         # Apps overview page
├── main.tsx                 # Application entry point
└── styles.css               # Global styles and Tailwind imports
```

## Development

### Local Development

```bash
# Start cockpit app in development mode
nx serve cockpit

# Run tests
nx test cockpit

# Lint code
nx lint cockpit

# Type check
nx typecheck cockpit
```

### Production Build

```bash
# Build for production
nx build cockpit

# Preview production build
nx preview cockpit
```

## Integration with Shared Libraries

- **UI Components** - `@cockpit-app/cockpit-ui` holds only the Dashboard's `AppCard`; the frame comes from `AppShell` (`@cockpit-app/shared-react-ui`) and `RequireUser` / `UserMenu` (`@cockpit-app/shared-react-feature`)
- **Data Access** - Leverages `@cockpit-app/shared-react-data-access` for user management
- **API Types** - Type-safe integration via `@cockpit-app/api-types`
- **Common Utilities** - Shared authentication logic from `@cockpit-app/common-shared-data-access`

## Future Development

This dashboard serves as the central control panel for the CockpitApp ecosystem. Planned enhancements include:

- **Service Monitoring** - Real-time status of connected applications
- **User Analytics** - Usage metrics and application insights
- **Admin Controls** - User and application management interfaces
- **Customizable Widgets** - Personalized dashboard components

---

_A modern React dashboard providing centralized access to the CockpitApp ecosystem._
