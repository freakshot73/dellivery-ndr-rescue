import { afterEach, expect, test, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { chooseLanguage, start, turn, view } from '../lib/engine';
import { choices } from '../lib/languages';
import { detect, parseAddress, slotDecision, stopRequested, opener } from '../lib/dialogue';

test('natural requests and native digits retain the same exact IST slot and PIN rules', () => {
  const now = new Date('2026-12-21T09:00Z');
  for (const phrase of [
    'કાલે સાંજે આવજો',
    'কাল সন্ধ্যায় আসবেন',
    'దయచేసి రేపు సాయంత్రం రండి',
    'श्वः सायम् प्रेषयतु',
    '२०२६-१२-२२ शाम',
    '૨૦૨૬-૧૨-૨૨ સાંજે',
    'naalai maalai',
  ]) {
    expect(slotDecision(phrase, now)).toMatchObject({
      kind: 'propose',
      choice: { date: '2026-12-22', slot: 'evening' },
    });
  }
  expect(detect('naalai maalai', 'en')).toBe('ta');
  expect(parseAddress('௪௨ தெரு, மணி, ௧௧௦௦௦௧')).toEqual({
    line1: '42 தெரு',
    landmark: 'மணி',
    pincode: '110001',
  });
  for (const text of ['STOP', 'संदेश बंद करें', 'messages band karo', 'நிறுத்து', 'niruthunga'])
    expect(stopRequested(text)).toBe(true);
});

const samples = [
  ['en', 'send it back', 'no', 'payment link', 'yes'],
  ['hi', 'वापस भेजें', 'नहीं', 'भुगतान लिंक', 'हाँ'],
  ['hinglish', 'wapas bhejo', 'nahi', 'payment link', 'haan'],
  ['ta', 'திருப்பி அனுப்பவும்', 'இல்லை', 'ஆன்லைன் இணைப்பு', 'ஆம்'],
  ['gu', 'પાછું મોકલો', 'ના', 'ચુકવણીની લિંક', 'હા'],
  ['bn', 'ফেরত পাঠান', 'না', 'পেমেন্ট লিংক', 'হ্যাঁ'],
  ['mr', 'परत पाठवा', 'नाही', 'पेमेंट लिंक', 'हो'],
  ['te', 'వెనక్కి పంపండి', 'లేదు', 'చెల్లింపు లింక్', 'అవును'],
  ['kn', 'ಹಿಂದಕ್ಕೆ ಕಳುಹಿಸಿ', 'ಇಲ್ಲ', 'ಪಾವತಿ ಲಿಂಕ್', 'ಹೌದು'],
  ['ml', 'തിരികെ അയക്കൂ', 'ഇല്ല', 'പണമടയ്ക്കാനുള്ള ലിങ്ക്', 'അതെ'],
  ['pa', 'ਵਾਪਸ ਭੇਜੋ', 'ਨਹੀਂ', 'ਭੁਗਤਾਨ ਲਿੰਕ', 'ਹਾਂ'],
  ['or', 'ଫେରାଇ ଦିଅନ୍ତୁ', 'ନା', 'ପେମେଣ୍ଟ ଲିଙ୍କ୍', 'ହଁ'],
  ['ur', 'واپس بھیج دیں', 'نہیں', 'ادائیگی کا لنک', 'ہاں'],
  ['as', 'ঘূৰাই পঠিয়াওক', 'নহয়', 'পেমেণ্ট লিংক', 'হয়'],
  ['ne', 'फिर्ता पठाउनुहोस्', 'होइन', 'भुक्तानी लिङ्क', 'हुन्छ'],
  ['brx', 'फिन हर', 'नङा', 'पेमेन्ट लिंक', 'नंगौ'],
  ['doi', 'वापस भेजो', 'नेईं', 'भुगतान दा लिंक', 'हां जी'],
  ['ks', 'واپس سوزیو', 'نہ', 'ادائیگی ہُنٛد لِنک', 'آہنہٕ'],
  ['kok', 'परत धाडात', 'ना', 'पेमेंट लिंक', 'हय'],
  ['mai', 'वापस पठाउ', 'नहि', 'भुगतानक लिंक', 'हँ'],
  ['mni', 'ꯍꯟꯅ ꯊꯥꯕꯤꯌꯨ', 'ꯅꯠꯇꯦ', 'ꯄꯦꯃꯦꯟꯠ ꯂꯤꯉ꯭ꯛ', 'ꯍꯣꯌ'],
  ['sa', 'प्रतिप्रेषयतु', 'न', 'भुगतानस्य लिङ्कः', 'आम्'],
  ['sat', 'ᱨᱩᱣᱟᱹᱲ ᱠᱟᱜ ᱢᱮ', 'ᱵᱟᱝ', 'ᱯᱮᱢᱮᱱᱴ ᱞᱤᱝᱠ', 'ᱦᱚᱭ'],
  ['sd', 'واپس موڪليو', 'نه', 'ادائيگي جي لنڪ', 'ها'],
] as const;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('exactly 24 distinct preferences with end-to-end dialogue fixtures', () => {
  expect(new Set(samples.map(([code]) => code))).toEqual(new Set(choices));
  expect(new Set(choices).size).toBe(24);
});

test.each(samples)(
  '%s preference, refusal, negation, address, prepaid, explicit confirmation',
  async (code, back, no, link, yes) => {
    vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
    for (const [reason, request, kind] of [
      ['CUSTOMER_REFUSED', back, 'rto'],
      ['COD_NOT_READY', link, 'payment-mode'],
      ['ADDRESS_ISSUE', '42 Demo Lane, Test Tower, 110001', 'address'],
    ] as const) {
      const key = 'lang-' + code + '-' + kind,
        awb = 'synthetic-' + kind;
      const state = {
        awb,
        status: 'NDR',
        opted_out: false,
        next_attempt: null,
        payment_mode: 'COD',
        address: { city: 'Test' },
        timeline: [] as { at: string; event: string; detail: string }[],
      };
      const writes: string[] = [];
      const transport = vi.fn(async (url: string, init: RequestInit) => {
        if (url.includes('/v1/ndr?'))
          return Response.json({
            data: [
              {
                awb,
                ndr_id: key,
                reason_code: reason,
                status: 'open',
                customer: { preferred_language: 'en' },
              },
            ],
            next_page: null,
          });
        if (url.includes('/v1/pincodes/'))
          return Response.json({ pincode: '110001', valid: true, serviceable: true });
        if (init.method === 'POST') {
          writes.push(url.split('/').at(-1)!);
          const body = JSON.parse(String(init.body));
          if (kind === 'rto') state.status = 'RTO_CONFIRMED';
          if (kind === 'payment-mode') state.payment_mode = 'PREPAID_PENDING';
          if (kind === 'address') state.address = body;
          state.timeline.push({
            event:
              kind === 'rto'
                ? 'RTO_CONFIRMED'
                : kind === 'address'
                  ? 'ADDRESS_UPDATED'
                  : 'PAYMENT_LINK_SENT',
            at: 'verified',
            detail: body.reason || '',
          });
        }
        return Response.json(state);
      });
      vi.stubGlobal('fetch', transport);
      const id = await start(awb, key);
      const original = await view(id, key);
      transport.mockClear();
      await expect(chooseLanguage(id, 'other-tenant', code)).rejects.toThrow(/Unknown demo/);
      await chooseLanguage(id, key, code);
      await chooseLanguage(id, key, code);
      expect(transport).not.toHaveBeenCalled();
      const selected = await view(id, key);
      expect(selected.messages).toEqual(original.messages);
      expect(selected.preference).toBe(code);
      expect(opener(code, reason).length).toBeGreaterThan(3);
      const send = (text: string) => turn(id, text, key);
      await send(request);
      const proposed = await view(id, key);
      expect(proposed.change).toBe(kind);
      if (kind === 'address') expect(JSON.stringify(proposed.messages)).not.toContain('Demo Lane');
      transport.mockClear();
      await chooseLanguage(id, key, 'ta');
      await chooseLanguage(id, key, code);
      expect(transport).not.toHaveBeenCalled();
      expect((await view(id, key)).messages).toEqual(proposed.messages);
      expect((await view(id, key)).change).toBe(kind);
      await send(no);
      expect((await view(id, key)).change).toBeUndefined();
      await send(yes);
      expect(writes).toEqual([]);
      await send(request);
      expect(writes).toEqual([]);
      await send(yes);
      expect((await view(id, key)).operation?.state).toBe('verified');
      expect(writes).toEqual([kind]);
      await chooseLanguage(id, key, 'auto');
      expect((await view(id, key)).preference).toBeUndefined();
      expect(writes).toEqual([kind]);
    }
  },
  30000,
);
