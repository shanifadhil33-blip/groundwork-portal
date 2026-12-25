'use client';
import { useContext, useMemo } from 'react';
import { isEnglish, replaceTranslation } from '../../lib/i18n';
import { demoJobTranslations } from '../../lib/demo-job-copy';
import { duneHarbourTranslations } from '../../lib/demo-dune-harbour-copy';
import { isDemoFixtureCopy } from '../../lib/demo-proof-copy';
import { useAppWords } from './app-words';
import { AppContext } from './context';

/** Sample job and request titles get their fixed translation in the first paint, not later from the page scan,
 * so a row never shows English first or changes height after it shows (Arabic Requests page). */
export function useDemoCopy() {
  const {language,words}=useAppWords(),demo=!!useContext(AppContext)?.workspace?.is_demo;
  const sample=useMemo(()=>demo&&words&&language&&!isEnglish(language)?{...words,...demoJobTranslations(words),...duneHarbourTranslations(language)}:null,[demo,words,language]);
  return (text:string)=>sample&&isDemoFixtureCopy(text)?replaceTranslation(text,sample,true):text;
}
