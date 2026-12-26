'use client';
import { useEffect, useState, useRef, type FormEvent } from 'react';
import { whileActive } from './activity';
import { Pincode } from './pincode';
import { Samples } from './samples';
import { Controls, History } from './ops/controls';
import type { View } from '../lib/engine';
import { choices, labels, limited, primary } from '../lib/languages';
import { displaySlot, opener } from '../lib/dialogue';
import { regional, nativeSlot } from '../lib/regional';

function time(at: string) {
  return new Date(at).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}
export default function Desk({
  initial,
  ops = false,
  id,
}: {
  initial: string;
  ops?: boolean;
  id?: string;
}) {
  const [awb, setAwb] = useState(initial);
  const [chat, setChat] = useState<View>();
  const [text, setText] = useState('');
  const [calendarOverride, setCalendar] = useState<string>();
  const calendar =
    calendarOverride ??
    (chat?.preference === 'hinglish'
      ? 'hi'
      : chat?.preference === 'en'
        ? ''
        : chat?.preference || '');
  const generation = useRef(0);
  const dayLabel = (d: string) =>
    calendar
      ? new Intl.DateTimeFormat(calendar, {
          timeZone: 'Asia/Kolkata',
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }).format(new Date(d + 'T00:00Z'))
      : '';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const pending = useRef<{ id: string; text: string; requestId: string } | null>(null);
  const sending = useRef(false);

  async function request(body?: object, target?: string) {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(
        '/api/chat' + (target ? '?id=' + encodeURIComponent(target) + (ops ? '&ops=1' : '') : ''),
        body
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            }
          : { cache: 'no-store' },
      );
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setChat(data);
      pending.current = null;
      setText('');
      if (!target) history.replaceState(null, '', (ops ? '/ops' : '/') + '?id=' + data.id);
      if (ops && !target) await request(undefined, data.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const target = id || new URLSearchParams(location.search).get('id');
    if (target) void request(undefined, target);
  }, [id]);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [chat?.messages.length, chat?.id]);
  async function selectLanguage(language: string) {
    if (!chat || busy || sending.current) return;
    generation.current++;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/chat', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: chat.id, language }),
      });
      if (!response.ok) throw new Error();
      const updated: View = await response.json();
      setChat(updated);
      setCalendar(undefined);
    } catch {
      setError('Could not save your language. Refresh to check your choice.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  async function refreshLocal() {
    if (!chat?.id || sending.current) return;
    const current = generation.current;
    try {
      const r = await fetch('/api/chat?id=' + chat.id, { cache: 'no-store' });
      if (!r.ok) return;
      const updated: View = await r.json();
      setChat((old) =>
        current === generation.current &&
        old &&
        old.id === updated.id &&
        old.messages.length <= updated.messages.length
          ? { ...updated, remote: old.remote }
          : old,
      );
    } catch {
      /* the next refresh can recover */
    }
  }
  useEffect(() => {
    if (!chat?.id) return;
    return whileActive(refreshLocal, 4000);
  }, [chat?.id]);
  function send(e: FormEvent) {
    e.preventDefault();
    if (busy || sending.current) return;
    sending.current = true;
    generation.current++;
    if (chat && (pending.current?.id !== chat.id || pending.current.text !== text))
      pending.current = { id: chat.id, text, requestId: crypto.randomUUID() };
    void request(chat ? pending.current! : { awb }).finally(() => {
      sending.current = false;
    });
  }
  const paused = chat?.owned || chat?.handoffAt;
  const owner =
    chat?.stopped || chat?.closed
      ? 'Messaging closed'
      : chat?.owned && !chat.expired
        ? 'Human operator · assistant paused'
        : paused
          ? 'Waiting for the delivery desk · assistant paused'
          : 'Delivery assistant active';
  const op = chat?.operation;
  const remote = chat?.remote;
  const status = chat?.closed
    ? 'Closed'
    : chat?.stopped
      ? 'Stopped'
      : chat?.owned
        ? chat.expired
          ? 'Needs operator'
          : 'Operator active'
        : chat?.handoffAt
          ? 'Needs operator'
          : op?.state === 'verified'
            ? 'Verified'
            : op
              ? 'Pending verification'
              : chat?.proposal || chat?.change
                ? 'Awaiting confirmation'
                : 'No write';
  return (
    <>
      <header>
        <a href="/" className="brand">
          <b>↗</b> Dellivery <span>Rescue</span>
        </a>
        <nav>
          <a className={!ops ? 'active' : ''} href={'/' + (chat ? '?id=' + chat.id : '')}>
            Chat
          </a>
          <a className={ops ? 'active' : ''} href="/ops">
            Ops inbox
          </a>
        </nav>
      </header>
      <main>
        <div className="eyebrow">
          <i /> HOSTED SANDBOX &nbsp; / &nbsp; SYNTHETIC DATA ONLY
        </div>
        {error && <p role="alert">{error}</p>}
        {!chat ? (
          <div className="start-grid">
            <Samples />
            <section className="lookup">
              <div className="stamp">↗</div>
              <h2>{ops ? 'Shipment lookup' : 'Resume by AWB'}</h2>
              <p>Use a known sandbox shipment number to open its saved conversation.</p>
              <form onSubmit={send}>
                <label>
                  Shipment AWB
                  <input
                    required
                    value={awb}
                    onChange={(e) => setAwb(e.target.value)}
                    placeholder="Enter sandbox AWB"
                  />
                </label>
                <button disabled={busy}>
                  {busy ? 'Checking shipment…' : ops ? 'View shipment' : 'Open chat'}
                </button>
              </form>
              <small>For a separate conversation, choose an unopened case by failure reason.</small>
            </section>
          </div>
        ) : (
          <>
            <div className="heading">
              <div>
                <h1>{ops ? 'Shipment details' : 'Delivery chat'}</h1>
                <p>
                  AWB {chat.awb} · {(chat.reason || 'CUSTOMER_NOT_REACHABLE').replaceAll('_', ' ')}
                </p>
              </div>
              <a href={ops ? '/ops' : '/'}>{ops ? 'Back to inbox' : 'Switch AWB'}</a>
            </div>
            <div className="columns">
              <div>
                <section className="conversation">
                  <div className="bar">
                    <b>D</b>
                    <div>
                      Dellivery <small role="status">{owner}</small>
                    </div>
                  </div>
                  {!ops && !chat.closed && !chat.stopped && (
                    <div className="languagePicker">
                      <label htmlFor="conversation-language">
                        {chat.preference ? 'Change language' : 'Which language would you like?'}
                      </label>
                      <select
                        id="conversation-language"
                        aria-describedby="language-hint"
                        disabled={busy}
                        value={chat.preference ?? 'auto'}
                        onChange={(e) => void selectLanguage(e.target.value)}
                      >
                        <option value="auto">Auto-detect · just start typing</option>
                        {[
                          { name: 'Main languages', codes: primary },
                          {
                            name: 'Delivery phrases',
                            codes: choices.slice(4).filter((c) => !limited.includes(c)),
                          },
                          {
                            name: 'Limited delivery phrases',
                            codes: choices.filter((c) => limited.includes(c)),
                          },
                        ].map((g) => (
                          <optgroup key={g.name} label={g.name}>
                            {g.codes.map((c) => (
                              <option key={c} value={c}>
                                {labels[c]}
                                {limited.includes(c) ? ' · Limited' : ''}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <small id="language-hint" role="status">
                        {!chat.preference
                          ? 'Optional · Type a message in your language or choose one above.'
                          : paused
                            ? 'Language saved. The desk is handling your messages.'
                            : limited.includes(chat.preference)
                              ? 'Limited phrases · Use the date and time buttons if needed. STOP ends messages.'
                              : 'Saved for this chat. Changing language never sends a message.'}
                      </small>
                      {chat.preference &&
                        !paused &&
                        chat.messages.length === 1 &&
                        opener(chat.preference, chat.reason || '') !== chat.messages[0].text && (
                          <div
                            className="languageHelp"
                            dir="auto"
                            lang={chat.preference === 'hinglish' ? 'hi-Latn' : chat.preference}
                          >
                            {opener(chat.preference, chat.reason || '')}
                          </div>
                        )}
                    </div>
                  )}
                  <div className="thread" aria-live="polite" ref={box}>
                    {chat.messages.map((m, i) => (
                      <article key={i} className={m.who} dir="auto">
                        {m.who === 'ops' && <b>Human operator · </b>}
                        {m.text}
                        <time>{time(m.at)} IST</time>
                      </article>
                    ))}
                    {busy && <small>Checking…</small>}
                  </div>
                  {!ops && !chat.stopped && !chat.closed && (
                    <form className="composer" onSubmit={send}>
                      <input
                        aria-label="Message"
                        placeholder={paused ? 'Message the delivery desk' : 'Message the assistant'}
                        disabled={busy}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        maxLength={500}
                        required
                        autoComplete="off"
                      />
                      <button disabled={busy || !text.trim()}>Send</button>
                    </form>
                  )}
                </section>
                {ops && <History chat={chat} />}
              </div>
              <aside>
                {(ops || chat.reason === 'ADDRESS_ISSUE') && <Pincode key={chat.id} />}
                {ops && <Controls chat={chat} refresh={refreshLocal} />}
                <section>
                  <h2>{ops ? 'Write status' : 'Delivery request'}</h2>
                  <strong className={op?.state}>{status}</strong>
                  <p>
                    {op?.choice ||
                      (chat.proposal
                        ? displaySlot(chat.lang || 'hinglish', chat.proposal)
                        : chat.change
                          ? 'Confirm ' + chat.change
                          : chat.stopped
                            ? 'Messages paused'
                            : paused
                              ? 'Your messages go to the desk. No automatic booking.'
                              : 'Choose a date and slot in chat.')}
                  </p>
                  {ops && op && (
                    <>
                      <small>Intent saved · {time(op.started)}</small>
                      <small>Receipt · {op.receipt}</small>
                      {op.verifiedAt && <small>Verified · {time(op.verifiedAt)}</small>}
                    </>
                  )}
                  {chat.owned && <small>{owner}</small>}
                  {chat.handoffAt && !chat.owned && <small>Waiting for desk</small>}
                  {chat.stopped && <small>Messages stopped · {chat.optOut || 'suppressed'}</small>}
                  {!ops &&
                    !op &&
                    !chat.stopped &&
                    !chat.closed &&
                    !chat.change &&
                    !chat.owned &&
                    !chat.handoffAt && (
                      <>
                        <h2>Eligible dates · IST</h2>
                        <details className="calendar">
                          <summary>Calendar language</summary>
                          <select
                            aria-label="Calendar language"
                            value={calendar}
                            onChange={(e) => setCalendar(e.target.value)}
                          >
                            <option value="">ISO dates</option>
                            {choices
                              .filter((c) => c !== 'en' && c !== 'hinglish')
                              .map((code) => (
                                <option key={code} value={code}>
                                  {labels[code]}
                                </option>
                              ))}
                          </select>
                          <small>Calendar only. If unavailable, use ISO dates.</small>
                        </details>
                        {chat.dates.map((d) => (
                          <button
                            disabled={busy}
                            className="outline"
                            key={d}
                            onClick={() => setText(d + ' ')}
                          >
                            {calendar && Intl.DateTimeFormat.supportedLocalesOf(calendar).length
                              ? dayLabel(d) + ' · '
                              : ''}
                            {d}
                          </button>
                        ))}
                        <p>Choose a date, then a slot. Tap Send to review.</p>
                        <div className="slotChoices">
                          {(['morning', 'afternoon', 'evening'] as const).map((slot, i) => (
                            <button
                              key={slot}
                              disabled={busy || !chat.dates.includes(text.slice(0, 10))}
                              onClick={() => setText(text.slice(0, 10) + ' ' + slot)}
                            >
                              {['☀', '◐', '☾'][i]}{' '}
                              {chat.lang && regional(chat.lang)
                                ? nativeSlot(chat.lang, { date: '', slot })
                                : slot}
                            </button>
                          ))}
                        </div>
                        {chat.proposal && (
                          <button
                            className="outline"
                            title="Fills YES. Tap Send to confirm."
                            disabled={busy || !!text}
                            onClick={() => setText('YES')}
                          >
                            Fill YES · {displaySlot(chat.lang || 'hinglish', chat.proposal)}
                          </button>
                        )}
                      </>
                    )}
                  {!ops && <a href={'/ops?id=' + chat.id}>Open ops timeline →</a>}
                </section>
                {ops && (
                  <section>
                    <h2>Independent TMS read</h2>
                    {remote ? (
                      <>
                        <b>{remote.status}</b>
                        <small>
                          Payment · {remote.payment} {remote.optedOut ? ' · Opted out' : ''}
                        </small>
                        <p>{remote.next || 'No re-attempt slot'}</p>
                        <small>Checked {time(remote.checkedAt)} IST</small>
                        <h2>Shipment timeline</h2>
                        {remote.timeline.map((e, i) => (
                          <div className="event" key={i}>
                            {e.event}
                            <small>{time(e.at)} IST</small>
                          </div>
                        ))}
                      </>
                    ) : (
                      <p>{busy ? 'Reading TMS…' : 'TMS unavailable. Outcome unverified.'}</p>
                    )}
                    <button disabled={busy} onClick={() => request(undefined, chat.id)}>
                      Refresh from TMS
                    </button>
                  </section>
                )}
              </aside>
            </div>
          </>
        )}
      </main>
    </>
  );
}
