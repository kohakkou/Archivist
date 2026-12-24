// `bun run check`: type-check, lint, formatação, testes e build ao mesmo tempo.
//
// Todas as etapas terminam mesmo quando uma falha, então uma rodada mostra todos os
// problemas. Só a saída das que falham é impressa.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// O cache muda de pasta quando as dependências mudam: o ESLint não percebe sozinho uma
// versão nova de plugin.
const lock = createHash('sha256')
  .update(readFileSync(`${ROOT}bun.lock`))
  .digest('hex');
const CACHE = `${ROOT}node_modules/.cache/check/${lock.slice(0, 12)}/`;
mkdirSync(CACHE, { recursive: true });

const tsc = (name, project) => [
  `tipos: ${name}`,
  ['tsc', '--noEmit', '-p', project, '--incremental', '--tsBuildInfoFile', `${CACHE}${name}.json`],
];
const cached = (file) => ['--cache', '--cache-strategy', 'content', '--cache-location', file];

const STEPS = [
  tsc('web', 'apps/web'),
  tsc('web-test', 'apps/web/test'),
  tsc('server', 'apps/server'),
  tsc('core', 'packages/core'),
  tsc('gatcg-api', 'packages/gatcg-api'),
  tsc('prices-api', 'packages/prices-api'),
  ['lint', ['eslint', '.', ...cached(`${CACHE}eslint.json`)]],
  ['formatação', ['run', 'format:check', ...cached(`${CACHE}prettier.json`)]],
  ['testes', ['test']],
  // Só o Vite: os tipos do site já são conferidos acima.
  ['build', ['run', '--filter', '@ga-deckbuilder/web', 'build:vite']],
];

function run([name, args]) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: process.stdout.isTTY ? '1' : '0' },
    });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8').on('data', (text) => (output += text));
    }
    child.on('close', (code) => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`${code === 0 ? 'OK   ' : 'FALHA'} ${seconds.padStart(5)} s  ${name}`);
      resolve({ name, code, output });
    });
  });
}

const failed = (await Promise.all(STEPS.map(run))).filter(({ code }) => code !== 0);
for (const { name, output } of failed) console.log(`\n--- ${name}\n${output.trim()}`);
process.exit(failed.length > 0 ? 1 : 0);
