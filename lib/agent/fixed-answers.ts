import { callTool, type AgentContext } from './tools';
import { choiceWords } from './choices';
import { formatInLang } from '../date-lang';
import { isDemoWorkspace, localizedJobTitle } from './demo-titles';
import { inWorkspace } from '../services/shared';

/**
 * Fixed answers, no AI, for questions where a guess would contradict the app (Dec 7 live check):
 * who is free tomorrow (names and free times), moving a job named in words (matching jobs as choices),
 * and when the technician comes for a named job (visit date and technician, or no visit yet).
 * Every read goes through the same role checked tools as the Agent.
 */
type Reply = { reply: string; choices?: string[]; localized: true };
type Job = { id: string; order_number: number; title: string; site_name?: string | null; status: string; scheduled_for?: string | null; assignee_name?: string | null; assignee_id?: string | null };

const clean = (q: string) => q.toLowerCase().replace(/[’‘]/g, "'").replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/\s+/g, ' ').trim().replace(/[?.!؟]+$/u, '').trim();

// Words a person may type in Arabic for the sample job titles and trades, read as the English words they are saved with.
const ARABIC_WORDS: Record<string, string> = {
  'إضاءة': 'light', 'اضاءة': 'light', 'الإضاءة': 'light', 'ضوء': 'light', 'إنارة': 'light', 'الإنارة': 'light', 'انارة': 'light', 'الانارة': 'light', 'أضواء': 'light', 'الأضواء': 'light', 'اضواء': 'light', 'مصباح': 'light', 'المصباح': 'light', 'لمبة': 'light', 'اللمبة': 'light', 'لوبي': 'lobby', 'اللوبي': 'lobby', 'ردهة': 'lobby', 'الردهة': 'lobby', 'المدخل': 'lobby',
  'تبريد': 'cooling', 'التبريد': 'cooling', 'تكييف': 'cooling', 'التكييف': 'cooling', 'مكيف': 'cooling', 'المكيف': 'cooling', 'تهوية': 'ventilation', 'التهوية': 'ventilation',
  'سطح': 'rooftop', 'السطح': 'rooftop', 'صنبور': 'tap', 'الصنبور': 'tap', 'حنفية': 'tap', 'باب': 'door', 'الباب': 'door', 'مضخة': 'pump', 'المضخة': 'pump', 'ماطور': 'pump', 'الماطور': 'pump', 'مياه': 'water', 'المياه': 'water', 'ماء': 'water', 'الماء': 'water',
  'شتر': 'shutter', 'الشتر': 'shutter', 'رول': 'shutter', 'الرول': 'shutter',
  'تصريف': 'drainage', 'الصرف': 'drainage', 'درابزين': 'handrail', 'سقف': 'ceiling', 'بلاطة': 'tile', 'قارئ': 'reader', 'طوارئ': 'emergency', 'الطوارئ': 'emergency', 'عتبة': 'threshold',
};
const STOP = new Set(['the', 'a', 'an', 'job', 'jobs', 'work', 'order', 'request', 'task', 'for', 'my', 'our', 'on', 'at', 'in', 'of', 'to', 'مهمة', 'المهمة', 'طلب', 'عمل', 'في', 'من', 'على', 'إلى', 'الى']);
// A roller shutter is named with two words in Arabic (الباب الدوار, الباب المتحرك, باب الرول), read together as one.
const SHUTTER = '(?:[وبل]?ال|لل|[وبل])?باب (?:ال)?(?:دوّ?ار|متحرّ?ك|رول)(?!\\p{L})';
const TOKENS = new RegExp(`(?<!\\p{L})${SHUTTER}|[\\p{L}\\p{N}]+`, 'gu');
const english = (w: string) => w.includes(' ') ? 'shutter' : ARABIC_WORDS[w] ?? ARABIC_WORDS[w.replace(/^(?:لل|ل|ب|و)/u, '')] ?? w;
/** Each word as the English word it is saved with, and as typed (an Arabic word also matches the shipped Arabic title). */
function pairs(text: string) {
  return (clean(text).match(TOKENS) ?? []).map(w => [english(w), w] as const).filter(([w]) => !STOP.has(w) && w.length > 1);
}
function words(text: string) {
  return pairs(text).map(([w]) => w);
}
/** Jobs whose title or site holds every word the person used, best match first. */
function matching(jobs: Job[], query: string, arabic: (t: string) => string) {
  const want = words(query), said = pairs(query).map(([, w]) => w);
  if (!want.length) return [];
  const scored = jobs.map(j => {
    const hay = ` ${clean(`${j.title} ${arabic(j.title)} ${j.site_name ?? ''}`)} `;
    const hits = want.filter((w, i) => hay.includes(w) || hay.includes(w.replace(/^ال/u, '')) || (!!said[i] && said[i] !== w && hay.includes(said[i]))).length;
    return { j, hits };
  }).filter(x => x.hits > 0);
  const best = Math.max(0, ...scored.map(x => x.hits));
  return scored.filter(x => x.hits === best && best >= Math.min(2, want.length)).map(x => x.j);
}
const jobChoice = (j: Job, title: string, ar: boolean) => `${ar ? "مهمة" : "Job"} #${j.order_number} ${title}${j.site_name ? `${ar ? '، ' : ', '}${j.site_name}` : ''}`;

async function read(c: AgentContext, name: string, args: unknown = {}): Promise<any | null> {
  const r = await callTool(c, name, args);
  return r.isError ? null : (r.structuredContent as any)?.result ?? null;
}
async function jobsFor(c: AgentContext, statuses: string[], dir: 'asc' | 'desc' = 'asc') {
  const r = await read(c, 'list_work_orders', { status: statuses, sort: 'scheduled_for', dir, pageSize: 100 });
  return (r?.data ?? []) as Job[];
}

// Names typed in Arabic for the sample team.
const ARABIC_NAMES: Record<string, string> = { 'رافي': 'ravi', 'أنيل': 'anil', 'انيل': 'anil', 'بلال': 'bilal', 'عمران': 'imran', 'حسن': 'hassan', 'نبيل': 'nabil', 'سام': 'sam' };
const personKey = (name: string) => { const n = clean(name); return ARABIC_NAMES[n] ?? n; };

const TRADES: [RegExp, string, string][] = [
  [/\bplumb\w*|سباك\S*|السباك\S*/u, 'plumbing', 'Plumbing'], [/\belectric\w*|كهرب\S*|الكهرب\S*/u, 'electrical', 'Electrical'],
  [/\b(?:ac|a\/c|aircon|air ?con\w*|hvac|cooling)\b|تكييف|التكييف|تبريد|التبريد|مكيف/u, 'ac', 'AC'], [/\bcarpent\w*|نجار\S*|النجار\S*/u, 'carpentry', 'Carpentry'],
];
const FREE_EN = /^who(?:'s| is| are)? (?:free|available)(?: tomorrow)?(?: (morning|afternoon|evening))?(?: tomorrow)?(?: (morning|afternoon|evening))?(?: for (?:a |an |the )?(.+?))?$/;
const FREE_AR = /^(?:من|مين)\s+(?:هو\s+|هم\s+)?(?:ال)?(?:متاح|متفرغ|فاضي|متوفر)(?:ون)?\s*(.*)$/u;
/** "Who is free tomorrow morning for a plumbing job?" in English or Arabic. Plain "Who is free tomorrow?" too. */
export function freeQuestion(question: string): { part: 'morning' | 'afternoon' | 'evening' | 'day'; trade: string | null } | null {
  const q = clean(question);
  let part: 'morning' | 'afternoon' | 'evening' | 'day' = 'day', rest = '';
  const en = q.match(FREE_EN);
  if (en) { if (!/tomorrow/.test(q)) return null; part = (en[1] ?? en[2] ?? 'day') as typeof part; rest = en[3] ?? ''; }
  else {
    const ar = q.match(FREE_AR);
    if (!ar || !/غد|غدا|غدًا|بكرة/u.test(ar[1])) return null;
    rest = ar[1];
    part = /صباح/u.test(rest) ? 'morning' : /بعد الظهر|ظهر/u.test(rest) ? 'afternoon' : /مساء/u.test(rest) ? 'evening' : 'day';
  }
  const trade = TRADES.find(([re]) => re.test(rest));
  if (rest && !trade && en && !/^(?:a |an )?(?:job|visit|work)$/.test(rest)) return null;
  return { part, trade: trade?.[1] ?? null };
}
const HOURS = { morning: [8, 12], afternoon: [12, 17], evening: [17, 20], day: [8, 18] } as const;
const HEADS = { morning: 'Free tomorrow morning', afternoon: 'Free tomorrow afternoon', evening: 'Free tomorrow evening', day: 'Free tomorrow' } as const;
async function freeAnswer(c: AgentContext, ask: NonNullable<ReturnType<typeof freeQuestion>>, lang: string, t: (k: string) => string): Promise<Reply | null> {
  const from = await inWorkspace(c.user, c.ws, async x => String((await x.db.query("SELECT ((now() AT TIME ZONE timezone)::date+1)::text AS d FROM workspaces WHERE id=$1", [c.ws])).rows[0]?.d ?? ''));
  const b = await read(c, 'get_schedule', { from, days: 1 });
  if (!b || !from) return null;
  const away = new Set((b.away ?? []).map((a: any) => a.user_id));
  const [start, end] = HOURS[ask.part];
  const techs = (b.people ?? []).filter((p: any) => p.role === 'technician' && !away.has(p.user_id) && (!ask.trade || (p.trades ?? []).includes(ask.trade)));
  const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const fill = (key: string, v: Record<string, string>) => t(key).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const lines = techs.flatMap((p: any) => {
    // Each booked visit holds the person for its window, two hours when none is set.
    const busy = (b.jobs ?? []).filter((j: any) => j.assignee_id === p.user_id && j.hour != null && j.status !== 'done').map((j: any) => [Number(j.hour), Number(j.hour) + 2] as [number, number]).sort((a: any, z: any) => a[0] - z[0]);
    const gaps: [number, number][] = []; let at: number = start;
    for (const [s, e] of busy) { if (s > at) gaps.push([at, Math.min(s, end)]); at = Math.max(at, e); if (at >= end) break; }
    if (at < end) gaps.push([at, end]);
    const open = gaps.filter(([s, e]) => e - s >= 1);
    if (!open.length) return [];
    return [`${p.name}: ${open.map(([s, e]) => fill('free from {start} to {end}', { start: hh(s), end: hh(e) })).join(lang.startsWith('ar') ? '، ' : ', ')}`];
  });
  const day = formatInLang(new Date(`${from}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }, lang, lang);
  const trade = ask.trade ? ` (${t(TRADES.find(x => x[1] === ask.trade)![2])})` : '';
  const head = `${t(HEADS[ask.part])}${trade}${lang.startsWith('ar') ? '، ' : ', '}${day}:`;
  return { reply: lines.length ? [head, ...lines].join('\n') : `${head}\n${t('Nobody is free then.')}`, localized: true };
}

const MOVE_EN = /^(?:please )?(?:move|give|assign|reassign|transfer|hand(?: over)?)\s+(?:the\s+)?(.+?)\s+(?:job\s+|work order\s+|task\s+|request\s+)?to\s+([\p{L}][\p{L}' ]*)$/u;
const MOVE_AR = /^(?:انقل|أسند|اسند|حوّل|حول|أعط|اعط|أعطِ)\s+(.+?)\s+(?:إلى|الى|ل)\s*([\p{L}][\p{L}' ]*)$/u;
export function moveRequest(question: string) {
  const q = clean(question);
  const m = q.match(MOVE_EN) ?? q.match(MOVE_AR);
  if (!m || /^(?:wo|job|work order|مهمة)?\s*#?\s*\d+$/u.test(m[1].trim())) return null;
  return { what: m[1], to: m[2].trim() };
}
const CHOSEN = /^(?:job|مهمة)\s*#\s*(\d+)\b/iu;

const VISIT_EN = /^when (?:is|will) (?:the |my )?technician (?:coming|come|arrive|arriving|visit|visiting)(?: (?:for|to|about) (?:the |my )?(.+?))?$|^when is (?:the |my )?visit (?:for|about) (?:the |my )?(.+)$/;
const VISIT_AR = /^متى\s+(?:يأتي|سيأتي|يصل|سيصل|يحضر|سيحضر|موعد زيارة|زيارة)\s*(?:ال)?(?:فني|الفني)?\s*(?:إلى|الى|ل|من أجل|بخصوص)?\s*(.*)$/u;
export function visitQuestion(question: string): { what: string } | null {
  const q = clean(question);
  const en = q.match(VISIT_EN);
  if (en) return { what: en[1] ?? en[2] ?? '' };
  const ar = q.match(VISIT_AR);
  if (ar && /فني|زيارة/u.test(q)) return { what: ar[1] ?? '' };
  return null;
}

const DONE = /\b(?:job done|done|finished|completed?|fixed(?: it)?|repaired|sorted)\b|انتهت|انتهيت|أنجزت|انجزت|أصلحت|اصلحت|تم الإصلاح|تم إصلاح|اكتملت/u;
const QUESTION = /[?؟]|^(?:how|what|when|which|who|did|do|does|is|are|can|has|have|كم|هل|متى|ما|ماذا|أي|من)\s/u;
const NOT_DONE = /\b(?:not|didn't|did not|can't|cannot|couldn't|could not|need a part|needs a part|temporary|tomorrow)\b|لم |لا |قطعة|مؤقت/u;
/** "I fixed the rooftop ventilation, job done": a technician closing one of his own jobs. */
export function doneReport(question: string) {
  const q = clean(question);
  // A question ("How many jobs did I finish?") or a numbered job ("Job done on WO 12") goes the usual way.
  if (!DONE.test(q) || NOT_DONE.test(q) || q.length > 200 || QUESTION.test(q) || /\b(?:wo|job)\s*#?\s*\d+|#\s*\d+|مهمة\s*#?\s*\d+/u.test(q)) return null;
  return { what: q.replace(new RegExp(DONE.source, 'gu'), ' ').replace(/\b(?:i|i've|i have|it|is|was|now|all|and)\b/g, ' ') };
}

// Dec 10: "Change job 37 priority to low" got a job summary, and "Set job #37 to high priority" could show an earlier
// card's value. A typed priority change on a numbered job is read here, so the card always shows what was typed.
const PRIORITY_LEVELS: [RegExp, string, string][] = [
  [/\burgent\b|(?:^|\s)عاجل(?:ة)?(?=\s|$)/u, 'urgent', 'Urgent'], [/\bhigh\b|(?:^|\s)(?:عالي|مرتفع)(?:ة)?(?=\s|$)/u, 'high', 'High'],
  [/\b(?:normal|medium)\b|(?:^|\s)(?:عادي|متوسط)(?:ة)?(?=\s|$)/u, 'normal', 'Normal'], [/\blow\b|(?:^|\s)منخفض(?:ة)?(?=\s|$)/u, 'low', 'Low'],
];
const PRIORITY_ASK = /^(?:please |can you |could you |kindly )?(?:change|set|make|mark|update|raise|lower|bump|put|switch|turn)\b|^(?:من فضلك\s+)?(?:غيّر|غير|اجعل|ضع|حدد|حدّد|عدّل|عدل|ارفع|اخفض|خفّض|خفض)\s/u;
const PRIORITY_JOB = /\b(?:wo|job|work order)\s*#?\s*(\d+)\b|#\s*(\d+)\b|(?:^|\s)(?:ال)?مهمة\s*(?:رقم\s*)?#?\s*(\d+)/u;
/** "Change job 37 priority to low", "Make job #37 urgent", "اجعل المهمة 37 عاجلة": the job number and the one priority named. */
export function priorityRequest(question: string): { number: number; priority: string; label: string } | null {
  const q = clean(question);
  if (!PRIORITY_ASK.test(q) || /\b(?:not|no longer|don't|do not|and|also|then)\b|\sو\S|ليس|ليست/u.test(q)) return null;
  const job = q.match(PRIORITY_JOB);
  const named = PRIORITY_LEVELS.filter(([re]) => re.test(q));
  if (!job || named.length !== 1) return null;
  return { number: Number(job[1] ?? job[2] ?? job[3]), priority: named[0][1], label: named[0][2] };
}

/** A fixed answer, or null to let the Agent continue. rewrite: a plain command for the explicit assignment path. */
export async function fixedAnswer(c: AgentContext, messages: { role: string; content: string }[], who: { role: string; office: boolean; language?: string | null; timezone: string }): Promise<(Reply & { rewrite?: undefined }) | { rewrite: string } | { call: { name: string; args: Record<string, unknown> } } | null> {
  const question = messages.filter(m => m.role === 'user').at(-1)?.content ?? '';
  const lang = who.language?.startsWith('ar') ? 'ar-AE' : who.language ?? 'en-IN', t = choiceWords(lang), ar = lang.startsWith('ar');
  const team = ['admin', 'staff'].includes(who.role);
  const demo = ar ? await isDemoWorkspace(c.user, c.ws) : false;
  const arabic = (title: string) => (ar ? localizedJobTitle(title, lang, demo) : title);
  const title = (j: Job) => arabic(j.title);

  const free = team ? freeQuestion(question) : null;
  if (free) return freeAnswer(c, free, lang, t);

  // A typed priority change: the card shows exactly the priority typed, or a plain line when it is already that.
  const priority = team ? priorityRequest(question) : null;
  if (priority) {
    const id = await inWorkspace(c.user, c.ws, async x => (await x.db.query('SELECT id FROM work_orders WHERE workspace_id=$1 AND order_number=$2', [c.ws, priority.number])).rows[0]?.id as string | undefined);
    const job = id ? await read(c, 'get_work_order', { id }) : null;
    if (!job) return { reply: t('No matching job was found.'), localized: true };
    if (job.priority === priority.priority) return { reply: t('Job #{number} is already set to {priority} priority. Nothing was changed.').replace('{number}', String(job.order_number)).replace('{priority}', t(priority.label)), localized: true };
    return { call: { name: 'set_priority', args: { id: job.id, priority: priority.priority, updated_at: new Date(job.updated_at).toISOString() } } };
  }

  // A choice tapped after "Which job do you mean?": the earlier move request, now with a job number.
  const chosen = clean(question).match(CHOSEN);
  const earlier = messages.filter(m => m.role === 'user').slice(-2, -1)[0]?.content;
  const move = moveRequest(question) ?? (chosen && earlier ? moveRequest(earlier) : null);
  if (team && !who.office && move) {
    const list = await read(c, 'list_team', {});
    const people = (Array.isArray(list) ? list : list?.data ?? list?.people ?? []) as { name?: string }[];
    const person = people.find(p => p.name && (clean(p.name) === personKey(move.to) || clean(p.name).split(' ')[0] === personKey(move.to)));
    if (!person?.name) return null;
    if (chosen && !moveRequest(question)) return { rewrite: `Assign WO ${chosen[1]} to ${person.name}` };
    const found = matching(await jobsFor(c, ['open', 'scheduled', 'in_progress', 'waiting_on_parts']), move.what, arabic);
    if (found.length === 1) return { rewrite: `Assign WO ${found[0].order_number} to ${person.name}` };
    if (!found.length) return { reply: t('No matching job was found.'), localized: true };
    return { reply: t('Which job do you mean?'), choices: found.slice(0, 4).map(j => jobChoice(j, title(j), ar)), localized: true };
  }

  // A technician saying a job is done: the matching job of his own gets the real report card (Yes and Change).
  const done = who.role === 'technician' ? doneReport(question) ?? (chosen && earlier ? doneReport(earlier) : null) : null;
  if (done) {
    const mine = await jobsFor(c, ['in_progress', 'scheduled', 'open', 'waiting_on_parts']);
    const report = (j: Job) => ({ call: { name: 'save_job_report', args: { id: j.id, outcome: 'fixed', work: (chosen && earlier && !doneReport(question) ? earlier : question).trim().slice(0, 2000) } } });
    if (chosen && !doneReport(question)) { const j = mine.find(x => x.order_number === Number(chosen[1])); return j ? report(j) : { reply: t('No matching job was found.'), localized: true }; }
    const named = words(done.what).length ? matching(mine, done.what, arabic) : [];
    const working = mine.filter(j => j.status === 'in_progress');
    const found = named.length ? named : working.length === 1 ? working : [];
    if (found.length === 1) return report(found[0]);
    const options = (found.length ? found : [...working, ...mine.filter(j => j.status !== 'in_progress')]).slice(0, 3);
    if (!options.length) return { reply: t('No matching job was found.'), localized: true };
    return { reply: t('Which job do you mean?'), choices: options.map(j => jobChoice(j, title(j), ar)), localized: true };
  }

  const visit = visitQuestion(question);
  if (visit) {
    const jobs = (await jobsFor(c, ['open', 'scheduled', 'in_progress', 'waiting_on_parts']));
    const upcoming = (j: Job) => !!j.scheduled_for && new Date(j.scheduled_for).getTime() > Date.now() - 2 * 3600_000;
    // A named job answers for that job; a plain question lists the visits still to come and work under way.
    const found = visit.what ? matching(jobs, visit.what, arabic) : jobs.filter(j => upcoming(j) || j.status === 'in_progress').sort((a, b) => Number(upcoming(b)) - Number(upcoming(a)));
    const when = (v: string) => formatInLang(new Date(v), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: who.timezone }, lang, lang);
    const fill = (key: string, v: Record<string, string>) => t(key).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
    if (visit.what && !found.length) {
      // The named job may already be finished: say so with its last visit, latest first, instead of "not found".
      const finished = matching(await jobsFor(c, ['done'], 'desc'), visit.what, arabic).slice(0, 3);
      if (!finished.length) return { reply: t('No matching job was found.'), localized: true };
      const past = (j: Job) => !!j.scheduled_for && new Date(j.scheduled_for).getTime() <= Date.now();
      return { reply: finished.flatMap(j => [jobChoice(j, title(j), ar), !past(j) ? t('This job is finished.') : j.assignee_name ? fill('This job is finished. The visit was on {when} with {name}.', { when: when(j.scheduled_for!), name: j.assignee_name }) : fill('This job is finished. The visit was on {when}.', { when: when(j.scheduled_for!) })]).join('\n'), localized: true };
    }
    if (!found.length) return { reply: t('No visit booked yet.'), localized: true };
    const lines = found.slice(0, 3).flatMap(j => {
      const sep = ar ? '، ' : ', ';
      // Work under way, or a booked time that has passed: the status, the technician and the visit time on the job.
      const now = `${t(j.status === 'in_progress' ? 'In progress' : 'Scheduled')}${j.assignee_name ? `${sep}${j.assignee_name}` : ''}${j.scheduled_for ? `. ${t('Visit')}: ${when(j.scheduled_for)}` : ''}`;
      const said = !upcoming(j) && (j.status === 'in_progress' || (j.status === 'scheduled' && !!j.scheduled_for)) ? now : !upcoming(j) ? t('No visit booked yet.') : j.assignee_name ? fill('The visit is on {when} with {name}.', { when: when(j.scheduled_for!), name: j.assignee_name }) : fill('The visit is on {when}. No technician yet.', { when: when(j.scheduled_for!) });
      return [jobChoice(j, title(j), ar), said];
    });
    return { reply: lines.join('\n'), localized: true };
  }
  return null;
}
