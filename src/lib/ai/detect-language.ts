import { LanguageDetectionResult } from "./types";

// Common transliterated Amharic phonetic stems and words
const AMHARIC_LATIN_KEYWORDS = new Set([
  "endet", "dehina", "dehna", "selam", "tiru", "eshi", "ishi", "min", "men",
  "new", "naw", "negn", "nagn", "neh", "nesh", "nachu", "alchilm", "tchlaleh",
  "tchiyalesh", "tichilaleh", "yene", "fikir", "betam", "gobez", "ayzoh", "ayzohe",
  "ayzosh", "tinish", "ahun", "man", "lela", "sew", "zare", "nege", "gn", "gin",
  "ante", "anchi", "inante", "alew", "yellem", "yelem", "wuste", "lib", "mar",
  "chigr", "chigir", "tadiya", "tadiyas", "kefil", "bemen", "beka", "bota",
  "amargna", "amarigna", "habesha", "abesha", "konjo", "arife", "arif", "mastawesha",
  "endemin", "adere", "aderk", "adersh", "walek", "walesh", "masia"
]);

const ETHIOPIC_REGEX = /[\u1200-\u137F\u1380-\u139F\u2D80-\u2DDF]/;

export function detectLanguage(text: string): LanguageDetectionResult {
  if (!text || text.trim().length === 0) {
    return {
      detectedLanguage: "english",
      confidence: 0.5,
      hasEthiopicScript: false,
      hasAmharicTransliteration: false,
      hasEnglish: true,
    };
  }

  const hasEthiopicScript = ETHIOPIC_REGEX.test(text);

  // Normalize words for Latin check
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 0);

  let amharicLatinCount = 0;
  let englishCount = 0;

  for (const word of words) {
    if (AMHARIC_LATIN_KEYWORDS.has(word)) {
      amharicLatinCount++;
    } else if (word.length > 1) {
      englishCount++;
    }
  }

  const hasAmharicTransliteration = amharicLatinCount > 0;
  const hasEnglish = englishCount > 0 && !hasEthiopicScript;

  // Decision logic
  if (hasEthiopicScript && hasEnglish) {
    return {
      detectedLanguage: "mixed",
      confidence: 0.9,
      hasEthiopicScript: true,
      hasAmharicTransliteration,
      hasEnglish: true,
    };
  }

  if (hasEthiopicScript) {
    return {
      detectedLanguage: "amharic_ethiopic",
      confidence: 0.98,
      hasEthiopicScript: true,
      hasAmharicTransliteration: false,
      hasEnglish: false,
    };
  }

  if (hasAmharicTransliteration && englishCount > amharicLatinCount) {
    return {
      detectedLanguage: "mixed",
      confidence: 0.85,
      hasEthiopicScript: false,
      hasAmharicTransliteration: true,
      hasEnglish: true,
    };
  }

  if (hasAmharicTransliteration) {
    return {
      detectedLanguage: "amharic_latin",
      confidence: 0.92,
      hasEthiopicScript: false,
      hasAmharicTransliteration: true,
      hasEnglish: false,
    };
  }

  return {
    detectedLanguage: "english",
    confidence: 0.88,
    hasEthiopicScript: false,
    hasAmharicTransliteration: false,
    hasEnglish: true,
  };
}
