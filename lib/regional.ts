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
  brx: {
    name: 'बड़ो',
    days: ['दिनै|dinai', 'गाबोन|gabon', 'parso'],
    slots: ['फुं|फुङाव|phung', 'सानजौ|sanjou', 'बेलासि|belasi'],
    yes: 'नंगौ|nongou',
    stop: 'मेसेज बन्द खालाम',
    prompt: 'डेलिभारिनि अक्ट आरो सम बुं। गाबोन बेलासि?',
    ask: 'डेलिभारि थि खालामगोन नामा?',
    done: 'डेलिभारि थि जाबाय',
    stopped: 'मेसेज बन्द जाबाय।',
    pending: 'आनजाद खालामगासिनो दं।',
  },
  doi: {
    name: 'डोगरी',
    days: ['अज्ज|ajj', 'कल्लै|कल्ल|kallai', 'parso'],
    slots: ['सवेरै|savere', 'दपैह्री|dapahri', 'संझा|सञ्झा|sanjha'],
    yes: 'हां जी|हांजी|haan ji',
    stop: 'सनेहे बंद करो',
    prompt: 'डिलीवरी दी तरीक ते समां दस्सो। जिʼयां कल्लै संझा।',
    ask: 'डिलीवरी पक्की करां?',
    done: 'डिलीवरी पक्की होई गेई',
    stopped: 'सनेहे बंद कीते गे।',
    pending: 'जांच चला करदी ऐ।',
  },
  ks: {
    name: 'کٲشُر',
    days: ['اَز|از|az', 'پَگاہ|پگاہ|pagah', 'parso'],
    slots: ['صُبحَس|صبحس|subhas', 'دۄہلۍ|dohli', 'شامس|شامَس|shaamas'],
    yes: 'آہنہٕ|aahn',
    stop: 'پیغام بند کٔرِو',
    prompt: 'ڈیلیوری ہُند دۄہ تہٕ وَقت وَنیو۔ پگاہ شامس؟',
    ask: 'ڈیلیوری پَکّہٕ کَرو؟',
    done: 'ڈیلیوری پَکّہٕ گٔیہ',
    stopped: 'پیغام بند گٔیہ۔',
    pending: 'جانچ چھِ جاری۔',
  },
  kok: {
    name: 'कोंकणी',
    days: ['आयज|aiz', 'फाल्यां|falyam|faleam', 'parso'],
    slots: ['सकाळीं|sokallim', 'दनपारां|donparam', 'सांजे|सांजेर|sanje'],
    yes: 'हय|हय जाय|hoi',
    stop: 'संदेश बंद करात',
    prompt: 'डिलिव्हरीची तारीख आनी वेळ सांगात. देखीक फाल्यां सांजे.',
    ask: 'डिलिव्हरी नक्की करूं?',
    done: 'डिलिव्हरी नक्की जाली',
    stopped: 'संदेश बंद केले.',
    pending: 'तपासणी चालू आसा.',
  },
  mai: {
    name: 'मैथिली',
    days: ['आइ|aai', 'काल्हि|kalhi', 'parso'],
    slots: ['भोर|bhor', 'दुपहर|dupahar', 'साँझ|सांझ|saanjh'],
    yes: 'हँ|हँ ठीक अछि|han thik achhi',
    stop: 'संदेश बन्द करू',
    prompt: 'डिलीवरीक तारीख आ समय बताउ। जेना काल्हि साँझ।',
    ask: 'डिलीवरी पक्का करी?',
    done: 'डिलीवरी पक्का भऽ गेल',
    stopped: 'संदेश बन्द भेल।',
    pending: 'जाँच भऽ रहल अछि।',
  },
  mni: {
    name: 'ꯃꯩꯇꯩꯂꯣꯟ',
    days: ['ꯅꯉꯁꯤ|ngasi', 'ꯍꯌꯦꯡ|hayeng', 'parso'],
    slots: ['ꯑꯌꯨꯛ|ayuk', 'ꯅꯨꯡꯊꯤꯜ|nungthil', 'ꯅꯨꯃꯤꯗꯥꯡ|numidang'],
    yes: 'ꯍꯣꯌ|ꯍꯣꯏ|hoi',
    stop: 'ꯃꯦꯁꯦꯖ ꯊꯥꯕ ꯂꯦꯞꯄꯤꯌꯨ',
    prompt: 'ꯗꯦꯂꯤꯚꯔꯤꯒꯤ ꯅꯨꯃꯤꯠ ꯑꯃꯁꯨꯡ ꯃꯇꯝ ꯍꯥꯏꯕꯤꯌꯨ꯫ ꯍꯌꯦꯡ ꯅꯨꯃꯤꯗꯥꯡ?',
    ask: 'ꯗꯦꯂꯤꯚꯔꯤ ꯀꯅꯐꯥꯔꯝ ꯇꯧꯔꯣꯏꯗ꯭ꯔꯥ?',
    done: 'ꯗꯦꯂꯤꯚꯔꯤ ꯀꯅꯐꯥꯔꯝ ꯇꯧꯔꯦ',
    stopped: 'ꯃꯦꯁꯦꯖ ꯂꯦꯞꯂꯦ꯫',
    pending: 'ꯌꯦꯡꯂꯤ꯫',
  },
  sa: {
    name: 'संस्कृतम्',
    days: ['अद्य|adya', 'श्वः|श्वस्|shvah|shva', 'parso'],
    slots: ['प्रातः|pratah', 'अपराह्णे|aparahne', 'सायम्|सायं|sayam'],
    yes: 'आम्|आम् अस्तु|aam astu',
    stop: 'सन्देशान् स्थगयतु',
    prompt: 'वितरणस्य दिनं समयं च वदतु। यथा श्वः सायम्।',
    ask: 'वितरणं निश्चितं करवाणि?',
    done: 'वितरणं निश्चितम्',
    stopped: 'सन्देशाः स्थगिताः।',
    pending: 'परीक्षणं प्रचलति।',
  },
  sat: {
    name: 'ᱥᱟᱱᱛᱟᱲᱤ',
    days: ['ᱛᱮᱦᱮᱧ|tehen', 'ᱜᱟᱯᱟ|gapa', 'parso'],
    slots: ['ᱥᱮᱛᱟᱜ|setag', 'ᱛᱤᱠᱤᱱ|tikin', 'ᱟᱹᱭᱩᱵ|ᱟᱭᱩᱵ|ayup|ayub'],
    yes: 'ᱦᱚᱭ',
    stop: 'ᱢᱮᱥᱮᱡᱽ ᱵᱚᱸᱫ ᱢᱮ',
    prompt: 'ᱰᱮᱞᱤᱵᱷᱚᱨᱤ ᱨᱮᱭᱟᱜ ᱢᱟᱹᱦᱤᱛ ᱟᱨ ᱚᱠᱛᱚ ᱞᱟᱹᱭ ᱢᱮ᱾ ᱜᱟᱯᱟ ᱟᱹᱭᱩᱵ?',
    ask: 'ᱰᱮᱞᱤᱵᱷᱚᱨᱤ ᱴᱷᱤᱠ ᱟ?',
    done: 'ᱰᱮᱞᱤᱵᱷᱚᱨᱤ ᱴᱷᱤᱠ ᱮᱱᱟ',
    stopped: 'ᱢᱮᱥᱮᱡᱽ ᱵᱚᱸᱫ ᱮᱱᱟ᱾',
    pending: 'ᱧᱮᱞ ᱦᱩᱭᱩᱜ ᱠᱟᱱᱟ᱾',
  },
  sd: {
    name: 'سنڌي',
    days: ['اڄ|aj', 'سڀاڻي|subhane|sabhane', 'parso'],
    slots: ['صبح|subah', 'منجهند|manjhand', 'شام|shaam'],
    yes: 'ها|ها بلڪل|haa bilkul',
    stop: 'پيغام بند ڪريو',
    prompt: 'ڊليوري جي تاريخ ۽ وقت ٻڌايو. مثال طور سڀاڻي شام.',
    ask: 'ڊليوري پڪي ڪريان؟',
    done: 'ڊليوري پڪي ٿي وئي',
    stopped: 'پيغام بند ڪيا ويا.',
    pending: 'جاچ جاري آهي.',
  },
} satisfies Record<string, Pack>;
export type Regional = keyof typeof packs;
// Task-specific vocabulary. A refusal or link request is a proposal, never a confirmation.
const topics = {
  gu: {
    hello: 'નમસ્તે',
    no: 'ના',
    back: 'પાછું મોકલો',
    address: 'ઘર અને રસ્તો, નજીકની નિશાની',
    link: 'ચુકવણીની લિંક',
    verified: 'ચકાસ્યું',
  },
  bn: {
    hello: 'নমস্কার',
    no: 'না',
    back: 'ফেরত পাঠান',
    address: 'বাড়ি ও রাস্তা, কাছের পরিচিত স্থান',
    link: 'পেমেন্ট লিংক',
    verified: 'যাচাই হয়েছে',
  },
  mr: {
    hello: 'नमस्कार',
    no: 'नाही',
    back: 'परत पाठवा',
    address: 'घर आणि रस्ता, जवळची खूण',
    link: 'पेमेंट लिंक',
    verified: 'पडताळणी झाली',
  },
  te: {
    hello: 'నమస్కారం',
    no: 'లేదు',
    back: 'వెనక్కి పంపండి',
    address: 'ఇల్లు మరియు వీధి, దగ్గరి గుర్తు',
    link: 'చెల్లింపు లింక్',
    verified: 'ధృవీకరించబడింది',
  },
  kn: {
    hello: 'ನಮಸ್ಕಾರ',
    no: 'ಇಲ್ಲ',
    back: 'ಹಿಂದಕ್ಕೆ ಕಳುಹಿಸಿ',
    address: 'ಮನೆ ಮತ್ತು ರಸ್ತೆ, ಹತ್ತಿರದ ಗುರುತು',
    link: 'ಪಾವತಿ ಲಿಂಕ್',
    verified: 'ಪರಿಶೀಲಿಸಲಾಗಿದೆ',
  },
  ml: {
    hello: 'നമസ്കാരം',
    no: 'ഇല്ല',
    back: 'തിരികെ അയക്കൂ',
    address: 'വീടും വഴിയും, അടുത്തുള്ള അടയാളം',
    link: 'പണമടയ്ക്കാനുള്ള ലിങ്ക്',
    verified: 'പരിശോധിച്ചു',
  },
  pa: {
    hello: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ',
    no: 'ਨਹੀਂ',
    back: 'ਵਾਪਸ ਭੇਜੋ',
    address: 'ਘਰ ਅਤੇ ਗਲੀ, ਨੇੜਲੀ ਨਿਸ਼ਾਨੀ',
    link: 'ਭੁਗਤਾਨ ਲਿੰਕ',
    verified: 'ਜਾਂਚ ਹੋ ਗਈ',
  },
  or: {
    hello: 'ନମସ୍କାର',
    no: 'ନା',
    back: 'ଫେରାଇ ଦିଅନ୍ତୁ',
    address: 'ଘର ଓ ରାସ୍ତା, ନିକଟସ୍ଥ ଚିହ୍ନ',
    link: 'ପେମେଣ୍ଟ ଲିଙ୍କ୍',
    verified: 'ଯାଞ୍ଚ ହୋଇଛି',
  },
  ur: {
    hello: 'السلام علیکم',
    no: 'نہیں',
    back: 'واپس بھیج دیں',
    address: 'گھر اور گلی، قریبی نشانی',
    link: 'ادائیگی کا لنک',
    verified: 'تصدیق ہوگئی',
  },
  as: {
    hello: 'নমস্কাৰ',
    no: 'নহয়',
    back: 'ঘূৰাই পঠিয়াওক',
    address: 'ঘৰ আৰু ৰাস্তা, ওচৰৰ চিন',
    link: 'পেমেণ্ট লিংক',
    verified: "পৰীক্ষা কৰা হ'ল",
  },
  ne: {
    hello: 'नमस्ते',
    no: 'होइन',
    back: 'फिर्ता पठाउनुहोस्',
    address: 'घर र सडक, नजिकको चिनारी',
    link: 'भुक्तानी लिङ्क',
    verified: 'जाँच भयो',
  },
  brx: {
    hello: 'खुलुमबाय',
    no: 'नङा',
    back: 'फिन हर',
    address: "न' आरो लामा, खाथिनि सिन",
    link: 'पेमेन्ट लिंक',
    verified: 'आनजाद जाबाय',
  },
  doi: {
    hello: 'नमस्कार',
    no: 'नेईं',
    back: 'वापस भेजो',
    address: 'घर ते गली, नेड़े दी निशानी',
    link: 'भुगतान दा लिंक',
    verified: 'जांच होई गेई',
  },
  ks: {
    hello: 'آداب',
    no: 'نہ',
    back: 'واپس سوزیو',
    address: 'گَرٕ تہٕ گَلۍ، نزدیکی نِشانی',
    link: 'ادائیگی ہُنٛد لِنک',
    verified: 'تصدیق گٔیہ',
  },
  kok: {
    hello: 'नमस्कार',
    no: 'ना',
    back: 'परत धाडात',
    address: 'घर आनी रस्तो, लागींची वळख',
    link: 'पेमेंट लिंक',
    verified: 'तपासणी जाली',
  },
  mai: {
    hello: 'प्रणाम',
    no: 'नहि',
    back: 'वापस पठाउ',
    address: 'घर आ सड़क, लगक चिन्ह',
    link: 'भुगतानक लिंक',
    verified: 'जाँच भेल',
  },
  mni: {
    hello: 'ꯈꯨꯔꯨꯝꯖꯔꯤ',
    no: 'ꯅꯠꯇꯦ',
    back: 'ꯍꯟꯅ ꯊꯥꯕꯤꯌꯨ',
    address: 'ꯌꯨꯝ ꯑꯃꯁꯨꯡ ꯂꯝꯕꯤ, ꯂꯦꯟꯗꯃꯥꯔꯛ',
    link: 'ꯄꯦꯃꯦꯟꯠ ꯂꯤꯉ꯭ꯛ',
    verified: 'ꯌꯦꯡꯂꯦ',
  },
  sa: {
    hello: 'नमस्ते',
    no: 'न',
    back: 'प्रतिप्रेषयतु',
    address: 'गृहं मार्गश्च, समीपस्थं चिह्नम्',
    link: 'भुगतानस्य लिङ्कः',
    verified: 'परीक्षितम्',
  },
  sat: {
    hello: 'ᱡᱚᱦᱟᱨ',
    no: 'ᱵᱟᱝ',
    back: 'ᱨᱩᱣᱟᱹᱲ ᱠᱟᱜ ᱢᱮ',
    address: 'ᱚᱲᱟᱜ ᱟᱨ ᱥᱟᱲᱚᱠ, ᱪᱤᱱᱦᱟᱹ',
    link: 'ᱯᱮᱢᱮᱱᱴ ᱞᱤᱝᱠ',
    verified: 'ᱧᱮᱞ ᱦᱩᱭᱮᱱᱟ',
  },
  sd: {
    hello: 'سلام',
    no: 'نه',
    back: 'واپس موڪليو',
    address: 'گهر ۽ گهٽي، ويجهي نشاني',
    link: 'ادائيگي جي لنڪ',
    verified: 'تصديق ٿي وئي',
  },
} satisfies Record<
  Regional,
  { hello: string; no: string; back: string; address: string; link: string; verified: string }
>;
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
    .replace(/[,.!।۔꯫᱾]+$/u, '')
    .replace(/\s+/g, ' ');
const matches = (t: string, choices: string) => norm(choices).split('|').includes(t);
const shared = new Set([
  'parso',
  'kal',
  'aaj',
  'aj',
  'shaam',
  'sham',
  'parson',
  'subah',
  'dopahar',
  'आज',
]);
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
      const info = topics[code];
      return {
        code,
        count:
          matches(t, p.stop) ||
          matches(t, p.yes) ||
          [info.back, info.link, info.hello].some((s) => matches(t, s))
            ? 10
            : count,
      };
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
export function regionalIntent(code: Regional, input: string) {
  const t = norm(input);
  const topic = topics[code];
  if (matches(t, topic.no) || /^(no|nope|nahi|nahin)$/.test(t)) return 'no';
  if (
    matches(t, topic.back) ||
    /^(return|return to sender|send it back|refuse|wapas bhejo)$/.test(t)
  )
    return 'return';
  if (matches(t, topic.link) || /^(payment link|upi|prepaid|pay online)$/.test(t)) return 'link';
}
export function regionalText(code: Regional) {
  const p = packs[code];
  const topic = topics[code];
  const address = topic.address + ', PIN (6)';
  return {
    hello: topic.hello,
    refused: '“' + topic.back + '” / ' + p.prompt,
    return: '↩ ' + topic.back + '? (Return to sender)',
    address,
    addressCheck: address + '?',
    badPin: 'PIN ✗ · ' + address,
    pay: 'COD → ' + topic.link + '? (Prepaid link only. No payment taken.)',
    cod: 'COD → “' + topic.link + '” / ' + p.prompt,
    updated: '✓ ' + topic.verified + ' · ' + topic.address,
    paidMode: '✓ ' + topic.verified + ' · ' + topic.link + ' · Payment pending',
    returned: '✓ ' + topic.verified + ' · ' + topic.back + ' (RTO)',
    remind: topic.hello + ' · 1/1',
    slot: p.prompt,
    ask: p.ask,
    scheduled: p.done,
    pending: p.pending,
    stopped: p.stopped,
    confirm: '✓ “' + p.yes.split('|')[0] + '” / YES · ✗ “' + topic.no + '” / NO',
    invalid:
      p.prompt.split(/[।.?؟꯫᱾]/)[0] +
      ' · ' +
      p.slots.map((slot) => slot.split('|')[0]).join(' / ') +
      ' · IST',
  };
}
export function nativeSlot(code: Regional, choice: Choice) {
  return packs[code].slots[['morning', 'afternoon', 'evening'].indexOf(choice.slot)].split('|')[0];
}
const filler = new Set(
  'please delivery deliver at on for send karo kar do ji nu કૃપા કરીને આવજો મોકલજો দয়া করে আসবেন পাঠান कृपया या आना पाठवा దయచేసి రండి పంపించండి ದಯವಿಟ್ಟು ಬನ್ನಿ ദയവായി വരൂ ਕਿਰਪਾ ਕਰਕੇ ਆਓ ଦୟାକରି ଆସନ୍ତୁ براہ کرم آئیں অনুগ্ৰহ কৰি পঠিয়াওক आउनुहोस् प्रेषयतु ਨੂੰ દો કરો કરજો મોકલો આપો দিন করুন দাও पाठवा द्या करा बजे పంపండి ఇవ్వండి చేయండి ಕೊಡಿ ಕಳುಹಿಸಿ തരൂ നൽകുക ਭੇਜੋ ਜੀ ଦିଅନ୍ତୁ କରନ୍ତୁ کو بھیج دیں দিন पठाउनुहोस्'.split(
    ' ',
  ),
);
// Normalize numbers only for dates and address parsing. Never relax the confirmation grammar.
const zeroes = Array.from('०০੦૦୦௦౦೦൦٠۰꯰᱐', (ch) => ch.codePointAt(0)!);
export function asciiDigits(input: string) {
  return input.replace(/\p{Nd}/gu, (ch) => {
    const n = ch.codePointAt(0)!;
    const start = zeroes.find((z) => n >= z && n < z + 10);
    return start === undefined ? ch : String(n - start);
  });
}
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
