'use client';
import { whileActive } from '../activity';
import { useState, useEffect } from 'react';
import type { View } from '../../lib/engine';
type Status = {
  joined: boolean;
  requiresCode: boolean;
  mine: boolean;
  owned: boolean;
  expired: boolean;
  until?: string;
};
export function Controls({ chat, refresh }: { chat: View; refresh: () => void }) {
  const [state, setState] = useState<Status>();
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function check() {
    try {
      const r = await fetch('/api/desk?id=' + chat.id, { cache: 'no-store' });
      if (r.ok) setState(await r.json());
    } catch {
      setError('Desk unavailable');
    }
  }
  useEffect(() => {
    void check();
    return whileActive(check, 4000);
  }, [chat.id]);
  async function act(action: string) {
    setBusy(true);
    setError('');
    try {
      const body =
        action === 'join'
          ? { action, code: input }
          : action === 'reply'
            ? { action, id: chat.id, text: input }
            : { action, id: chat.id };
      const r = await fetch('/api/desk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        setError((await r.json()).error || 'Action blocked.');
        return;
      }
      setInput('');
      await check();
      refresh();
    } catch {
      setError('Desk unavailable. Reload before retrying.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="controls">
      <h2>Human takeover</h2>
      {state?.joined && (
        <a href={`/api/desk/export?id=${chat.id}`} download>
          Download masked audit
        </a>
      )}
      {!state ? (
        <small>Checking session…</small>
      ) : !state.joined ? (
        <>
          {state.requiresCode && (
            <input
              type="password"
              aria-label="Desk code"
              placeholder="Desk code"
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
          )}
          <button disabled={busy} onClick={() => act('join')}>
            Join desk
          </button>
        </>
      ) : chat.stopped || chat.closed ? (
        <small>Messaging closed</small>
      ) : state.mine && !state.expired ? (
        <>
          <small>You own this chat. Automation is paused.</small>
          <input
            aria-label="Operator message"
            maxLength={500}
            placeholder="Reply to customer"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button disabled={busy || !input.trim()} onClick={() => act('reply')}>
            Send as operator
          </button>
          <button disabled={busy} className="outline" onClick={() => act('release')}>
            Release to assistant
          </button>
        </>
      ) : state.owned && !state.expired ? (
        <small>Owned by another operator</small>
      ) : (
        <button disabled={busy} onClick={() => act('take')}>
          Take over
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
export function History({ chat }: { chat: View }) {
  const entries = [
    ...chat.messages.map((m) => ({
      at: m.at,
      event:
        m.who === 'customer'
          ? 'Customer reply'
          : m.who === 'ops'
            ? 'Operator reply'
            : 'Assistant message',
    })),
    ...chat.audit,
    ...(chat.remote?.timeline || []),
    ...chat.operations.flatMap((o) => [
      { at: o.started, event: o.action + ' · intent saved' },
      ...(o.verifiedAt ? [{ at: o.verifiedAt, event: o.action + ' · verified' }] : []),
    ]),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return (
    <section className="history">
      <h2>All events · IST</h2>
      {entries.map((e, i) => (
        <div key={i} className="history-event">
          {e.event}
          <small>{new Date(e.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</small>
        </div>
      ))}
    </section>
  );
}
