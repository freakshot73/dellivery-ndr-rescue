import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { blocked, safeHumanText } from './safety';
import { exclusive, load, save } from './db';
import { authorize } from './engine';
import { audit } from './jobs';
import { SafeError } from './tms';

function sign(t: string) {
  return createHmac('sha256', process.env.APP_SECRET!)
    .update('ops:' + t)
    .digest('hex');
}
function equal(a: string, b: string) {
  return timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));
}
export function sameSite(req: Request) {
  const h = req.headers.get('host') || '';
  const origin = req.headers.get('origin');
  return process.env.PUBLIC_ORIGIN
    ? origin === process.env.PUBLIC_ORIGIN
    : /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h) && origin === 'http://' + h;
}
export async function session() {
  const token = (await cookies()).get('desk_session')?.value || '';
  const [user, until, mac] = token.split('.');
  return user && Number(until) > Date.now() && mac && equal(mac, sign(user + '.' + until))
    ? user
    : undefined;
}
export async function join(code: string) {
  const expected = process.env.OPS_PASSCODE;
  if (!expected && (process.env.PUBLIC_ORIGIN || process.env.VERCEL))
    throw new SafeError('Operator access not configured.');
  if (expected && !equal(expected, code)) throw new SafeError('Invalid desk code.');
  const base = randomUUID() + '.' + (Date.now() + 8 * 3600000);
  (await cookies()).set('desk_session', base + '.' + sign(base), {
    httpOnly: true,
    sameSite: 'strict',
    secure: !!process.env.PUBLIC_ORIGIN,
    maxAge: 28800,
    path: '/',
  });
}
export async function deskAction(
  id: string,
  key: string,
  user: string,
  action: 'take' | 'release' | 'reply',
  text?: string,
) {
  return exclusive(id, async () => {
    const data = await load(id),
      c = data.chat;
    authorize(c, key);
    const leased = c.owner && Date.parse(c.lease || '') > Date.now();
    if ((await blocked(c)) || c.closed) throw new SafeError('Messaging is closed.');
    if (action === 'take') {
      if (leased && c.owner !== user) throw new SafeError('Another operator owns this chat.');
      c.owner = user;
      delete c.proposal;
      delete c.change;
      delete c.draft;
      audit(c, 'Operator took over');
    } else {
      if (!leased || c.owner !== user) throw new SafeError('Take ownership first.');
      if (action === 'release') {
        delete c.owner;
        delete c.lease;
        delete c.handoffAt;
        audit(c, 'Operator released chat');
        await save(data);
        return;
      }
      if (!text || !safeHumanText(text))
        throw new SafeError('Remove contact details, promises or sensitive information.');
      const last = c.messages.at(-1);
      if (last?.who === 'ops' && last.text === text) return;
      c.messages.push({ who: 'ops', text, at: new Date().toISOString() });
    }
    c.lease = new Date(Date.now() + 15 * 60000).toISOString();
    await save(data);
  });
}
