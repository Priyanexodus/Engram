/**
 * Engram Template Registry
 *
 * Templates provide pre-built CLAUDE.md, .claudeignore, and
 * engram.config.json for common project types.
 */

export interface ProjectTemplate {
  name: string;
  description: string;
  claudeMd: string;
  claudeIgnore: string;
  config: {
    modules: Array<{ name: string; path: string; description: string }>;
    languages: string[];
    ignore: string[];
    memory: { claudeMdPath: string; autoSync: boolean };
  };
}

// ─── Base Template ───────────────────────────────────────────────────

const baseTemplate: ProjectTemplate = {
  name: 'base',
  description: 'Generic project template',
  claudeMd: `# {{PROJECT_NAME}} — Project Context

> Managed by Engram. Run \`engram memory sync\` to update.

## Architecture

- **Project structure**: Describe your project's high-level architecture here
- **Key modules**: List your main modules and their responsibilities

## Decisions

- **Add decisions here**: Document architectural and technical decisions as they are made

## Conventions

- **Code style**: Describe your team's coding conventions
- **Naming**: Document naming patterns used in this project
- **File organization**: How files and directories are structured

## Module Ownership

- **Add ownership**: Document who owns which modules

## Context

- **Project goal**: What this project aims to achieve
- **Current phase**: What phase of development the project is in
`,
  claudeIgnore: `# Dependencies
node_modules/
vendor/
venv/
.venv/

# Build output
dist/
build/
out/
.next/
__pycache__/

# Engram data
.engram/

# IDE
.vscode/
.idea/

# Environment
.env
.env.*

# Large files
*.min.js
*.bundle.js
*.map
*.lock
package-lock.json
`,
  config: {
    modules: [],
    languages: ['typescript', 'javascript', 'python'],
    ignore: [],
    memory: { claudeMdPath: './CLAUDE.md', autoSync: true },
  },
};

// ─── Next.js Template ────────────────────────────────────────────────

const nextjsTemplate: ProjectTemplate = {
  name: 'nextjs',
  description: 'Next.js App Router project',
  claudeMd: `# {{PROJECT_NAME}} — Project Context

> Managed by Engram. Run \`engram memory sync\` to update.

## Architecture

- **Framework**: Next.js with App Router
- **Rendering**: Server Components by default, Client Components only when interactivity is needed
- **Styling**: [CSS Modules / Tailwind / styled-components — update this]
- **State management**: React Server Components for server state, [zustand/jotai — update] for client state
- **Data fetching**: Server Components with async/await, no useEffect for data loading
- **API routes**: Route Handlers in app/api/ directory

## Decisions

- **App Router over Pages Router**: Using the App Router for better server component support and layouts
- **Server Components first**: Default to Server Components; add 'use client' only for interactivity

## Conventions

- **File naming**: kebab-case for files and directories
- **Component exports**: Default export for page components, named exports for shared components
- **Server vs Client**: Mark client components with 'use client' directive at top of file
- **Route organization**: Group related routes with (group) folders
- **Loading states**: Use loading.tsx for route-level loading UI
- **Error handling**: Use error.tsx for route-level error boundaries
- **Metadata**: Export metadata object from page.tsx or use generateMetadata

## Module Ownership

- **app/**: Route definitions and page components
- **components/**: Shared React components
- **lib/**: Utility functions and shared logic
- **public/**: Static assets

## Context

- **Project goal**: [Describe what this project does]
- **Current phase**: Initial development
`,
  claudeIgnore: `# Dependencies
node_modules/

# Build output
.next/
out/
dist/

# Engram data
.engram/

# IDE
.vscode/
.idea/

# Environment
.env
.env.*

# Generated
*.min.js
*.map
package-lock.json
next-env.d.ts
`,
  config: {
    modules: [
      { name: 'app', path: 'app', description: 'Next.js App Router pages and layouts' },
      { name: 'components', path: 'components', description: 'Shared React components' },
      { name: 'lib', path: 'lib', description: 'Utility functions and shared logic' },
      { name: 'public', path: 'public', description: 'Static assets' },
    ],
    languages: ['typescript', 'javascript'],
    ignore: ['.next/**', 'out/**'],
    memory: { claudeMdPath: './CLAUDE.md', autoSync: true },
  },
};

// ─── Python API Template ─────────────────────────────────────────────

const pythonApiTemplate: ProjectTemplate = {
  name: 'python-api',
  description: 'Python API project (FastAPI/Flask)',
  claudeMd: `# {{PROJECT_NAME}} — Project Context

> Managed by Engram. Run \`engram memory sync\` to update.

## Architecture

- **Framework**: [FastAPI / Flask — update this]
- **Database**: [PostgreSQL / SQLite / MongoDB — update this]
- **ORM**: [SQLAlchemy / Prisma / none — update this]
- **Auth**: [JWT / OAuth2 / session — update this]
- **Async**: [asyncio / sync — update this]

## Decisions

- **API style**: RESTful with consistent resource naming
- **Validation**: Pydantic models for request/response validation

## Conventions

- **File naming**: snake_case for all Python files
- **Module structure**: Domain-driven with clear separation of concerns
- **Type hints**: Required on all function signatures
- **Docstrings**: Google-style docstrings on all public functions
- **Error handling**: Custom exception classes in exceptions.py
- **Testing**: pytest with fixtures, minimum 80% coverage target

## Module Ownership

- **api/**: Route definitions and endpoint handlers
- **models/**: Data models and Pydantic schemas
- **services/**: Business logic layer
- **tests/**: Test suite

## Context

- **Project goal**: [Describe what this API does]
- **Current phase**: Initial development
`,
  claudeIgnore: `# Python
__pycache__/
*.py[cod]
*.egg-info/
.eggs/

# Virtual environments
venv/
.venv/
env/

# Build
dist/
build/

# Engram data
.engram/

# IDE
.vscode/
.idea/

# Environment
.env
.env.*

# Data
*.db
*.sqlite3
`,
  config: {
    modules: [
      { name: 'api', path: 'api', description: 'Route definitions and endpoint handlers' },
      { name: 'models', path: 'models', description: 'Data models and schemas' },
      { name: 'services', path: 'services', description: 'Business logic layer' },
      { name: 'tests', path: 'tests', description: 'Test suite' },
    ],
    languages: ['python'],
    ignore: ['__pycache__/**', 'venv/**', '.venv/**'],
    memory: { claudeMdPath: './CLAUDE.md', autoSync: true },
  },
};

// ─── Registry ────────────────────────────────────────────────────────

const templates: Record<string, ProjectTemplate> = {
  base: baseTemplate,
  nextjs: nextjsTemplate,
  'python-api': pythonApiTemplate,
};

export function getTemplate(name: string): ProjectTemplate | undefined {
  return templates[name];
}

export function listTemplates(): ProjectTemplate[] {
  return Object.values(templates);
}
