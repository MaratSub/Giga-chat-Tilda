// Настройки кредов GigaChat
const AUTH_KEY = process.env.GIGACHAT_AUTH_KEY;
const SCOPE = process.env.GIGACHAT_SCOPE || "GIGACHAT_API_PERS";
const MODEL = process.env.GIGACHAT_MODEL || "GigaChat-2";

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);

let accessToken = null;
let tokenExpiresAt = 0;

// Получение OAuth-токена GigaChat
async function getAccessToken() {
  if (accessToken && Date.now() < tokenExpiresAt) {
    return accessToken;
  }

  if (!AUTH_KEY) {
    throw new Error("Не задан GIGACHAT_AUTH_KEY");
  }

  const response = await fetch(
    "https://ngw.devices.sberbank.ru:9443/api/v2/oauth",
    {
      method: "POST",
      headers: {
        "Authorization": `Basic ${AUTH_KEY}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json",
        "RqUID": crypto.randomUUID()
      },
      body: new URLSearchParams({
        scope: SCOPE
      })
    }
  );

  const data = await response.json();

  if (!response.ok || !data.access_token) {
    console.error("OAuth error:", data);
    throw new Error("Не удалось получить токен GigaChat");
  }

  accessToken = data.access_token;
  tokenExpiresAt = Date.now() + 25 * 60 * 1000;

  return accessToken;
}

// Ответ Cloud Function
function response(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers
    },
    body: JSON.stringify(body)
  };
}

// Основная функция
module.exports.handler = async function (event) {
  const origin = event.headers?.origin || event.headers?.Origin;

  const corsHeaders = {};

  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    corsHeaders["Access-Control-Allow-Origin"] = origin;
    corsHeaders["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    corsHeaders["Access-Control-Allow-Headers"] = "Content-Type";
    corsHeaders["Vary"] = "Origin";
  }

  // Проверка домена
  if (origin && !ALLOWED_ORIGINS.includes(origin)) {
    return response(403, { error: "Домен не разрешён" });
  }

  // CORS
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: corsHeaders,
      body: ""
    };
  }

  if (event.httpMethod !== "POST") {
    return response(405, { error: "Метод не поддерживается" }, corsHeaders);
  }

  try {
    // Чтение запроса
    let body = event.body;

    if (event.isBase64Encoded && typeof body === "string") {
      body = Buffer.from(body, "base64").toString("utf8");
    }

    if (typeof body === "string") {
      body = JSON.parse(body);
    }

    const messages = body?.messages;

    if (!Array.isArray(messages) || messages.length === 0) {
      return response(400, { error: "Нет сообщений" }, corsHeaders);
    }

    // Ограничение длинны и истории сообщений
    const safeMessages = messages
      .slice(-10)
      .filter(message =>
        ["user", "assistant"].includes(message.role) &&
        typeof message.content === "string" &&
        message.content.trim().length > 0 &&
        message.content.length <= 4000
      );

    if (
      safeMessages.length === 0 ||
      !safeMessages.some(message => message.role === "user")
    ) {
      return response(400, { error: "Некорректные сообщения" }, corsHeaders);
    }

    // Получение токена
    const token = await getAccessToken();

    // Запрос к GigaChat
    const gigaResponse = await fetch(
      "https://api.giga.chat/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify({
          model: MODEL,
          messages: safeMessages,
          stream: false,
          max_tokens: 500
        }),
        signal: AbortSignal.timeout(60000)
      }
    );

    const data = await gigaResponse.json();

    if (!gigaResponse.ok) {
      console.error("GigaChat API error:", data);

      return response(502, {
        error: "Ошибка при обращении к GigaChat"
      }, corsHeaders);
    }

    return response(200, data, corsHeaders);

  } catch (error) {
    console.error("Function error:", error);

    return response(500, {
      error: "Внутренняя ошибка сервера"
    }, corsHeaders);
  }
};
