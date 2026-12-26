// Only fixed rescheduling phrases. A language match never authorizes a courier action.
import { decide, type Choice } from './policy';
type Pack = {
  name: string;
  days: [string, string, string];
  slots: [string, string, string];
  yes: string;
  stop: string;
  prompt: string;
  ask: string;
  done: string;
  stopped: string;
  pending: string;
};
const packs = {
  gu: {
    name: 'ગુજરાતી',
    days: ['આજે|aaje', 'કાલે|kale|kaale', 'પરમદિવસે|parmadivase'],
    slots: ['સવારે|સવાર|savare', 'બપોરે|બપોર|bapore', 'સાંજે|સાંજ|sanje|saanje'],
    yes: 'હા|હા ખાતરી છે|haa confirm',
    stop: 'સંદેશા બંધ કરો|સંદેશ બંધ કરો',
    prompt: 'ડિલિવરી માટે તારીખ અને સમય જણાવો. ઉદાહરણ તરીકે કાલે સાંજે.',
    ask: 'ડિલિવરી નક્કી કરું?',
    done: 'ડિલિવરી નક્કી થઈ',
    stopped: 'સંદેશા બંધ કર્યા છે.',
    pending: 'તપાસ ચાલુ છે. ફરી વિનંતી ન કરો.',
  },
  bn: {
    name: 'বাংলা',
    days: ['আজ|aj', 'আগামীকাল|কাল|agamikal|kalke', 'পরশু|porshu'],
    slots: ['সকাল|সকালে|sokale', 'দুপুর|দুপুরে|dupure', 'সন্ধ্যা|সন্ধ্যায়|সন্ধ্যায়|shondhay|sondhay|shondhe'],
    yes: 'হ্যাঁ|হ্যাঁ ঠিক আছে|hyan',
    stop: 'বার্তা বন্ধ করুন|মেসেজ বন্ধ করুন',
    prompt: 'ডেলিভারির দিন ও সময় বলুন। যেমন কাল সন্ধ্যায়।',
    ask: 'ডেলিভারি ঠিক করব?',
    done: 'ডেলিভারি নির্ধারিত হয়েছে',
    stopped: 'বার্তা বন্ধ করা হয়েছে।',
    pending: 'যাচাই চলছে। আবার অনুরোধ করবেন না।',
  },
  mr: {
    name: 'मराठी',
    days: ['आज|aaj', 'उद्या|udya|udyaach', 'परवा|parva'],
    slots: ['सकाळी|सकाळ|sakali', 'दुपारी|दुपार|dupari', 'संध्याकाळी|संध्याकाळ|sandhyakali'],
    yes: 'हो|होय|हो बरोबर|hoy',
    stop: 'संदेश बंद करा',
    prompt: 'डिलिव्हरीची तारीख आणि वेळ सांगा. उदा. उद्या संध्याकाळी.',
    ask: 'डिलिव्हरी ठरवू का?',
    done: 'डिलिव्हरी ठरली आहे',
    stopped: 'संदेश बंद केले आहेत.',
    pending: 'तपासणी सुरू आहे. पुन्हा विनंती करू नका.',
  },
  te: {
    name: 'తెలుగు',
    days: ['ఈరోజు|నేడు|iroju', 'రేపు|repu', 'ఎల్లుండి|ellundi'],
    slots: ['ఉదయం|ఉదయాన్నే|udayam', 'మధ్యాహ్నం|madhyahnam', 'సాయంత్రం|సాయంకాలం|sayantram|saayantram'],
    yes: 'అవును|అవును సరే|avunu',
    stop: 'సందేశాలు ఆపండి|మెసేజ్‌లు ఆపండి',
    prompt: 'డెలివరీ తేదీ, సమయం చెప్పండి. ఉదాహరణకు రేపు సాయంత్రం.',
    ask: 'డెలివరీ ఖరారు చేయాలా?',
    done: 'డెలివరీ ఖరారైంది',
    stopped: 'సందేశాలు ఆపాము.',
    pending: 'తనిఖీ జరుగుతోంది. మళ్లీ అడగవద్దు.',
  },
  kn: {
    name: 'ಕನ್ನಡ',
    days: ['ಇಂದು|ಇವತ್ತು|ivattu', 'ನಾಳೆ|naale|nale', 'ನಾಡಿದ್ದು|naadiddu'],
    slots: ['ಬೆಳಿಗ್ಗೆ|ಬೆಳಗ್ಗೆ|beligge', 'ಮಧ್ಯಾಹ್ನ|madhyahna', 'ಸಂಜೆ|sanje|sanjeyalli'],
    yes: 'ಹೌದು|ಹೌದು ಸರಿ|howdu|haudu',
    stop: 'ಸಂದೇಶಗಳನ್ನು ನಿಲ್ಲಿಸಿ|ಸಂದೇಶ ನಿಲ್ಲಿಸಿ',
    prompt: 'ಡೆಲಿವರಿ ದಿನ ಮತ್ತು ಸಮಯ ತಿಳಿಸಿ. ಉದಾಹರಣೆ ನಾಳೆ ಸಂಜೆ.',
    ask: 'ಡೆಲಿವರಿ ನಿಗದಿಪಡಿಸಲೇ?',
    done: 'ಡೆಲಿವರಿ ನಿಗದಿಯಾಗಿದೆ',
    stopped: 'ಸಂದೇಶಗಳನ್ನು ನಿಲ್ಲಿಸಲಾಗಿದೆ.',
    pending: 'ಪರಿಶೀಲನೆ ನಡೆಯುತ್ತಿದೆ. ಮತ್ತೆ ವಿನಂತಿಸಬೇಡಿ.',
  },
  ml: {
    name: 'മലയാളം',
    days: ['ഇന്ന്|innu', 'നാളെ|naale|nale', 'മറ്റന്നാൾ|mattannal'],
    slots: ['രാവിലെ|ravile', 'ഉച്ചയ്ക്ക്|ഉച്ചക്ക്|uchakku', 'വൈകുന്നേരം|വൈകിട്ട്|vaikunneram|vaikittu'],
    yes: 'അതെ|അതെ ശരി|athe',
    stop: 'സന്ദേശങ്ങൾ നിർത്തുക|സന്ദേശങ്ങൾ നിർത്തൂ',
    prompt: 'ഡെലിവറി തീയതിയും സമയവും പറയൂ. ഉദാഹരണം നാളെ വൈകുന്നേരം.',
    ask: 'ഡെലിവറി ഉറപ്പിക്കട്ടെ?',
    done: 'ഡെലിവറി ഉറപ്പിച്ചു',
    stopped: 'സന്ദേശങ്ങൾ നിർത്തി.',
    pending: 'പരിശോധിക്കുന്നു. വീണ്ടും അപേക്ഷിക്കരുത്.',
  },
  pa: {
    name: 'ਪੰਜਾਬੀ',
    days: ['ਅੱਜ|ajj', 'ਕੱਲ੍ਹ|ਕੱਲ|ਕਲ੍ਹ|ਕਲ|kall|kal', 'ਪਰਸੋਂ|parson'],
    slots: ['ਸਵੇਰੇ|ਸਵੇਰ|savere', 'ਦੁਪਹਿਰ|ਦੁਪਹਿਰੇ|dupehar', 'ਸ਼ਾਮ|ਸ਼ਾਮ|ਸ਼ਾਮੀਂ|shaam|sham'],
    yes: 'ਹਾਂ|ਹਾਂ ਜੀ|hanji',
    stop: 'ਸੁਨੇਹੇ ਬੰਦ ਕਰੋ|ਮੈਸੇਜ ਬੰਦ ਕਰੋ',
    prompt: 'ਡਿਲੀਵਰੀ ਦਾ ਦਿਨ ਤੇ ਸਮਾਂ ਦੱਸੋ। ਜਿਵੇਂ ਕੱਲ੍ਹ ਸ਼ਾਮ।',
    ask: 'ਡਿਲੀਵਰੀ ਪੱਕੀ ਕਰਾਂ?',
    done: 'ਡਿਲੀਵਰੀ ਪੱਕੀ ਹੋ ਗਈ',
    stopped: 'ਸੁਨੇਹੇ ਬੰਦ ਕਰ ਦਿੱਤੇ ਹਨ।',
    pending: 'ਜਾਂਚ ਜਾਰੀ ਹੈ। ਦੁਬਾਰਾ ਬੇਨਤੀ ਨਾ ਕਰੋ।',
  },
  or: {
    name: 'ଓଡ଼ିଆ',
    days: ['ଆଜି|aji', 'କାଲି|ଆସନ୍ତାକାଲି|kali', 'ପରଦିନ|paradina'],
    slots: ['ସକାଳେ|ସକାଳ|sakale', 'ଦିନବେଳେ|ଦ୍ୱିପ୍ରହରେ|ମଧ୍ୟାହ୍ନ|madhyahna', 'ସନ୍ଧ୍ୟାରେ|ସନ୍ଧ୍ୟା|sandhyare'],
    yes: 'ହଁ|ହଁ ଠିକ୍',
    stop: 'ବାର୍ତ୍ତା ବନ୍ଦ କରନ୍ତୁ',
    prompt: 'ଡେଲିଭରି ତାରିଖ ଓ ସମୟ କୁହନ୍ତୁ। ଯେପରି କାଲି ସନ୍ଧ୍ୟାରେ।',
    ask: 'ଡେଲିଭରି ନିଶ୍ଚିତ କରିବି କି?',
    done: 'ଡେଲିଭରି ନିଶ୍ଚିତ ହେଲା',
    stopped: 'ବାର୍ତ୍ତା ବନ୍ଦ ହେଲା।',
    pending: 'ଯାଞ୍ଚ ଚାଲିଛି। ଆଉ ଅନୁରୋଧ କରନ୍ତୁ ନାହିଁ।',
  },
  ur: {
    name: 'اردو',
    days: ['آج|aaj', 'کل|kal', 'پرسوں|parson'],
    slots: ['صبح|subah', 'دوپہر|dopahar', 'شام|shaam'],
    yes: 'ہاں|جی ہاں|جی ہاں صحیح ہے|jee haan',
    stop: 'پیغامات بند کریں|پیغام بند کریں',
    prompt: 'ڈیلیوری کا دن اور وقت بتائیں۔ مثال کے طور پر کل شام۔',
    ask: 'ڈیلیوری طے کر دوں؟',
    done: 'ڈیلیوری طے ہو گئی',
    stopped: 'پیغامات بند کر دیے گئے ہیں۔',
    pending: 'جانچ جاری ہے۔ دوبارہ درخواست نہ کریں۔',
  },
  as: {
    name: 'অসমীয়া',
    days: ['আজি|aji', 'কাইলৈ|kaile|kailoi', 'পৰহিলৈ|porohiloi'],
    slots: ['ৰাতিপুৱা|ratipua', 'দুপৰীয়া|duporiya', 'সন্ধিয়া|সন্ধিয়া|sondhiya'],
    yes: 'হয়|হয়|হয় ঠিক আছে',
    stop: 'বাৰ্তা বন্ধ কৰক',
    prompt: 'ডেলিভাৰীৰ দিন আৰু সময় জনাওক। যেনে কাইলৈ সন্ধিয়া।',
    ask: 'ডেলিভাৰী নিশ্চিত কৰোঁনে?',
    done: 'ডেলিভাৰী নিশ্চিত হৈছে',
    stopped: 'বাৰ্তা বন্ধ কৰা হৈছে।',
    pending: 'পৰীক্ষা চলি আছে। আকৌ অনুৰোধ নকৰিব।',
  },
  ne: {
    name: 'नेपाली',
    days: ['आज|aaja', 'भोलि|भोली|bholi', 'पर्सि|parsi'],
    slots: ['बिहान|bihana', 'दिउँसो|diuso', 'साँझ|बेलुका|sanjha|beluka'],
    yes: 'हो|हो ठीक छ|हुन्छ|huncha',
    stop: 'सन्देश बन्द गर्नुहोस्',
    prompt: 'डेलिभरीको मिति र समय बताउनुहोस्। जस्तै भोलि साँझ।',
    ask: 'डेलिभरी पक्का गरूँ?',
    done: 'डेलिभरी पक्का भयो',
    stopped: 'सन्देश बन्द गरिएको छ।',
    pending: 'जाँच हुँदैछ। फेरि अनुरोध नगर्नुहोस्।',
  },
} satisfies Record<string, Pack>;
export type Regional = keyof typeof packs;
export const regionalCodes = Object.keys(packs) as Regional[];
export function regional(code: string): code is Regional {
  return Object.hasOwn(packs, code);
}
export const names = regionalCodes.map((code) => ({ code, name: packs[code].name }));
const norm = (s: string) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .trim()
    .replace(/[,.!।۔]+$/u, '')
    .replace(/\s+/g, ' ');
const matches = (t: string, choices: string) => norm(choices).split('|').includes(t);
const shared = new Set(['kal', 'aaj', 'aj', 'shaam', 'sham', 'parson', 'subah', 'dopahar', 'आज']);
function tokens(input: string) {
  return norm(input).replace(/[,،]/g, ' ').split(/\s+/);
}
export function identify(input: string, current: string): Regional | undefined {
  const t = norm(input),
    words = tokens(t);
  const hits = regionalCodes
    .map((code) => {
      const p = packs[code];
      const count = words.filter(
        (w) => !shared.has(w) && [...p.days, ...p.slots].some((s) => matches(w, s)),
      ).length;
      return { code, count: matches(t, p.stop) || matches(t, p.yes) ? 10 : count };
    })
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
  if (!hits.length) return;
  const best = hits.filter((h) => h.count === hits[0].count);
  return best.length === 1 ? best[0].code : best.find((x) => x.code === current)?.code;
}
export function regionalStop(t: string) {
  return regionalCodes.some((code) => matches(norm(t), packs[code].stop));
}
export function regionalYes(t: string, code: string) {
  return regional(code) && matches(norm(t), packs[code].yes);
}
export function regionalText(code: Regional) {
  const p = packs[code];
  return {
    slot: p.prompt,
    ask: p.ask,
    scheduled: p.done,
    pending: p.pending,
    stopped: p.stopped,
    confirm: '“' + p.yes.split('|')[0] + '” / YES',
    invalid: p.slots.map((slot) => slot.split('|')[0]).join(' / ') + ' · IST',
  };
}
export function nativeSlot(code: Regional, choice: Choice) {
  return packs[code].slots[['morning', 'afternoon', 'evening'].indexOf(choice.slot)].split('|')[0];
}
const filler = new Set(
  'please delivery deliver at on for send karo kar do ji nu ਨੂੰ દો કરો કરજો મોકલો આપો দিন করুন দাও पाठवा द्या करा बजे పంపండి ఇవ్వండి చేయండి ಕೊಡಿ ಕಳುಹಿಸಿ തരൂ നൽകുക ਭੇਜੋ ਜੀ ଦିଅନ୍ତୁ କରନ୍ତୁ کو بھیج دیں দিন पठाउनुहोस्'.split(
    ' ',
  ),
);
export function localSlot(code: Regional, input: string, now: Date) {
  const p = packs[code];
  const mapped: string[] = [];
  for (const word of tokens(input)) {
    if (!word || filler.has(word)) continue;
    const i = [...p.days, ...p.slots].findIndex((s) => matches(word, s));
    if (i >= 0) mapped.push(['today', 'tomorrow', 'parso', 'morning', 'afternoon', 'evening'][i]);
    else if (
      /^(today|tomorrow|kal|aaj|parso|subah|dopahar|shaam|morning|afternoon|evening|\d{4}-\d{2}-\d{2})$/.test(
        word,
      )
    )
      mapped.push(word);
    else return { kind: 'ask' as const, reply: p.prompt };
  }
  return decide(mapped.join(' '), undefined, now);
}
export function uncertain(input: string) {
  return /\b(maybe|perhaps|unsure|not sure|shayad|pata nahi|not tomorrow)\b|शायद|पक्का नहीं|தெரியவில்லை|ஒருவேளை|[?؟]/iu.test(
    input,
  );
}
export function unknownScript(t: string) {
  return /[^\p{Script=Latin}\p{Script=Common}\p{Script=Devanagari}\p{Script=Tamil}\p{Script=Inherited}\s]/u.test(
    t,
  );
}
