import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const REVIEW = 'I will let the supervisor decide whether to cancel the emergency job. I sent him your message.';
const { calls, alert, file } = vi.hoisted(() => { const calls: string[] = []; return { calls, alert: vi.fn(async (..._: unknown[]) => { calls.push('alert'); return { reply: 'I will let the supervisor decide whether to cancel the emergency job. I sent him your message.' }; }), file: vi.fn(async (..._: unknown[]) => { calls.push('file'); return { id: 'request' }; }) }; });
vi.mock('../lib/services/emergencies', () => ({ reportEmergency: alert }));
vi.mock('../lib/services/suggestions', async original => ({ ...await original<typeof import('../lib/services/suggestions')>(), createSuggestion: file }));
vi.mock('../lib/services/shared', async original => ({ ...await original<typeof import('../lib/services/shared')>(), inWorkspace: async (user: string, ws: string, fn: (c: unknown) => unknown) =>
  fn({ user, ws, role: 'admin', db: { query: async (sql: string) => ({ rows: sql.includes('is_demo') ? [{ is_demo: true }] : sql.includes('FROM sites') ? [...sites, marina] : [] }) } }) }));
import { nextPreviewStep, whatsappPreview } from '../lib/services/whatsapp-preview';
import { emergencyLanguage, SAFETY } from '../lib/emergency';
import { chatText, PREVIEW_WORDS } from '../lib/ui/demo-chat';
import { freeQuestion, moveRequest, visitQuestion } from '../lib/agent/fixed-answers';
import { operationalIntent } from '../lib/agent/operational-answers';
import { quickLookup } from '../lib/agent/data-answers';

const ar = JSON.parse(readFileSync('public/i18n/ar-AE.json', 'utf8')) as Record<string, string>;
const site = (n: number, name: string, area: string) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, name, building: name, area, client_id: 'c', contact_name: 'Faisal', contact_phone: null });
const sites = [site(1, 'Villa 12', 'Al Barsha South'), site(2, 'Warehouse 9', 'Dubai Investments Park 1'), site(3, 'Warehouse 14', 'Al Quoz Industrial Area 3')];
const marina = site(4, 'Marina Exchange', 'Dubai Marina');
function talk(messages: string[]) {
  let state: any = { step: 'site' }; const out: unknown[] = [];
  for (const m of messages) { const r: any = nextPreviewStep(m, state, sites); out.push(r.say ?? 'send'); state = r.state; }
  return { out, state };
}

describe('WhatsApp preview (Dec 7 main story)', () => {
  it('asks only for what is missing, one question at a time, then sends', () => {
    const { out, state } = talk(['Book a visit for Al Barsha villa', 'Villa 12 in Al Barsha, the kitchen tap is leaking', 'Tomorrow morning please', 'Yes']);
    expect(out).toEqual([['askProblem'], ['askTime'], ['summary', 'askSend'], 'send']);
    expect(state).toMatchObject({ site_id: sites[0].id, problem: 'Kitchen tap is leaking', time: 'Tomorrow morning' });
  });
  it('works the same in Arabic', () => {
    const { out, state } = talk(['احجز زيارة لفيلا البرشاء', 'فيلا 12 في البرشاء، صنبور المطبخ يسرّب', 'غدًا صباحًا من فضلك', 'نعم']);
    expect(out).toEqual([['askProblem'], ['askTime'], ['summary', 'askSend'], 'send']);
    expect(state).toMatchObject({ site_id: sites[0].id, problem: 'صنبور المطبخ يسرّب', time: 'غدًا صباحًا' });
  });
  it('takes the place and problem from one message, and no sends nothing', () => {
    const { out } = talk(['The AC is not cooling at Warehouse 9', 'Saturday after 4 pm', 'Not now']);
    expect(out).toEqual([['askTime'], ['summary', 'askSend'], ['notSent']]);
    expect(talk(['hello']).out).toEqual([['askSite']]);
  });
});

describe('WhatsApp preview emergencies', () => {
  const start = { step: 'site' as const }, FILED = 'Your urgent request was sent to the supervisor.', ALERTED = 'The emergency alert was sent to the supervisors and admins.';
  beforeEach(() => { calls.length = 0; alert.mockClear(); file.mockClear(); });
  it.each([
    ['There is a strong gas smell in the pantry at Marina Exchange', 'gas', 'en'], ['في رائحة غاز قوية في المطبخ في مارينا إكستشينج', 'gas', 'ar'],
    ['There is smoke in the corridor at Marina Exchange', 'fire', 'en'], ['يوجد دخان كثيف في الممر في مارينا إكستشينج', 'fire', 'ar'],
    ['The basement is flooding at Marina Exchange', 'flood', 'en'], ['المياه تغمر القبو في مارينا إكستشينج', 'flood', 'ar'],
    ['There is an electrical burning smell at Marina Exchange', 'electric', 'en'], ['هناك شرارات من المقبس في مارينا إكستشينج', 'electric', 'ar'],
  ] as const)('warns, alerts and files as urgent with no visit questions: %s', async (text, kind, language) => {
    const r = await whatsappPreview('u', 'ws', { text, lang: language === 'ar' ? 'ar-AE' : 'en', state: start }), word = (k: string) => language === 'ar' ? ar[k] : k;
    expect(r).toEqual({ reply: `${word(SAFETY[kind])}\n\n${word(FILED)}`, state: { step: 'site' }, sent: { id: 'request' } });
    expect(calls).toEqual(['alert', 'file']);
    expect(alert).toHaveBeenCalledWith('u', 'ws', text, { site_id: marina.id, prepareCard: false });
    // The alert already went out, so filing must not send a second one.
    expect(file).toHaveBeenCalledWith('u', 'ws', expect.objectContaining({ problem: text.replace(/^The basement/, 'Basement'), site_id: marina.id }), 'whatsapp', undefined, expect.anything(), true);
    expect(chatText(r.reply)).toBe(r.reply); expect(r.reply).not.toMatch(/[-‐-―]/);
  });
  it('answers in the language of the message, whatever language the app is shown in', async () => {
    const reply = async (text: string, lang: string) => (await whatsappPreview('u', 'ws', { text, lang, state: start })).reply;
    expect(await reply('رائحة غاز في مارينا إكستشينج', 'en')).toBe(`${ar[SAFETY.gas]}\n\n${ar[FILED]}`);
    expect(await reply('Gas leak at Marina Exchange', 'ar-AE')).toBe(`${SAFETY.gas}\n\n${FILED}`);
    expect(emergencyLanguage('گیس لیک', 'ur')).toBe('ur'); expect(emergencyLanguage('Usok sa kusina', 'fil')).toBe('fil');
  });
  it('without a place it warns and alerts at once, then files as soon as the place is known', async () => {
    const first = await whatsappPreview('u', 'ws', { text: 'هناك دخان في المطبخ', lang: 'en', state: start });
    expect(first.reply).toBe([SAFETY.fire, ALERTED, PREVIEW_WORDS.askSite].map(k => ar[k]).join('\n\n'));
    expect(calls).toEqual(['alert']);
    const second = await whatsappPreview('u', 'ws', { text: 'مارينا إكستشينج', lang: 'en', state: first.state });
    expect(second).toMatchObject({ reply: ar[FILED], sent: { id: 'request' } });
    expect(calls).toEqual(['alert', 'file']);
  });
  it('an emergency later in the chat is never read as the visit time, a yes or a no', () => {
    for (const [before, m] of [[[], 'There is smoke now'], [['Tomorrow morning'], 'Yes but there is smoke now'], [['Tomorrow morning'], 'No, there is a gas leak']] as const) {
      const { out, state } = talk(['The AC is not cooling at Warehouse 9', ...before, m]);
      expect(out.at(-1), m).toBe('send');
      expect(state.problem, m).toMatch(/(?:smoke now|gas leak), AC is not cooling at Warehouse 9$/);
    }
  });
  it('a false alarm goes to the supervisor and routine messages get the normal questions', async () => {
    expect(await whatsappPreview('u', 'ws', { text: 'Sorry, false alarm', lang: 'ar-AE', state: start })).toEqual({ reply: ar[REVIEW], state: { step: 'site' } });
    calls.length = 0;
    for (const text of ['The AC is not cooling at Warehouse 9', 'Fire alarm test at Villa 12', 'اختبار إنذار الحريق في مارينا إكستشينج', 'تسرب ماء من الصنبور في مارينا إكستشينج']) expect((await whatsappPreview('u', 'ws', { text, state: start })).state.step, text).toMatch(/problem|time/);
    expect(calls).toEqual([]);
  });
});

describe('the Dec 7 questions reach a fixed answer', () => {
  it('late jobs use the same rule as Home', () => {
    for (const q of ['Which jobs are late today?', 'أي الأعمال متأخرة اليوم؟', 'ما المهام المتأخرة اليوم؟']) expect(operationalIntent(q), q).toBe('overdue');
  });
  it('who is free, moving a named job, when the visit is and the next job', () => {
    expect(freeQuestion('Who is free tomorrow morning for a plumbing job?')).toEqual({ part: 'morning', trade: 'plumbing' });
    expect(freeQuestion('من المتاح صباح الغد لمهمة سباكة؟')).toEqual({ part: 'morning', trade: 'plumbing' });
    expect(moveRequest('Move the lobby light job to Ravi')).toEqual({ what: 'lobby light', to: 'ravi' });
    expect(moveRequest('Assign WO 12 to Ravi')).toBeNull();
    expect(visitQuestion('When is the technician coming for the cooling job?')).toEqual({ what: 'cooling job' });
    expect(visitQuestion('متى يأتي الفني لمهمة التبريد؟')?.what).toContain('التبريد');
    expect(quickLookup('ما هي مهمتي التالية؟')).toBe('next');
  });
});
