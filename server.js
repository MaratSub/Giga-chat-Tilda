'use strict';

const http = require('node:http');
const { randomUUID } = require('node:crypto');

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

const GIGACHAT_AUTH_KEY = process.env.GIGACHAT_AUTH_KEY;
const GIGACHAT_SCOPE = process.env.GIGACHAT_SCOPE || 'GIGACHAT_API_PERS';
const GIGACHAT_MODEL = process.env.GIGACHAT_MODEL || 'GigaChat-2';

const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);

const MAX_BODY_BYTES = 64 * 1024;
const MAX_MESSAGES = 10;
const MAX_MESSAGE_LENGTH = 4000;

let cachedAccessToken = null;
let tokenExpiresAt = 0;
let tokenRequestInProgress = null;

function sendJson(res, statusCode, data, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function applyCors(req, res) {
  const origin = req.headers.origin;

  // Requests without an Origin header can come from server-side tools.
  // CORS is a browser policy, not API authentication.
  if (!origin) return true;
  if (!ALLOWED_ORIGINS.has(origin)) return false;

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Vary', 'Origin');
  return true;
}

async function readJsonBody(req) {
  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BODY_BYTES) {
      const error = new Error('Request body is too large.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('Request body must be valid JSON.');
    error.statusCode = 400;
    throw error;
  }
}

function validateMessages(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw Object.assign(new Error('Messages are required.'), { statusCode: 400 });
  }

  const messages = value.slice(-MAX_MESSAGES);

  for (const message of messages) {
    if (
      !message ||
      !['user', 'assistant'].includes(message.role) ||
      typeof message.content !== 'string' ||
      message.content.trim().length === 0 ||
      message.content.length > MAX_MESSAGE_LENGTH
    ) {
      throw Object.assign(new Error('Invalid message format.'), { statusCode: 400 });
    }
  }

  if (messages[messages.length - 1].role !== 'user') {
    throw Object.assign(new Error('The last message must be from the user.'), { statusCode: 400 });
  }

  return messages;
}

async function parseProviderResponse(response) {
  const responseText = await response.text();

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error(`GigaChat returned a non-JSON response (HTTP ${response.status}).`);
  }
}

async function getAccessToken() {
  if (cachedAccessToken && Date.now() < tokenExpiresAt) {
    return cachedAccessToken;
  }

  if (!GIGACHAT_AUTH_KEY) {
    throw new Error('GIGACHAT_AUTH_KEY is not configured.');
  }

  if (tokenRequestInProgress) {
    return tokenRequestInProgress;
  }

  tokenRequestInProgress = (async () => {
    const response = await fetch('https://ngw.devices.sberbank.ru:9443/api/v2/oauth', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${GIGACHAT_AUTH_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        RqUID: randomUUID()
      },
      body: new URLSearchParams({ scope: GIGACHAT_SCOPE }),
      signal: AbortSignal.timeout(20000)
    });

    const data = await parseProviderResponse(response);

    if (!response.ok || !data.access_token) {
      console.error(`GigaChat OAuth request failed (HTTP ${response.status}).`);
      throw new Error('Could not obtain a GigaChat access token.');
    }

    cachedAccessToken = data.access_token;
    // GigaChat access tokens are valid for 30 minutes. Refresh a little earlier.
    tokenExpiresAt = Date.now() + 25 * 60 * 1000;
    return cachedAccessToken;
  })();

  try {
    return await tokenRequestInProgress;
  } finally {
    tokenRequestInProgress = null;
  }
}

async function requestGigaChat(messages) {
  const accessToken = await getAccessToken();

  const response = await fetch('https://api.giga.chat/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({
      model: GIGACHAT_MODEL,
      messages,
      stream: false,
      max_tokens: 500
    }),
    signal: AbortSignal.timeout(60000)
  });

  const data = await parseProviderResponse(response);

  if (!response.ok) {
    console.error(`GigaChat chat request failed (HTTP ${response.status}).`);
    throw new Error('GigaChat request failed.');
  }

  return data;
}

async function handleRequest(req, res) {
  if (!applyCors(req, res)) {
    sendJson(res, 403, { error: 'Origin is not allowed.' });
    return;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && (requestUrl.pathname === '/' || requestUrl.pathname === '/health')) {
    sendJson(res, 200, { ok: true, service: 'GigaChat Tilda backend' });
    return;
  }

  if (req.method !== 'POST' || requestUrl.pathname !== '/chat') {
    sendJson(res, 404, { error: 'Not found.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const messages = validateMessages(body?.messages);
    const data = await requestGigaChat(messages);
    sendJson(res, 200, data);
  } catch (error) {
    const statusCode = Number.isInteger(error.statusCode) ? error.statusCode : 502;

    if (statusCode >= 500) {
      console.error('Chat request failed:', error.message);
      sendJson(res, statusCode, { error: 'The chat service is temporarily unavailable.' });
      return;
    }

    sendJson(res, statusCode, { error: error.message });
  }
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error('Unhandled HTTP error:', error.message);
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Internal server error.' });
    } else {
      res.destroy();
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`GigaChat Tilda backend is listening on ${HOST}:${PORT}.`);
});

server.on('error', (error) => {
  console.error('HTTP server error:', error.message);
  process.exitCode = 1;
});
