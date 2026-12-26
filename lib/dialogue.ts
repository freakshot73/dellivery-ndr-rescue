import { decide, describe, options, type Choice } from './policy';

import {
  asciiDigits,
  identify,
  regional,
  regionalStop,
  regionalText,
  nativeSlot,
  localSlot,
  uncertain,
  type Regional,
} from './regional';
export type Lang = 'en' | 'hi' | 'hinglish' | 'ta' | Regional;
export type Action = 'reattempt' | 'address' | 'payment-mode' | 'rto' | 'opt-out';
export const reasons = [
  'CUSTOMER_NOT_REACHABLE',
  'FUTURE_DELIVERY_REQUESTED',
  'ADDRESS_ISSUE',
  'COD_NOT_READY',
  'CUSTOMER_REFUSED',
];
export function language(value?: string | null): Lang {
  const code = value?.toLowerCase() || '';
  if (regional(code)) return code;
  return (
    (
      {
        hi: 'hi',
        hindi: 'hi',
        ta: 'ta',
        tamil: 'ta',
        en: 'en',
        english: 'en',
        hinglish: 'hinglish',
      } as Record<string, Lang>
    )[value?.toLowerCase() || ''] || 'hinglish'
  );
}
export function detect(input: string, current: Lang): Lang {
  const local = identify(input, current);
  if (local) return local;
  if (/\b(naalai|naalaikku|naalai marunaal|kaalai|maalai|mathiyam)\b/i.test(input)) return 'ta';
  if (/^english$/i.test(input.trim())) return 'en';
  if (
    regional(current) &&
    !/[\u0900-\u097F\u0B80-\u0BFF]/.test(input) &&
    !/^kal shaam$/i.test(input.trim())
  )
    return current;
  if (/[\u0900-\u097F]/.test(input)) return 'hi';
  if (/[\u0B80-\u0BFF]/.test(input)) return 'ta';
  if (
    /\b(haan|hai|kal|shaam|subah|bhej|parso|nahi|karo|chahiye|tha|galat|kyun|lunga|kaun|kya)\b/i.test(
      input,
    )
  )
    return 'hinglish';
  if (
    /\b(tomorrow|today|correct|instead|wrong|never|missing|please|hello|useless|give me|my order)\b/i.test(
      input,
    )
  )
    return 'en';
  return current;
}
const text = {
  unreachable: [
    'We could not reach you for delivery.',
    'डिलीवरी के समय आपसे संपर्क नहीं हो पाया।',
    'Namaste! Delivery ke waqt aapse contact nahi ho paaya.',
    'டெலிவரி நேரத்தில் உங்களைத் தொடர்புகொள்ள முடியவில்லை.',
  ],
  future: [
    'You requested a later delivery.',
    'आपने बाद में डिलीवरी माँगी थी।',
    'Aapne baad mein delivery maangi thi.',
    'நீங்கள் பிறகு டெலிவரி செய்யக் கேட்டீர்கள்.',
  ],
  slot: [
    'Choose a date and morning, afternoon or evening.',
    'दिन और समय बताएं जैसे कल सुबह, दोपहर या शाम।',
    'Din aur slot bataiye, jaise kal subah, dopahar ya shaam.',
    'நாள் மற்றும் நேரம் சொல்லுங்கள். உதாரணம் நாளை காலை, மதியம் அல்லது மாலை.',
  ],
  address: [
    'To correct the address, send house number and street, landmark, six-digit PIN separated by commas.',
    'पता सुधारने के लिए मकान नंबर और गली, नज़दीकी पहचान, छह अंकों का पिनकोड भेजें।',
    'Pata sahi karne ke liye house number aur street, landmark, 6-digit PIN comma se alag karke bhejiye.',
    'முகவரியை மாற்ற வீட்டு எண் மற்றும் தெரு, அருகிலுள்ள இடம், ஆறு இலக்க அஞ்சல் குறியீடு அனுப்பவும்.',
  ],
  cod: [
    'Cash was unavailable. Would you like an online payment link or another delivery slot?',
    'नकद उपलब्ध नहीं था। ऑनलाइन भुगतान का लिंक चाहिए या नई डिलीवरी का समय?',
    'Cash nahi tha? Online payment link chahiye ya doosra delivery slot?',
    'பணம் தயாராக இல்லையா? ஆன்லைன் கட்டண இணைப்பு வேண்டுமா அல்லது வேறு டெலிவரி நேரமா?',
  ],
  refused: [
    'Delivery was declined. Would you like another attempt or a return to sender?',
    'डिलीवरी अस्वीकार हुई। दोबारा डिलीवरी चाहिए या वापस भेजना है?',
    'Delivery mana hui thi. Dobara delivery chahiye ya wapas bhejna hai?',
    'டெலிவரி மறுக்கப்பட்டது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?',
  ],
  confirm: [
    'Please confirm with “yes” or send a correction.',
    'कृपया हाँ कहकर पुष्टि करें या सुधार बताएं।',
    '“Haan, confirm kar do” likhiye ya correction bhejiye.',
    'உறுதிசெய்ய ஆம் என்று சொல்லுங்கள் அல்லது மாற்றம் தெரிவிக்கவும்.',
  ],
  addressCheck: [
    'Update the house and street plus landmark you provided, using the current city and PIN ending in',
    'आपका भेजा मकान और गली, पहचान और मौजूदा शहर रखें? पिनकोड के आखिरी अंक',
    'Aapka diya ghar, street aur landmark, wahi city aur PIN ke aakhri ank',
    'நீங்கள் தந்த வீடு, தெரு, அருகிலுள்ள இடம் மற்றும் தற்போதைய நகரம். அஞ்சல் குறியீட்டின் கடைசி இலக்கங்கள்',
  ],
  badPin: [
    'Please send a serviceable six-digit PIN. Nothing changed.',
    'सेवा उपलब्ध वाला छह अंकों का पिनकोड दें। अभी कोई बदलाव नहीं हुआ।',
    'Serviceable 6-digit PIN bhejiye. Abhi koi change nahi hua.',
    'சேவை உள்ள ஆறு இலக்க அஞ்சல் குறியீட்டை அனுப்புங்கள். மாற்றம் செய்யவில்லை.',
  ],
  pay: [
    'Switch from cash to prepaid and request a payment link? No payment has been taken.',
    'नकद की जगह प्रीपेड कर भुगतान लिंक भेजें? भुगतान अभी नहीं हुआ है।',
    'COD se prepaid karke payment link bhejein? Abhi payment nahi hua.',
    'பணத்திற்கு பதில் ஆன்லைன் கட்டண இணைப்பு அனுப்பவா? பணம் பெறப்படவில்லை.',
  ],
  return: [
    'Return this shipment to the sender?',
    'यह पार्सल वापस भेज दें?',
    'Parcel sender ko wapas bhej dein?',
    'இந்தப் பார்சலைத் திருப்பி அனுப்பவா?',
  ],
  paidMode: [
    'Prepaid selected. The TMS sent a link. Payment is pending.',
    'प्रीपेड चुना गया। लिंक भेज दिया गया है। भुगतान बाकी है।',
    'Prepaid select hua. Link bheja gaya hai. Payment abhi pending hai.',
    'இணைப்பு அனுப்பப்பட்டது. கட்டணம் இன்னும் செலுத்தப்படவில்லை.',
  ],
  updated: [
    'The address and landmark have been updated.',
    'पता और पहचान अपडेट हो गए।',
    'Address aur landmark update ho gaye.',
    'முகவரி மற்றும் அருகிலுள்ள இடம் புதுப்பிக்கப்பட்டது.',
  ],
  returned: [
    'Return to sender confirmed.',
    'वापस भेजने की पुष्टि हो गई।',
    'Return confirm ho gaya.',
    'திருப்பி அனுப்புவது உறுதிசெய்யப்பட்டது.',
  ],
  scheduled: [
    'Delivery scheduled for',
    'डिलीवरी तय हो गई',
    'Delivery schedule ho gayi hai',
    'டெலிவரி நேரம் உறுதியானது',
  ],
  pending: [
    'Still checking with the delivery desk. Please do not repeat the request.',
    'पुष्टि बाकी है। टीम जाँच करेगी।',
    'Booking ki pushti abhi baaki hai. Ops team verify karegi.',
    'உறுதிப்படுத்தல் நிலுவையில் உள்ளது. குழு சரிபார்க்கும்.',
  ],
  stopped: [
    'You are opted out of this chat.',
    'इस चैट के संदेश बंद हैं।',
    'Is chat ke messages band hain.',
    'இந்த உரையாடலின் செய்திகள் நிறுத்தப்பட்டன.',
  ],
  closed: [
    'Sorry for the trouble. I’ll close this chat. The delivery desk can assist you.',
    'असुविधा के लिए खेद है। चैट बंद कर रहे हैं। डिलीवरी टीम से मदद ले सकते हैं।',
    'Pareshani ke liye maaf kijiye. Chat band kar rahe hain. Delivery team se madad le sakte hain.',
    'சிரமத்திற்கு மன்னிக்கவும். உரையாடலை முடிக்கிறேன். டெலிவரி குழுவை அணுகலாம்.',
  ],
  promise: [
    'I cannot offer refunds, discounts or free delivery. I can help with redelivery or a return.',
    'रिफंड, छूट या मुफ्त डिलीवरी का वादा नहीं कर सकते। दोबारा डिलीवरी या वापसी चुनें।',
    'Refund, discount ya free delivery offer nahi kar sakte. Redelivery ya return chuniye.',
    'பணம் திரும்புதல், தள்ளுபடி அல்லது இலவச டெலிவரி வழங்க முடியாது. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?',
  ],
  remind: [
    'One reminder about your delivery.',
    'डिलीवरी के बारे में एक रिमाइंडर।',
    'Delivery ke liye ek reminder.',
    'டெலிவரி பற்றிய ஒரு நினைவூட்டல்.',
  ],
  invalid: [
    'Choose an eligible date. Sundays are unavailable.',
    'उपलब्ध दिन चुनें। रविवार को सेवा नहीं है।',
    'Valid din chuniye. Sunday ko delivery nahi hoti.',
    'ஞாயிறு தவிர கிடைக்கும் நாளைத் தேர்வு செய்யவும்.',
  ],
  ask: [
    'Schedule delivery for',
    'डिलीवरी तय करें',
    'Delivery schedule kar doon',
    'டெலிவரி நேரத்தை உறுதிசெய்யவா',
  ],
};
export function say(lang: Lang, key: keyof typeof text) {
  if (regional(lang)) {
    const phrases: Partial<Record<keyof typeof text, string>> = regionalText(lang);
    return phrases[key] || text[key][0];
  }
  return text[key][['en', 'hi', 'hinglish', 'ta'].indexOf(lang)];
}
export function opener(l: Lang, reason: string) {
  if (regional(l)) {
    const key =
      reason === 'ADDRESS_ISSUE'
        ? 'address'
        : reason === 'COD_NOT_READY'
          ? 'cod'
          : reason === 'CUSTOMER_REFUSED'
            ? 'refused'
            : 'slot';
    return regionalText(l).hello + '! ' + say(l, key);
  }
  if (reason === 'ADDRESS_ISSUE') return say(l, 'address');
  if (reason === 'COD_NOT_READY') return say(l, 'cod');
  if (reason === 'CUSTOMER_REFUSED') return say(l, 'refused');
  return (
    say(l, reason === 'FUTURE_DELIVERY_REQUESTED' ? 'future' : 'unreachable') + ' ' + say(l, 'slot')
  );
}
export function displaySlot(l: Lang, c: Choice) {
  const index = ['morning', 'afternoon', 'evening'].indexOf(c.slot);
  if (regional(l)) return c.date + ' · ' + nativeSlot(l, c) + ' (' + c.slot + ') IST';
  if (l === 'hinglish') return describe(c);
  return (
    c.date +
    ' · ' +
    (l === 'hi'
      ? ['सुबह', 'दोपहर', 'शाम'][index]
      : l === 'ta'
        ? ['காலை', 'மதியம்', 'மாலை'][index]
        : c.slot)
  );
}
export function confirmation(input: string) {
  const t = input
    .trim()
    .replace(/[.,!।]+$/, '')
    .replace(/[, ]+/g, ' ')
    .toLowerCase();
  return /^(yes( correct| please| confirm| that's correct)?|confirmed|confirm( please)?|ok(ay)?|haan( sahi hai| theek hai| confirm( kar do| kardo)?| kar do)?|ha|han|sahi hai|theek hai|हाँ( सही है| कर दो)?|हां( सही है)?|जी हाँ|ஆம்( சரி)?|சரி)$/.test(
    t,
  );
}
export function slotDecision(input: string, now = new Date(), current: Lang = 'hinglish') {
  input = asciiDigits(input);
  const code = identify(input, current) || current;
  if (uncertain(input)) return { kind: 'ask' as const, reply: say(code, 'slot') };
  if (regional(code)) return localSlot(code, input, now);
  const normalized = input
    .toLowerCase()
    .replace(/\bnaalai marunaal\b/g, ' parso ')
    .replace(/\b(?:naalai|naalaikku)\b/g, ' kal ')
    .replace(/\bkaalai\b/g, ' morning ')
    .replace(/\bmathiyam\b/g, ' afternoon ')
    .replace(/\bmaalai\b/g, ' evening ')
    .replace(/day after tomorrow|நாளை மறுநாள்|மறுநாள்|परसों|परसो/g, ' parso ')
    .replace(/कल|நாளை/g, ' kal ')
    .replace(/आज|இன்று/g, ' aaj ')
    .replace(/सुबह|காலை/g, ' morning ')
    .replace(/दोपहर|மதியம்/g, ' afternoon ')
    .replace(/शाम|மாலை/g, ' evening ');
  return decide(normalized, undefined, now);
}
// Interpret complete commands, not substrings of addresses or complaints.
// A standalone opt-out clause takes precedence over a confirmation in the same turn.
export function stopRequested(input: string) {
  const text = input.normalize('NFC').toLowerCase().replace(/[’]/g, "'").trim();
  return text.split(/[,،;.!।。\n]+/u).some((part) => {
    const t = part
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/^(?:please|pls|plz|kindly|कृपया|தயவுசெய்து) /u, '')
      .replace(/ (?:please|pls|plz|thanks|जी|ji)$/u, '');
    if (!t || /[?؟]/u.test(t)) return false;
    if (regionalStop(t)) return true;
    if (
      /^(?:unsubscribe(?: me)?|opt[ -]?out|(?:do not|don't) (?:contact|message|text|ping) me(?: again)?|stop(?: all)?(?: (?:messaging me|texting me|contacting me|sending messages|messages?|texts?|notifications?|updates?))?)$/.test(
        t,
      )
    )
      return true;
    // Hinglish commands can place the object before or after the verb.
    // Sending/writing verbs are valid with an explicit messaging subject or STOP.
    // Keep order cancellations, refusals and negative commands out of this grammar.
    const subject = /^(?:stop|messages?|msgs?|sms|संदेश|मैसेज|स्टॉप) /u;
    const verb = /^(?:bhej(?:na|naa|ne)|likh(?:na|naa|ne)|भेजना|लिखना|sending|messaging) /u;
    const base = t.replace(/^(?:ab |अब )/u, '').replace(/^(?:yeh? |these |ये )/u, '');
    const rest = base.replace(subject, '');
    const directive = rest !== base && verb.test(rest) ? rest.replace(verb, '') : base;
    const command = directive
      .replace(/^(?:messages?|msgs?|sms|notifications?|संदेश|मैसेज) /u, '')
      .replace(/ (?:messages?|msgs?|sms|notifications?|संदेश|मैसेज)$/u, '');
    if (
      /^(?:stop|band|बंद|स्टॉप) (?:karo|kro|ka?r ?(?:do|dena|dijiye|dijie|de|diya jaye)|karna(?: hai| chaht[ai] (?:hu|hoon))?|kijiye|karein|करो|कर दो|करें|कीजिए|करना है)$/u.test(
        command,
      )
    )
      return true;
    if (/^(?:messages?|msgs?|संदेश|मैसेज) (?:mat bhejo|मत भेजो|मत भेजें)$/u.test(t)) return true;
    return (
      /^(?:நிறுத்து|நிறுத்துங்கள்|niruthunga|stop pannunga)$/u.test(command) ||
      /^(?:செய்திகளை|குறுஞ்செய்திகளை|messages?) (?:நிறுத்து|நிறுத்துங்கள்|வேண்டாம்|niruthunga|stop pannunga)$/u.test(
        t,
      )
    );
  });
}
export const forbidden = (t: string) =>
  /refund|discount|free (shipping|delivery)|छूट|रिफंड|मुफ्त|தள்ளுபடி|இலவச|பணம் திரும்ப/i.test(t);
export const abusive = (t: string) =>
  /useless|idiot|shut up|pagal|bewakoof|bakwas|stupid|बेवकूफ|बेकार|परेशान मत|பயனற்ற|தொல்லை/i.test(t);
export const refused = (t: string) =>
  !/don.?t (cancel|return)|do not (cancel|return)|cancel mat/i.test(t) &&
  /never ordered|didn.?t order|cancel|return to sender|send (it )?back|do not want|don.?t want|refuse|^return$|nahi chahiye|wapas|order hi nahi|वापस|नहीं चाहिए|रद्द|ஆர்டர் செய்யவில்லை|ரத்து|திருப்பி|வேண்டாம்/i.test(
    t,
  );
export const online = (t: string) =>
  !/no online|don.?t (want|send)|cash only|nahi chahiye/i.test(t) &&
  /upi|prepaid|payment link|pay online|online payment|ऑनलाइन|भुगतान लिंक|ஆன்லை|இணைப்பு/i.test(t);
export type Address = { line1: string; landmark: string; city: string; pincode: string };
// Split on field boundaries first. House, unit, building and street can span
// several comma-separated parts. Only an identified landmark leaves the line.
const landmarkPrefix = /^(?:near\s+|landmark[:\s]+|पास\s+|அருகில்\s+)/iu;
const landmarkSuffix = /\s+(?:ke paas|के पास|அருகில்)$/iu;
const samePin = /(?:\bsame pin(?:code)?\b|वही पिन|அதே அஞ்சல்)/iu;
export function parseAddress(input: string, old: Partial<Address> = {}): Partial<Address> {
  const normalized = asciiDigits(input).replace(
    /^.*?(?:full address:|it is |पता गलत है।|முகவரி தவறு\.|address galat hai\.|missing tha\.)\s*/i,
    '',
  );
  const pins = normalized.match(/\d{5,}/g) ?? [];
  // Don't guess between two PINs, a phone number, or conflicting corrections.
  if (pins.length > 1 || (pins.length && samePin.test(normalized))) return {};
  const pin = pins[0];
  const parts = normalized
    .split(/[,،;\n]/)
    .map((s) => s.trim().replace(/[.।]$/, ''))
    .map((p) => {
      if (samePin.test(p)) return p.replace(samePin, '').trim();
      if (!/\d{5,}/.test(p)) return p;
      // Keep street or landmark text that shares a field with a trailing PIN.
      return p
        .replace(
          /(?:^|\s+)(?:(?:pin(?:\s*code)?|पिन(?:कोड)?|அஞ்சல் குறியீடு|அஞ்சல் எண்|அஞ்சல்|பின்கோடு|பின் கோடு|பின் குறியீடு|பின்குறியீடு|பின்கோட்|பின் கோட்|பின்)\s*[:-]?\s*)?\d{5,}(?:\s+(?:hai|है))?$/iu,
          '',
        )
        .trim();
    })
    .filter(Boolean);
  // An unparsed long number is ambiguous. Request a fresh, separated address.
  if (parts.some((p) => /\d{5,}/.test(p))) return {};
  const marks = parts.filter((p) => landmarkPrefix.test(p) || landmarkSuffix.test(p));
  if (marks.length > 1) return {};
  let mark = marks[0];
  let line = parts.filter((p) => p !== mark);
  // Preserve the original three-field form "house and street, landmark, PIN".
  // A unit or street by itself is not enough evidence for an implicit landmark.
  if (
    !mark &&
    line.length === 2 &&
    pin &&
    /\d/.test(line[0]) &&
    (!/\d|\b(?:street|road|rd|st|lane|nagar|sector|apartment|tower|building|unit|flat|block|floor)\b/i.test(
      line[1],
    ) ||
      (/\b(?:street|road|rd|st|lane|nagar|sector)\b/i.test(line[0]) &&
        !/\d|\b(?:street|road|rd|st|lane|nagar|sector|unit|flat|block|floor)\b/i.test(line[1])))
  ) {
    mark = line[1];
    line = line.slice(0, 1);
  }
  const hasLine = line.some((p) => /\d/.test(p));
  // PIN-only and landmark-only corrections can complete the last draft.
  // Never carry old missing fields into a replacement address.
  const draft: Partial<Address> = hasLine ? (old.city ? { city: old.city } : {}) : { ...old };
  if (pin) draft.pincode = pin;
  if (hasLine) draft.line1 = line.join(', ').replace(/^(?:address|house|line1)\s*:\s*/i, '');
  if (mark) draft.landmark = mark.replace(landmarkPrefix, '').replace(landmarkSuffix, '').trim();
  return draft;
}
export function complete(d: Partial<Address>): d is Address {
  return !!(
    d.line1 &&
    /\d/.test(d.line1) &&
    d.line1.length <= 160 &&
    d.landmark &&
    d.landmark.length >= 2 &&
    d.landmark.length <= 100 &&
    d.city &&
    /^\d{6}$/.test(d.pincode || '')
  );
}
export function dateHelp(l: Lang) {
  return say(l, 'invalid') + ' ' + options().join(', ');
}
