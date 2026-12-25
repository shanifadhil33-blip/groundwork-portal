import { SAFETY } from '../../lib/emergency';
import { DEFAULT_LANGUAGE, languageQuality } from '../../lib/languages';
/** Languages whose language file ships every safety line, reviewed: readers see their own line only. */
const SAFETY_SHIPPED = new Set(['ar-AE']);
/** The page translator handles the first line. Keep the English copy visible for other Early languages. */
export function EmergencySafety({line,language}:{line:string;language?:string|null}) {
 const lang=language??DEFAULT_LANGUAGE;
 return <><p role="alert">{line}</p>{languageQuality(lang)==='Early'&&!SAFETY_SHIPPED.has(lang)&&<p data-no-translate lang="en">{line}</p>}</>;
}
export function emergencyPrefix(text:string) { return Object.values(SAFETY).find(line=>text.startsWith(line)); }
