'use client';
import { whileActive } from '../activity';
import { useEffect, useRef, useState } from 'react';
import type { Inbox } from '../../lib/inbox';

import { reasons } from '../../lib/dialogue';
import { groups, ranked, type Group } from '../../lib/priority';
const labels: Record<string, string> = {
  CUSTOMER_NOT_REACHABLE: 'Customer unreachable',
  ADDRESS_ISSUE: 'Address issue',
  CUSTOMER_REFUSED: 'Customer refused',
  COD_NOT_READY: 'COD not ready',
  FUTURE_DELIVERY_REQUESTED: 'Future delivery requested',
};
const reasonName = (reason: string) => labels[reason] || reason.replaceAll('_', ' ');
const statuses = {
  new: 'Open',
  chat: 'In chat',
  pending: 'Check TMS',
  verified: 'Verified',
  handoff: 'Needs operator',
  owned: 'With operator',
  closed: 'Closed',
  stopped: 'Stopped',
};
const pageSize = 15;
function stamp(value: string) {
  return (
    new Date(value).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }) + ' IST'
  );
}
function age(value: string) {
  const minutes = Math.floor((Date.now() - Date.parse(value)) / 60000);
  if (minutes < 0) return 'Future timestamp';
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes + ' min';
  if (minutes < 1440) return Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm';
  return Math.floor(minutes / 1440) + 'd ' + Math.floor((minutes % 1440) / 60) + 'h';
}

export default function InboxPage({
  initialReason = '',
  unopened = false,
}: {
  initialReason?: string;
  unopened?: boolean;
}) {
  const [data, setData] = useState<Inbox>();
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState('');
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState(reasons.includes(initialReason) ? initialReason : '');
  const [filter, setFilter] = useState(unopened ? 'new' : '');
  const [priorityOnly, setPriorityOnly] = useState(false);
  const [group, setGroup] = useState('');
  const [index, setIndex] = useState(0);
  const version = useRef('');
  async function refresh() {
    try {
      const res = await fetch('/api/inbox', {
        cache: 'no-store',
        headers: { 'X-Inbox-Version': version.current },
      });
      if (!res.ok) throw new Error();
      const snapshot = await res.json();
      if (snapshot.unchanged) setData((old) => old && { ...old });
      else {
        version.current = snapshot.version || '';
        setData(snapshot);
      }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  useEffect(() => {
    if (!version.current) void refresh();
    return whileActive(refresh, data?.scheduled ? 30000 : 5000);
  }, [data?.scheduled]);
  async function sync() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/inbox/poll', {
        method: 'POST',
        headers: { 'X-Sync': 'inbox' },
      });
      if (res.status === 403)
        setError('Join the desk from a case to sync manually, or wait for the scheduled scan.');
      else if (res.status === 429) setError('Manual refresh is limited to once every two minutes.');
      else if (!res.ok && res.status !== 409)
        setError('Sync did not finish. Try again when the service is available.');
    } catch {
      setError('Lost connection during sync. Check progress before retrying.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  async function open(ndr_id: string) {
    setOpening(ndr_id);
    setError('');
    try {
      const r = await fetch('/api/inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ndr_id }),
      });
      const result = await r.json();
      if (!r.ok) {
        setError(result.error);
        setOpening('');
        return;
      }
      location.assign('/?id=' + encodeURIComponent(result.id));
    } catch {
      setError('Could not open the case. Check your connection and try again.');
      setOpening('');
    }
  }

  const rows = data?.rows || [];
  const supportedCount = rows.filter((r) => reasons.includes(r.reason)).length;
  const options = Array.from(new Set([...reasons, ...rows.map((r) => r.reason)])).sort();
  const filtered = rows.filter(
    (r) =>
      (!reason || r.reason === reason) &&
      (!filter ||
        (filter === 'manual'
          ? !reasons.includes(r.reason)
          : reasons.includes(r.reason) &&
            (filter === 'supported' || filter === r.workflow || filter === r.write_state))) &&
      r.awb.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const queue = ranked(filtered, Date.now());
  const byEvent = new Map(queue.map((p) => [p.row.ndr_id, p]));
  const matches = priorityOnly
    ? queue.filter((p) => !group || p.group === group).map((p) => p.row)
    : filtered;
  const page = Math.min(index, Math.max(0, Math.ceil(matches.length / pageSize) - 1));
  const first = page * pageSize;
  const syncing = busy || !!data?.progress;
  const problem = failed
    ? 'Could not refresh the local inbox. Showing the last available results.'
    : error || data?.error;
  return (
    <>
      <header>
        <a href="/" className="brand">
          <b>↗</b> Dellivery <span>Rescue</span>
        </a>
        <nav>
          <a href="/">Chat</a>
          <a className="active" href="/ops">
            Ops inbox
          </a>
        </nav>
      </header>
      <main className="inbox">
        <div className="eyebrow">
          <i /> HOSTED SANDBOX &nbsp; / &nbsp; SYNTHETIC DATA ONLY
        </div>
        <div className="heading">
          <div>
            <h1>Ops inbox</h1>
            <p>
              {priorityOnly
                ? 'Check writes first, then desk requests, waiting cases and unopened failures. Oldest first within each priority.'
                : 'Open failures and saved conversations · Newest attempts first'}
            </p>
          </div>
          <button className="sync" onClick={sync} disabled={syncing || !data}>
            {syncing ? 'Syncing…' : 'Sync feed'}
          </button>
        </div>
        <div className="feedline" role="status">
          <span>
            {data?.scheduled ? 'Scheduled mode' : data?.automatic ? 'Auto sync on' : 'Manual sync'}{' '}
            · {data?.last ? 'Last completed ' + stamp(data.last) : 'No completed sync yet'}
          </span>
          {syncing && (
            <b>
              {data?.progress
                ? 'Page ' + data.progress.pages + ' · ' + data.progress.rows + ' events read'
                : 'Reading the open feed…'}
            </b>
          )}
        </div>
        {data && (
          <>
            <div className="metrics">
              <section>
                <small>Contacted</small>
                <b>{data.metrics.contacted}</b>
              </section>
              <section>
                <small>Resolved</small>
                <b>{data.metrics.resolved}</b>
              </section>
              <section>
                <small>Rescued · {data.metrics.rescued} cases</small>
                <b>{data.metrics.percent === null ? '—' : data.metrics.percent + '%'}</b>
              </section>
              <section>
                <small>Median resolution</small>
                <b>
                  {data.metrics.median === null
                    ? '—'
                    : data.metrics.median < 60000
                      ? Math.round(data.metrics.median / 1000) + ' s'
                      : Math.round(data.metrics.median / 60000) + ' min'}
                </b>
              </section>
            </div>
            <details>
              <summary>How these totals work</summary>
              <p>
                All saved demo conversations, regardless of filters. Contacted counts local opening
                messages. Resolved counts verified bookings, address updates, prepaid switches and
                returns. Rescued divides verified non-return outcomes by all contacted cases. It
                measures interventions, not delivery or payment. Median time runs from opening to
                TMS verification among resolved cases.
              </p>
            </details>
          </>
        )}
        {problem && (
          <p role="alert">
            {problem}{' '}
            <button
              className="link"
              onClick={() => {
                setError('');
                void refresh();
              }}
            >
              Reload inbox
            </button>
          </p>
        )}
        <section>
          <div className="queueTabs">
            <button
              aria-pressed={!priorityOnly}
              onClick={() => {
                setPriorityOnly(false);
                setIndex(0);
              }}
            >
              All events
            </button>
            <button
              aria-pressed={priorityOnly}
              onClick={() => {
                setPriorityOnly(true);
                setIndex(0);
              }}
            >
              Rescue Priority Queue · {queue.length}
            </button>
            {priorityOnly && (
              <select
                aria-label="Priority group"
                value={group}
                onChange={(e) => {
                  setGroup(e.target.value);
                  setIndex(0);
                }}
              >
                <option value="">All priorities</option>
                {(Object.keys(groups) as Group[]).map((g) => (
                  <option key={g} value={g}>
                    {groups[g]} ({queue.filter((p) => p.group === g).length})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="counts">
            <b>{rows.length.toLocaleString('en-IN')} events</b>
            <span>{supportedCount} supported</span>
            <span>{rows.length - supportedCount} need manual review</span>
          </div>
          <div className="tools">
            <input
              aria-label="Search AWB"
              placeholder="Search AWB"
              value={query}
              onChange={(e) => {
                setIndex(0);
                setQuery(e.target.value);
              }}
            />
            <select
              aria-label="Reason"
              value={reason}
              onChange={(e) => {
                setIndex(0);
                setReason(e.target.value);
              }}
            >
              <option value="">All reasons</option>
              {options.map((r) => (
                <option value={r} key={r}>
                  {reasonName(r)}
                </option>
              ))}
            </select>
            <select
              aria-label="Status"
              value={filter}
              onChange={(e) => {
                setIndex(0);
                setFilter(e.target.value);
              }}
            >
              <option value="">All statuses</option>
              <option value="supported">Supported cases</option>
              <option value="manual">Manual review</option>
              {Object.entries(statuses).map(([v, name]) => (
                <option key={v} value={v}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          {!matches.length ? (
            <div className="blank">
              {!data
                ? failed
                  ? 'Inbox unavailable. Try reloading.'
                  : 'Loading inbox…'
                : priorityOnly && (data.last || rows.length)
                  ? 'No actionable cases match this view.'
                  : !data.last
                    ? syncing
                      ? 'Reading the first snapshot. This can take a few minutes.'
                      : data.scheduled
                        ? 'Waiting for the first scheduled scan. Check the last run in Vercel if this persists.'
                        : 'Select Sync feed to import open events.'
                    : !rows.length
                      ? 'The last sync found no open events.'
                      : 'No events match your filters.'}
              {rows.length > 0 && (
                <button
                  className="link"
                  onClick={() => {
                    setGroup('');
                    setQuery('');
                    setReason('');
                    setFilter('');
                    setIndex(0);
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th>Shipment AWB</th>
                    <th>Failure reason</th>
                    <th>Age</th>
                    <th>Status</th>
                    {priorityOnly && <th>Why · next step</th>}
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.slice(first, first + pageSize).map((r) => {
                    const priority = byEvent.get(r.ndr_id);
                    const allowed = reasons.includes(r.reason);
                    return (
                      <tr key={r.ndr_id}>
                        <td>
                          <b>{r.awb}</b>
                        </td>
                        <td>{reasonName(r.reason)}</td>
                        <td title={stamp(r.attempted_at)}>{age(r.attempted_at)}</td>
                        <td>
                          <strong className={allowed ? r.workflow : 'manual'}>
                            {allowed ? statuses[r.workflow] : 'Manual review'}
                          </strong>
                          {r.write_state && (
                            <small>
                              TMS · {r.outcome} · {r.write_state}
                            </small>
                          )}
                        </td>
                        {priorityOnly && priority && (
                          <td className="priorityReason">
                            <b>{priority.why}</b>
                            <small>{priority.next}</small>
                          </td>
                        )}
                        <td>
                          {!allowed ? (
                            <small>Unsupported</small>
                          ) : r.chat_id ? (
                            <div className="actions">
                              {r.workflow === 'chat' && (
                                <a href={'/?id=' + r.chat_id}>Resume chat →</a>
                              )}
                              <a href={'/ops?id=' + r.chat_id}>View timeline →</a>
                            </div>
                          ) : (
                            <button
                              className="link"
                              disabled={!!opening}
                              onClick={() => open(r.ndr_id)}
                            >
                              {opening === r.ndr_id ? 'Opening…' : 'Open chat →'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="pages">
                <span>
                  {first + 1}–{Math.min(first + pageSize, matches.length)} of {matches.length}
                </span>
                <button className="outline" disabled={!page} onClick={() => setIndex(page - 1)}>
                  Previous
                </button>
                <button
                  className="outline"
                  disabled={first + pageSize >= matches.length}
                  onClick={() => setIndex(page + 1)}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </section>
        <small>
          Sync reads the TMS. New pilot cases can start a local web chat. No external messages are
          sent.
        </small>
      </main>
    </>
  );
}
