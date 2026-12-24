# Ручная выкладка приложения

Инструкция описывает первый запуск и повторную ручную выкладку окружений `develop` и `staging` из готовых образов GHCR на VPS за настроенным Caddy.

## Перед началом

- Подготовлен VPS с Docker, Docker Compose, пользователем `deploy` и каталогами `/opt/collab-board/develop/state` и `/opt/collab-board/staging/state`.
- Запущен Caddy по инструкции [caddy-reverse-proxy.md](caddy-reverse-proxy.md); созданы внешние сети `develop-edge` и `staging-edge`.
- В GHCR опубликована одна prerelease-сборка через `.github/workflows/release.yml`, и VPS может скачать образы `web`, `api` и `migrator` по digest из `release-manifest.json`.
- Приватный registry авторизован на VPS под пользователем `deploy` (если пакеты не публичные).

## Устройство

Один файл `infra/compose/docker-compose.yml` используется для обоих окружений. В нём нет `build:` и публикации портов на хосте.

| Окружение | Каталог на VPS | Проект Compose | Edge-сеть | Алиасы для Caddy |
| --- | --- | --- | --- | --- |
| `develop` | `/opt/collab-board/develop` | `collab-board-develop` | `develop-edge` | `develop-web:3000`, `develop-api:3001` |
| `staging` | `/opt/collab-board/staging` | `collab-board-staging` | `staging-edge` | `staging-web:3000`, `staging-api:3001` |

Сервисы внутри проекта:

- `postgres` — образ `postgres:16.8-alpine3.21`, постоянный volume `postgres_data`, только внутренняя сеть `internal`.
- `migrator` — одноразовый запуск `pnpm db:migrate:deploy` через профиль `migrate`, только сеть `internal`.
- `api` — NestJS на порту `3001`, сети `internal` и `edge`, healthcheck через `/api/v1/health` командой `node`.
- `web` — Next.js на порту `3000`, сети `internal` и `edge`, healthcheck через `/` командой `node`.

Имя сервиса `api` сохраняется внутри сети `internal`, потому что образ Web собирается с `API_INTERNAL_URL=http://api:3001`. Публичный маршрут `/board-sync` остаётся закрытым на стороне Caddy.

## Структура каталогов на VPS

```text
/opt/collab-board/<env>/
  .env                  # права 600, в репозиторий не попадает
  docker-compose.yml    # актуальная проверенная копия
  state/
    current.json        # последняя успешная выкладка
    previous.json       # предыдущая успешная выкладка (появляется после второй)
    compose/            # снимки Compose по SHA-256 содержимого
```

## Подготовить окружение и проверить конфигурацию

Примеры ниже используют `ENV_NAME=develop` и условный домен `develop.example.com`. Для `staging` замените значения.

1. Выбрать каталог окружения на VPS под пользователем `deploy` (каталог и `state/` создаёт bootstrap):

   ```bash
   ENV_NAME=develop
   ENV_DIR="/opt/collab-board/${ENV_NAME}"
   mkdir -p "${ENV_DIR}/state/compose"
   ```

2. Загрузить кандидатский `docker-compose.yml` и `release-manifest.json` во временный каталог на VPS:

   ```bash
   VPS_HOST=vps.example.com
   ssh "deploy@${VPS_HOST}" "rm -rf /tmp/app-candidate && mkdir -p /tmp/app-candidate"
   scp infra/compose/docker-compose.yml "deploy@${VPS_HOST}:/tmp/app-candidate/docker-compose.yml"
   scp release-manifest.json "deploy@${VPS_HOST}:/tmp/app-candidate/release-manifest.json"
   ```

3. На VPS создать кандидатский `.env` (или скопировать текущий при обычном обновлении и заменить три ссылки `*_IMAGE` значениями из `release-manifest.json`) с правами `600`:

   ```bash
   umask 077
   cp "${ENV_DIR}/.env" /tmp/app-candidate/.env  # при повторной выкладке
   # При первом запуске заполните /tmp/app-candidate/.env по infra/compose/.env.example
   chmod 600 /tmp/app-candidate/.env
   ```

   Для `develop` и `staging` задаются разные `COMPOSE_PROJECT_NAME`, `EDGE_NETWORK`, `WEB_EDGE_ALIAS`, `API_EDGE_ALIAS`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_ACCESS_SECRET` и `ALLOWED_ORIGINS`. Для одного прокси Caddy задаётся `TRUST_PROXY=1`.

4. Проверить имя проекта, ожидаемую edge-сеть и валидность Compose **до** запуска. Файл `.env` не исполняется через `source` — он передаётся только в `--env-file`:

   ```bash
   EXPECTED_PROJECT="collab-board-${ENV_NAME}"
   EXPECTED_EDGE_NETWORK="${ENV_NAME}-edge"
   docker network inspect "${EXPECTED_EDGE_NETWORK}" --format '{{.Name}} driver={{.Driver}} internal={{.Internal}}'
   docker compose --env-file /tmp/app-candidate/.env -f /tmp/app-candidate/docker-compose.yml config --format json \
     | jq -e --arg project "$EXPECTED_PROJECT" --arg edge "$EXPECTED_EDGE_NETWORK" \
       '.name == $project and .networks.edge.name == $edge and .networks.edge.external == true' \
     >/dev/null
   ```

   Для edge-сети ожидается `driver=bridge internal=false`. При любой ошибке остановиться.

## Выполнить выкладку

1. Перенести проверенные `docker-compose.yml` и `.env` в рабочий каталог только после прохождения проверки:

   ```bash
   mv /tmp/app-candidate/docker-compose.yml "${ENV_DIR}/docker-compose.yml"
   mv /tmp/app-candidate/.env "${ENV_DIR}/.env"
   chmod 600 "${ENV_DIR}/.env"
   cd "${ENV_DIR}"
   ```

   Файл `/tmp/app-candidate/release-manifest.json` пока оставить — он понадобится для записи `state/current.json` после проверок.

2. Скачать готовые образы (на VPS приложение не собирается):

   ```bash
   docker compose --env-file "${ENV_DIR}/.env" --profile migrate pull postgres migrator api web
   ```

3. Запустить PostgreSQL и дождаться готовности:

   ```bash
   docker compose --env-file "${ENV_DIR}/.env" up -d --wait postgres
   ```

4. Применить миграции одноразовым контейнером `migrator`:

   ```bash
   docker compose --env-file "${ENV_DIR}/.env" --profile migrate run --rm migrator
   ```

   **При ненулевом коде завершения остановиться.** Не обновлять `api` и `web` и не менять `state/current.json` / `state/previous.json`. Автоматический откат БД не предусмотрен.

5. Только после успешной миграции запустить или обновить `api` и `web` и дождаться готовности:

   ```bash
   docker compose --env-file "${ENV_DIR}/.env" up -d --wait --no-build api web
   ```

   Обычный кратковременный простой при пересоздании контейнеров допустим.

## Проверить результат

1. Проверить контейнеры и отсутствие опубликованных портов на хосте:

   ```bash
   cd "${ENV_DIR}"
   docker compose --env-file "${ENV_DIR}/.env" ps
   docker compose --env-file "${ENV_DIR}/.env" port postgres 5432 || true
   docker compose --env-file "${ENV_DIR}/.env" port api 3001 || true
   docker compose --env-file "${ENV_DIR}/.env" port web 3000 || true
   ```

   Для `postgres`, `api` и `web` порты на хосте не публикуются.

2. Проверить окружение снаружи по HTTPS (домен условный):

   ```bash
   APP_DOMAIN=develop.example.com
   curl -fsS -o /dev/null -w "%{http_code}\n" "https://${APP_DOMAIN}/"
   curl -fsS "https://${APP_DOMAIN}/api/v1/health"
   ```

   Для `/api/v1/health` ожидается HTTP `200`, `status: "ok"` и `database: "connected"`.

3. Открыть `https://${APP_DOMAIN}` в браузере и выполнить базовый сценарий входа в приложение.

## Зафиксировать состояние выкладки

Выполняется **только после** успешных проверок выше. Значения берутся из `release-manifest.json`, `.env` не читается как shell-скрипт. Секреты в манифесты не попадают; поле `runId` для ручной выкладки не задаётся.

1. Сохранить снимок использованного Compose по SHA-256 содержимого файла, чтобы повторная выкладка тех же образов с новым Compose не перезаписала предыдущий снимок:

   ```bash
   COMPOSE_HASH="$(sha256sum "${ENV_DIR}/docker-compose.yml" | awk '{print substr($1, 1, 16)}')"
   COMPOSE_VERSION="docker-compose-${COMPOSE_HASH}.yml"
   if [ ! -f "${ENV_DIR}/state/compose/${COMPOSE_VERSION}" ]; then
     cp "${ENV_DIR}/docker-compose.yml" "${ENV_DIR}/state/compose/${COMPOSE_VERSION}"
   fi
   ```

2. Сформировать новый манифест во временном файле из `release-manifest.json`. Только после успешной генерации сдвинуть прежний `state/current.json` в `state/previous.json`, атомарно заменить `state/current.json` и удалить временный каталог:

   ```bash
   DEPLOYED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
   NEXT_MANIFEST="${ENV_DIR}/state/.current.json.tmp"
   jq -e \
     --arg env "${ENV_NAME}" \
     --arg composeFile "state/compose/${COMPOSE_VERSION}" \
     --arg deployedAt "${DEPLOYED_AT}" \
     '{environment: $env, commit: .commit, images: .images, composeFile: $composeFile, deployedAt: $deployedAt}' \
     /tmp/app-candidate/release-manifest.json \
     > "${NEXT_MANIFEST}"
   if [ -f "${ENV_DIR}/state/current.json" ]; then
     cp "${ENV_DIR}/state/current.json" "${ENV_DIR}/state/previous.json"
   fi
   mv "${NEXT_MANIFEST}" "${ENV_DIR}/state/current.json"
   rm -rf /tmp/app-candidate
   ```

   Если `release-manifest.json` отсутствует или повреждён, `jq` завершится с ошибкой, а `state/current.json` и `state/previous.json` останутся прежними.

При неудачной выкладке манифесты не меняются: они отражают последние успешные выкладки.

## Диагностика

- Логи сервисов: `docker compose --env-file "${ENV_DIR}/.env" logs --tail=100 postgres api web`.
- Статус и healthcheck: `docker compose --env-file "${ENV_DIR}/.env" ps -a`.
- Подключение к edge-сети: `docker network inspect develop-edge staging-edge --format '{{.Name}}: {{range .Containers}}{{.Name}} {{end}}'`.
