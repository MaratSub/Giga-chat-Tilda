# GigaChat для Tilda — BotHost

Чат-виджет для сайта Tilda. Frontend работает в HTML-блоке Tilda, а серверный Node.js backend размещается на BotHost и обращается к GigaChat API. Ключ GigaChat хранится только в переменных окружения BotHost.

## Состав проекта

```text
/
├── index.js         # Точка входа BotHost: загрузка CA и запуск сервера
├── server.js        # HTTP API для Tilda и запросы к GigaChat
├── package.json     # Команда запуска npm start
├── tilda-chat.html  # Код для блока T123 в Tilda
└── README.md
```

Сторонние npm-пакеты не используются. Для запуска выберите Node.js 22.

## 1. Подготовка Telegram-токена для формы BotHost

В форме создания приложения BotHost поле Bot Token обязательно для выбранной платформы Telegram. Создайте отдельного бота через `@BotFather` и вставьте выданный им настоящий токен.

Этот проект не является Telegram-ботом: `server.js` не вызывает Telegram Bot API и не использует `BOT_TOKEN`. Токен нужен здесь для формы BotHost, а не для работы чата Tilda. Случайная строка вместо токена не является документированным вариантом.

## 2. Создание приложения в BotHost

Заполните форму:

| Поле | Значение |
|---|---|
| Название бота | `GigaChat Tilda Backend` |
| Платформа | Telegram |
| Язык разработки | Node.js |
| Образ Node.js | `node:22 Alpine` |
| Bot Token | Настоящий токен отдельного бота от `@BotFather` |
| Git URL | `https://github.com/MaratSub/Giga-chat-Tilda.git` |
| Ветка | `main` |

**Важно перед подключением Git:** выбранная ветка `main` должна уже содержать файлы из этого комплекта (`index.js`, `server.js`, `package.json`, `tilda-chat.html` и обновлённый `README.md`). Не запускайте старую версию репозитория без замены файлов: прежний `index.js` был обработчиком Yandex Cloud Function. Если пока не хотите обновлять GitHub, BotHost также позволяет загрузить проект из ZIP-архива — используйте архив, в котором файлы лежат прямо в корне.

В блоке дополнительных настроек:

- Включите **Использовать домен** и выберите автоматический поддомен BotHost.
- Внутренний порт укажите `3000`.
- Главный файл (точка входа) укажите `index.js`.
- Не включайте собственный Dockerfile.
- Дополнительная HTTP-обёртка не требуется: в проекте уже есть собственный HTTP-сервер.

BotHost передаёт выбранный внутренний порт приложению через переменную `PORT`. Код слушает `0.0.0.0` и использует `process.env.PORT`, с резервным значением `3000`.

Если в панели порт будет изменён, значение `PORT` и внутренний порт должны совпадать. После изменения домена или порта выполните новый деплой.

## 3. Переменные окружения BotHost

Добавьте в разделе «Переменные окружения»:

| Переменная | Значение | Обязательность |
|---|---|---|
| `GIGACHAT_AUTH_KEY` | Authorization Key из проекта GigaChat API | Обязательно |
| `GIGACHAT_SCOPE` | Для физического лица — `GIGACHAT_API_PERS`; для бизнес-проекта — scope, соответствующий вашему типу доступа | Необязательно; по умолчанию `GIGACHAT_API_PERS` |
| `GIGACHAT_MODEL` | `GigaChat-2` | Необязательно; это значение по умолчанию |
| `ALLOWED_ORIGINS` | Полные origin сайта Tilda через запятую | Обязательно для браузерного доступа |

Пример `ALLOWED_ORIGINS`:

```text
https://example.ru,https://www.example.ru
```

Указывайте origin без пути: протокол + домен. Для каждого используемого домена добавьте отдельное значение. Не указывайте `*`.

Не добавляйте `PORT` вручную: BotHost передаёт его согласно настройке внутреннего порта. `BOT_TOKEN`, `BOT_ID`, `USER_ID`, `DOMAIN` и `TEMPLATE` создаются/передаются самой платформой; этот backend не использует их.

### Сертификаты Минцифры

При старте `index.js` скачивает с официального источника корневой и промежуточный сертификаты Минцифры, записывает их в каталог `certs/russian-trusted` и запускает `server.js` отдельным процессом с `NODE_EXTRA_CA_CERTS`. Это нужно для TLS-подключения Node.js к GigaChat API. Проверка TLS не отключается.

Если BotHost не может скачать сертификаты с `gu-st.ru`, приложение завершит запуск с ошибкой в логах. В таком случае проверьте доступность адреса загрузки или используйте файловый способ из статьи BotHost о сертификатах Минцифры.

## 4. Подключение к Tilda

1. Откройте `tilda-chat.html`.
2. Найдите строку:

   ```js
   const BACKEND_URL = 'https://YOUR-BOTHOST-DOMAIN/chat';
   ```

3. Замените `YOUR-BOTHOST-DOMAIN` на домен, который BotHost покажет после создания приложения. Сохраните путь `/chat`. Например:

   ```js
   const BACKEND_URL = 'https://your-subdomain.bothost.tech/chat';
   ```

4. В редакторе Tilda добавьте блок **T123 — HTML-код**.
5. Вставьте в него целиком содержимое `tilda-chat.html`.
6. Опубликуйте страницу.

В `ALLOWED_ORIGINS` на BotHost должны быть указаны именно опубликованные домены сайта Tilda, с которых посетители будут открывать чат.

## 5. Проверка

После деплоя откройте в браузере:

```text
https://YOUR-BOTHOST-DOMAIN/health
```

Ожидаемый ответ:

```json
{"ok":true,"service":"GigaChat Tilda backend"}
```

Затем откройте опубликованную страницу Tilda и отправьте сообщение в чат.

Если чат не отвечает:

- проверьте, что приложение BotHost запущено;
- проверьте `/health` и внутренний порт `3000`;
- проверьте `BACKEND_URL` и путь `/chat` в HTML;
- проверьте `ALLOWED_ORIGINS` — значение должно точно совпадать с origin опубликованного сайта;
- проверьте `GIGACHAT_AUTH_KEY`, `GIGACHAT_SCOPE` и `GIGACHAT_MODEL`;
- посмотрите логи BotHost, включая сообщения о загрузке сертификатов.

## 6. API

- `GET /` — проверка работы сервера.
- `GET /health` — health endpoint.
- `POST /chat` — отправка истории сообщений в GigaChat.
- `OPTIONS /chat` — CORS preflight для браузера.

Тело `POST /chat`:

```json
{
  "messages": [
    {"role": "user", "content": "Привет!"}
  ]
}
```

Backend передаёт в GigaChat до 10 последних сообщений с ролями `user` и `assistant`. Максимальная длина одного сообщения — 4000 символов.

## Безопасность и ограничения

- `GIGACHAT_AUTH_KEY` хранится только в переменных окружения BotHost, не в HTML и не в Git.
- HTML содержит только публичный адрес backend.
- CORS разрешает браузерные запросы только с origin из `ALLOWED_ORIGINS`. CORS не является аутентификацией и не блокирует прямые серверные запросы к API.
- В этой версии нет глобального rate limit или пользовательской авторизации. Для публичного проекта такие ограничения следует добавлять отдельно.
- BotHost автоматически скрывает значения переменных окружения в логах, но не публикуйте секреты в коде или репозитории.

## Документация

- BotHost — [Быстрый старт](https://bothost.ru/docs/getting-started)
- BotHost — [Переменные окружения](https://bothost.ru/docs/environment-variables)
- BotHost — [Работа с доменами и портами](https://bothost.ru/docs/domains-and-ports)
- BotHost — [Веб-приложения и домены](https://bothost.ru/docs/web-apps-domains)
- BotHost — [Главный файл (точка входа)](https://bothost.ru/docs/main-file-entrypoint)
- BotHost — [Сертификаты Минцифры](https://bothost.ru/blog/post/sertifikaty-mincifry-max)
- GigaChat — [Авторизация](https://developers.sber.ru/docs/ru/gigachat/api/reference/rest/gigachat-api)
- GigaChat — [Использование сертификатов Минцифры](https://developers.sber.ru/docs/ru/gigachat/certificates)
- GigaChat — [Выбор модели](https://developers.sber.ru/docs/ru/gigachat/guides/selecting-a-model)
