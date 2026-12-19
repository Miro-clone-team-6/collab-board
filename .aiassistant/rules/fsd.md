---
apply: always
---

# Feature-Sliced Design

Applies to `apps/web/src`. Project differences are in `docs/frontend/fsd.md`.

## Layers
From top to bottom: `_app`, `_pages`, `widgets`, `features`, `entities`, `shared`.
The `processes` layer is deprecated; do not use it.

| Layer | Contains |
|-------|----------|
| `_app` | Providers, global styles, app-wide setup |
| `_pages` | A whole screen: composition, loading and error states |
| `widgets` | Large self-sufficient UI blocks |
| `features` | A user action with business value (sign in, rename a board) |
| `entities` | A business object (user, board) |
| `shared` | UI kit, API client, config, libraries without business knowledge |

## Import rules
- A slice imports only from layers strictly below
- Slices of one layer do not import each other; move the shared part down or compose above
- `shared` and `_app` have no slices: their segments may import each other
- Cross-imports between entities only through `@x`, and as an exception

## Segments
- `ui` — components; `api` — backend calls; `model` — state, schemas, business logic;
  `lib` — helpers of this slice; `config` — constants and flags
- Name by purpose. No `components`, `hooks`, `types`, `utils`, `helpers` folders

## Public API
- A slice is imported only through its `index.ts`
- Export only what other code uses; no `export *`
- Relative imports inside a slice, `@/` between slices and layers
- Never import your own slice through its `index.ts`: it creates cycles
- In `shared`, a separate index per component or library, not one big barrel

## Pragmatism
- Do not create a slice or layer in advance
- Code used in one place may stay there; extract when it is reused

## Check
`pnpm lint:fsd` (Steiger). A passing linter does not prove the slice is in the right layer.

## Sources
- [Layers](https://feature-sliced.design/docs/reference/layers)
- [Public API](https://feature-sliced.design/docs/reference/public-api)
- [FSD with Next.js](https://feature-sliced.design/docs/guides/tech/with-nextjs)
