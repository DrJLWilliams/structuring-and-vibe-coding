# Architecture: organize by feature, not by file type

This layout follows [bulletproof-react](https://github.com/alan2207/bulletproof-react) by Alan Alickovic
(MIT). Read its [project structure guide](https://github.com/alan2207/bulletproof-react/blob/master/docs/project-structure.md)
for the reasoning. bulletproof-react calls feature folders `features/`; we call them `domains/`. Pick
one name and use it everywhere.

```
src/
  app/                  # app shell: routes/pages, providers, router (framework-specific)
  domains/              # one folder per feature: most code lives here
    billing/
      api/              # API calls and data hooks for this feature
      components/       # React components for this feature
      hooks/            # React hooks for this feature
      stores/           # state for this feature
      types/            # types for this feature
      utils/            # pure functions for this feature
  shared/               # used by 2+ features: components/ hooks/ lib/ types/ utils/ config/
  engine/               # (optional) pure calculation core, no UI imports
```

A feature only needs the subfolders it actually uses.

## Imports flow one way

```
shared  →  domains  →  app
```

- **`app/`** may import from `domains/` and `shared/`.
- **A domain** may import from `shared/` and from itself, **never from another domain**. Compose
  features together in `app/`, or move the common code down into `shared/`.
- **`shared/`** imports from nothing above it.

The starter ESLint config enforces all three. It reads the folder names under `src/domains/`, so a new feature folder is covered as soon as it exists.

## Where does new code go?

| Question | Location |
|---|---|
| Specific to one feature? | `src/domains/<feature>/` |
| Used by 2 or more features? | `src/shared/` |
| A route, page or global provider? | `src/app/` |
| A React component? | `<feature>/components/` |
| A hook? | `<feature>/hooks/` |
| An API call? | `<feature>/api/` |
| A pure function? | `<feature>/utils/` |
| Business math? | the calculation layer (`src/engine/` or the feature's `utils/`) |

## Rules

- **Never create a root-level junk drawer** (`src/misc/`, `src/helpers/`, a second `utils/`). If it's
  shared, it goes in `shared/`; if it isn't, it goes in its feature.
- **Import files directly; avoid barrel `index.ts` files** that re-export a whole feature. They hurt
  tree-shaking in Vite and hide where code really lives (bulletproof-react's current advice).
- **Use path aliases** (`@domains/*`, `@shared/*`, `@app/*`) instead of `../../../..`.
- A framework folder that must live elsewhere (Next.js's root `app/`) is a documented exception, not a
  precedent.
