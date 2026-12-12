# Spec Kit

Как устроен Spec-Driven Development в `collab-board`, как установить Spec Kit локально, подключить AI-агента и вести разработку через версионируемые спецификации.

## Spec-Driven Development в проекте

Spec-Driven Development (SDD) переносит фиксацию решений из промптов в версионируемые артефакты Git. Инструмент **опционален** и используется на усмотрение разработчика: сборка, тесты и CI от него не зависят.

- Общий контекст в Git: спеки, планы и задачи хранятся рядом с кодом, поэтому другой разработчик или новая сессия агента читают те же требования и ограничения. После слияния PR папка `specs/<id>/` не переписывается и остаётся историей конкретного изменения; для новой доработки создаётся новая спецификация, а актуальное описание системы поддерживается в `docs/` и в коде.
- Защита от дрейфа контекста: все этапы опираются на конституцию проекта `.specify/memory/constitution.md`, которая задаёт архитектурные и процессные ограничения.
- Проверка до генерации кода: разработчик проверяет `spec.md` и `plan.md` до запуска `/speckit-implement`. Отдельный PR на согласование спеки и плана не обязателен — предварительное ревью (например, через Draft PR) рекомендательно только для крупных или архитектурно спорных задач. В обычном процессе `specs/<id>/` попадает в один PR вместе с кодом.

Ветвление и подготовка PR остаются в [Pull Request](pull-request.md): здесь описан только процесс работы со спецификациями.

## Хранение в репозитории и общая база

Репозиторий разделяет общую базу знаний команды и локальное состояние окружения разработчика.

| Путь | Статус в Git | Назначение |
| --- | --- | --- |
| `.specify/memory/constitution.md` | Общий | Конституция проекта с обязательными правилами |
| `.specify/templates/` | Общий | Шаблоны спецификаций, планов, задач и чеклистов |
| `.specify/scripts/python/` | Общий | Кроссплатформенные скрипты пайплайна (`--script py`) |
| `specs/<NNN-name>/` | Общий (в PR фичи) | Спека, исследования, контракты, чеклисты и задачи фичи |
| `.agents/`, `.claude/`, `.codex/`, `.cursor/` | Локальный | Промпты и скиллы конкретного AI-агента |
| `.specify/feature.json` | Локальный | Указатель на текущую директорию `specs/<NNN-name>/` |
| `.specify/integration.json`, `init-options.json` | Локальный | Выбранный агент и параметры локальной инициализации |
| `.specify/integrations/*.manifest.json` | Локальный | Манифесты установленных интеграций агентов |

Папка `specs/<NNN-name>/` отвязана от имени Git-ветки через `.specify/feature.json`, поэтому несколько разработчиков могут вести параллельные фичи без конфликтов именования. Для изолированных запусков нескольких агентов путь задают через `SPECIFY_FEATURE_DIRECTORY`, а флаг `SPECIFY_FEATURE_NO_PERSIST=1` запрещает перезапись `.specify/feature.json`.

Номер Issue и имя каталога в `specs/` определяются **автоматически** из текущей Git-ветки по правилу из `.specify/memory/constitution.md` (плоский `lowercase-kebab-case`, префикс ветки до `/` отбрасывается):

- Ветка с номером Issue (`feat/47-user-profile`) → `specs/047-user-profile/` (передавать номер вручную не нужно).
- Ветка без номера Issue (`feat/user-profile`) → `specs/<NNN>-user-profile/` (автонумерация; при желании номер можно указать явно).
- Ветка `develop` или `main` → агент запрашивает опциональный номер Issue или использует стандартное `specs/<NNN>-<short-name>/`.

Каталоги `.specify/` и `specs/` исключены из проверки ссылок в `.remarkignore` и из форматирования в `biome.json`.

## Установить Spec Kit и подключить агента

Для работы используются Python-скрипты (`--script py`), поэтому достаточно Python 3.11+ и менеджера `uv`.

1. Установить `uv` и `specify-cli` на macOS или Linux:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git@v1.5.0
```

2. Установить `uv` и `specify-cli` на Windows в PowerShell (PowerShell 7 не требуется):

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
uv tool install specify-cli --from git+https://github.com/github/spec-kit.git@v1.5.0
```

3. Перезапустить терминал и проверить установку:

```bash
specify --version
```

4. Подключить своего AI-агента из корня репозитория (флаг `--ignore-agent-tools` нужен, если IDE не добавлена в `PATH`):

```bash
specify integration install <агент> --script py
```

Если CLI сообщает, что проект ещё не привязан к интеграции локально, выполнить:

```bash
specify init --here --force --non-interactive --ignore-agent-tools --integration <агент> --script py
```

| Инструмент | Значение `<агент>` |
| --- | --- |
| Antigravity | `agy` |
| Claude Code | `claude` |
| OpenAI Codex | `codex` |
| Cursor | `cursor` |
| GitHub Copilot | `copilot` |
| Gemini CLI | `gemini` |

Полный список интеграций выводит `specify integration list`. Для веб-агентов без CLI-интеграции (например, Grok) в промпт передают `.specify/memory/constitution.md` и нужный шаблон из `.specify/templates/`. После установки `git status` должен оставаться чистым.

## Пайплайн и артефакты команд

Все команды поддерживают пре- и пост-хуки из `.specify/extensions.yml` и разрешают шаблоны через `.specify/scripts/python/resolve_template.py`. В части агентов разделитель в имени команды — точка (`/speckit.specify`), а не дефис.

| Команда | Что читает | Что делает | Создаёт или обновляет |
| --- | --- | --- | --- |
| `/speckit-constitution` | Шаблон конституции, текущую `constitution.md`, документы репозитория | Формирует и версионирует (SemVer) правила и инварианты проекта | `.specify/memory/constitution.md` |
| `/speckit-specify` | `constitution.md`, шаблон спеки, `.specify/init-options.json` | Переводит идею в техно-независимую спеку (макс. 3 `[NEEDS CLARIFICATION]`) | `specs/<NNN-name>/spec.md`, `checklists/requirements.md`, `.specify/feature.json` |
| `/speckit-clarify` | `spec.md`, `constitution.md` | Задаёт до 5 точечных вопросов (по одному) для снятия двусмысленностей | Раздел `## Clarifications` и секции `spec.md`, `checklists/requirements.md` |
| `/speckit-plan` | `spec.md`, `constitution.md`, шаблон плана | Проектирует стек, модель данных и контракты через `setup_plan.py --json` | `plan.md`, `research.md`, `data-model.md`, `contracts/*`, `quickstart.md` |
| `/speckit-checklist` | `spec.md`, `plan.md`, `tasks.md`, `constitution.md` | Генерирует ревью-чеклист требований (`CHK###`), не тесты кода | `specs/<NNN-name>/checklists/<domain>.md` |
| `/speckit-tasks` | `plan.md`, `spec.md`, `data-model.md`, `contracts/`, `research.md`, `constitution.md` | Разбивает дизайн на зависимые шаги (`T001 [P] [US1]`) через `setup_tasks.py --json` | `specs/<NNN-name>/tasks.md` |
| `/speckit-analyze` | `spec.md`, `plan.md`, `tasks.md`, `data-model.md`, `constitution.md` | Ищет расхождения и нарушения `MUST`-правил конституции (только чтение) | Отчёт в чате (до 50 находок) |
| `/speckit-implement` | `tasks.md`, `plan.md`, `data-model.md`, `contracts/`, `checklists/*.md`, `constitution.md` | Выполняет фазы `tasks.md` только при 0 открытых пунктов в `checklists/*.md` | Исходный код, тесты; отмечает `[X]` в `tasks.md` |
| `/speckit-converge` | `spec.md`, `plan.md`, `tasks.md`, `constitution.md`, текущий код | Сверяет код со спекой и дописывает незакрытые хвосты в конец плана | Секция `## Phase N: Convergence` в `tasks.md` |

### Выбор маршрута

- Без SDD: Spec Kit в целом опционален для любых задач и используется на усмотрение разработчика; в частности, для небольших багфиксов, правок вёрстки и стилей, локального рефакторинга, мелких правок документации и конфигов он избыточен.
- Короткий маршрут (`specify → plan → tasks → implement`): небольшие изолированные задачи с однозначной постановкой.
- Полный маршрут (`specify → clarify → plan → checklist → tasks → analyze → implement → converge`): новые продуктовые фичи, изменения контрактов или схемы БД и задачи на стыке нескольких слоёв, где шлюзы `checklist` и `analyze` помогают снять противоречия до генерации кода.

Конституция `.specify/memory/constitution.md` опирается на `AGENTS.md`, [архитектуру](architecture.md) и [решения](decisions/README.md). Изменения общих принципов выносят в отдельный PR и согласуют с командой.
