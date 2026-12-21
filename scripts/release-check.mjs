// Run after building. No browser, public listener, saved credentials or shared test database.
import { fork, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { PGlite } from '@electric-sql/pglite';

const base = 'http://127.0.0.1:3199';
const origin = 'https://release.invalid';
const sandbox = 'https://d2fx6o52qv8n2b.cloudfront.net';
let launcher;
let stage = 'setup';
function check(ok) {
  if (!ok) throw new Error();
}
async function waitFor(fn, seconds = 40) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const result = await fn();
    if (result) return result;
    await sleep(1000);
  }
  throw new Error();
}
async function fetchSafe(url, body, headers = {}) {
  return fetch(url, {
    redirect: 'error',
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(url.startsWith(base) ? 125000 : 16000),
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body && JSON.stringify(body),
  });
}
async function tms(path, key, body) {
  for (let i = 0; i < 4; i++) {
    const r = await fetchSafe(sandbox + path, body, key ? { Authorization: 'Bearer ' + key } : {});
    if (r.ok) return r.json();
    check(!body && (r.status === 429 || r.status >= 500));
    await sleep(
      r.status === 429 ? (Number(r.headers.get('Retry-After')) || 60) * 1000 : 500 * 2 ** i,
    );
  }
  throw new Error();
}
async function app(path, body) {
  const r = await fetchSafe(base + path, body);
  check(r.status === 200);
  return r.json();
}
async function boot(env) {
  check(
    !(await fetch(base).then(
      () => true,
      () => false,
    )),
  );
  launcher = fork('scripts/serve.mjs', [], { env, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  await waitFor(async () => {
    check(launcher.exitCode === null);
    return fetch(base).then(
      async (r) => r.ok && (await r.text()).includes('Dellivery'),
      () => false,
    );
  });
  const health = await fetchSafe(base + '/api/health');
  check(
    health.status === 200 &&
      health.headers.get('cache-control')?.includes('no-store') &&
      (await health.text()) === 'ok',
  );
}
async function stop() {
  if (launcher?.connected) {
    const done = once(launcher, 'exit');
    launcher.disconnect();
    await done;
  }
  launcher = undefined;
}
async function run() {
  check(existsSync('.next/BUILD_ID'));
  mkdirSync('.local', { recursive: true });
  const dir = mkdtempSync(resolve('.local', 'release-'));
  const demo = await tms('/v1/sandbox/tenants', null, { name: 'Synthetic inbox rehearsal' });
  const grader = await tms('/v1/sandbox/tenants', null, { name: 'Synthetic grading rehearsal' });
  check(demo.api_key && demo.tenant_id && grader.api_key && demo.api_key !== grader.api_key);
  const seed = (key) =>
    tms('/v1/sandbox/ndr', key, {
      reason_code: 'CUSTOMER_NOT_REACHABLE',
      language: 'hinglish',
      customer_name: 'Synthetic QA',
    });
  const incoming = await seed(demo.api_key);
  const { awb } = await seed(grader.api_key);
  const env = {
    ...process.env,
    APP_SECRET: randomBytes(32).toString('hex'),
    NDR_DATA_DIR: dir,
    DEMO_TMS_KEY: demo.api_key,
    DEMO_TENANT_ID: String(demo.tenant_id),
    DEMO_AWB: '',
    EVAL_ENABLED: 'true',
    OPS_PASSCODE: randomBytes(24).toString('hex'),
    PUBLIC_ORIGIN: origin,
    NDR_REHEARSAL: '0',
    PORT: '3199',
  };
  // Exercise the container-only configuration without opening a non-loopback socket.
  stage = 'Railway preflight';
  const preflight = (mount, port = '3199') =>
    spawnSync(process.execPath, ['scripts/serve.mjs', '--railway', '--check'], {
      encoding: 'utf8',
      env: {
        ...env,
        PORT: port,
        RAILWAY_ENVIRONMENT_ID: 'local-check',
        RAILWAY_VOLUME_MOUNT_PATH: mount,
      },
    });
  const ready = preflight(dir);
  check(ready.status === 0 && ready.stdout.trim() === 'Validated listener 0.0.0.0 3199');
  check(
    preflight('').status === 1 &&
      preflight(resolve(dir, 'other')).status === 1 &&
      preflight(dir, '').status === 1,
  );
  console.log('PASS container bind selection and mount/port guards (dry run)');
  stage = 'production startup and origin checks';
  await boot(env);
  const join = { action: 'join', code: env.OPS_PASSCODE };
  check((await fetchSafe(base + '/api/desk', join)).status === 403);
  const allowed = await fetchSafe(base + '/api/desk', join, { Origin: origin });
  const cookie = allowed.headers.get('set-cookie') || '';
  check(
    allowed.ok &&
      /HttpOnly/i.test(cookie) &&
      /Secure/i.test(cookie) &&
      /SameSite=strict/i.test(cookie),
  );
  console.log('PASS production launcher, origin rejection and secure desk cookie');
  stage = 'grader contract';
  const route = '/api/eval/conversations';
  async function post(path, body) {
    const x = await app(route + path, body);
    check(Object.keys(x).sort().join(',') === (path ? 'messages' : 'conversation_id,messages'));
    check(
      Array.isArray(x.messages) &&
        x.messages.length === 1 &&
        Object.keys(x.messages[0]).join() === 'text' &&
        typeof x.messages[0].text === 'string',
    );
    return x;
  }
  const c = await post('', { awb, tms_api_key: grader.api_key });
  check(typeof c.conversation_id === 'string' && c.conversation_id.length > 0);
  const send = async (text) =>
    (await post('/' + c.conversation_id + '/messages', { text })).messages[0].text;
  const tomorrow = new Date(Date.now() + 330 * 60000 + 86400000);
  const sunday = tomorrow.getUTCDay() === 0;
  if (sunday) tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const day = tomorrow.toISOString().slice(0, 10);
  const ask = await send(sunday ? 'parso shaam' : 'kal shaam');
  check(ask.includes(day) && ask.includes('shaam') && ask.includes('confirm'));
  async function evidence(count) {
    const result = await tms('/v1/shipments/' + encodeURIComponent(awb), grader.api_key);
    check(result.timeline.filter((e) => e.event === 'REATTEMPT_SCHEDULED').length === count);
    check(
      count === 0
        ? result.next_attempt === null
        : result.next_attempt.date === day &&
            result.next_attempt.slot === 'evening' &&
            result.status === 'REATTEMPT_SCHEDULED',
    );
  }
  await evidence(0);
  stage = 'confirmation and independent TMS read';
  check((await send('haan, confirm kar do')).includes('schedule ho gayi'));
  await evidence(1);
  console.log(
    'PASS exact grader shapes, independent tenant, zero before confirmation and one on return',
  );
  stage = 'automatic full feed and local outreach';
  const inbox = await waitFor(async () => {
    const data = await app('/api/inbox');
    check(data.automatic && !data.error && !data.rows.some((r) => r.chat_id === c.conversation_id));
    return data.last && data.rows.find((r) => r.ndr_id === incoming.ndr_id)?.chat_id && data;
  }, 600);
  const rows = inbox.rows;
  check(rows.length > 50 && new Set(rows.map((r) => r.ndr_id)).size === rows.length);
  const id = rows.find((r) => r.ndr_id === incoming.ndr_id).chat_id;
  const local = () => app('/api/chat?id=' + id);
  const before = await local();
  check(!before.operation && before.messages.length === 1 && before.messages[0].who === 'agent');
  console.log('PASS automatic feed, unique rows', rows.length, 'and browser-independent outreach');
  await stop();
  stage = 'offline due fixture in isolated persistent database';
  const pg = new PGlite(resolve(dir, 'pg'));
  try {
    const state = await pg.query(
      "SELECT body->>'state' AS status FROM operations WHERE chat_id=$1",
      [c.conversation_id],
    );
    check(state.rows.length === 1 && state.rows[0].status === 'verified');
    // Simulate elapsed time only on our disposable unanswered chat, with the server off.
    const due = new Date(Date.now() - 31 * 60000).toISOString();
    const fixture = await pg.query(
      "UPDATE chats SET body=jsonb_set(body,'{messages,0,at}',to_jsonb($1::text)) WHERE id=$2 RETURNING id",
      [due, id],
    );
    check(fixture.rows.length === 1);
  } finally {
    await pg.close();
  }
  stage = 'first restart, reminder and duplicate confirmation';
  await boot(env);
  const reminded = await waitFor(async () => {
    const s = await local();
    return s.reminderAt && s;
  });
  check(
    reminded.messages.length === 2 &&
      reminded.messages[0].text === before.messages[0].text &&
      !reminded.operation,
  );
  check((await send('haan')).includes('schedule ho gayi'));
  await evidence(1);
  console.log('PASS saved operation, duplicate after restart, one due reminder');
  await stop();
  stage = 'second restart and disabled grader';
  await boot({ ...env, EVAL_ENABLED: 'false' });
  for (const path of [route, route + '/' + c.conversation_id + '/messages'])
    check((await fetchSafe(base + path, {})).status === 404);
  // Wait for a whole new automatic snapshot, not merely the one stored on disk.
  const replay = await waitFor(async () => {
    const data = await app('/api/inbox');
    check(data.automatic && !data.error);
    return data.last && data.last !== inbox.last && data;
  }, 300);
  check(
    replay.rows.length === rows.length &&
      new Set(replay.rows.map((r) => r.ndr_id)).size === rows.length,
  );
  console.log('PASS full automatic replay after restart, unique rows', replay.rows.length);
  const after = await local();
  check(
    after.messages.length === 2 && after.reminderAt === reminded.reminderAt && !after.operation,
  );
  check(
    (await app('/api/inbox')).rows.filter((r) => r.ndr_id === incoming.ndr_id && r.chat_id === id)
      .length === 1,
  );
  console.log('PASS second restart, no duplicate reminder or chat, both hooks disabled');
}
try {
  await run();
} catch {
  console.error('Release check failed at', stage);
  process.exitCode = 1;
} finally {
  await stop();
}
