// Roda as suítes ponta a ponta em paralelo, cada uma no seu processo e navegador.
//
//   bun run e2e                          todas
//   bun run e2e decks import             só estas
//   bun run e2e --workers 1              em série
//
// Uma falha não interrompe as demais. A saída completa de cada suíte fica em
// `e2e/screenshots/logs/<suíte>.log`; a das que falham também é impressa no fim. Com uma suíte só,
// a saída aparece enquanto ela roda.
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { BASE, SHOTS } from './lib.mjs';

const DIR = fileURLToPath(new URL('.', import.meta.url));
const LOGS = `${SHOTS}logs/`;

/** As mais demoradas primeiro, para nenhuma sobrar sozinha no fim. As demais seguem em ordem. */
const SLOWEST = ['a11y', 'catalog', 'decks', 'ajustes', 'binders', 'comfort', 'responsive'];

/** Medem gestos e tempos curtos: rodam sozinhas, depois das outras. */
const ALONE = ['sample-hand', 'counter', 'dragdrop'];

/** Uma suíte travada é encerrada, com o navegador e os servidores que abriu. */
const TIMEOUT_MS = Number(process.env.E2E_SUITE_TIMEOUT_MS ?? 240_000);

const all = readdirSync(DIR)
  .filter((file) => file.endsWith('.e2e.mjs'))
  .map((file) => file.replace('.e2e.mjs', ''))
  .sort();

function usage(message) {
  console.error(`${message}\nUso: bun run e2e [suíte…] [--workers N]\nSuítes: ${all.join(', ')}`);
  process.exit(2);
}

let workers = Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2)));
const selected = [];
const args = process.argv.slice(2);
while (args.length > 0) {
  const arg = args.shift();
  if (arg === '--workers') {
    workers = Number(args.shift());
    if (!Number.isInteger(workers) || workers < 1) usage('--workers pede um inteiro positivo.');
  } else if (all.includes(arg)) selected.push(arg);
  else usage(`Suíte desconhecida: ${arg}`);
}

// Sem servidor, cada suíte esperaria até o próprio limite para falhar.
try {
  await fetch(BASE, { signal: AbortSignal.timeout(10_000) });
} catch {
  console.error(`Nada responde em ${BASE}. Suba o servidor antes (bun run dev).`);
  process.exit(1);
}

const rank = (name) => (SLOWEST.includes(name) ? SLOWEST.indexOf(name) : SLOWEST.length);
const suites = [...new Set(selected.length > 0 ? selected : all)].sort((a, b) => rank(a) - rank(b));
mkdirSync(LOGS, { recursive: true });

const running = new Set();

/** Encerra a suíte e tudo o que ela abriu (o grupo de processos inteiro). */
function kill(child) {
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    // O grupo já terminou.
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    for (const child of running) kill(child);
    process.exit(130);
  });
}

function run(name) {
  return new Promise((resolve) => {
    const started = Date.now();
    const path = `${LOGS}${name}.log`;
    const log = createWriteStream(path);
    const child = spawn(process.execPath, [`${DIR}${name}.e2e.mjs`], {
      stdio: ['ignore', 'pipe', 'pipe'],
      // Grupo próprio, para `kill` alcançar também o navegador e o Vite da suíte.
      detached: process.platform !== 'win32',
    });
    running.add(child);
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    if (suites.length === 1) {
      child.stdout.pipe(process.stdout, { end: false });
      child.stderr.pipe(process.stderr, { end: false });
    }
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      kill(child);
    }, TIMEOUT_MS);
    // O que a suíte deixou aberto seguraria a saída (e o `close`) para sempre.
    child.on('exit', () => kill(child));
    child.on('close', (code) => {
      clearTimeout(timer);
      running.delete(child);
      log.end(() => {
        const output = readFileSync(path, 'utf8');
        const total = output.match(/^\d+\/\d+ verificações ok$/m)?.[0] ?? '';
        const skipped = code === 0 && /^SKIP/m.test(output) && !/^PASS/m.test(output);
        const status = timedOut ? 'TEMPO' : code !== 0 ? 'FALHA' : skipped ? 'PULOU' : 'OK';
        const seconds = ((Date.now() - started) / 1000).toFixed(1);
        console.log(`${status.padEnd(6)} ${name.padEnd(12)} ${seconds.padStart(6)} s  ${total}`);
        resolve({ name, status, output });
      });
    });
  });
}

/** Consome a fila com `size` suítes ao mesmo tempo. */
async function pool(queue, size) {
  const results = [];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) results.push(await run(name));
    }),
  );
  return results;
}

const started = Date.now();
const results = [
  ...(await pool(
    suites.filter((name) => !ALONE.includes(name)),
    workers,
  )),
  ...(await pool(
    suites.filter((name) => ALONE.includes(name)),
    1,
  )),
];

const failed = results.filter(({ status }) => status === 'FALHA' || status === 'TEMPO');
for (const { name, status, output } of suites.length > 1 ? failed : [])
  console.log(`\n--- ${name} (${status})\n${output}`);
const skipped = results.filter(({ status }) => status === 'PULOU').length;
console.log(
  `\n${results.length - failed.length - skipped} ok, ${failed.length} com falha, ${skipped} puladas, ` +
    `em ${Math.round((Date.now() - started) / 1000)} s (${workers} por vez)`,
);
process.exit(failed.length > 0 ? 1 : 0);
