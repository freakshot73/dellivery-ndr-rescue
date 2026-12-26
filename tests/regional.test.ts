import { test, expect, vi, afterEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import { start, turn, view } from '../lib/engine';
import { identify, regionalStop, regionalYes, regionalCodes } from '../lib/regional';
import { detect, slotDecision } from '../lib/dialogue';
import { redact } from '../lib/safety';

const cases = [
  ['gu', 'કાલે સાંજે', 'હા', 'સંદેશા બંધ કરો', 'કદાચ', 'kaale sanje'],
  ['bn', 'কাল সন্ধ্যায়', 'হ্যাঁ', 'বার্তা বন্ধ করুন', 'হয়তো', 'kalke shondhay'],
  ['mr', 'उद्या संध्याकाळी', 'हो', 'संदेश बंद करा', 'कदाचित', 'udya sandhyakali'],
  ['te', 'రేపు సాయంత్రం', 'అవును', 'సందేశాలు ఆపండి', 'బహుశా', 'repu sayantram'],
  ['kn', 'ನಾಳೆ ಸಂಜೆ', 'ಹೌದು', 'ಸಂದೇಶಗಳನ್ನು ನಿಲ್ಲಿಸಿ', 'ಬಹುಶಃ', 'naale sanje'],
  ['ml', 'നാളെ വൈകുന്നേരം', 'അതെ', 'സന്ദേശങ്ങൾ നിർത്തുക', 'ഒരുപക്ഷേ', 'naale vaikunneram'],
  ['pa', 'ਕੱਲ੍ਹ ਸ਼ਾਮ', 'ਹਾਂ', 'ਸੁਨੇਹੇ ਬੰਦ ਕਰੋ', 'ਸ਼ਾਇਦ', 'kall shaam'],
  ['or', 'କାଲି ସନ୍ଧ୍ୟାରେ', 'ହଁ', 'ବାର୍ତ୍ତା ବନ୍ଦ କରନ୍ତୁ', 'ବୋଧହୁଏ', 'kali sandhyare'],
  ['ur', 'کل شام', 'جی ہاں', 'پیغامات بند کریں', 'شاید', 'kal shaam'],
  ['as', 'কাইলৈ সন্ধিয়া', 'হয়', 'বাৰ্তা বন্ধ কৰক', 'হয়তো', 'kailoi sondhiya'],
  ['ne', 'भोलि साँझ', 'हुन्छ', 'सन्देश बन्द गर्नुहोस्', 'सायद', 'bholi sanjha'],
  ['brx', 'गाबोन बेलासि', 'नंगौ', 'मेसेज बन्द खालाम', 'नङा', 'gabon belasi'],
  ['doi', 'कल्लै संझा', 'हां जी', 'सनेहे बंद करो', 'नेईं', 'kallai sanjha'],
  ['ks', 'پگاہ شامس', 'آہنہٕ', 'پیغام بند کٔرِو', 'نہ', 'pagah shaamas'],
  ['kok', 'फाल्यां सांजे', 'हय', 'संदेश बंद करात', 'ना', 'falyam sanje'],
  ['mai', 'काल्हि साँझ', 'हँ', 'संदेश बन्द करू', 'नहि', 'kalhi saanjh'],
  ['mni', 'ꯍꯌꯦꯡ ꯅꯨꯃꯤꯗꯥꯡ', 'ꯍꯣꯌ', 'ꯃꯦꯁꯦꯖ ꯊꯥꯕ ꯂꯦꯞꯄꯤꯌꯨ', 'ꯅꯠꯇꯦ', 'hayeng numidang'],
  ['sa', 'श्वः सायम्', 'आम्', 'सन्देशान् स्थगयतु', 'न', 'shvah sayam'],
  ['sat', 'ᱜᱟᱯᱟ ᱟᱹᱭᱩᱵ', 'ᱦᱚᱭ', 'ᱢᱮᱥᱮᱡᱽ ᱵᱚᱸᱫ ᱢᱮ', 'ᱵᱟᱝ', 'gapa ayup'],
  ['sd', 'سڀاڻي شام', 'ها', 'پيغام بند ڪريو', 'نه', 'subhane shaam'],
] as const;
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test.each(cases)(
  '%s native, mixed, romanized, uncertainty, exact confirmation, duplicate, opt-out',
  async (code, input, yes, stop, maybe, roman) => {
    vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T09:00Z'));
    expect(identify(input, 'en')).toBe(code);
    expect(regionalYes(yes, code)).toBe(true);
    expect(regionalStop(stop)).toBe(true);
    for (const phrase of [input, roman, input.split(' ')[0] + ' evening']) {
      expect(slotDecision(phrase, new Date(), code)).toMatchObject({
        kind: 'propose',
        choice: { date: '2026-12-22', slot: 'evening' },
      });
    }
    expect(slotDecision(input, new Date('2026-12-26T09:00Z'), code).kind).toBe('ask');
    const key = 'only-test-' + code,
      awb = 'case-' + code;
    const posts: string[] = [];
    const state = {
      awb,
      status: 'NDR',
      next_attempt: null as null | { date: string; slot: string },
      timeline: [] as { event: string; at: string; detail: string }[],
      opted_out: false,
    };
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.includes('/v1/ndr?'))
        return Response.json({
          data: [
            {
              awb,
              ndr_id: code,
              status: 'open',
              reason_code: 'CUSTOMER_NOT_REACHABLE',
              customer: { preferred_language: 'en' },
            },
          ],
          next_page: null,
        });
      if (init.method === 'POST') {
        const action = url.split('/').at(-1)!;
        posts.push(action);
        const body = JSON.parse(String(init.body));
        if (action === 'reattempt') {
          state.next_attempt = body;
          state.status = 'REATTEMPT_SCHEDULED';
          state.timeline.push({
            event: state.status,
            at: 'first',
            detail: body.date + ' ' + body.slot + ': ' + body.note,
          });
        } else if (action === 'opt-out') {
          state.opted_out = true;
          state.timeline.push({ event: 'CUSTOMER_OPTED_OUT', at: 'second', detail: '' });
        }
        return Response.json({});
      }
      return Response.json(state);
    });
    const id = await start(awb, key);
    const ask = async () => {
      const result = await turn(id, input, key);
      expect(result[0].text).toContain('2026-12-22');
      expect(result[0].text).toContain('evening');
      expect((await view(id, key)).lang).toBe(code);
    };
    await ask();
    for (const t of [maybe, yes + '?', yes + ' ' + maybe, 'ꯃꯤꯇꯩ', input + ' morning']) {
      await turn(id, t, key);
      expect((await view(id, key)).proposal).toBeUndefined();
      await turn(id, 'YES', key);
      expect(posts).toEqual([]);
      await ask();
    }
    await Promise.all([turn(id, yes, key), turn(id, yes, key)]);
    expect(posts).toEqual(['reattempt']);
    expect((await view(id, key)).operation?.state).toBe('verified');
    expect(state.next_attempt).toMatchObject({ date: '2026-12-22', slot: 'evening' });
    await turn(id, stop, key);
    expect(posts).toEqual(['reattempt', 'opt-out']);
    expect(await turn(id, input, key)).toEqual([]);
  },
  20000,
);
test('a null sandbox language preference opens in Hinglish and allows a native slot', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  const awb = 'missing-preference',
    key = 'test-preference';
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    expect(init.method).toBe('GET');
    if (url.includes('/v1/ndr?'))
      return Response.json({
        data: [
          {
            awb,
            ndr_id: 'test-null',
            status: 'open',
            reason_code: 'CUSTOMER_NOT_REACHABLE',
            customer: { preferred_language: null },
          },
        ],
        next_page: null,
      });
    return Response.json({
      awb,
      status: 'NDR',
      next_attempt: null,
      opted_out: false,
      timeline: [],
    });
  });
  const id = await start(awb, key);
  const chat = await view(id, key);
  expect(chat.lang).toBe('hinglish');
  await turn(id, chat.dates[0] + ' સાંજે', key);
  const proposed = await view(id, key);
  expect(proposed.lang).toBe('gu');
  expect(proposed.proposal).toEqual({ date: chat.dates[0], slot: 'evening' });
  expect(proposed.operation).toBeUndefined();
}, 20000);

test('shared words do not guess a language or leak non-Latin digits', () => {
  expect(cases).toHaveLength(regionalCodes.length);
  expect(detect('kal shaam', 'en')).toBe('hinglish');
  expect(identify('naale', 'en')).toBeUndefined();
  expect(redact('৯৮৭৬৫৪৩২১০')).toBe('[Private details hidden]');
});
