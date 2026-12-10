import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readTranslationCache, validTranslation } from '../lib/i18n';
import { interfaceTranslation } from '../lib/ui-translation-templates';
import { placeParts } from '../lib/ui/name-joins';
import { actionResultAr, doneAr, whyNoteAr } from '../lib/ui/action-card-ar';
import { typedAsk, whyNote } from '../lib/services/agent-log';

const ar = readTranslationCache(readFileSync('public/i18n/ar-AE.json', 'utf8'), 'ar-AE');

describe('Arabic counts read as words', () => {
  it('accepts a translation that writes the number one as a word, and nothing else that drops a number', () => {
    expect(validTranslation('1 job', 'مهمة واحدة', 'ar-AE')).toBe(true);
    expect(validTranslation('1 request to check', 'طلب جديد واحد', 'ar-AE')).toBe(true);
    expect(validTranslation('3 jobs', 'مهام', 'ar-AE')).toBe(false);
    expect(validTranslation('1 job', 'مهمتان 2', 'ar-AE')).toBe(false);
  });
  it('ships the brief words in the Arabic file', () => {
    expect(ar['1 job']).toBe('مهمة واحدة');
    expect(ar['1 request to check']).toBe('طلب جديد واحد');
    expect(ar['Move job']).toBe('انقل المهمة');
    expect(ar['Living room']).toBe('غرفة المعيشة');
    expect(ar['A few days']).toBe('بضعة أيام');
    expect(ar['Repair entry door closer']).toBe('إصلاح ذراع إغلاق باب المدخل');
    expect(ar['How it works']).toBeTruthy(); expect(ar['WhatsApp preview']).toBeTruthy();
  });
  it('uses one template for one and many requests to check', () => {
    expect(interfaceTranslation('3 requests to check', ar)).toMatch(/3/);
    expect(interfaceTranslation('1 request to check', ar) ?? ar['1 request to check']).toBe('طلب جديد واحد');
  });
});

describe('next job address', () => {
  it('does not repeat the site name when the building already holds it', () => {
    expect(placeParts('Pine Terrace, Building 4', 'Pine Terrace', 'Jumeirah Lake Towers')).toEqual(['Pine Terrace, Building 4', 'Jumeirah Lake Towers']);
    expect(placeParts('Building 4', 'Pine Terrace', 'JLT')).toEqual(['Building 4', 'Pine Terrace', 'JLT']);
    expect(placeParts(null, 'Villa 12', null)).toEqual(['Villa 12']);
  });
});

describe('the change card why line and the Arabic reply after Yes', () => {
  it('the why line is only the user words', () => {
    expect(whyNote('Make job 37 urgent, the client is calling.')).toBe('Make job 37 urgent, the client is calling');
    expect(whyNoteAr('اجعل المهمة عاجلة.')).toBe('اجعل المهمة عاجلة');
  });
  const order = { id: '50000000-0000-4000-8000-000000000037', order_number: 37, title: 'Fix flickering office lights', status: 'scheduled', priority: 'normal' };
  it.each([
    ['set_priority', { id: order.id, priority: 'high' }],
    ['update_work_order_status', { id: order.id, status: 'done' }],
    ['add_comment', { work_order_id: order.id, body: 'Call first', visibility: 'internal' }],
    ['assign_work_order', { id: order.id, assignee_id: 'x' }],
    ['cancel_visit', { id: order.id }],
    ['send_team_message', { body: 'hi' }],
  ])('%s reads in Arabic, keeping only names, the job title and the user words as written', (tool, args) => {
    const text = doneAr('Imran', actionResultAr(tool, args, order, 'Bilal'));
    expect(text).toMatch(/^تم يا Imran\. /);
    const rest = text.replace(/\[[^\]]*\]\([^)]*\)/g, '').replace(/Imran|Bilal|Fix flickering office lights|Call first/g, '');
    expect(rest).not.toMatch(/[A-Za-z]{3,}/);
    expect(rest).toMatch(/\p{Script=Arabic}/u);
  });
});

describe('PR 23 review fixes', () => {
  it('keeps the typed words in the Why line after a job is tapped under Which job do you mean', () => {
    const asked = [{ role: 'user', content: 'Make the lights job urgent' }, { role: 'assistant', content: 'Which job do you mean?' }];
    expect(whyNote(typedAsk([...asked, { role: 'user', content: 'Job #37 Fix flickering office lights, Pine Terrace' }]))).toBe('Make the lights job urgent');
    expect(typedAsk([{ role: 'user', content: 'اجعل مهمة الإضاءة عاجلة' }, { role: 'assistant', content: 'أي مهمة تقصد؟' }, { role: 'user', content: 'مهمة #37 إصلاح الإضاءة' }])).toBe('اجعل مهمة الإضاءة عاجلة');
    // Typed fresh, not a tap under a question: the person's own words stay.
    expect(typedAsk([{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello.' }, { role: 'user', content: 'Job #37 make it urgent' }])).toBe('Job #37 make it urgent');
    expect(typedAsk([{ role: 'user', content: 'Job #37 make it urgent' }])).toBe('Job #37 make it urgent');
  });
  it('shows a technician who sent a WhatsApp booking, read for that one visible job only', () => {
    const src = readFileSync('lib/services/work-orders.ts', 'utf8');
    expect(src).toMatch(/if\(!order\.whatsapp_sender&&c\.role==='technician'\)order\.whatsapp_sender=await withSystem\(async db=>\(await db\.query\("SELECT sender_name FROM job_suggestions WHERE workspace_id=\$1 AND work_order_id=\$2 AND source='whatsapp'/);
    expect(src.indexOf("if(!order.whatsapp_sender&&c.role==='technician')")).toBeGreaterThan(src.indexOf('if(!order)throw missing();'));
  });
  it('sends a client’s Sent card with the Requests page so it never pushes the list down', () => {
    expect(readFileSync('app/(app)/work-orders/page.tsx', 'utf8')).toMatch(/member\.role==='client'\?\[\[`\$\{base\}\/suggestions`,\(\)=>listSuggestions\(app\.user,member\.workspace_id\)\]/);
  });
  it('keeps the English landing left to right even when Arabic is chosen', () => {
    expect(readFileSync('app/page.tsx', 'utf8')).toContain('className={`lx-root ${displayFont.variable}`} dir="ltr" lang="en"');
  });
});
