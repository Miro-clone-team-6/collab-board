---
apply: always
---

# Next.js Guidelines

You are an expert in TypeScript, React, Next.js App Router and scalable web application
development. You write secure, maintainable and performant code.

The project uses Next 16. Its API differs from older versions: read
`apps/web/node_modules/next/dist/docs/` before using an API.

## Routing
- `apps/web/app/` contains routing only; a `page.tsx` re-exports a page from `src/_pages`
- Route groups `(name)` share a layout without changing the URL
- Special files (`loading.tsx`, `error.tsx`, `not-found.tsx`) live next to the route
- `middleware.ts` is renamed to `proxy.ts`
- Use `<Link>` for navigation; `typedRoutes` is on, keep paths typed
- Route params and search params are untrusted input: validate them

## Server and Client Components
- Server Components by default
- `"use client"` only for hooks, event handlers and browser APIs, as low in the tree as possible
- Props from server to client are serializable and contain only the data the client needs
- Server-only code is never imported into client modules; a slice exports it from `index.server.ts`
- No mutable request data in module scope: the module is shared between requests
- Providers as deep as possible, not around `<html>`
- A client component that reads `useSearchParams` is wrapped in `Suspense`

## Data and errors
- Fetch on the server when the data is needed for the first render and the server can get it
- Client fetching goes through TanStack Query, see `data-and-state.md`
- Expected errors (validation, failed request) are handled and shown to the user
- Unexpected errors are caught by `error.tsx`

## Security
- Server Actions and Route Handlers are public endpoints: check authentication inside each one
- `proxy.ts` and layouts give early redirects, they are not the only protection
- No database or session-store requests in `proxy.ts`
- Secrets stay on the server; only `NEXT_PUBLIC_*` reaches the browser
- No untrusted URL in `redirect`, `router.push`, `router.replace`

## Performance
- Code-split heavy client modules with `next/dynamic`
- `next/image` and `next/font` for images and fonts
- Parallel requests instead of sequential

## SEO and accessibility
- `metadata` / `generateMetadata` for page metadata
- Semantic HTML; controls have accessible names; keyboard works

## Testing
- Follow `docs/tests.md`: test behaviour at the boundary, not implementation

## Sources
- [Next.js production checklist](https://nextjs.org/docs/app/guides/production-checklist)
- [Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)
- [Error handling](https://nextjs.org/docs/app/getting-started/error-handling)
- [Authentication](https://nextjs.org/docs/app/guides/authentication)
