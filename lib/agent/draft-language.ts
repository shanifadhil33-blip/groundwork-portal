import { isEnglish } from '../i18n';
import { DEFAULT_LANGUAGE, LANGUAGES } from '../languages';

const ARABIC = 'ar-AE';
/** Letters that Urdu, Pashto, Dari and Farsi use and Arabic does not. */
const NOT_ARABIC = /[ٹپځڅچڈډڑړږژښکګگںڼھہیۍېے]/u;

/** A language the person names for the draft, such as "in Arabic" or "بالإنجليزية". */
function namedLanguage(request: string) {
  if (/بال(?:لغة ال)?عربي/u.test(request)) return ARABIC;
  if (/بال(?:لغة ال)?[إا]نجليزي|بال(?:لغة ال)?[إا]نكليزي/u.test(request)) return DEFAULT_LANGUAGE;
  const asked = request.replace(/\bnot\s+(?:in\s+)?\p{L}+/giu, ' ');
  return LANGUAGES.find(l => new RegExp(`\\b(?:in|into)\\s+(?:\\p{L}+\\s+)?${l.name.split(' ')[0]}\\b`, 'iu').test(asked))?.code;
}

/**
 * The language a drafted message is written in: the language of the request itself, not of the app. A name or a job title in
 * the other script does not change it. Requests in any other language keep the person's app language.
 */
export function draftLanguage(request: string, appLanguage?: string | null): string | null | undefined {
  const named = namedLanguage(request);
  if (named) return isEnglish(named) && isEnglish(appLanguage ?? '') ? appLanguage : named;
  const arabicWords = request.match(/[؀-ۿ]*[ء-ي][؀-ۿ]*/gu)?.length ?? 0;
  const latinWords = request.match(/\p{Script=Latin}+/gu)?.length ?? 0;
  const startsArabic = /^[^\p{L}]*\p{Script=Arabic}/u.test(request);
  if (arabicWords && (startsArabic || arabicWords >= latinWords)) return /^(?:ur|ps|fa)\b/.test(appLanguage ?? '') && NOT_ARABIC.test(request) ? appLanguage : ARABIC;
  return appLanguage?.startsWith('ar') && latinWords ? DEFAULT_LANGUAGE : appLanguage;
}

/** Extra instruction for the model on a draft turn. Records, titles and the app itself are often in the other language. */
export function draftPrompt(language?: string | null) {
  const name = LANGUAGES.find(l => l.code === language)?.name.replace(/\s*\(.*\)$/, '');
  if (!name) return '';
  return `The person wants this draft in ${name}. Write the drafted message itself in clean, natural ${name}, from greeting to closing, even when the job record, earlier replies or the picked job are in another language. Say what the job is in ${name} words. Keep people, company and site names and job numbers as they are.`;
}
