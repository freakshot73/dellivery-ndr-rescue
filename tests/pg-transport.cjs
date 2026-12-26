// Preloaded by test:postgres in the two child servers only. Fail closed on any other network.
const fs = require('node:fs'),
  path = require('node:path');
const root = process.env.RESCUE_TEST_DIR;
const file = (name) => path.join(root, name);
const json = (x) => Response.json(x);
const original = global.fetch;
global.fetch = async (input, init) => {
  const r = new Request(input, init);
  const u = new URL(r.url),
    p = u.pathname;
  if (u.hostname === '127.0.0.1') return original(input, init);
  if (u.origin !== 'https://d2fx6o52qv8n2b.cloudfront.net' || !r.headers.has('Authorization'))
    throw Error('Unexpected request');
  const fresh = new Date(Date.now() - 60000).toISOString();
  const event = (awb) => ({
    awb,
    ndr_id: 'event-' + awb,
    attempted_at: awb === 'FRESH' ? fresh : '2024-01-01T00:00:00Z',
    reason_code: awb === 'ADDRESS' ? 'ADDRESS_ISSUE' : 'CUSTOMER_NOT_REACHABLE',
    status: 'open',
  });
  if (p === '/v1/ndr') {
    const awb = u.searchParams.get('awb');
    if (awb) return json({ data: [event(awb)], next_page: null });
    const page = Number(u.searchParams.get('page'));
    fs.appendFileSync(file('pages'), page + '\n');
    if (page === 11 && fs.existsSync(file('defer')))
      return new Response(null, { status: 429, headers: { 'Retry-After': '600' } });
    await new Promise((resolve) => setTimeout(resolve, 35));
    return json({
      page,
      total: 11,
      next_page: page < 11 ? page + 1 : null,
      data: [event(page === 1 ? 'FRESH' : page === 2 ? 'ADDRESS' : 'OLD' + page)],
    });
  }
  if (p.startsWith('/v1/pincodes/')) {
    const pin = p.split('/').pop();
    if (pin === '111111' && !fs.existsSync(file('paused'))) {
      fs.writeFileSync(file('paused'), '');
      return new Response(null, { status: 429, headers: { 'Retry-After': '2' } });
    }
    fs.appendFileSync(file('pins'), Date.now() + '\n');
    return json({
      valid: true,
      pincode: pin === '333333' ? '000000' : pin,
      serviceable: pin !== '222222',
    });
  }
  const [, v, s, awb, action] = p.split('/');
  if (v !== 'v1' || s !== 'shipments' || !['SLOT', 'FRESH', 'ADDRESS', 'LATE'].includes(awb))
    throw Error();
  const receipt = file(awb);
  if (r.method === 'POST') {
    if (action !== 'reattempt' || !r.headers.has('idempotency-key'))
      return new Response(null, { status: 400 });
    fs.appendFileSync(file('sends'), awb + '\n');
    fs.writeFileSync(receipt, await r.text());
    throw Error('Lost response after commit');
  }
  const saved = fs.existsSync(receipt) && (awb !== 'LATE' || fs.existsSync(file('visible')));
  const choice = saved ? JSON.parse(fs.readFileSync(receipt)) : null;
  return json({
    awb,
    status: saved ? 'REATTEMPT_SCHEDULED' : 'NDR',
    opted_out: false,
    next_attempt: choice,
    timeline: !saved
      ? []
      : [
          {
            event: 'REATTEMPT_SCHEDULED',
            at: fresh,
            detail: choice.date + ' ' + choice.slot + ': ' + choice.note,
          },
        ],
  });
};
