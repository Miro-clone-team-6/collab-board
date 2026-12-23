# Каталог UI-кита

Storybook для компонентов `@packages/ui`. Истории лежат рядом с компонентами
в `packages/ui/src/components/**/*.stories.tsx`. Конфиг каталога —
`apps/storybook/.storybook/`.

## Запустить каталог

Нужны Node из `.nvmrc` и зависимости из корня: `pnpm install`.

1. Запустить Storybook из корня репозитория:

   ```bash
   pnpm dev:storybook
   ```

2. Открыть http://localhost:6006.

В панели Theme переключается светлая и тёмная тема (класс `.dark` на `html`).

## Собрать статику

```bash
pnpm build:storybook
```

Результат — `apps/storybook/storybook-static`.

Как устроены компоненты и как их брать в `apps/web` — в
[UI-ките](../../docs/frontend/ui-kit.md). Токены темы — в
[стилях](../../docs/frontend/styling.md).
