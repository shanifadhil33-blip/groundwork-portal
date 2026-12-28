import { expect, it } from 'vitest';
import { draftOnly, draftRequest } from '../lib/ui/comments';
import { draftLanguage } from '../lib/agent/draft-language';
const ask = (content: string) => draftOnly([{ role: 'user', content }]);

it.each([
  'Write an apology message to the client for the delay on job 12', 'Draft a reply to the client about the pump', 'Can you compose an email to the customer about WO 58?', 'Reply to the client that we are coming tomorrow',
  'Apologise to the client for the late visit on job 12', 'Write an apology note to the client', 'Write a message to the client, do not save it as a note', 'Write an apology message. We are sorry about the comment he left',
  'اكتب رسالة اعتذار للعميل عن تأخير المهمة 12', 'اكتب لي رداً على العميل بخصوص المضخة', 'جهّز رسالة للعميل بدون ملاحظة', 'رد على العميل بأننا قادمون غداً',
])('a draft is only a draft: %s', text => expect(ask(text)).toBe(true));
it.each([
  'Add an internal note to WO 58', 'Note on job 12: client will reply tomorrow', 'Write a note on job 12 that the client wants a reply', 'Write an apology message and save it as a note', 'Draft an apology and add it as an internal note', 'Save the message on job 12',
  'Log that the client was not home', 'The gate was locked and the client did not answer', 'أضف ملاحظة على المهمة 12', 'اكتب ملاحظة أن العميل ينتظر الرد', 'اكتب رسالة اعتذار واحفظها كملاحظة', 'حضر الفني ولم يجد العميل',
])('an asked for note or a plain fact is not a draft: %s', text => expect(ask(text)).toBe(false));
it('follows the draft through a question about which job, and stops when the person asks to save it', () => {
  const chat = (question: string, answer: string) => draftOnly([{ role: 'user', content: 'Write an apology message to the client' }, { role: 'assistant', content: question }, { role: 'user', content: answer }]);
  expect(chat('Which job is this about?', 'Job #12 Repair the pump')).toBe(true);
  expect(chat('Dear Faisal, we are sorry for the delay.', 'Save it as a note on job 12')).toBe(false);
  expect(chat('Should I save this as a note on the job?', 'Yes')).toBe(false);
});
it('takes the words of the earlier request, not of the picked job, even when the job title sounds like a draft', () => {
  const ask = 'اكتب رسالة اعتذار للعميل';
  for (const choice of ['Job #15 Repair the pump', 'مهمة #15 إصلاح المضخة', 'Job #16 Fix draft excluder']) expect(draftRequest([{ role: 'user', content: ask }, { role: 'assistant', content: 'Which job do you mean?' }, { role: 'user', content: choice }])).toBe(ask);
  expect(draftRequest([{ role: 'user', content: 'Add an internal note to job 15' }])).toBeNull();
});
it.each([
  ['اكتب رسالة اعتذار للعميل عن المهمة 15', 'en-IN', 'ar-AE'], ['اكتب رسالة اعتذار للعميل عن المهمة 15', 'ar-AE', 'ar-AE'], ['اكتب رسالة اعتذار للعميل', 'hi', 'ar-AE'],
  ['اكتب رسالة إلى Northgate West Roller Shutter Company', 'en-IN', 'ar-AE'],
  ['Write an apology to the client for job 15', 'en-US', 'en-US'], ['Write an apology to the client for job 15', 'ar-AE', 'en-IN'], ['Write an apology message to محمد for job 15', 'en-IN', 'en-IN'],
  ['Write an apology to the client in Arabic', 'en-IN', 'ar-AE'], ['Write an apology to the client in Arabic', 'ar-AE', 'ar-AE'], ['اكتب رسالة اعتذار للعميل بالإنجليزية', 'ar-AE', 'en-IN'],
  ['Write an apology to the client', 'hi', 'hi'], ['کلائنٹ کے لیے draft لکھیں', 'ur', 'ur'], ['Write an apology to the client', null, null],
])('draft language of %s with the app in %s is %s', (request, app, expected) => expect(draftLanguage(request, app)).toBe(expected));
