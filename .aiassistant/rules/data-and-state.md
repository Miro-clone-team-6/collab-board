---
apply: always
---

# Data and State

## Where state lives

| State | Tool |
|-------|------|
| Server data | TanStack Query |
| Local UI state | `useState` / `useReducer` |
| Client state shared by distant components | Zustand |
| Shareable view state (filters, tab) | URL |

Server data is not copied to `useState`, Context or Zustand.

## Requests
- `fetch` only in `shared/api` and `api` segments (Biome blocks it elsewhere)
- One shared client: base path, credentials, token, 401 refresh, error type
- Responses are parsed with schemas from `packages/contracts`
- API functions know nothing about React

## TanStack Query
- Describe a query once with `queryOptions`: key and `queryFn` together
- The key contains everything the `queryFn` depends on; keys go from general to specific
- Pass `signal` to the request
- Know the defaults: data is stale at once, 3 retries, 5 minutes in cache.
  The project's `QueryProvider` changes some of them
- Changes go through `useMutation`; then invalidate or update the affected keys
- Handle `isPending`, `isError` and data; an error state offers a retry
- On logout or user change, remove the previous user's cache

## Zustand
- Store only client state; keep stores small, one per domain
- Read through selectors
- A module-level store is shared between requests on the server: use it only for
  browser-only state written from handlers and effects. For state with server data,
  create the store per request in a provider
- No `persist` for tokens or personal data

## Zod
- Schemas of HTTP requests and responses live in `packages/contracts`, used by web and API
- `safeParse` for input from users and the network
- Field errors via `z.flattenError`, custom texts via the `error` option; no manual issue walking
- UI texts do not go into shared contracts

## Errors
- One error type with `status`, `code` and field issues
- Decide by `code`, not by the message text; use the status only when there is no code
- Codes are declared once in `packages/contracts`
- One table maps codes to texts; an unknown error still shows a text
- Network errors and 5xx do not sign the user out

## Sources
- [TanStack Query: important defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)
- [TanStack Query: queryOptions](https://tanstack.com/query/v5/docs/eslint/prefer-query-options)
- [Zustand with Next.js](https://zustand.docs.pmnd.rs/learn/guides/nextjs)
