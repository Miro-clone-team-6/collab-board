# Развёртывание

Инструкции и правила для ручной эксплуатации инфраструктуры CollabBoard на VPS.

## Карта раздела

| Документ | Содержание |
| --- | --- |
| [Подготовить VPS](vps-bootstrap.md) | Установка Docker, swap, пользователя `deploy`, каталогов и UFW |
| [Caddy reverse proxy](caddy-reverse-proxy.md) | Сети `develop-edge` и `staging-edge`, `.env`, выкладка и диагностика Caddy |
| [Ручная выкладка приложения](manual-deployment.md) | Серверный Compose, `.env`, миграции, проверки и манифесты `current.json` / `previous.json` |
