
# GigaChat для Tilda

Готовый чат-виджет на базе GigaChat для сайтов Tilda.

Frontend размещается на сайте Tilda, запросы к GigaChat проходят через Yandex Cloud Function. API-ключ хранится на серверной стороне яндекса и не передаётся посетителям сайта.

## 1. Что потребуется

- Страница с zero block на Tilda.
- Корпоративный аккаунт закакзчика Yandex Cloud.
- API-ключ GigaChat.
- Созданная и опубликованная Yandex Cloud Function с файлом `index.js`.

## 2. Настройка Yandex Cloud Function

Создайте функцию со средой выполнения **Node.js 22** и добавьте содержимое `index.js`.

Укажите переменные окружения:

| Переменная | Значение |
|---|---|
| `GIGACHAT_AUTH_KEY` | Authorization Key из GigaChat API |
| `GIGACHAT_SCOPE` | `GIGACHAT_API_PERS` |
| `GIGACHAT_MODEL` | `GigaChat-2` |
| `ALLOWED_ORIGINS` | Домены сайта, к которому ращрешен запрос |

Пример `ALLOWED_ORIGINS`:

```text
https://example.com,https://www.example.com
```

**Важно:** хранить `GIGACHAT_AUTH_KEY` только в Yandex Lockbox и подключите секрет к функции через переменные окружения. Не добавляйте ключ в HTML Zero Block в Tilda из-за риска утечек ключа.

Опубликуйте функцию и включите возможность публичного вызова по HTTPS.

Скопируйте URL опубликованной функции.

## 3. Подключение к Tilda

1. Откройте страницу сайта в редакторе Tilda.
2. Добавьте блок **T123 — HTML-код**.
3. Откройте `tilda-chat.html`.
4. Найдите строку:

```javascript
const FUNCTION_URL = "ВСТАВЬТЕ_URL_ФУНКЦИИ";
```

5. Вставьте URL своей Yandex Cloud Function:

```javascript
const FUNCTION_URL = "https://functions.yandexcloud.net/ВАШ_ID";
```

6. Вставьте весь HTML-код в блок T123.
7. Сохраните изменения и опубликуйте страницу.

## 4. Настройка домена

В переменной `ALLOWED_ORIGINS` укажите все домены, с которых будет работать чат.

Например:

```text
https://example.com,https://www.example.com
```

Если домен не указан, запросы с него будут отклоняться.

## 5. Проверка

Откройте опубликованный сайт и отправьте тестовое сообщение в чат.

Если ответа нет:
- Проверьте URL функции в `tilda-chat.html`.
- Проверьте домен в `ALLOWED_ORIGINS`.
- Убедитесь, что функция опубликована и доступна по HTTPS.
- Проверьте логи Yandex Cloud Function.

## Структура проекта

```text
/
├── index.js          # Backend для Yandex Cloud Functions с функцией
├── tilda-chat.html   # Виджет чата для Tilda
└── README.md         # Инструкция по подключению
```

## Безопасность

- Не размещайте API-ключ GigaChat на стороне клиента.
- Не публикуйте секреты в GitHub.
- Ограничение запросов в текущей версии работает на уровне экземпляров функции, а не глобально.
- Проверка CORS ограничивает браузерные запросы с посторонних доменов, но сама по себе не защищает от прямых автоматизированных запросов к API.

