'use client';
import { names, regional } from '../lib/regional';
import { useState } from 'react';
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function create() {
    setBusy(true);
    setError('');
    try {
      const r = await fetch('/api/samples', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, language }),
      });
      const data = await r.json();
      if (!r.ok) {
        setError(data.error || 'Try again shortly.');
        setBusy(false);
        return;
      }
      location.assign('/?id=' + data.id);
    } catch {
      setError('Could not open the case. Check the inbox before trying again.');
      setBusy(false);
    }
  }
  return (
    <section className="samples">
      <div className="sample-label">SANDBOX DEMO</div>
      <h2>Try a fresh case</h2>
      <p>Create a synthetic shipment and start its chat. No external messages are sent.</p>
      <label>
        Failure reason
        <select
          value={reason}
          onChange={(e) => {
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
      <label>
        Chat language
        <select value={language} onChange={(e) => setLanguage(e.target.value)}>
          <option value="hinglish">Hinglish</option>
          <option value="en">English</option>
          <option value="hi">हिन्दी</option>
          <option value="ta">தமிழ்</option>
          {slots && (
            <optgroup label="Re-attempt slots only">
              {names.map((n) => (
                <option key={n.code} value={n.code}>
                  {n.name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {slots && (
        <small style={{ color: '#def1ed' }}>
          11 more languages for date, slot, confirmation and STOP. Other requests can use English.
        </small>
      )}
      <button onClick={create} disabled={busy}>
        {busy ? 'Preparing…' : 'Start demo chat →'}
      </button>
      {error && (
        <p role="alert">
          {error} <a href="/ops">Find an existing case in Ops</a>
        </p>
      )}
    </section>
  );
}
