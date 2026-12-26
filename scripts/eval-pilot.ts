import { readFileSync, writeSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { test, vi } from 'vitest';
import { clock, parsePack, Report } from './scoring';
import { replay } from './replay';

async function source() {
  if (process.env.PILOT_JSONL) return readFileSync(process.env.PILOT_JSONL, 'utf8');
  const r = await fetch(
    'https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832543967-dellivery_pack_v1.zip',
    { redirect: 'error', signal: AbortSignal.timeout(25000) },
  );
  if (!r.ok) throw Error();
  // bsdtar reads one member from stdin without extracting files. Never forward raw stdout or stderr.
  const result = spawnSync(
    process.platform === 'win32' ? 'tar.exe' : 'bsdtar',
    ['-xOf', '-', 'sample_conversations.jsonl'],
    {
      input: Buffer.from(await r.arrayBuffer()),
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 1024 * 1024,
    },
  );
  if (result.status !== 0) throw Error();
  return result.stdout;
}

test('pilot outcome measurement with in-memory simulated TMS', async () => {
  let stage = 'reading the ZIP or private PILOT_JSONL';
  try {
    const text = await source();
    stage = 'validating the 300 unique labeled v1 records';
    const rows = parsePack(text);
    vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
    vi.stubEnv('NDR_TEST_RUN', '0');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(clock);
    const report = new Report();
    stage = 'replaying the in-memory conversations';
    for (const row of rows) {
      const { reason_code, language, customer_turns, city } = row;
      const input = { reason_code, language, customer_turns, city };
      const evidence = await replay(input);
      report.add(row, evidence);
    }
    writeSync(
      1,
      'v1 pilot, simulated TMS, all rows including abstentions\n' + report.print() + '\n',
    );
  } catch {
    throw Error('Pilot evaluation stopped while ' + stage + '. No partial results reported.');
  } finally {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  }
}, 180000);
