import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { revealSolution, startSession, submitAttempt } from './tutor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 32 * 1024) {
  const chunks = [];
  let total = 0;

  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Request payload too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Malformed JSON request body');
    err.statusCode = 400;
    throw err;
  }
}

async function serveStatic(res, reqPath) {
  const relative = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(PUBLIC_DIR, relative);

  if (!resolved.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { error: 'Forbidden' });
    return;
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(data);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
  }
}

/**
 * Creates the HTTP request handler for Binary Search Buddy.
 * Exported separately so tests can exercise full HTTP routing without opening TCP ports.
 * @param {{ secret?: string, gradeProvider?: Function }} [options]
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>}
 */
export function createRequestHandler(options = {}) {
  return async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim())
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/session') {
      const session = startSession({ secret: options.secret });
      sendJson(res, 200, session);
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/attempt') {
      try {
        const body = await readJsonBody(req);
        const result = await submitAttempt({
          stateToken: body?.stateToken,
          message: body?.message,
          secret: options.secret,
          gradeProvider: options.gradeProvider
        });
        sendJson(res, result.statusCode, result.body);
      } catch (error) {
        sendJson(res, error?.statusCode || 400, { error: error?.message || 'Bad request' });
      }
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/reveal') {
      try {
        const body = await readJsonBody(req);
        const result = revealSolution({
          stateToken: body?.stateToken,
          secret: options.secret
        });
        sendJson(res, result.statusCode, result.body);
      } catch (error) {
        sendJson(res, error?.statusCode || 400, { error: error?.message || 'Bad request' });
      }
      return;
    }

    if (req.method === 'GET') {
      await serveStatic(res, url.pathname);
      return;
    }

    sendJson(res, 405, { error: 'Method not allowed' });
  };
}

/**
 * Creates the HTTP server for Binary Search Buddy with optional dependency overrides for testing.
 * @param {{ secret?: string, gradeProvider?: Function }} [options]
 * @returns {http.Server}
 */
export function createAppServer(options = {}) {
  return http.createServer(createRequestHandler(options));
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const port = Number(process.env.PORT) || 3000;
  const server = createAppServer();
  server.listen(port, () => {
    const mode = process.env.GEMINI_API_KEY ? 'Gemini + fallback' : 'Rule-based fallback (no GEMINI_API_KEY set)';
    console.log(`Binary Search Buddy listening on http://localhost:${port} [${mode}]`);
  });
}
