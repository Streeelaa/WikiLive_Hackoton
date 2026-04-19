# WikiLive

WikiLive — редактор документов, в котором текст, комментарии и живые таблицы MWS Tables работают в одном пространстве.

Проект сделан для True Tech Arena и включает:
- frontend на React + TipTap
- backend на Node.js + Express
- совместное редактирование через Yjs
- PostgreSQL и Redis
- интеграцию с MWS Tables и MWS GPT

## Возможности

- создание и редактирование wiki-страниц
- встраивание живых таблиц MWS Tables
- wiki-ссылки и обратные ссылки
- комментарии к фрагментам документа
- история версий
- AI-ассистент
- граф связей между документами

## Запуск через Docker

Требуется:
- Docker
- Docker Compose

Перед запуском задайте переменные окружения:

```powershell
$env:MWS_TABLES_API_TOKEN="your_tables_token"
$env:MWS_TABLES_SPACE_ID="your_space_id"
$env:MWS_GPT_API_KEY="your_gpt_key"
$env:JWT_SECRET="your_local_secret"
```

Запуск:

```bash
docker compose up --build
```

После запуска:
- frontend: http://localhost:3000
- backend: http://localhost:4000
- sync server: http://localhost:4001

Проверка:
- http://localhost:4000/health
- http://localhost:4000/api/v1/sheets/check
- http://localhost:4000/api/v1/assistant/check

## Структура

- `frontend` — клиентское приложение
- `backend` — API и интеграции
- `yjs-server` — сервер совместного редактирования
- `docker-compose.yml` — запуск локального стенда

## Публикация

В репозитории нет реальных ключей и `.env`-файлов. Для локального запуска используйте переменные окружения или свой локальный `.env`, не добавляя его в git.
