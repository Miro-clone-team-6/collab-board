# Ручная выкладка приложения

Инструкция описывает первый запуск и повторную ручную выкладку окружений `develop` и `staging` из готовых образов GHCR на VPS за настроенным Caddy.

## Перед началом

- Подготовлен VPS с Docker, Docker Compose, пользователем `deploy`, утилитами `bash`, `jq` и `sha256sum`, каталогами `/opt/collab-board/develop/state` и `/opt/collab-board/staging/state`.
- Запущен Caddy по инструкции [caddy-reverse-proxy.md](caddy-reverse-proxy.md); созданы внешние сети `develop-edge` и `staging-edge`.
- В GHCR опубликована prerelease-сборка через `.github/workflows/release.yml`, и VPS может скачать образы `web`, `api` и `migrator` по digest (для приватных пакетов выполнена авторизация `docker login ghcr.io` под `deploy`).
- Локально доступны `ssh`, `scp` и (для скачивания манифеста из CLI) `gh`.

## Окружения и устройство

Один файл `infra/compose/docker-compose.yml` используется для обоих окружений. В нём нет `build:` и публикации портов на хосте.

| Окружение | Каталог на VPS | Проект Compose | Edge-сеть | Алиас Web | Алиас API | Домен (пример) |
| --- | --- | --- | --- | --- | --- | --- |
| `develop` | `/opt/collab-board/develop` | `collab-board-develop` | `develop-edge` | `develop-web` | `develop-api` | `develop.example.com` |
| `staging` | `/opt/collab-board/staging` | `collab-board-staging` | `staging-edge` | `staging-web` | `staging-api` | `staging.example.com` |

Сервисы внутри проекта:

- `postgres` — `postgres:16.8-alpine3.21`, порт `5432` только внутри сети `internal`, постоянный volume `postgres_data`.
- `migrator` — одноразовый запуск `pnpm db:migrate:deploy` через профиль `migrate`, только сеть `internal`.
- `api` — NestJS, порт `3001`, сети `internal` и `edge`, healthcheck через `/api/v1/health` командой `node`.
- `web` — Next.js, порт `3000`, сети `internal` и `edge`, healthcheck через `/` командой `node`.

Имя сервиса `api` сохраняется внутри сети `internal`, потому что образ Web собирается с `API_INTERNAL_URL=http://api:3001`. В `.env` значения `WEB_EDGE_ALIAS` и `API_EDGE_ALIAS` указываются **без порта**. Публичный маршрут `/board-sync` остаётся закрытым на стороне Caddy.

```text
/opt/collab-board/<env>/
  .env                  # права 600, в репозиторий не попадает
  docker-compose.yml    # актуальная проверенная копия
  state/
    current.json        # последняя успешная выкладка
    previous.json       # предыдущая успешная выкладка (после второй)
    compose/            # снимки Compose по SHA-256 содержимого
```

## Подготовить файлы (локально, корень репозитория)

1. Скачать `release-manifest.json` из artifacts нужного запуска workflow `Release` (`.github/workflows/release.yml`): в файлах самого GitHub Release его нет, а artifacts хранятся ограниченное время. Суффикс `-1` в `release-manifest-1` — номер попытки запуска (при перезапуске workflow будет `-2`).

   ```bash
   rm -rf /tmp/release-manifest && gh run download <run-id> -n release-manifest-1 -D /tmp/release-manifest
   ```

2. Выбрать окружение и загрузить кандидатские файлы во временный каталог на VPS (отдельный для каждого окружения). При первом запуске дополнительно передаётся шаблон `.env.example`:

   ```bash
   ENV_NAME=develop          # для staging заменить на staging
   VPS_HOST=vps.example.com
   CANDIDATE_DIR="/tmp/app-candidate-${ENV_NAME}"

   ssh "deploy@${VPS_HOST}" "rm -rf '${CANDIDATE_DIR}' && mkdir -p '${CANDIDATE_DIR}'"
   scp infra/compose/docker-compose.yml "deploy@${VPS_HOST}:${CANDIDATE_DIR}/docker-compose.yml"
   scp infra/compose/.env.example "deploy@${VPS_HOST}:${CANDIDATE_DIR}/.env.example"
   scp /tmp/release-manifest/release-manifest.json "deploy@${VPS_HOST}:${CANDIDATE_DIR}/release-manifest.json"
   ```

## Подготовить окружение и проверить конфиг (VPS, `deploy`)

Подключитесь к VPS по SSH под `deploy` и задайте переменные на всю выкладку:

```bash
ENV_NAME=develop          # для staging заменить на staging
ENV_DIR="/opt/collab-board/${ENV_NAME}"
CANDIDATE_DIR="/tmp/app-candidate-${ENV_NAME}"
mkdir -p "${ENV_DIR}/state/compose"
```

Выберите **один** вариант подготовки `${CANDIDATE_DIR}/.env`:

- **Первый запуск:** скопировать `${CANDIDATE_DIR}/.env.example` в `${CANDIDATE_DIR}/.env`, заполнить все переменные по таблице окружений (включая `WEB_IMAGE`, `API_IMAGE`, `MIGRATOR_IMAGE` из `release-manifest.json`, уникальные `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET` и `TRUST_PROXY=1`), затем выставить права:

  ```bash
  cp "${CANDIDATE_DIR}/.env.example" "${CANDIDATE_DIR}/.env"
  chmod 600 "${CANDIDATE_DIR}/.env"
  # Заполните ${CANDIDATE_DIR}/.env перед следующим шагом
  ```

- **Повторная выкладка:** скопировать текущий `${ENV_DIR}/.env` в `${CANDIDATE_DIR}/.env` и обновить в нём `WEB_IMAGE`, `API_IMAGE`, `MIGRATOR_IMAGE` значениями из `release-manifest.json`:

  ```bash
  cp "${ENV_DIR}/.env" "${CANDIDATE_DIR}/.env"
  chmod 600 "${CANDIDATE_DIR}/.env"
  # Обновите WEB_IMAGE, API_IMAGE и MIGRATOR_IMAGE в ${CANDIDATE_DIR}/.env
  ```

Проверить edge-сеть, имя проекта, алиасы для Caddy, отсутствие опубликованных портов и совпадение всех трёх образов с `release-manifest.json`. Файл `.env` не исполняется через `source` — он передаётся только в `--env-file`:

```bash
(
  set -euo pipefail
  : "${ENV_NAME:?}" "${CANDIDATE_DIR:?}"
  EDGE_NET="${ENV_NAME}-edge"

  NET_INFO="$(docker network inspect "${EDGE_NET}" --format 'driver={{.Driver}} internal={{.Internal}}')"
  echo "${EDGE_NET}: ${NET_INFO}"
  if [ "${NET_INFO}" != "driver=bridge internal=false" ]; then
    echo "ERROR: expected ${EDGE_NET} to be driver=bridge internal=false"
    exit 1
  fi

  docker compose --env-file "${CANDIDATE_DIR}/.env" -f "${CANDIDATE_DIR}/docker-compose.yml" --profile migrate config --format json \
    | jq -e \
      --slurpfile manifest "${CANDIDATE_DIR}/release-manifest.json" \
      --arg project "collab-board-${ENV_NAME}" \
      --arg edge "${EDGE_NET}" \
      --arg webAlias "${ENV_NAME}-web" \
      --arg apiAlias "${ENV_NAME}-api" \
      '
      def req(ok; msg): if ok then . else error(msg) end;
      req(.name == $project; "unexpected project: \(.name)")
      | req(.networks.edge.name == $edge and .networks.edge.external == true; "unexpected edge network")
      | req(((.services.web.networks.edge.aliases // []) | index($webAlias)) != null; "missing web alias \($webAlias)")
      | req(((.services.api.networks.edge.aliases // []) | index($apiAlias)) != null; "missing api alias \($apiAlias)")
      | req(([.services[] | (.ports // []) | length] | add) == 0; "host ports must not be published")
      | req(.services.web.image == $manifest[0].images.web; "WEB_IMAGE does not match release-manifest.json")
      | req(.services.api.image == $manifest[0].images.api; "API_IMAGE does not match release-manifest.json")
      | req(.services.migrator.image == $manifest[0].images.migrator; "MIGRATOR_IMAGE does not match release-manifest.json")
      | "Compose validation: OK"
      '
)
```

При любой ошибке команда выведет причину — остановитесь и исправьте кандидатский `.env` или Compose.

## Выполнить выкладку (VPS, `deploy`)

Пока скачиваются образы и выполняются миграции, команды используют файлы из `${CANDIDATE_DIR}` — рабочие `${ENV_DIR}/docker-compose.yml` и `${ENV_DIR}/.env` не меняются. Благодаря явному `name:` в Compose используется тот же проект, сеть и volume.

1. Скачать готовые образы (на VPS приложение не собирается):

   ```bash
   docker compose --env-file "${CANDIDATE_DIR}/.env" -f "${CANDIDATE_DIR}/docker-compose.yml" --profile migrate pull postgres migrator api web
   ```

2. Запустить PostgreSQL и дождаться готовности:

   ```bash
   docker compose --env-file "${CANDIDATE_DIR}/.env" -f "${CANDIDATE_DIR}/docker-compose.yml" up -d --wait postgres
   ```

3. Применить миграции одноразовым контейнером `migrator`:

   ```bash
   docker compose --env-file "${CANDIDATE_DIR}/.env" -f "${CANDIDATE_DIR}/docker-compose.yml" --profile migrate run --rm migrator
   ```

   **При ненулевом коде завершения остановиться.** Рабочие `docker-compose.yml`, `.env`, контейнеры `api`/`web` и файлы в `state/` остаются прежними. Автоматический откат БД не предусмотрен.

4. Только после успешной миграции сохранить резервные копии текущих файлов (если они уже есть), перенести проверенные кандидатские файлы в рабочий каталог и обновить `api` и `web`:

   ```bash
   (
     set -euo pipefail
     : "${ENV_DIR:?}" "${CANDIDATE_DIR:?}"
     if [ -f "${ENV_DIR}/docker-compose.yml" ]; then
       cp "${ENV_DIR}/docker-compose.yml" "${ENV_DIR}/docker-compose.yml.bak"
     fi
     if [ -f "${ENV_DIR}/.env" ]; then
       cp "${ENV_DIR}/.env" "${ENV_DIR}/.env.bak"
       chmod 600 "${ENV_DIR}/.env.bak"
     fi
     mv "${CANDIDATE_DIR}/docker-compose.yml" "${ENV_DIR}/docker-compose.yml"
     mv "${CANDIDATE_DIR}/.env" "${ENV_DIR}/.env"
     chmod 600 "${ENV_DIR}/.env"
     docker compose --env-file "${ENV_DIR}/.env" -f "${ENV_DIR}/docker-compose.yml" up -d --wait --no-build api web
   )
   ```

   Обычный кратковременный простой при пересоздании контейнеров допустим. Если `api` или `web` не запустились — переходите к разделу «Если `api` или `web` не запустились» ниже.

## Проверить результат

1. **На VPS** проверить контейнеры и отсутствие опубликованных портов на хосте:

   ```bash
   docker compose --env-file "${ENV_DIR}/.env" -f "${ENV_DIR}/docker-compose.yml" ps
   docker compose --env-file "${ENV_DIR}/.env" -f "${ENV_DIR}/docker-compose.yml" port postgres 5432 || true
   docker compose --env-file "${ENV_DIR}/.env" -f "${ENV_DIR}/docker-compose.yml" port api 3001 || true
   docker compose --env-file "${ENV_DIR}/.env" -f "${ENV_DIR}/docker-compose.yml" port web 3000 || true
   ```

   Ожидается: все контейнеры `healthy`, наружу порты не опубликованы (для `docker compose port` вывод `:0` или `Error: no port ...` — норма).

2. **Локально (или в браузере)** проверить окружение по HTTPS (`APP_DOMAIN` — домен нужного окружения из таблицы):

   ```bash
   APP_DOMAIN=develop.example.com   # для staging заменить
   curl -fsS -o /dev/null -w "/ -> %{http_code}\n" "https://${APP_DOMAIN}/"
   curl -fsS "https://${APP_DOMAIN}/api/v1/health"
   ```

   Для `/api/v1/health` ожидается HTTP `200`, `status: "ok"` и `database: "connected"`. Открыть `https://${APP_DOMAIN}` в браузере и выполнить вход в приложение.

## Зафиксировать состояние выкладки (VPS, `deploy`)

Выполняется **только после** успешных проверок выше. Значения берутся из `release-manifest.json`, `.env` не читается как shell-скрипт. Секреты в манифесты не попадают; поле `runId` для ручной выкладки не задаётся.

Весь блок выполняется в одной подоболочке: при ошибке подготовки временного манифеста он удаляется, а `state/current.json`, `state/previous.json` и резервные копии `.bak` остаются прежними.

```bash
(
  set -euo pipefail
  : "${ENV_NAME:?}" "${ENV_DIR:?}" "${CANDIDATE_DIR:?}"

  COMPOSE_HASH="$(sha256sum "${ENV_DIR}/docker-compose.yml" | awk '{print substr($1, 1, 16)}')"
  COMPOSE_VERSION="docker-compose-${COMPOSE_HASH}.yml"
  if [ ! -f "${ENV_DIR}/state/compose/${COMPOSE_VERSION}" ]; then
    cp "${ENV_DIR}/docker-compose.yml" "${ENV_DIR}/state/compose/${COMPOSE_VERSION}"
  fi

  DEPLOYED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  NEXT_MANIFEST="${ENV_DIR}/state/.current.json.tmp"
  trap 'rm -f "${NEXT_MANIFEST}"' EXIT

  jq -e \
    --arg env "${ENV_NAME}" \
    --arg composeFile "state/compose/${COMPOSE_VERSION}" \
    --arg deployedAt "${DEPLOYED_AT}" \
    '
    def req(ok; msg): if ok then . else error(msg) end;
    req((.commit | type) == "string" and (.commit | length) > 0; "missing commit in release-manifest.json")
    | req((.images.web | type) == "string" and (.images.web | length) > 0; "missing images.web in release-manifest.json")
    | req((.images.api | type) == "string" and (.images.api | length) > 0; "missing images.api in release-manifest.json")
    | req((.images.migrator | type) == "string" and (.images.migrator | length) > 0; "missing images.migrator in release-manifest.json")
    | {environment: $env, commit: .commit, images: .images, composeFile: $composeFile, deployedAt: $deployedAt}
    ' \
    "${CANDIDATE_DIR}/release-manifest.json" \
    > "${NEXT_MANIFEST}"

  if [ -f "${ENV_DIR}/state/current.json" ]; then
    cp "${ENV_DIR}/state/current.json" "${ENV_DIR}/state/previous.json"
  fi
  mv "${NEXT_MANIFEST}" "${ENV_DIR}/state/current.json"
  rm -f "${ENV_DIR}/docker-compose.yml.bak" "${ENV_DIR}/.env.bak"
  rm -rf "${CANDIDATE_DIR}"
  echo "State updated: ${ENV_DIR}/state/current.json"
)
```

## Если `api` или `web` не запустились (VPS, `deploy`)

- **Повторная выкладка** (существуют `.bak`): вернуть прежние файлы и снова поднять с ними `api` и `web`, чтобы контейнеры не остались частично обновлёнными:

  ```bash
  (
    set -euo pipefail
    : "${ENV_DIR:?}"
    if [ -f "${ENV_DIR}/docker-compose.yml.bak" ] && [ -f "${ENV_DIR}/.env.bak" ]; then
      mv "${ENV_DIR}/docker-compose.yml.bak" "${ENV_DIR}/docker-compose.yml"
      mv "${ENV_DIR}/.env.bak" "${ENV_DIR}/.env"
      chmod 600 "${ENV_DIR}/.env"
      docker compose --env-file "${ENV_DIR}/.env" -f "${ENV_DIR}/docker-compose.yml" up -d --wait --no-build api web
    else
      echo "First deployment: no .bak files to restore; inspect logs and fix before retrying."
      exit 1
    fi
  )
  ```

- **Первая выкладка** (`.bak` ещё нет): посмотрите логи ниже, устраните причину и повторите запуск `api` и `web`.

## Диагностика (VPS, `deploy`)

- Логи сервисов: `docker compose --env-file "${ENV_DIR}/.env" -f "${ENV_DIR}/docker-compose.yml" logs --tail=100 postgres api web`.
- Статус и healthcheck: `docker compose --env-file "${ENV_DIR}/.env" -f "${ENV_DIR}/docker-compose.yml" ps -a`.
- Подключение к edge-сети: `docker network inspect "${ENV_NAME}-edge" --format '{{.Name}}: {{range .Containers}}{{.Name}} {{end}}'`.
