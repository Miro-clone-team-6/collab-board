# Подготовить VPS

> Черновик: первый запуск и повторная проверка на чистой Ubuntu 22.04 ещё не выполнены.

[bootstrap.sh](../../infra/bootstrap/bootstrap.sh) готовит отдельный VPS для CollabBoard.
Он устанавливает Docker Engine и Compose, настраивает ротацию логов, swap, пользователя
`deploy`, каталоги в `/opt/collab-board` и UFW. Конфигурацию SSH скрипт не меняет.

## Перед запуском

1. Убедитесь, что доступна консоль провайдера на случай потери SSH. Сверьте отпечаток
   хоста с выводом `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` в консоли.
2. Проверьте вход администратора по ключу в новом терминале. Оставьте первую сессию
   открытой до конца настройки. Ниже `admin@vps.example.com` замените на свой адрес.
   При нестандартном порте задайте его в локальном SSH-конфиге для этого хоста.
3. Подготовьте отдельную пару Ed25519 для деплоя. Если ключ уже создан, используйте его.
   Приватный ключ храните отдельно от репозитория и не копируйте на сервер.

```bash
ssh -o BatchMode=yes -o ControlPath=none admin@vps.example.com 'id'
ssh-keygen -t ed25519 -C collab-board-deploy -f ~/.ssh/collab_board_deploy
scp infra/bootstrap/bootstrap.sh ~/.ssh/collab_board_deploy.pub admin@vps.example.com:~/
```

Пользователь `deploy` входит в группу `docker`. Доступ к Docker на этом сервере
[даёт привилегии уровня root](https://docs.docker.com/engine/install/linux-postinstall/).
Не используйте ключ администратора для автоматизации.

## Подготовка сервера

В домашнем каталоге администратора на VPS запустите диагностику без изменения системы.
Для чтения конфигурации через `sshd -T` нужны права root. Сохраните `SSH_CONNECTION`
при запуске через sudo, чтобы скрипт сверил порт текущей сессии с настройками SSH.

```bash
sudo --preserve-env=SSH_CONNECTION bash bootstrap.sh --preflight-only --deploy-ssh-key-file "$HOME/collab_board_deploy.pub"
```

Проверьте версию Ubuntu, архитектуру CPU, свободное место, память и swap.
Ответ 200 или 401 от GHCR подтверждает сетевую доступность реестра.
Право на скачивание приватных образов проверяется отдельно.

Запускайте установку из SSH-сессии администратора. Для root в обеих командах опустите `sudo --preserve-env=SSH_CONNECTION`.
Передайте один обычный публичный ключ Ed25519 без опций `authorized_keys`.

```bash
sudo --preserve-env=SSH_CONNECTION bash bootstrap.sh --deploy-ssh-key-file "$HOME/collab_board_deploy.pub"
```

Скрипт настраивает UFW для SSH, HTTP и HTTPS. Если на сервере уже есть другие
сервисы или собственные правила firewall, сначала проверьте их вручную.
При изменении настроек ротации логов Docker перезапускается.

## Проверка и повторный запуск

На локальной машине проверьте оба входа через новые соединения.

```bash
ssh -o BatchMode=yes -o ControlPath=none admin@vps.example.com 'id'
ssh -o ControlPath=none -o IdentitiesOnly=yes -i ~/.ssh/collab_board_deploy deploy@vps.example.com 'docker info >/dev/null && docker compose version'
```

На VPS проверьте `sudo ufw status verbose`, `sudo swapon --show` и
`systemctl is-active docker`. Повторите команду установки с тем же ключом.
Проверьте, что Docker не перезапустился, ключ и запись swap не продублировались,
а оба пользователя могут открыть новые SSH-сессии.

## Отключение входа по паролю

Выполняйте этот шаг отдельно, только после успешной проверки обоих ключей.
Сохраните текущую SSH-сессию и доступ к консоли провайдера. Проверьте,
что файл ниже ещё не используется. Если он существует, сначала изучите его содержимое.

```bash
sudoedit /etc/ssh/sshd_config.d/00-collab-board.conf
```

Добавьте две строки, сохраняя действующую политику входа root.

```text
PasswordAuthentication no
KbdInteractiveAuthentication no
```

Проверьте синтаксис и итоговые значения. Только если обе настройки равны `no`
и синтаксис корректен, выполните перезагрузку конфигурации.

```bash
sudo sshd -t
sudo sshd -T | grep -E '^(passwordauthentication|kbdinteractiveauthentication) '
sudo systemctl reload ssh
```

Снова проверьте оба входа из нового терминала. При ошибке восстановите прежнюю
конфигурацию из оставленной открытой сессии, проверьте её через `sudo sshd -t`
и повторите `sudo systemctl reload ssh`.
