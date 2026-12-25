import { actionSummaryAr, paymentNotesAr, whyNoteAr } from '../lib/ui/action-card-ar';
import { readFileSync } from 'node:fs';
import { afterAll, expect, it } from 'vitest';
import { closePools, withSystem } from '../lib/db';
import { startDemo } from '../lib/services/demo';
import { assistant } from '../lib/services/assistant';
import { detectEmergency, SAFETY } from '../lib/emergency';
import { inReaderScript, readTranslationCache } from '../lib/i18n';

afterAll(closePools);

// Only real fire, smoke or gas words give safety advice. Whole words: إنارة (lighting) is not نار (fire).
it.each(['انقل مهمة إنارة الردهة إلى Ravi', 'الإنارة لا تعمل', 'أنوار المكتب', 'المصباح يومض', 'لمبة الممر', 'نور الدرج', 'المصابيح', 'تسرب ماء من الصنبور', 'المياه ساخنة جدا', 'سخان الماء', 'الحرارة مرتفعة', 'الجو حار', 'التدفئة لا تعمل', 'आगे बढ़ो'])('routine words stay routine: %s', words => {
  expect(detectEmergency(words)).toBeNull();
});
it.each([['حريق في المطبخ', 'fire'], ['يوجد دخان في الممر', 'fire'], ['النار في الغرفة', 'fire'], ['رائحة غاز في المطبخ', 'gas'], ['شرارة من المقبس', 'electric'], ['आग लगी है', 'fire'], ['There is smoke', 'fire']] as const)('real danger words still count: %s', (words, kind) => {
  expect(detectEmergency(words)).toBe(kind);
});
it('every safety line and alert line has Modern Standard Arabic in the language file', () => {
  const ar = readTranslationCache(readFileSync('public/i18n/ar-AE.json', 'utf8'), 'ar-AE');
  for (const line of [...Object.values(SAFETY), 'Your urgent request was sent to the supervisor.', 'The emergency alert was sent to the supervisors and admins.', 'I will let the supervisor decide whether to cancel the emergency job. I sent him your message.', 'Tell me the site or job number to prepare the job card.']) expect(ar[line], line).toMatch(/\p{Script=Arabic}/u);
});
it('text already in the reader script is shown as written', () => {
  expect(inReaderScript('هذه الدقيقة', 'ar-AE')).toBe(true);
  expect(inReaderScript('غدًا صباحًا', 'ar-AE')).toBe(true);
  expect(inReaderScript('Tomorrow morning', 'ar-AE')).toBe(false);
  expect(inReaderScript('واتساب WhatsApp', 'ar-AE')).toBe(false);
  expect(inReaderScript('Hello', 'fil')).toBe(false);
});

async function ask(persona: string, content: string) {
  const ws = (await startDemo({ persona, language: 'ar-AE' }, `arabic-agent-${persona}-${Math.random()}`)).body.workspace_id;
  const user = await withSystem(async db => (await db.query('SELECT id FROM users WHERE demo_workspace_id=$1 AND demo_persona=$2', [ws, persona])).rows[0].id as string);
  const out = await assistant(user, ws, { messages: [{ role: 'user', content }] }) as Record<string, any>;
  return (out.body ?? out) as Record<string, any>;
}
it('Imran in Arabic: moving the lobby lighting job asks which job, in Arabic, with no safety advice', async () => {
  const r = await ask('imran', 'انقل مهمة إنارة الردهة إلى Ravi');
  expect(r.reply).toBe('أي مهمة تقصد؟');
  expect(r.choices.length).toBeGreaterThanOrEqual(2);
  for (const choice of r.choices) expect(choice).toMatch(/^مهمة #\d+ استبدال وحدة إضاءة الردهة، /);
  expect(JSON.stringify(r)).not.toMatch(/Safety first|997/);
}, 60000);
it('Ravi in Arabic: a job named by its Arabic title gets the report card for that job', async () => {
  const r = await ask('ravi', 'أصلحت تهوية السطح، انتهت المهمة');
  expect(r.pending_action?.tool).toBe('save_job_report');
  const card = r.pending_action.summary as string;
  // Every card line is Arabic: the job title too, as the dashboard shows the sample job.
  expect(card.split('\n')).toEqual(['حفظ تقرير العمل لـ مهمة #67 صيانة تهوية السطح', 'كيف انتهت: تم الإصلاح', 'ما قمت به: أصلحت تهوية السطح، انتهت المهمة', 'تُسجَّل المهمة على أنها تمت.']);
  expect(r.pending_action.why).toBe('قلت: «أصلحت تهوية السطح، انتهت المهمة». كيف انتهت: تم الإصلاح. ما قمت به: أصلحت تهوية السطح، انتهت المهمة. تُسجَّل المهمة على أنها تمت.');
  expect(`${card} ${r.pending_action.why}`).not.toMatch(/[A-Za-z]/);
}, 60000);
it('every change card is Arabic for Arabic readers', () => {
  const order = { id: 'x', order_number: 12, title: 'Fix tap', status: 'scheduled', priority: 'normal', timezone: 'Asia/Dubai', due_on: '2026-12-20', scheduled_for: null };
  const cases: [string, Record<string, unknown>][] = [
    ['save_job_report', { outcome: 'needs_part', work: 'بدلت الحلقة' }], ['update_work_order_status', { status: 'in_progress' }], ['set_priority', { priority: 'high' }],
    ['add_comment', { visibility: 'internal', body: 'ملاحظة' }], ['set_job_payment', { payment_status: 'paid' }], ['tick_job_step', { step: 'فحص', done: true }],
    ['update_work_order_dates', { due_on: '2026-12-22' }], ['cancel_visit', {}], ['set_job_trade', { trade: 'plumbing' }], ['request_time_off', { kind: 'sick', starts_on: '2026-12-21' }],
    ['create_request', { title: 'تسرب', priority: 'urgent', same_technician: true, preferred_window: 'غدًا صباحًا' }], ['set_approval_mode', { approval_mode: 'every' }],
  ];
  const title = (t: string) => t === 'Fix tap' ? 'إصلاح الصنبور' : t;
  for (const [tool, args] of cases) expect(actionSummaryAr(tool, args, order, 'الموقع', 'Asia/Dubai', title), tool).not.toMatch(/[A-Za-z]/);
  expect(paymentNotesAr('contract', { used: 2, allowed: 4, ended: false }).join(' ')).toBe('تخرج من قائمة الفوترة، فلا تصدر فاتورة. تظهر في السجل على أنها مشمولة بالعقد. ستكون هذه زيارة العقد رقم 3 من 4.');
  expect(whyNoteAr('غيّر الأولوية؟', ['من عادية إلى عالية'])).toBe('قلت: «غيّر الأولوية». من عادية إلى عالية.');
});
