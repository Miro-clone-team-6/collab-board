# Выкладка Caddy reverse proxy

Инструкция описывает ручную настройку и обновление Caddy на VPS для независимого обслуживания окружений `develop` и `staging` по HTTPS.

## Перед началом

- Настроены DNS A-записи для обоих доменов на IP-адрес VPS.
- На сервере установлен Docker с плагином Docker Compose.
- Доступ по SSH выполняется под пользователем `deploy` с правами работы с Docker и каталогом `/opt/collab-board/infra/caddy`.
- Входящие TCP-порты `80` и `443` открыты; UDP-порт `443` не требуется, HTTP/3 отключён в `infra/caddy/conf/Caddyfile`.

## Устройство

Конфигурация лежит в `infra/caddy/`:

- `infra/caddy/compose.yml` — сервис `caddy` на образе `caddy:2.10.2-alpine`, порты `80:80/tcp` и `443:443/tcp`, volumes `caddy_data` и `caddy_config`.
- `infra/caddy/conf/Caddyfile` — маршруты обоих доменов. Каталог `./conf` монтируется в `/etc/caddy:ro`, поэтому замена файла не ломает `caddy reload` из-за смены inode.

| Окружение | Внешняя сеть | Web | API |
| --- | --- | --- | --- |
| `develop` | `develop-edge` | `develop-web:3000` | `develop-api:3001` |
| `staging` | `staging-edge` | `staging-web:3000` | `staging-api:3001` |

На каждом домене:

- `/api` и `/api/*` проксируются на API окружения с сохранением пути;
- `/board-sync` и `/board-sync/*` возвращают `404`;
- остальные пути проксируются на Web окружения;
- недоступный upstream (ошибки `502`, `503`, `504`) возвращает `503`;
- HTTP на порту `80` автоматически перенаправляется на HTTPS на порту `443`.

## Внешние сети

1. Проверить или создать внешние сети `develop-edge` и `staging-edge`:

   ```bash
   for net in develop-edge staging-edge; do docker network inspect "$net" >/dev/null 2>&1 || docker network create --driver bridge "$net"; docker network inspect --format '{{.Name}} driver={{.Driver}} internal={{.Internal}}' "$net"; done
   ```

   Для обеих сетей ожидается `driver=bridge internal=false`. Если существующая сеть имеет другой драйвер или `internal=true`, остановиться и разобраться вручную.

## Первая выкладка и обновление

Примеры адресов и доменов ниже — условные: замените значения переменных на реальные.

1. На локальной машине загрузить файлы конфигурации во временный каталог на VPS (под пользователем `deploy`):

   ```bash
   VPS_HOST=vps.example.com
   ssh "deploy@${VPS_HOST}" 'rm -rf /tmp/caddy-candidate && mkdir -p /tmp/caddy-candidate/conf'
   scp infra/caddy/compose.yml "deploy@${VPS_HOST}:/tmp/caddy-candidate/compose.yml"
   scp infra/caddy/conf/Caddyfile "deploy@${VPS_HOST}:/tmp/caddy-candidate/conf/Caddyfile"
   ```

2. На VPS выбрать файл переменных для проверки. При обычном обновлении использовать текущий файл:

   ```bash
   CANDIDATE_ENV=/opt/collab-board/infra/caddy/.env
   ```

   При первой выкладке или изменении переменных выполнить вместо этого:

   ```bash
   CANDIDATE_ENV=/tmp/caddy-candidate/.env
   umask 077
   cat > "$CANDIDATE_ENV" <<'EOF'
   DEVELOP_DOMAIN=develop.example.com
   STAGING_DOMAIN=staging.example.com
   ACME_EMAIL=ops@example.com
   EOF
   chmod 600 "$CANDIDATE_ENV"
   ```

   Подставить реальные значения. Все три переменные обязательны. Домены должны различаться без учёта регистра. Указать их без схемы, порта, пути и wildcard.

3. На VPS проверить кандидатскую конфигурацию **до** изменения рабочих файлов:

   ```bash
   docker compose --env-file "$CANDIDATE_ENV" -f /tmp/caddy-candidate/compose.yml config -q
   docker run --rm --env-file "$CANDIDATE_ENV" -v /tmp/caddy-candidate/conf:/etc/caddy:ro caddy:2.10.2-alpine caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
   ```

   Если любая из проверок завершилась с ошибкой, остановиться и не переносить файлы — рабочий `compose.yml`, `conf/Caddyfile` и `.env` останутся прежними.

4. Перенести проверенные файлы в рабочий каталог и применить конфигурацию:

   ```bash
   mkdir -p /opt/collab-board/infra/caddy/conf
   mv /tmp/caddy-candidate/compose.yml /opt/collab-board/infra/caddy/compose.yml
   mv /tmp/caddy-candidate/conf/Caddyfile /opt/collab-board/infra/caddy/conf/Caddyfile
   # Если проверялся кандидатский .env:
   # mv /tmp/caddy-candidate/.env /opt/collab-board/infra/caddy/.env
   # chmod 600 /opt/collab-board/infra/caddy/.env
   rmdir /tmp/caddy-candidate/conf /tmp/caddy-candidate
   cd /opt/collab-board/infra/caddy
   docker compose up -d
   ```

   При первом запуске или пересоздании контейнера Caddy сам читает `Caddyfile`. Volumes `caddy_data` (сертификаты) и `caddy_config` сохраняются при пересоздании контейнера.

   Если менялся только `Caddyfile` и контейнер уже работает, вместо `docker compose up -d` перечитать конфигурацию без пересоздания:

   ```bash
   docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
   ```

## Проверка

1. Проверить статус контейнера, опубликованные порты и логи:

   ```bash
   cd /opt/collab-board/infra/caddy
   docker compose ps
   docker compose port caddy 80
   docker compose port caddy 443
   docker compose logs --tail=50 caddy
   ```

   Опубликованы только TCP-порты `80` и `443`.

2. Проверить редирект HTTP → HTTPS, сертификаты и заблокированный маршрут с внешней машины (домены условные):

   ```bash
   DEVELOP_DOMAIN=develop.example.com
   STAGING_DOMAIN=staging.example.com
   curl -I "http://${DEVELOP_DOMAIN}/"
   curl -I "https://${DEVELOP_DOMAIN}/board-sync"
   curl -I "http://${STAGING_DOMAIN}/"
   curl -I "https://${STAGING_DOMAIN}/board-sync"
   ```

   Ожидается: редирект `308`/`301` с `http://` на `https://`, валидный сертификат, `404` для `/board-sync` и `/board-sync/*`. Если контейнеры окружения ещё не запущены, остальные пути вернут `503`.

3. При проблемах с выпуском сертификата или маршрутизацией проверить логи `docker compose logs -f caddy` и наличие контейнеров в нужной сети:

   ```bash
   docker network inspect develop-edge staging-edge --format '{{.Name}}: {{range .Containers}}{{.Name}} {{end}}'
   ```
