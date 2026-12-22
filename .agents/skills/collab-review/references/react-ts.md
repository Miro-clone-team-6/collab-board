# React and TypeScript

## Key Principles

- Function components and hooks only
- Type all props, callbacks and hook results
- Components and hooks are pure; side effects run outside render
- Biome is the linter and formatter, not ESLint or Prettier

## Components

- One component, one responsibility; split when markup and logic are hard to read together
- Props are a named type; no `React.FC`
- Prefer composition (`children`, slots) over many boolean props
- Never define a component inside another component
- Never call a component as a function
- Use components from `@packages/ui` before writing a new one

## Hooks

- Call hooks at the top level, before any early return
- Custom hooks start with `use`, do one thing and return a typed object
- Do not wrap a single library call in a hook without adding meaning

## State and Effects

- Derive values during render; do not mirror props in state
- Reset state with `key`, not with an Effect
- Logic caused by a user action goes into the event handler
- `useEffect` only to synchronize with an external system, with cleanup
- External stores are read with `useSyncExternalStore` or the store's own hook
- Never mutate props or state
- Use discriminated unions for states that exclude each other

## Forms

- Show field errors next to fields; keep the input after a failed submit
- Block double submit with the mutation's `isPending`
- Labels, `aria-invalid` and error text for every field

## TypeScript

- Avoid `any`; use `unknown` and narrow it
- No non-null assertion (`!`) and no `as` to silence an error
- `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on: handle `undefined` explicitly
- Return types on exported functions
- `as const` for constant sets; no repeated string literals for codes and keys

## Readability

- Verb for functions, noun for variables, `is`/`has` for booleans
- Max 3 levels of nesting; prefer early return
- Comments only for "why"
- Move a complex condition or an async call out of `if` into a semantically named variable
- Prefer explicit control flow over clever chaining
- Skip wrapper functions that add no logic of their own and are not there to name a non-trivial condition
- Skip abstractions without a second user or a clear reason
- Simple predicates and justified wrappers are fine: the goal is lower cognitive load, not more lines

## Sources

- [Rules of React](https://react.dev/reference/rules)
- [You Might Not Need an Effect](https://react.dev/learn/you-might-not-need-an-effect)
