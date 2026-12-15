# UI-кит

Общие компоненты и тема лежат в `packages/ui`. Каталог на Storybook —
`apps/storybook`. Документ для тех, кто добавляет кнопку, поле или оболочку
в `apps/web`, а не собирает экран с нуля.

Запуск каталога — в [README `apps/storybook`](../../apps/storybook/README.md).
Цвета и Tailwind — в [стилях](styling.md). Куда класть код экрана — в [FSD](fsd.md).

## Границы

```text
packages/ui          примитивы и составные без роутов
apps/storybook       Storybook, без бизнес-логики
apps/web/src/widgets экраны: Link, данные, фичи
```

`packages/ui` не импортирует `apps/`. Виджеты импортируют кит по пути
`@packages/ui/components`.

Компонент кита — папка `packages/ui/src/components/<kebab-case>/`:
`Button.tsx` и `Button.stories.tsx`. Публичный экспорт — `packages/ui/src/components/index.ts`
и поле `exports` в `packages/ui/package.json`.

## Взять компонент в web

1. Импортировать из публичного пути пакета, не из `src/` напрямую.

   ```tsx
   import { Button } from "@packages/ui/components";
   ```

   Условный пример составного импорта:

   ```tsx
   import { Navbar, NavbarActions } from "@packages/ui/components";
   ```

2. Если нужен `"use client"`, поставить его на виджет или фичу в `apps/web`,
   а не размазывать по киту без нужды. Клиентские примитивы Base UI
   (`Avatar`, `Checkbox`) уже помечены в ките.

3. Цвета и отступы — токенами темы (`bg-primary`, `text-muted-foreground`),
   не произвольным `zinc`. Сборка классов — через `cn` из пакета `cn`.

Иконки в приложении — `lucide-react` в `apps/web`. В ките иконка передаётся слотом
(`children`, `startIcon`, `endAction`), кроме встроенных индикаторов и контролов (`Alert`, `Badge`, `Button`, `Checkbox`, `ColorPicker`, `Dialog`, `PasswordInput`, `Select`, `Spinner`, `Toast`).

## Добавить компонент в кит

1. Создать папку `packages/ui/src/components/<имя>/` с `Component.tsx`
   и `Component.stories.tsx`. Заголовок истории: `UI/<Имя>`.
2. Реэкспортировать компонент из `packages/ui/src/components/index.ts`.
3. Если нужен новый цвет темы — три места в
   `packages/ui/src/styles/globals.css`, как в [стилях](styling.md).
4. Проверить: `pnpm dev:storybook` показывает историю;
   `pnpm typecheck` и `pnpm lint` проходят.

Сценарий продукта (навигация, создание доски) остаётся виджетом или фичей
в `apps/web`, даже если визуально совпадает с историей кита.
