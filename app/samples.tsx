'use client';
import { names, regional } from '../lib/regional';
import type { DemoOptions } from '../lib/inbox';
import { useEffect, useRef, useState } from 'react';
const cases = [
  ['CUSTOMER_NOT_REACHABLE', 'Customer unreachable'],
  ['FUTURE_DELIVERY_REQUESTED', 'Later delivery'],
  ['ADDRESS_ISSUE', 'Address correction'],
  ['COD_NOT_READY', 'Cash unavailable'],
  ['CUSTOMER_REFUSED', 'Delivery refused'],
];
export function Samples() {
  const [reason, setReason] = useState(cases[0][0]);
  const [language, setLanguage] = useState('hinglish');
  const slots = cases.slice(0, 2).some(([r]) => r === reason);
  const [busy, setBusy] = useState<'open' | 'create'>();
  const [error, setError] = useState('');
  const [options, setOptions] = useState<DemoOptions>();
  const [unavailable, setUnavailable] = useState(false);
  const locked = useRef(false);
  const advanced = useRef<HTMLDetailsElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const selected = options?.find((item) => item.reason === reason);
  const label = cases.find(([code]) => code === reason)![1];
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const r = await fetch('/api/inbox?demo=1', { cache: 'no-store' });
        if (!r.ok) throw new Error();
        const rows = await r.json();
        if (active) {
          setOptions(rows);
          setUnavailable(false);
        }
      } catch {
        if (active) setUnavailable(true);
      }
      if (active) timer = setTimeout(load, 15000);
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  async function launch(mode: 'open' | 'create') {
    if (locked.current || (mode === 'open' && !selected)) return;
    locked.current = true;
    setBusy(mode);
    setError('');
    try {
      const r = await fetch(mode === 'open' ? '/api/inbox' : '/api/samples', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'open' ? { ndr_id: selected!.ndr_id, reason } : { reason, language },
        ),
      });
      const data = await r.json();
      if (!r.ok || !data.id) throw new Error(data.error || '');
      location.assign('/?id=' + encodeURIComponent(data.id));
      return;
    } catch (e) {
      const fallback =
        mode === 'open'
          ? 'Could not verify the shipment. Check another case in Ops.'
          : 'Creation status unknown. Check Ops before creating another case.';
      setError(e instanceof Error && e.name === 'Error' && e.message ? e.message : fallback);
    }
    locked.current = false;
    setBusy(undefined);
    if (advanced.current) advanced.current.open = false;
    primary.current?.scrollIntoView({ block: 'center' });
  }
  return (
    <section className="samples">
      <div className="sample-label">SANDBOX DEMO</div>
      <h1>Open an existing case</h1>
      <p>
        Choose a delivery issue. We’ll check an unopened shipment from the inbox, then you can pick
        your chat language.
      </p>
      <label>
        Failure reason
        <select
          disabled={!!busy}
          value={reason}
          onChange={(e) => {
            setError('');
            setReason(e.target.value);
            if (regional(language) && !cases.slice(0, 2).some(([r]) => r === e.target.value))
              setLanguage('en');
          }}
        >
          {cases.map(([r, name]) => (
            <option key={r} value={r}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <small role="status">
        {unavailable
          ? 'The saved inbox is unavailable. Check Ops for sync status.'
          : !options
            ? 'Checking the saved inbox…'
            : selected
              ? selected.total.toLocaleString('en-IN') +
                ' unopened in the saved inbox. Opening a chat makes no shipment changes.'
              : 'No unopened cases for this reason yet. Choose another issue or check the feed in Ops.'}
      </small>
      <button
        ref={primary}
        disabled={!!busy || !selected || unavailable}
        onClick={() => void launch('open')}
      >
        {busy === 'open' ? 'Checking shipment…' : 'Open existing case →'}
      </button>
      {error && <p role="alert">{error}</p>}
      <a className="browseCases" href={'/ops?reason=' + encodeURIComponent(reason) + '&status=new'}>
        Browse {label.toLowerCase()} cases in Ops →
      </a>
      <details ref={advanced} className="advanced">
        <summary>Advanced · Create a fresh case</summary>
        <p>
          This asks the organizer’s sandbox to create a synthetic shipment. Creation has recently
          failed with temporary server errors. Use an existing case if creation is unavailable.
        </p>
        <label>
          Chat language
          <select disabled={!!busy} value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="hinglish">Hinglish</option>
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="ta">தமிழ்</option>
            {slots && (
              <optgroup label="Regional phrases">
                {names.map((n) => (
                  <option key={n.code} value={n.code}>
                    {n.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <button disabled={!!busy} onClick={() => void launch('create')}>
          {busy === 'create' ? 'Creating…' : 'Create fresh case →'}
        </button>
      </details>
    </section>
  );
}
