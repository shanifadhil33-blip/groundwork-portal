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
  for (const choice of r.choices) expect(choice).toMatch(/^مهمة #\d+ تبديل إضاءة اللوبي، /);
  expect(JSON.stringify(r)).not.toMatch(/Safety first|997/);
}, 60000);
it('Ravi in Arabic: a job named by its Arabic title gets the report card for that job', async () => {
  const r = await ask('ravi', 'أصلحت تهوية السطح، انتهت المهمة');
  expect(r.pending_action?.tool).toBe('save_job_report');
  expect(r.pending_action.summary).toMatch(/Job #67 Service rooftop ventilation/);
}, 60000);
