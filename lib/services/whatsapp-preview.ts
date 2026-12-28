import { z } from 'zod';
import { ApiError } from '../http';
import { choiceWords } from '../agent/choices';
import { allowTeam, inWorkspace, uuid } from './shared';
import { createSuggestion } from './suggestions';
import { PREVIEW_WORDS } from '../ui/demo-chat';
import { reportEmergency } from './emergencies';
import { detectEmergency, emergencyLanguage, isFalseAlarm, safetyLine } from '../emergency';

/**
 * The WhatsApp preview in the demo: a client writes to the company and the Agent answers for the owner.
 * No AI is involved, so it works the same in every language and never stalls. The Agent asks only for
 * what is missing (the place, the problem, the best time), one question at a time, then files a request
 * that waits in Jobs, To approve, with the source WhatsApp. An emergency (lib/emergency.ts) skips the visit questions:
 * the client gets the safety line, the supervisors get the same alert as in the Agent tab, and the request is filed as
 * urgent as soon as the place is known.
 */

const step = z.enum(['site', 'problem', 'time', 'confirm']);
export const previewInput = z.object({
  text: z.string().trim().min(1).max(2000),
  lang: z.string().max(20).optional(),
  // A tapped Yes or Not now chip, so the answer counts in every language.
  answer: z.enum(['yes', 'no']).optional(),
  state: z.object({
    step: step.default('site'),
    site_id: uuid.nullable().optional(),
    site: z.string().max(300).nullable().optional(),
    problem: z.string().max(2000).nullable().optional(),
    time: z.string().max(200).nullable().optional(),
  }).strict().default({ step: 'site' }),
}).strict();
export type PreviewState = z.infer<typeof previewInput>['state'];
type Site = { id: string; name: string; building: string | null; area: string | null; client_id: string; contact_name: string | null; contact_phone: string | null };

// Place names a client may write in Arabic, read as the English names the sites are saved with.
const ARABIC_PLACES: [RegExp, string][] = [
  [/البرشاء|البرشا/g, ' al barsha '], [/مرسى دبي|دبي مارينا/g, ' dubai marina '], [/أبراج بحيرات جميرا|ابراج بحيرات جميرا/g, ' jumeirah lake towers '],
  [/مدينة دبي للإعلام|مدينة دبي للاعلام/g, ' dubai media city '], [/القوز/g, ' al quoz '], [/مجمع دبي للاستثمار/g, ' dubai investments park '],
  [/المجاز/g, ' al majaz '], [/مارينا [إا]كس?ت?شي?نج/g, ' marina exchange '], [/فيلا|الفيلا/g, ' villa '], [/مستودع|المستودع/g, ' warehouse '], [/برج/g, ' tower '],
];
const ARABIC_DIGITS = /[٠-٩]/g;
const plain = (s: string) => s.toLowerCase().replace(ARABIC_DIGITS, d => String(d.charCodeAt(0) - 0x0660)).replace(/[’']/g, '').replace(/\s+/g, ' ').trim();
function readable(text: string) {
  let s = ` ${plain(text)} `;
  for (const [from, to] of ARABIC_PLACES) s = s.replace(from, to);
  return ` ${s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
}
/** Short names that point at one site: its name, building and area, also without "South" or a block number. */
function siteKeys(s: Site) {
  const keys = new Set<string>();
  for (const value of [s.name, s.building, s.area]) {
    if (!value) continue;
    const words = (x: string) => x.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const v = plain(value);
    keys.add(words(v)); keys.add(words(v.split(',')[0]));
    keys.add(words(v.replace(/\b(?:south|north|east|west|industrial area|\d+)\b/g, '')));
  }
  return [...keys].filter(k => k.length >= 5);
}
const mentions = (text: string, s: Site) => { const r = readable(text); return siteKeys(s).some(k => r.includes(` ${k} `)); };
export function findSites(text: string, sites: Site[]) {
  const found = sites.filter(s => mentions(text, s));
  // "Villa 12 in Al Barsha" names the site and its area: the site that matches more names wins.
  if (found.length > 1) {
    const score = (s: Site) => siteKeys(s).filter(k => readable(text).includes(` ${k} `)).length;
    const best = Math.max(...found.map(score));
    return found.filter(s => score(s) === best);
  }
  return found;
}

const PROBLEM = /\b(?:leak\w*|drip\w*|broke\w*|burst|block\w*|clog\w*|not (?:working|cooling|heating|draining|turning|starting|closing|opening)|stopped|noise|noisy|smell\w*|no (?:water|power|light|cooling|hot water)|damage\w*|crack\w*|fault\w*|repair|fix|tap|toilet|sink|pipe|drain|ac|aircon|air conditioner|heater|light|socket|switch|door|lock|pump|fan|lift)\b|تسرب|يسرب|يسرّب|يتسرب|يتسرّب|تنقيط|معطل|معطّل|لا يعمل|لا يبرد|توقف|مكسور|انكسر|انسداد|مسدود|صوت|رائحة|صنبور|حنفية|مكيف|مكيّف|سخان|إضاءة|ضوء|مضخة|باب|قفل|مرحاض|مغسلة|أنبوب|تصليح|إصلاح/i;
const TIME = /\b(?:today|tonight|tomorrow|morning|afternoon|evening|noon|asap|now|soon|any ?time|weekend|(?:mon|tue|wednes|thurs|fri|satur|sun)day|next week|am|pm|\d{1,2}(?::\d{2})? ?(?:am|pm)|after \d|before \d)\b|اليوم|غد|غدا|غدًا|صباح|مساء|ظهر|الآن|بأسرع|أي وقت|الأسبوع|السبت|الأحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|بعد الساعة|قبل الساعة/i;
const YES = /^(?:yes|yeah|yep|yup|ok|okay|sure|send|send it|please send|confirm|correct|go ahead|نعم|أجل|اجل|موافق|حسنا|حسنًا|أرسل|ارسل|أرسله|ارسله|تمام|أكيد)(?:\s|[.!،,؟?]|$)/i;
const NO = /^(?:no|nope|not now|cancel|stop|ليس الآن|لا|كلا|ألغ|الغ|إلغاء|الغاء)(?:\s|[.!،,؟?]|$)/i;
const FILLER = /^(?:please|pls|thanks|thank you|hi|hello|salam|السلام عليكم|مرحبا|شكرا|شكرًا|من فضلك|لو سمحت)$/i;

const pieces = (text: string) => text.split(/[,،.;؛!?؟\n]+/u).map(p => p.trim()).filter(Boolean);
/** The words left once the place and any greeting are taken out, for the problem. */
function problemWords(text: string, sites: Site[], strict: boolean) {
  const emergency = detectEmergency(text);
  // A piece that names the place counts only when it also says what is wrong ("The AC is not cooling at Warehouse 9").
  const kept = pieces(text).filter(p => !FILLER.test(plain(p)) && (PROBLEM.test(p) || emergency && detectEmergency(p) || !strict && !findSites(p, sites).length && !TIME.test(p)));
  return kept.join(', ').replace(/^(?:the|my|our)\s+/i, '').replace(/^\p{Ll}/u, c => c.toUpperCase()).slice(0, 2000);
}
function timeWords(text: string, strict: boolean) {
  const kept = pieces(text).filter(p => !FILLER.test(plain(p)) && (!strict || TIME.test(p) && !PROBLEM.test(p)));
  return kept.join(', ').replace(/\s*\b(?:please|pls)\b\s*/gi, ' ').replace(/\s*(?:من فضلك|لو سمحت)\s*/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\p{Ll}/u, c => c.toUpperCase()).slice(0, 200);
}
const siteLabel = (s: Site) => [s.name, s.area].filter((v, i, a) => v && a.indexOf(v) === i).join(', ');

type Say = 'askSite' | 'askProblem' | 'askTime' | 'askSend' | 'notSent' | 'summary';
/** One client message in, one Agent answer out. The state travels with the chat, so the server keeps nothing.
 *  send with urgent: an emergency with a known place, filed without asking for a time or a yes. */
export function nextPreviewStep(text: string, state: PreviewState, sites: Site[]): { state: PreviewState; send: true; urgent: boolean } | { state: PreviewState; say: Say[] } {
  const s: PreviewState = { ...state };
  // "No, there is smoke now" is news about the problem, not an answer to the question.
  const emergency = !!detectEmergency(text);
  if (s.step === 'confirm' && !emergency) {
    if (YES.test(plain(text))) return { state: s, send: true, urgent: false };
    if (NO.test(plain(text))) return { state: { step: 'site' }, say: ['notSent'] };
  }
  if (!s.site_id) {
    const found = findSites(text, sites);
    if (found.length === 1) { s.site_id = found[0].id; s.site = siteLabel(found[0]); }
  }
  if (emergency) {
    // An emergency that comes up later in the chat goes first in the request.
    const words = problemWords(text, sites, true) || text;
    if (!s.problem?.includes(words)) s.problem = [words, s.problem].filter(Boolean).join(', ').slice(0, 2000);
  } else if (!s.problem) s.problem = problemWords(text, sites, s.step !== 'problem') || null;
  if (detectEmergency(s.problem)) return s.site_id ? { state: s, send: true, urgent: true } : { state: { ...s, step: 'site' }, say: ['askSite'] };
  if (!s.time) s.time = timeWords(text, s.step !== 'time') || null;
  if (!s.site_id) return { state: { ...s, step: 'site' }, say: ['askSite'] };
  if (!s.problem) return { state: { ...s, step: 'problem' }, say: ['askProblem'] };
  if (!s.time) return { state: { ...s, step: 'time' }, say: ['askTime'] };
  return { state: { ...s, step: 'confirm' }, say: ['summary', 'askSend'] };
}

export async function whatsappPreview(user: string, ws: string, body: unknown) {
  const input = previewInput.parse(body);
  const lang = input.lang?.startsWith('ar') ? 'ar-AE' : input.lang ?? 'en', t = choiceWords(lang);
  const sites = await inWorkspace(user, ws, async c => {
    allowTeam(c);
    if (!(await c.db.query('SELECT is_demo FROM workspaces WHERE id=$1', [ws])).rows[0]?.is_demo) throw new ApiError(403, 'forbidden', 'This preview is for demo companies only.');
    return (await c.db.query(`SELECT s.id,s.name,s.building,s.area,s.client_id,s.contact_name,s.contact_phone FROM sites s JOIN clients c ON c.id=s.client_id AND c.workspace_id=s.workspace_id
      WHERE s.workspace_id=$1 AND s.archived_at IS NULL AND c.archived_at IS NULL ORDER BY s.name`, [ws])).rows as Site[];
  });
  const words = input.answer ?? input.text, next = nextPreviewStep(words, input.state, sites);
  const s: PreviewState = next.state, safety = safetyLine(words);
  // The alert goes out first and does not wait for the place, exactly as in the Agent tab.
  if (safety || isFalseAlarm(words)) {
    const alert = await reportEmergency(user, ws, words, { site_id: s.site_id, prepareCard: false });
    if (!safety) return { reply: t(alert?.reply ?? ''), state: { step: 'site' } };
  }
  // An emergency is answered in the language the client wrote it in.
  const e = choiceWords(emergencyLanguage(safety ? words : s.problem ?? '', lang));
  if ('send' in next) {
    const site = sites.find(x => x.id === s.site_id);
    if (!site || !s.problem) return { reply: t(PREVIEW_WORDS.askSite), state: { step: 'site' } };
    // The client who wrote is the person on the site's contact line, when that person has a client login.
    const sender = await inWorkspace(user, ws, async c => (await c.db.query(
      `SELECT m.user_id FROM members m LEFT JOIN LATERAL visible_user(m.user_id) u ON true WHERE m.workspace_id=$1 AND m.client_id=$2 AND m.role='client' AND m.archived_at IS NULL
        ORDER BY (u.name IS NOT DISTINCT FROM $3) DESC, m.created_at LIMIT 1`, [ws, site.client_id, site.contact_name ?? ''])).rows[0]?.user_id ?? null);
    const title = s.problem.split(/[,،.]/u)[0].trim().slice(0, 200) || s.problem.slice(0, 200);
    const made = await createSuggestion(user, ws, { title, problem: s.problem, site_id: site.id, client_id: site.client_id, preferred_window: s.time ?? null }, 'whatsapp', undefined,
      { name: site.contact_name || 'WhatsApp client', phone: site.contact_phone || 'demo', sender_user_id: sender }, next.urgent);
    const reply = next.urgent ? [safety && e(safety), e('Your urgent request was sent to the supervisor.')].filter(Boolean).join('\n\n') : t(PREVIEW_WORDS.sent);
    return { reply, state: { step: 'site' }, sent: { id: (made as { id?: string }).id ?? null } };
  }
  if (safety) return { reply: [safety, 'The emergency alert was sent to the supervisors and admins.', PREVIEW_WORDS.askSite].map(e).join('\n\n'), state: s };
  const lines = next.say.map(key => key === 'summary'
    ? [`${t(PREVIEW_WORDS.site)}: ${lang === 'ar-AE' ? s.site?.replace(/, /g, '، ') : s.site}`, `${t(PREVIEW_WORDS.problem)}: ${s.problem}`, `${t(PREVIEW_WORDS.time)}: ${s.time}`].join('\n')
    : t(PREVIEW_WORDS[key]));
  return { reply: lines.join('\n'), state: s };
}
