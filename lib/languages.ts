import { regionalCodes } from './regional';
import type { Lang } from './dialogue';

export const primary = ['en', 'hi', 'hinglish', 'ta'] as const;
export const limited = ['brx', 'doi', 'ks', 'kok', 'mai', 'mni', 'sa', 'sat', 'sd'];
export const choices = [...primary, ...regionalCodes] as const;
export type Preference = Lang;
export const labels: Record<Preference, string> = {
  en: 'English',
  hi: 'हिन्दी · Hindi',
  hinglish: 'हिन्दी + English · Hinglish',
  ta: 'தமிழ் · Tamil',
  as: 'অসমীয়া · Assamese',
  bn: 'বাংলা · Bengali',
  brx: 'बड़ो · Bodo',
  doi: 'डोगरी · Dogri',
  gu: 'ગુજરાતી · Gujarati',
  kn: 'ಕನ್ನಡ · Kannada',
  ks: 'کٲشُر · Kashmiri',
  kok: 'कोंकणी · Konkani',
  mai: 'मैथिली · Maithili',
  ml: 'മലയാളം · Malayalam',
  mni: 'ꯃꯩꯇꯩꯂꯣꯟ · Manipuri',
  mr: 'मराठी · Marathi',
  ne: 'नेपाली · Nepali',
  or: 'ଓଡ଼ିଆ · Odia',
  pa: 'ਪੰਜਾਬੀ · Punjabi',
  sa: 'संस्कृतम् · Sanskrit',
  sat: 'ᱥᱟᱱᱛᱟᱲᱤ · Santali',
  sd: 'سنڌي · Sindhi',
  te: 'తెలుగు · Telugu',
  ur: 'اردو · Urdu',
};
