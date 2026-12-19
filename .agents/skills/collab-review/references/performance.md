# Performance

Frontend only. Static analysis, plus profiling when a browser or MCP tool is available.
Do not quote numbers you have not measured.

## Core checks
Order by impact: waterfalls and bundle first, micro-optimizations last.

### 1. Waterfalls
- Independent requests run in parallel (`Promise.all`, parallel queries)
- `await` only in the branch that needs the result
- `Suspense` / `loading.tsx` so one slow request does not block the screen

### 2. Bundle
- Unused imports; tree-shaking opportunities
- Heavy modules (editor, canvas, charts) loaded with `next/dynamic`
- `"use client"` boundary as low as possible
- Large third-party barrels listed in `optimizePackageImports`
- FSD slices keep their `index.ts`; in `shared` import the concrete file or component index

### 3. Rendering
- State lives next to where it is used; no context that changes often and wraps the app
- React Compiler is not enabled: use `memo`, `useMemo`, `useCallback` only for a measured cost
- Long lists virtualized or with `content-visibility`
- Zustand: select the smallest slice, not the whole store

### 4. Memory
- Event listeners, timers, sockets, subscriptions and object URLs cleaned up
- No unbounded module-level caches

### 5. Network
- Payload size: pagination, only needed fields
- `staleTime` set deliberately; avoid refetch on every mount
- Images through `next/image` with dimensions; fonts through `next/font`

### 6. Algorithms and data structures
- O(n²)+ in hot paths (canvas events, sync patches)
- `Map`/`Set` for repeated lookups

## Targets
Core Web Vitals, 75th percentile:

| Metric | Target |
|--------|--------|
| LCP | ≤2.5s |
| INP | ≤200ms |
| CLS | ≤0.1 |

Bundle budget is not agreed yet: compare `next build` output before and after the change.

## Report format
```
## 📊 Performance Report

### 🔴 Critical (fix now)
- [File:Line] Issue
  Impact: ... (measured or estimated — say which)
  Fix: ...

### 🟡 Medium
- [File:Line] Issue
  Gain: ... | Trade-off: ...

### 🟢 Nice to have
- [File:Line] Micro-optimization

### ⚡ Quick wins
1. ...
2. ...

### 📈 Summary
- Bundle: X → Y KB (-Z%)
- Complexity: O(n²) → O(n log n)
```

## MCP workflow (when available)
1. Static analysis → findings + assumptions
2. Browser performance profile / memory snapshot → real metrics
3. Validate assumptions with data
4. Report with evidence

## Skip analysis for
- `@perf-ignore` comments
- Dev-only code (HMR, debug utils)
- One-time initialization

## Sources
- [Core Web Vitals](https://web.dev/articles/vitals)
- [Vercel React Best Practices](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-best-practices)
