// Apoio das suítes com conta fictícia (account, admin, connect, metagame e sharelinks): um Vite
// próprio, a sessão já salva e o Supabase simulado pela rede do navegador.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WEB_DIR = fileURLToPath(new URL('../apps/web/', import.meta.url));

/** Sobe o Vite com a conta fictícia e espera ele responder. Devolve a função que o encerra. */
export async function startVite(port, supabaseUrl) {
  const vitePackage = createRequire(join(WEB_DIR, 'package.json')).resolve('vite/package.json');
  const bin = join(dirname(vitePackage), 'bin', 'vite.js');
  const vite = spawn(process.execPath, [bin, '--port', String(port), '--strictPort'], {
    cwd: WEB_DIR,
    env: {
      ...process.env,
      VITE_SUPABASE_URL: supabaseUrl,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'e2e-publishable-key',
    },
    stdio: 'ignore',
  });
  const stop = () => vite.kill();
  process.on('exit', stop);

  const url = `http://localhost:${port}/`;
  const end = Date.now() + 30_000;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return stop;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Vite não respondeu em ${url}`);
}

/**
 * Rota do Supabase simulado: responde ao preflight (CORS) e entrega o resto a `answer`, com
 * `json(status, body)` para responder.
 */
export const supabaseRoute = (answer) => (route) => {
  const request = route.request();
  const method = request.method();
  const cors = { 'access-control-allow-origin': '*' };
  if (method === 'OPTIONS') {
    return route.fulfill({
      status: 204,
      headers: {
        ...cors,
        'access-control-allow-headers': '*',
        'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
      },
    });
  }
  const json = (status, body) =>
    route.fulfill({
      status,
      headers: { ...cors, 'content-type': 'application/json' },
      body: body === undefined ? '' : JSON.stringify(body),
    });
  return answer({ request, method, url: new URL(request.url()), json });
};

/** Filtros `eq` e `in` da URL (PostgREST) numa função; os demais vão para `unexpected`. */
export function filtersOf(url, unexpected) {
  const filters = [];
  for (const [name, raw] of url.searchParams) {
    if (['select', 'order', 'offset', 'limit', 'columns'].includes(name)) continue;
    const [op, ...rest] = raw.split('.');
    const value = rest.join('.');
    if (op === 'eq') filters.push((row) => String(row[name]) === value);
    else if (op === 'in') {
      const list = value
        .replace(/^\(|\)$/g, '')
        .split(',')
        .map((v) => v.replace(/^"|"$/g, ''));
      filters.push((row) => list.includes(String(row[name])));
    } else unexpected.push(`filtro ${name}=${raw}`);
  }
  return (row) => filters.every((f) => f(row));
}

/** Colunas pedidas em `select`. */
export function pick(row, url) {
  const select = url.searchParams.get('select');
  if (!select || select === '*') return { ...row };
  return Object.fromEntries(select.split(',').map((c) => [c.trim(), row[c.trim()]]));
}

/** Sessão salva como o cliente do Supabase a deixa depois do login. */
export function sessionJson(user) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp, role: 'authenticated', aud: 'authenticated' })}.e2e`;
  return JSON.stringify({
    access_token: jwt,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: 'e2e-refresh',
    user,
  });
}

/** Deixa `user` já entrado no contexto (`null`: sem conta) e, se vier, o tema escolhido. */
export function seedSession(context, user, theme = null) {
  return context.addInitScript(
    ({ session, theme }) => {
      try {
        if (theme) localStorage.setItem('ga-theme', theme);
        if (session && !localStorage.getItem('e2e-seeded')) {
          localStorage.setItem('archivist-auth', session);
          localStorage.setItem('e2e-seeded', '1');
        }
      } catch {
        // about:blank
      }
    },
    { session: user && sessionJson(user), theme },
  );
}
