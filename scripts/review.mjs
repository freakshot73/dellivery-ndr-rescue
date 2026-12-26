// Run from the repository root. Inspect bytes locally, print only counts and safe reasons.
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
function git(...args) {
  const p = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (p.status !== 0) throw new Error('Git read failed.');
  return p.stdout.trimEnd();
}
const lines = (s) => s.split(/\r?\n/).filter(Boolean);
const manifest = lines(readFileSync('PUBLIC_FILES.txt', 'utf8'));
const allowed = new Set(manifest);
if (!manifest.length || manifest.length !== allowed.size)
  throw new Error('Empty or duplicate manifest entries');
const known = [
  process.env.TEST_DATABASE_URL,
  process.env.DATABASE_URL,
  process.env.CRON_SECRET,
  process.env.DEMO_TMS_KEY,
  process.env.APP_SECRET,
  process.env.OPS_PASSCODE,
].filter(Boolean);
if (process.platform === 'win32' && existsSync('.local')) {
  const env = { ...process.env };
  for (const k in env) if (k.toLowerCase() === 'psmodulepath') delete env[k];
  const ps =
    "$ErrorActionPreference='Stop'; Get-ChildItem -LiteralPath .local -Filter '*.dpapi' | ForEach-Object { $secure=ConvertTo-SecureString (Get-Content -LiteralPath $_.FullName); $d=[Net.NetworkCredential]::new('', $secure).Password | ConvertFrom-Json; if ($d.api_key) { $d.api_key }; if($_.Name -eq 'key.dpapi'){ $d } }";
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    encoding: 'utf8',
    env,
  });
  if (result.status !== 0) throw new Error('Cannot verify protected local credentials.');
  known.push(...lines(result.stdout));
}
let failures = 0;
function fail(reason) {
  failures++;
  console.error('Review required:', reason);
}
const ids = new Set();
const revisions = lines(git('rev-list', '--all'));
function inspectFile(path, hash, mode) {
  if (!allowed.has(path) || !/^(100644|100755)$/.test(mode)) fail('unapproved path or file mode');
  if (
    /(^|\/)(\.local|\.next|node_modules|test-results|\.git)(\/|$)|\.(dpapi|zip|har|db|pem|sqlite|jsonl|csv|log|key)$|^\.env(?!\.example$)/i.test(
      path,
    )
  )
    fail('forbidden file class');
  ids.add(hash);
}
for (const rev of revisions) {
  for (const line of lines(git('ls-tree', '-r', rev))) {
    const [meta, path] = line.split('\t');
    const [mode, , hash] = meta.split(' ');
    inspectFile(path, hash, mode);
  }
}
const index = new Set();
for (const line of lines(git('ls-files', '--stage'))) {
  const [meta, path] = line.split('\t');
  const [mode, hash] = meta.split(' ');
  index.add(path);
  inspectFile(path, hash, mode);
}
if ([...allowed].some((p) => !index.has(p))) fail('manifest and index differ');
if (git('diff', '--name-only') || git('ls-files', '--others', '--exclude-standard'))
  fail('unstaged or unknown source files');
const signatures = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /Bearer\s+[a-zA-Z0-9_-]{18,}/,
  /(?:sk-[A-Za-z0-9_-]{25,}|gh[pousr]_[A-Za-z0-9]{30,}|AKIA[A-Z0-9]{16})/,
  /C:[\\/]Users[\\/]/i,
  /^((TEST_DATABASE_URL|DATABASE_URL|CRON_SECRET|DEMO_TMS_KEY|APP_SECRET|OPS_PASSCODE)=\S+)/m,
];
function scan(text, source = true) {
  if (known.some((secret) => text.includes(secret))) fail('known secret match');
  if (source && (text.includes('\0') || signatures.some((r) => r.test(text))))
    fail('sensitive pattern or binary in source');
}
for (const id of ids) scan(git('cat-file', 'blob', id));
// Include authors, committers and annotated tag messages, without printing identities.
for (const revision of revisions) scan(git('cat-file', 'commit', revision));
scan(git('for-each-ref', '--format=%(refname) %(contents)', 'refs/tags'));
const head = new Set(lines(git('ls-tree', '-r', '--name-only', 'HEAD')));
if ([...allowed].some((p) => !head.has(p)) || git('diff', '--cached', '--name-only'))
  console.log('Staged candidate differs from HEAD. Repeat review on the final commit.');
if (git('rev-parse', '--is-shallow-repository') !== 'false') fail('incomplete history');
let assets = 0;
for (const folder of ['.next/static', 'test-results']) {
  if (!existsSync(folder)) continue;
  for (const name of readdirSync(folder, { recursive: true })) {
    if (!/\.(js|css|json|map|txt|md)$/.test(name)) continue;
    scan(readFileSync(join(folder, name), 'utf8'), false);
    assets++;
  }
}
console.log({
  commits: revisions.length,
  files: index.size,
  headFiles: head.size,
  distinctBlobs: ids.size,
  localSecrets: new Set(known).size,
  assets,
  remotes: lines(git('remote')).length,
  failures,
});
if (failures) process.exitCode = 1;
