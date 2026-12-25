'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { afterPhoneLayersClose } from '../../lib/ui/phone-back';
import { Check, CheckCheck, SendHorizontal } from 'lucide-react';
import { useApp } from './context';
import { DirectedLines } from '../ui/directed-lines';
import { Mark } from '../public/chrome';
import { post, RequestError } from '../../lib/ui/api';
import { chatText, chatTime, DEMO_CHAT_COPY as C, DEMO_CHAT_STARTERS } from '../../lib/ui/demo-chat';

type Line = { id: number; from: 'me' | 'agent'; text: string; at: Date };
type State = { step: 'site' | 'problem' | 'time' | 'confirm'; site_id?: string | null; site?: string | null; problem?: string | null; time?: string | null };
type Reply = { reply: string; state: State; sent?: { id: string | null } };
type Send = { text: string; answer?: 'yes' | 'no' };

/** A client writes on WhatsApp ("me" bubbles) and the Agent answers for the company. The owner watches.
 * The Agent asks for the place, the problem and the best time, then files a request in Jobs, To approve.
 * embedded: shown as the WhatsApp preview tab inside the Agent panel. */
export function DemoChat({ embedded = false, onLeave }: { embedded?: boolean; onLeave?: () => void } = {}) {
  const { member, workspace } = useApp();
  // On a phone the Agent sheet covers the page, so the link also closes it (laptop keeps its side panel open).
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<Send | null>(null);
  const [state, setState] = useState<State>({ step: 'site' });
  const [filed, setFiled] = useState(false);
  const counter = useRef(0), lock = useRef(false), end = useRef<HTMLDivElement>(null), abort = useRef<AbortController | null>(null), frame = useRef<HTMLElement>(null), scroller = useRef<HTMLDivElement>(null), shown = useRef(0);
  const language = typeof document === 'undefined' ? 'en' : document.documentElement.lang || 'en';
  useEffect(() => () => abort.current?.abort(), []);
  // On phones the fixed bottom tabs cover the page bottom, so size the frame to the space left between its top and the tabs.
  useLayoutEffect(() => {
    const el = frame.current; if (!el || typeof window.matchMedia !== 'function') return;
    const fit = () => {
      if (!window.matchMedia('(max-width: 640px)').matches) { el.style.removeProperty('--chat-fit'); return; }
      const tabs = document.querySelector<HTMLElement>('.bottom-tabs');
      const viewport = window.visualViewport?.height ?? window.innerHeight;
      const top = el.getBoundingClientRect().top;
      const room = viewport - top - (tabs?.offsetHeight ?? 0) - 40;
      el.style.setProperty('--chat-fit', `${Math.max(280, Math.floor(room))}px`);
    };
    fit();
    window.addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null; ro?.observe(document.body);
    return () => { window.removeEventListener('resize', fit); window.visualViewport?.removeEventListener('resize', fit); ro?.disconnect(); };
  }, [workspace?.is_demo, member]);
  useEffect(() => {
    const box = scroller.current; if (!box) return;
    const fresh = lines.find(l => l.id > shown.current && l.from === 'agent');
    shown.current = lines[lines.length - 1]?.id ?? 0;
    const first = fresh && box.querySelector<HTMLElement>(`[data-line="${fresh.id}"]`);
    // A reply arrived: put the start of it in view instead of its end.
    if (first) box.scrollTop += first.getBoundingClientRect().top - box.getBoundingClientRect().top - 8;
    else end.current?.scrollIntoView({ block: 'end' });
  }, [lines]);
  useEffect(() => { if (busy || failed) end.current?.scrollIntoView({ block: 'end' }); }, [busy, failed]);

  if (!workspace?.is_demo || !member) {
    return <div className="demo-chat-page"><p className="demo-chat-only">{C.demoOnly} <Link href="/demo">{C.demoOnlyLink}</Link></p></div>;
  }
  const add = (from: Line['from'], text: string) => ({ id: ++counter.current, from, text, at: new Date() });

  async function run(job: Send) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setFailed(null);
    const controller = new AbortController(); abort.current = controller;
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const result = await post<Reply>(`/api/workspaces/${member!.workspace_id}/whatsapp-preview`, { text: job.text, lang: language, state, ...(job.answer ? { answer: job.answer } : {}) }, { signal: controller.signal });
      setLines(current => [...current, add('agent', chatText(result.reply))]);
      setState(result.state ?? { step: 'site' });
      if (result.sent) setFiled(true);
    } catch (e) {
      if (e instanceof RequestError && e.status === 401) return;
      setFailed(job);
    } finally { clearTimeout(timer); abort.current = null; lock.current = false; setBusy(false); }
  }
  function submit(text: string, answer?: 'yes' | 'no') {
    const value = text.trim();
    if (!value || busy) return;
    setLines(current => [...current, add('me', chatText(value))]); setDraft('');
    void run({ text: value, answer });
  }

  return <div className={embedded ? 'demo-chat-page embedded' : 'demo-chat-page'}>
    <p className="demo-chat-label" role="note"><span>{C.who}</span> <span>{C.label}</span></p>
    <section ref={frame} className="phone-frame" aria-label={C.windowLabel}>
      <header className="chat-header">
        <span className="chat-avatar" aria-hidden="true"><Mark /></span>
        <span className="chat-who"><strong>{C.name}</strong><small>{busy ? C.typing : C.online}</small></span>
      </header>
      <div ref={scroller} className="chat-scroll" aria-live="polite">
        {!lines.length && <div className="chat-starters"><p>{C.starters}</p>{DEMO_CHAT_STARTERS.map(s => <button key={s} type="button" className="chat-chip" disabled={busy} onClick={e => submit(e.currentTarget.textContent ?? s)}>{s}</button>)}</div>}
        {lines.map((l, i) => <div key={l.id} data-line={l.id} className={`bubble ${l.from === 'me' ? 'out' : 'in'}`} data-no-translate>
          <div className="bubble-text"><DirectedLines text={l.text} /></div>
          <span className="bubble-meta"><time>{chatTime(l.at, language)}</time>{l.from === 'me' && (i < lines.length - 1 || !busy ? <CheckCheck size={14} className="tick read" aria-label={C.read} /> : <Check size={14} className="tick" aria-label={C.delivered} />)}</span>
        </div>)}
        {state.step === 'confirm' && !busy && !failed && <div className="chat-chips"><button type="button" className="chat-chip" onClick={e => submit(e.currentTarget.textContent ?? C.yes, 'yes')}>{C.yes}</button><button type="button" className="chat-chip" onClick={e => submit(e.currentTarget.textContent ?? C.no, 'no')}>{C.no}</button></div>}
        {filed && !busy && <p className="chat-filed"><Link href="/work-orders?tab=approve" onClick={e => { if (!onLeave) return; e.preventDefault(); onLeave(); afterPhoneLayersClose(() => router.push('/work-orders?tab=approve')); }}>{C.seeRequest}</Link></p>}
        {busy && <div className="bubble in typing" role="status" aria-label={C.typing}><span /><span /><span /></div>}
        {failed && <div className="chat-error" role="alert"><p>{C.errorTitle}</p><button type="button" className="chat-chip" onClick={() => void run(failed)}>{C.retry}</button></div>}
        <div ref={end} />
      </div>
      <form className="chat-input" onSubmit={e => { e.preventDefault(); submit(draft); }}>
        <input value={draft} onChange={e => setDraft(e.target.value)} placeholder={C.placeholder} aria-label={C.placeholder} autoComplete="off" enterKeyHint="send" />
        <button type="submit" className="chat-send" aria-label={C.send} disabled={busy || !draft.trim()}><SendHorizontal size={20} aria-hidden="true" /></button>
      </form>
    </section>
  </div>;
}
