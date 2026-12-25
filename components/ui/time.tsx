'use client';
import { useEffect, useState } from 'react';
import { useContext } from 'react';
import { AppContext } from '../app/context';
import { formatDate } from '../../lib/dates';
import { formatInLang } from '../../lib/date-lang';
import { useUiLang } from '../app/use-ui-lang';
import { relativeLabel } from '../../lib/ui/helpers';
import { isEnglish, replaceTranslation } from '../../lib/i18n';
import { useAppWords } from '../app/app-words';
/** The words shown before the browser formats a time come from the server words, so they are never English first. */
function usePlaceholder() { const {language,words}=useAppWords(); return (text:string)=>language&&!isEnglish(language)&&words?replaceTranslation(text,words):text; }
function exact(value: string, timezone?:string, lang = 'en') { const date = new Date(value); return Number.isFinite(date.getTime()) ? formatInLang(date, { timeZone:timezone, dateStyle: 'medium', timeStyle: 'short' }, lang, undefined) : 'Unknown time'; }
export function LocalTime({ value, short = false, dateOnly = false }: { value: string | null; short?: boolean; dateOnly?: boolean }) {
 const context=useContext(AppContext),timezone=context?.workspace?.timezone??'Asia/Dubai';
 const [text,setText]=useState<string>(),[full,setFull]=useState<string>(),lang=useUiLang(),word=usePlaceholder();
 useEffect(()=>{if(value){const calendar=dateOnly||/^\d{4}-\d{2}-\d{2}$/.test(value);setFull(calendar?formatDate(value,timezone,false,lang):exact(value,timezone,lang));setText(short||calendar?formatDate(value,timezone,short,lang):exact(value,timezone,lang));}},[value,short,dateOnly,timezone,lang]);
 const shown=value?text??word('Not set'):word('Not yet');
 return <time suppressHydrationWarning dateTime={value??undefined} title={full} className="local-time" data-no-translate={text||!/[A-Za-z]/.test(shown)?true:undefined}>{shown}</time>;
}
export function RelativeTime({ value }: { value: string }) { const context=useContext(AppContext),timezone=context?.workspace?.timezone??'Asia/Dubai',lang=useUiLang(); const word=usePlaceholder(); const [label, setLabel] = useState<string>(), [full, setFull] = useState(''), [show, setShow] = useState(false); useEffect(() => { const tick = () => { setLabel(relativeLabel(value, Date.now(), lang)); setFull(exact(value,timezone,lang)); }; tick(); const timer = setInterval(tick, 60000); return () => clearInterval(timer); }, [value,timezone,lang]); return <button className="time-button" aria-label={show ? undefined : label ?? word('Not set')} aria-expanded={show} onClick={() => setShow(!show)}><time suppressHydrationWarning dateTime={value} data-no-translate={show || (!label && !/[A-Za-z]/.test(word('Not set'))) ? true : undefined}>{show ? full : label ?? word('Not set')}</time></button>; }
