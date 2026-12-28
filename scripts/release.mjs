// Builds the app for a real server:
//   API_URL=https://api.example.com/api npm run build:release
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PAGE = fileURLToPath(
  new URL('../dist/inventory-staff-dashboard/browser/index.html', import.meta.url),
);
const ANGULAR = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));

/** Checks the address, because a wrong one shows only when somebody opens the finished app. */
function readAddress(text) {
  if (!text || !URL.canParse(text)) {
    throw new Error('Set API_URL to the address of the backend, like https://api.example.com/api');
  }
  const { protocol, hostname, origin, pathname, search, hash, username } = new URL(text);
  const isLocal = hostname === 'localhost';
  if (protocol !== 'https:' && !(protocol === 'http:' && isLocal)) {
    throw new Error('API_URL must start with https://, because passwords are sent there');
  }
  if (search || hash || username) {
    throw new Error('API_URL must only have a host and a path');
  }
  return { api: origin + pathname.replace(/\/+$/, ''), origin };
}

/** The page may talk to this backend only, and not to the computer of whoever opens it. */
function allowOnly(origin, page) {
  const from = "img-src 'self' data: http://localhost:8080;";
  const to = "connect-src 'self' http://localhost:8080 ws://localhost:8080 ws://localhost:3000;";
  if (!page.includes(from) || !page.includes(to)) {
    throw new Error(
      'The Content Security Policy in src/index.html is not the one this script knows',
    );
  }
  return page
    .replace(from, `img-src 'self' data: ${origin};`)
    .replace(to, `connect-src 'self' ${origin} ${origin.replace(/^http/, 'ws')};`);
}

try {
  const { api, origin } = readAddress(process.env.API_URL);
  const { status } = spawnSync(
    process.execPath,
    [ANGULAR, 'build', '--configuration=production', `--define=API_URL=${JSON.stringify(api)}`],
    { stdio: 'inherit' },
  );
  if (status !== 0) {
    process.exit(status ?? 1);
  }
  writeFileSync(PAGE, allowOnly(origin, readFileSync(PAGE, 'utf8')));
  console.log(`Built for ${api}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
