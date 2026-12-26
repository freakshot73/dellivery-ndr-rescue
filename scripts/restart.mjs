import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

export async function run(env) {
  const url = 'http://127.0.0.1:3198';
  mkdirSync(env.NDR_DATA_DIR, { recursive: true });
  let child;
  async function boot() {
    if (
      await fetch(url)
        .then(() => true)
        .catch(() => false)
    )
      throw new Error('Port busy');
    child = spawn(
      process.execPath,
      ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', '3198'],
      { env, stdio: 'ignore' },
    );
    for (let i = 0; i < 80; i++) {
      if (
        await fetch(url)
          .then((r) => r.ok)
          .catch(() => false)
      )
        return;
      await sleep(250);
    }
    throw new Error('Startup timeout');
  }
  async function stop() {
    if (child && child.exitCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
    child = undefined;
  }
  async function read(path, body) {
    const r = await fetch(
      url + '/api/chat' + path,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {},
    );
    assert.equal(r.status, 200);
    return r.json();
  }
  try {
    await boot();
    console.log('Restart check: opening isolated shipment');
    const { id } = await read('', { awb: env.DEMO_AWB });
    const state = () => read('?id=' + id);
    const picked = await fetch(url + '/api/chat', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Origin: url },
      body: JSON.stringify({ id, language: 'bn' }),
    });
    assert.equal(picked.status, 200);
    const chosen = await picked.json();
    assert.ok(chosen.preference === 'bn' && !chosen.operation && chosen.messages.length === 1);
    async function waitFor(field) {
      for (let i = 0; i < 60; i++) {
        const current = await state();
        if (current[field]) return current;
        await sleep(250);
      }
      throw new Error('Transition timeout');
    }
    const first = await waitFor('reminderAt');
    console.log('Restart check: reminder persisted');
    assert.ok(first.reminderAt && !first.handoffAt && first.messages.length === 2);
    await stop();
    await sleep(4000);
    await boot();
    const next = await waitFor('handoffAt');
    assert.equal(next.preference, 'bn');
    console.log('Restart check: handoff and language persisted');
    assert.ok(next.handoffAt && next.reminderAt === first.reminderAt && next.messages.length === 2);
    const halted = await read('', { id, text: 'STOP' });
    assert.equal(halted.optOut, 'verified');
    console.log('Restart check: opt-out verified');
    await stop();
    await boot();
    const blocked = await read('', { id, text: 'kal shaam' });
    assert.ok(
      blocked.stopped &&
        blocked.optOut === 'verified' &&
        blocked.messages.length === halted.messages.length,
    );
    console.log('PASS: one reminder, restart handoff, STOP survives second restart.');
  } finally {
    await stop();
  }
}
