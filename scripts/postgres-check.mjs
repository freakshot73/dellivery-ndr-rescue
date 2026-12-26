// Disposable loopback PostgreSQL only. Two independent production Next processes and an offline TMS.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { chromium } from '@playwright/test';
import { schema } from './schema.mjs';

let stage = 'setup',
  browser,
  client;
const check = (ok) => {
  if (!ok) throw Error('Check failed');
};
const token = () => randomBytes(32).toString('hex');
const ns = 'test_' + token().slice(0, 16);
const servers = new Map();
const base = (port) => 'http://127.0.0.1:' + port;
const a = 3215,
  b = 3216;
const secret = token(),
  demo = token();
const sql = (s, args) => client.query(s, args);
const row = async (s, args) => (await sql(s, args)).rows[0];
const post = (port, path, body = {}, headers = {}) =>
  fetch(base(port) + path, {
    method: 'POST',
    headers: { origin: base(port), 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
const job = (port, run) =>
  post(
    port,
    '/api/jobs',
    {},
    { authorization: 'Bearer ' + secret, ...(run ? { 'ce-id': run } : {}) },
  );
async function stop() {
  for (const child of servers.values()) {
    if (child.exitCode !== null || child.signalCode) continue;
    await new Promise((resolve) => {
      child.once('exit', resolve);
      child.kill();
    });
  }
  servers.clear();
}
async function boot(env) {
  await Promise.all(
    [a, b].map(async (port) => {
      const health = base(port) + '/api/health';
      if (await fetch(health).catch(() => null)) throw Error();
      const child = spawn(
        process.execPath,
        [
          '--require',
          './tests/pg-transport.cjs',
          'node_modules/next/dist/bin/next',
          'start',
          '-H',
          '127.0.0.1',
          '-p',
          String(port),
        ],
        { env, windowsHide: true, stdio: 'ignore' },
      );
      servers.set(port, child);
      for (let i = 0; i < 80; i++) {
        await sleep(250);
        check(child.exitCode === null);
        if ((await fetch(health).catch(() => null))?.ok) return;
      }
      throw Error();
    }),
  );
}
try {
  const url = new URL(process.env.TEST_DATABASE_URL);
  check(url.hostname === '127.0.0.1' && !url.search && !process.env.VERCEL);
  client = new pg.Client({ connectionString: url.href });
  await client.connect();
  await sql('CREATE SCHEMA ' + ns);
  await sql('SET search_path TO ' + ns);
  await sql(schema);
  await sql(schema);
  url.searchParams.set('options', '-c search_path=' + ns);
  mkdirSync('.local', { recursive: true });
  const dir = mkdtempSync('.local/worker-');
  const file = (k) => join(dir, k);
  const mark = (k) => writeFileSync(file(k), '');
  const lines = (k) =>
    existsSync(file(k)) ? readFileSync(file(k), 'utf8').trim().split('\n') : [];
  const env = {
    ...process.env,
    DATABASE_URL: url.href,
    RESCUE_TEST_DIR: dir,
    APP_SECRET: token(),
    DEMO_TMS_KEY: demo,
    DEMO_TENANT_ID: token(),
    OPS_PASSCODE: token(),
    CRON_SECRET: secret,
    EVAL_ENABLED: 'true',
    NEXT_TELEMETRY_DISABLED: '1',
    NDR_TEST_RUN: '0',
    PUBLIC_ORIGIN: '',
  };
  stage = 'boot';
  await boot(env);
  stage = 'authenticated overlap and partial feed';
  check((await post(a, '/api/jobs')).status === 401);
  mark('defer');
  const overlap = await Promise.all([job(a), job(b)]);
  check(
    overlap
      .map((r) => r.status)
      .sort()
      .join() === '409,503',
  );
  check((await row('select count(*)::int n from inbox')).n === 0);
  check((await row('select snapshot from feed_checkpoint')).snapshot.page === 11);
  unlinkSync(file('defer'));
  // Advance only the test schema to the next simulated tick.
  async function nextTick() {
    await sql("DELETE FROM runtime_locks WHERE resource LIKE 'tick:%'");
    await sql('DELETE FROM budgets');
  }
  await nextTick();
  stage = 'continuation and outreach';
  check((await job(b)).ok);
  check((await (await job(a)).json()).state === 'duplicate');
  check(lines('pages').join() === '1,2,3,4,5,6,7,8,9,10,11,11');
  check((await row('select count(*)::int n from inbox')).n === 11);
  check((await row('select count(*)::int n from chats')).n === 1);
  const snapshot = await (await fetch(base(a) + '/api/inbox')).json();
  const refresh = () =>
    fetch(base(b) + '/api/inbox', { headers: { 'x-inbox-version': snapshot.version } }).then((r) =>
      r.json(),
    );
  check(snapshot.rows.length === 11 && (await refresh()).unchanged === true);
  const fresh = (await row("select id from chats where awb='FRESH'")).id;
  console.log('PASS auth, overlap, 429, checkpoint, 11 pages and single fresh outreach');
  const state = async (id) =>
    (await row('select body from operations where chat_id=$1', [id]))?.body;
  const path = '/api/eval/conversations';
  async function grader(port, suffix, body) {
    const r = await post(port, path + suffix, body);
    check(r.ok);
    const result = await r.json();
    check(Object.keys(result).sort().join() === (suffix ? 'messages' : 'conversation_id,messages'));
    check(
      Array.isArray(result.messages) &&
        result.messages.every(
          (m) => Object.keys(m).join() === 'text' && typeof m.text === 'string',
        ),
    );
    return result;
  }
  for (const awb of ['SLOT', 'LATE']) {
    stage = awb + ' evaluator start';
    const key = awb === 'SLOT' ? token() : demo;
    const { conversation_id: id, messages } = await grader(a, '', { awb, tms_api_key: key });
    check(messages.length === 1);
    const suffix = '/' + id + '/messages';
    const day = new Date(Date.now() + (24 + 5.5) * 3600000);
    if (day.getUTCDay() === 0) day.setUTCDate(day.getUTCDate() + 1);
    const date = day.toISOString().slice(0, 10);
    stage = awb + ' proposal';
    check((await grader(b, suffix, { text: date + ' shaam' })).messages[0].text.includes(date));
    check(!(await state(id)) && !lines('sends').includes(awb));
    stage = awb + ' concurrent confirmation';
    await Promise.all([a, b].map((port) => grader(port, suffix, { text: 'haan' })));
    check(lines('sends').filter((x) => x === awb).length === 1);
    check((await state(id)).state === (awb === 'LATE' ? 'pending' : 'verified'));
  }
  console.log(
    'PASS exact eval shapes, zero sends before confirmation, one each after concurrent confirms, lost receipt and delayed evidence',
  );
  check((await refresh()).version !== snapshot.version);
  console.log('PASS unchanged inbox shortcut and cross-server invalidation');
  stage = 'cold restart';
  await sql(
    "UPDATE chats SET body=jsonb_set(body,'{messages,0,at}',to_jsonb((now()-interval '31 minutes')::text)) WHERE id=$1",
    [fresh],
  );
  await stop();
  await boot(env);
  await nextTick();
  mark('visible');
  stage = 'reminder and recovery';
  const occurrence = token();
  const one = await (await job(a, occurrence)).json();
  check(one.sent === 1 && one.feed === 'done');
  await nextTick();
  check((await (await job(b, occurrence)).json()).state === 'duplicate');
  console.log('PASS duplicate authenticated schedule execution ID across instances');
  check(
    (await row("select count(*)::int n from operations where body->>'state'='verified'")).n === 2,
  );
  check(lines('sends').length === 2);
  await nextTick();
  check((await (await job(b)).json()).sent === 0);
  check(
    (await row("select jsonb_array_length(body->'messages') n from chats where id=$1", [fresh]))
      .n === 2,
  );
  check((await row("select count(*)::int n from chats where awb='FRESH'")).n === 1);
  console.log(
    'PASS restart, single persisted reminder, pending recovered by read, no replay or duplicate chat',
  );
  stage = 'delayed handoff';
  await sql(
    "UPDATE chats SET body=jsonb_set(body,'{reminderAt}',to_jsonb((now()-interval '31 minutes')::text)) WHERE id=$1",
    [fresh],
  );
  await nextTick();
  const handoff = await (await job(a)).json();
  check(handoff.handed === 1 && handoff.sent === 0);
  console.log('PASS no-reply handoff');
  stage = 'rate limit';
  await nextTick();
  const pin = (port, pincode) => post(port, '/api/serviceability', { pincode });
  check((await pin(a, 'bad')).status === 400);
  const waiting = pin(a, '111111');
  for (let i = 0; i < 100 && !existsSync(file('paused')); i++) await sleep(20);
  await sleep(150);
  const paused = Date.now();
  check((await pin(b, '222222')).ok && Date.now() - paused > 1350 && (await waiting).ok);
  const requests = await Promise.all(
    Array.from({ length: 27 }, (_, i) => pin(i % 2 ? a : b, '444444')),
  );
  check(requests.every((r) => r.ok));
  check((await row("select jsonb_array_length(body->'times') n from budgets")).n === 30);
  await sql(
    "UPDATE budgets SET body=jsonb_set(body,'{times,0}',to_jsonb((extract(epoch FROM now())*1000)::bigint-58000))",
  );
  const overflow = pin(b, '444444');
  await sleep(400);
  check(lines('pins').length === 29);
  check((await overflow).ok);
  check(lines('pins').length === 30);
  console.log('PASS shared Retry-After and rolling 30-call ceiling');
  await nextTick();
  stage = 'expired lock';
  await sql(
    "insert into runtime_locks values ('chat:'||$1::text,gen_random_uuid(),now()-interval '1 second')",
    [fresh],
  );
  check((await fetch(base(a) + '/api/chat?id=' + fresh + '&ops=1')).ok);
  check(!(await row("select 1 from runtime_locks where resource='chat:'||$1::text", [fresh])));
  console.log('PASS expired lease takeover');
  stage = 'browser';
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  await page.goto(base(a) + '/ops');
  await page.getByText('FRESH', { exact: true }).first().waitFor({ state: 'attached' });
  const late = (await row("select id from chats where awb='LATE'")).id;
  const exportUrl = '/api/desk/export?id=' + late;
  check((await fetch(base(a) + exportUrl)).status === 403);
  await page.goto(base(a) + '/ops?id=' + late);
  for (const [p, expected] of [
    ['444444', 'Serviceable in'],
    ['222222', 'outside sandbox'],
    ['333333', 'Coverage unknown'],
  ]) {
    stage = 'browser PIN ' + expected;
    await page.getByLabel('Delivery pincode').fill(p);
    await page.getByRole('button', { name: 'Check coverage' }).click();
    await page.getByText(expected).waitFor();
  }
  stage = 'operator export';
  await page.getByLabel('Desk code').fill(env.OPS_PASSCODE);
  await page.getByRole('button', { name: 'Join desk' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('Download masked audit').click(),
  ]);
  const raw = readFileSync(await download.path(), 'utf8');
  check(
    ![demo, secret, late, 'LATE', 'haan', 'shaam', 'text', 'token', 'payload', 'sealed'].some((s) =>
      raw.includes(s),
    ),
  );
  check(JSON.parse(raw).writes[0].evidence === 'TMS timeline matched');
  check(lines('sends').length === 2);
  console.log(
    'PASS Edge mobile Ops, PIN yes/no/unknown, anonymous denial and masked operator download',
  );
} catch {
  console.error('Postgres regression failed at ' + stage);
  process.exitCode = 1;
} finally {
  await browser?.close();
  await stop();
  if (client) {
    await client.query('DROP SCHEMA IF EXISTS ' + ns + ' CASCADE').catch(() => {
      process.exitCode = 1;
    });
    await client.end().catch(() => {});
  }
}
