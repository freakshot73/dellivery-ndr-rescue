// Windows only. Keep the synthetic tenant and encryption key out of Git, arguments and console.
import { resolve } from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes, createHmac } from 'node:crypto';

if (process.env.DATABASE_URL) throw new Error('Unset DATABASE_URL for the local demo and tests.');
const root = 'https://d2fx6o52qv8n2b.cloudfront.net';
const mode = process.argv[2] || 'dev';
mkdirSync('.local', { recursive: true });
function protect(input, decrypt = false) {
  const action = decrypt
    ? "$s=ConvertTo-SecureString $v; [Net.NetworkCredential]::new('', $s).Password"
    : 'ConvertFrom-SecureString (ConvertTo-SecureString $v -AsPlainText -Force)';
  const env = { ...process.env };
  for (const k in env) if (k.toLowerCase() === 'psmodulepath') delete env[k];
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$ErrorActionPreference='Stop'; $v=[Console]::In.ReadToEnd().Trim(); " + action,
    ],
    { input, encoding: 'utf8', env },
  );
  if (result.status !== 0 || !result.stdout.trim())
    throw new Error('Local Windows vault unavailable');
  return result.stdout.trim();
}
async function provision(path, make) {
  if (existsSync(path)) return JSON.parse(protect(readFileSync(path, 'utf8'), true));
  const value = await make();
  writeFileSync(path, protect(JSON.stringify(value)), { flag: 'wx' });
  return value;
}
async function create(path, body, key) {
  const res = await fetch(root + path, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: 'Bearer ' + key } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Synthetic setup failed: HTTP ' + res.status);
  return res.json();
}
async function main() {
  if (mode === 'poll') {
    const port = Number(process.env.PORT || 3000);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error();
    const secret = JSON.parse(protect(readFileSync('.local/key.dpapi', 'utf8'), true));
    const response = await fetch('http://127.0.0.1:' + port + '/api/inbox/poll', {
      method: 'POST',
      redirect: 'error',
      headers: { 'X-Poll-Token': createHmac('sha256', secret).update('poll').digest('hex') },
      signal: AbortSignal.timeout(600000),
    });
    const result = await response.json();
    if (result.state === 'busy') {
      console.log('Feed sync already running.');
      process.exitCode = 2;
      return;
    }
    if (!response.ok || result.state !== 'done') {
      console.error('Sync failed. See the ops inbox.');
      process.exitCode = 1;
      return;
    }
    console.log(
      'Sync complete | pages',
      Number(result.pages),
      '| open',
      Number(result.rows),
      '| new',
      Number(result.added),
    );
    return;
  }
  // Hosted examples can share a phone even across different AWBs.
  // Never reset a suppression. Tests that exercise STOP need their own new tenant.
  const isolation = randomBytes(10).toString('hex');
  const tenant = await provision(
    mode === 'host'
      ? '.local/host.dpapi'
      : mode === 'preview'
        ? '.local/preview.dpapi'
        : mode === 'restart'
          ? '.local/restart-' + isolation + '.dpapi'
          : mode === 'outcomes'
            ? '.local/outcomes-' + isolation + '.dpapi'
            : mode === 'live'
              ? '.local/regression.dpapi'
              : '.local/tenant.dpapi',
    () => create('/v1/sandbox/tenants', { name: 'Disposable rescue lab' }),
  );
  if (!tenant.api_key) throw new Error('Missing key');
  const seed = () =>
    create(
      '/v1/sandbox/ndr',
      {
        reason_code: 'CUSTOMER_NOT_REACHABLE',
        language: 'hinglish',
        customer_name: 'Synthetic Tester',
      },
      tenant.api_key,
    );
  if (mode === 'seed') {
    const { awb } = await seed();
    writeFileSync('.local/demo.dpapi', protect(JSON.stringify({ awb })));
    console.log('Fresh synthetic case ready. Restart the local server to load it.');
    return;
  }
  const secret = await provision('.local/key.dpapi', () => randomBytes(32).toString('hex'));
  const demo =
    mode === 'host' || mode === 'preview'
      ? { awb: '' }
      : await provision('.local/demo.dpapi', async () => ({ awb: (await seed()).awb }));
  const outcomes = mode === 'outcomes';
  const live = mode === 'live' || outcomes;
  const dropTarget = live && !outcomes ? (await seed()).awb : '';
  const env = {
    ...process.env,
    APP_SECRET: secret,
    DEMO_TMS_KEY: tenant.api_key,
    DEMO_TENANT_ID: String(tenant.tenant_id || ''),
    NDR_POLL_ENABLED: mode === 'watch' ? 'true' : 'false',
    DEMO_AWB: demo.awb,
    NEXT_TELEMETRY_DISABLED: '1',
    NDR_TEST_RUN: live ? '1' : '0',
    NDR_TEST_DROP: dropTarget,
    NDR_TEST_NEW_LOSS: outcomes ? '1' : '0',
    EVAL_ENABLED: live ? 'true' : process.env.EVAL_ENABLED || 'false',
  };
  if (mode === 'restart') {
    const { run } = await import('./restart.mjs');
    return run({
      ...env,
      DEMO_AWB: (await seed()).awb,
      NDR_JOB_TEST: '1',
      NDR_TEST_RUN: '1',
      NDR_DATA_DIR: '.local/restart',
    });
  }
  if (mode === 'preview' || mode === 'host') {
    if (mode === 'preview')
      Object.assign(env, {
        PORT: '3197',
        PUBLIC_ORIGIN: 'http://127.0.0.1:3197',
        OPS_PASSCODE: randomBytes(22).toString('hex'),
        EVAL_ENABLED: 'true',
        NDR_REHEARSAL: '1',
        NDR_DATA_DIR: resolve('.local', 'preview'),
        DEMO_AWB: '',
      });
    else {
      env.NDR_DATA_DIR = resolve('.local', 'host');
      env.DEMO_AWB = '';
      env.NDR_REHEARSAL = '0';
    }
    const args =
      mode === 'preview'
        ? ['node_modules/@playwright/test/cli.js', 'test', '-c', 'playwright.preview.config.ts']
        : ['scripts/serve.mjs'];
    const proc = spawn(process.execPath, args, { env, stdio: 'inherit' });
    proc.on('exit', (code) => {
      process.exitCode = code ?? 1;
    });
    return;
  }
  const args = live
    ? [
        'node_modules/@playwright/test/cli.js',
        'test',
        ...(outcomes ? ['-c', 'playwright.outcomes.config.ts'] : []),
      ]
    : [
        'node_modules/next/dist/bin/next',
        mode === 'watch' ? 'start' : mode,
        ...(mode === 'dev' ? ['--webpack'] : []),
        '-H',
        '127.0.0.1',
      ];
  const child = spawn(process.execPath, args, { env, stdio: 'inherit' });
  child.on('exit', (code) => {
    process.exitCode = code ?? 1;
  });
}
main().catch((error) => {
  if (
    /^(Synthetic setup failed: HTTP \d{3}|Local Windows vault unavailable|Startup timeout|Port busy|Transition timeout)$/.test(
      error.message,
    )
  )
    console.error(error.message);
  if (error.code === 'ERR_ASSERTION') console.error('Check failed at last reported stage.');
  if (mode === 'poll') {
    console.error('Sync unavailable. Check the running local app, PORT and Windows vault.');
    process.exitCode = 1;
    return;
  }
  console.error(
    'Local setup failed. Check Windows DPAPI and TMS availability. No writes were retried.',
  );
  process.exitCode = 1;
});
