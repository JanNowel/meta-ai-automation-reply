import type { SupportedLanguage } from '../models/types.js';

export interface LanguageDetectionResult {
  language: SupportedLanguage;
  confidence: number;
  label: string;
  scores: {
    en: number;
    tl: number;
    ceb: number;
  };
}

const CEBUANO_STRONG = [
  'unsa',
  'ngano',
  'kanus-a',
  'kanusa',
  'diin',
  'asa',
  'dili',
  'wala',
  'kaayo',
  'gyud',
  'jud',
  'lagi',
  'bitaw',
  'maayong',
  'maayo',
  'palihug',
  'palihog',
  'bai',
  'dong',
  'day',
  'nimo',
  'nako',
  'niya',
  'nato',
  'kamo',
  'ganahan',
  'unya',
  'karon',
  'ugma',
  'gahapon',
  'diri',
  'didto',
  'ambot',
  'lami',
  'gwapo',
  'gwapa',
  'puhon',
  'sige',
  'adto',
  'abot',
  'naa',
  'wala pa',
  'unsaon',
  'kinsa',
  'pila',
  'magkita',
  'buntag',
  'hapon',
  'gabii',
  'udto'
];

const TAGALOG_STRONG = [
  'kumusta',
  'kamusta',
  'paano',
  'bakit',
  'kailan',
  'saan',
  'hindi',
  'oo',
  'opo',
  'po',
  'talaga',
  'sobra',
  'paki',
  'pakiusap',
  'maraming',
  'magandang',
  'maganda',
  'ako',
  'ikaw',
  'siya',
  'tayo',
  'kayo',
  'namin',
  'nila',
  'natin',
  'gusto',
  'pwede',
  'puwede',
  'bukas',
  'ngayon',
  'kahapon',
  'dito',
  'doon',
  'salamat',
  'pasensya',
  'paumanhin',
  'ingat',
  'umaga',
  'gabi',
  'tanghali',
  'ano',
  'sino',
  'magkano',
  'meron',
  'mayroon',
  'naman',
  'lang',
  'din',
  'rin',
  'ba'
];

const ENGLISH_STRONG = [
  'the',
  'is',
  'are',
  'was',
  'were',
  'have',
  'has',
  'had',
  'will',
  'would',
  'could',
  'should',
  'please',
  'thank',
  'thanks',
  'hello',
  'hey',
  'good',
  'morning',
  'afternoon',
  'evening',
  'meeting',
  'tomorrow',
  'today',
  'schedule',
  'available',
  'message',
  'reply',
  'what',
  'when',
  'where',
  'why',
  'how',
  'can',
  'you',
  'your',
  'about',
  'confirm',
  'update',
  'help'
];

const CEBUANO_PHRASES = [
  'maayong buntag',
  'maayong hapon',
  'maayong gabii',
  'maayong udto',
  'salamat kaayo',
  'kumusta ka na bai',
  'unsa oras',
  'unsa imong',
  'gusto nako',
  'dili ko',
  'wala ko',
  'naa ka',
  'asa ka'
];

const TAGALOG_PHRASES = [
  'magandang umaga',
  'magandang hapon',
  'magandang gabi',
  'maraming salamat',
  'walang anuman',
  'gusto ko',
  'hindi ko',
  'pwede ba',
  'kumusta ka',
  'anong oras',
  'saan ka',
  'ingat ka'
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\-\s']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export function detectLanguage(text: string): LanguageDetectionResult {
  const normalized = text.toLowerCase().trim();
  const tokens = tokenize(normalized);

  let en = 0;
  let tl = 0;
  let ceb = 0;

  for (const phrase of CEBUANO_PHRASES) {
    if (normalized.includes(phrase)) ceb += 3.5;
  }
  for (const phrase of TAGALOG_PHRASES) {
    if (normalized.includes(phrase)) tl += 3.5;
  }

  for (const token of tokens) {
    if (CEBUANO_STRONG.includes(token)) ceb += 2;
    if (TAGALOG_STRONG.includes(token)) tl += 2;
    if (ENGLISH_STRONG.includes(token)) en += 1.5;
  }

  const total = en + tl + ceb;
  if (total === 0) {
    return {
      language: 'en',
      confidence: 0.5,
      label: 'English',
      scores: { en: 1, tl: 0, ceb: 0 }
    };
  }

  if (ceb >= tl && ceb >= en) {
    const isMixed = en >= 3 && ceb >= 2 && Math.abs(ceb - en) <= 1.5;
    if (isMixed) {
      return {
        language: 'mixed',
        confidence: Number(((ceb + en) / total).toFixed(2)),
        label: 'Bislish / Mixed (Cebuano-English)',
        scores: { en, tl, ceb }
      };
    }
    return {
      language: 'ceb',
      confidence: Number((ceb / total).toFixed(2)),
      label: 'Bisaya / Cebuano',
      scores: { en, tl, ceb }
    };
  }

  if (tl >= ceb && tl >= en) {
    const isMixed = en >= 3 && tl >= 2 && Math.abs(tl - en) <= 1.5;
    if (isMixed) {
      return {
        language: 'mixed',
        confidence: Number(((tl + en) / total).toFixed(2)),
        label: 'Taglish / Mixed (Tagalog-English)',
        scores: { en, tl, ceb }
      };
    }
    return {
      language: 'tl',
      confidence: Number((tl / total).toFixed(2)),
      label: 'Filipino / Tagalog',
      scores: { en, tl, ceb }
    };
  }

  return {
    language: 'en',
    confidence: Number((en / total).toFixed(2)),
    label: 'English',
    scores: { en, tl, ceb }
  };
}

export function getLanguageDirective(language: SupportedLanguage): string {
  switch (language) {
    case 'ceb':
      return 'The user is writing in Bisaya / Cebuano. Respond naturally and warmly in Bisaya / Cebuano.';
    case 'tl':
      return 'The user is writing in Filipino / Tagalog. Respond naturally and politely in Filipino / Tagalog.';
    case 'mixed':
      return 'The user is writing in mixed Filipino/Bisaya and English. Mirror their natural conversational mix clearly.';
    case 'en':
    default:
      return 'The user is writing in English. Respond naturally and clearly in English.';
  }
}
