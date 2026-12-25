import { describe, expect, it } from 'vitest';
import { nextPreviewStep } from '../lib/services/whatsapp-preview';
import { freeQuestion, moveRequest, visitQuestion } from '../lib/agent/fixed-answers';
import { operationalIntent } from '../lib/agent/operational-answers';
import { quickLookup } from '../lib/agent/data-answers';

const site = (n: number, name: string, area: string) => ({ id: `00000000-0000-4000-8000-00000000000${n}`, name, building: name, area, client_id: 'c', contact_name: 'Faisal', contact_phone: null });
const sites = [site(1, 'Villa 12', 'Al Barsha South'), site(2, 'Warehouse 9', 'Dubai Investments Park 1'), site(3, 'Warehouse 14', 'Al Quoz Industrial Area 3')];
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
