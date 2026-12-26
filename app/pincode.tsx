'use client';
import { useState } from 'react';
export function Pincode() {
  const [pin, setPin] = useState(''),
    [result, setResult] = useState(''),
    [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    setResult('');
    try {
      const r = await fetch('/api/serviceability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pincode: pin }),
      });
      if (!r.ok) throw new Error();
      const { serviceable } = await r.json();
      if (typeof serviceable !== 'boolean') throw new Error();
      setResult(
        serviceable
          ? 'Serviceable in the sandbox. The address still needs confirmation.'
          : 'Invalid or outside sandbox coverage. Try another pincode.',
      );
    } catch {
      setResult('Coverage unknown. The sandbox could not verify this pincode.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="controls">
      <h2>Pincode coverage</h2>
      <small>Read-only sandbox check. No change to the shipment.</small>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy && pin.length === 6) void check();
        }}
      >
        <input
          aria-label="Delivery pincode"
          autoComplete="off"
          placeholder="6-digit pincode"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          disabled={busy}
          onChange={(e) => {
            setResult('');
            setPin(e.target.value.replace(/\D/g, ''));
          }}
        />
        <button disabled={busy || pin.length !== 6}>{busy ? 'Checking…' : 'Check coverage'}</button>
      </form>
      <p role="status">{result}</p>
    </section>
  );
}
