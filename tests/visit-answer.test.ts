import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ jobs: [] as Record<string, unknown>[] }));
vi.mock('../lib/agent/tools', () => ({ callTool: async (_c: unknown, _name: string, args: { status: string[] }) => ({ isError: false, structuredContent: { result: { data: state.jobs.filter(j => args.status.includes(String(j.status))) } } }) }));
vi.mock('../lib/agent/demo-titles', () => ({ isDemoWorkspace: async () => false, localizedJobTitle: (title: string) => title }));
import { fixedAnswer } from '../lib/agent/fixed-answers';

const pump = { id: 'pump', order_number: 7, title: 'Service water pump', site_name: 'Marina Exchange', assignee_name: 'Ravi' };
const ask = async (language: string, content: string) => ((await fixedAnswer({ user: 'u', ws: 'w' } as any, [{ role: 'user', content }], { role: 'client', office: false, language, timezone: 'Asia/Dubai' })) as { reply: string }).reply;
const EN = 'When is the technician coming for the pump job?', AR = 'متى يأتي الفني لمهمة المضخة؟';
beforeEach(() => { state.jobs = []; });

it('gives the visit time with the status and technician when work is under way', async () => {
  state.jobs = [{ ...pump, status: 'in_progress', scheduled_for: '2026-10-05T06:30:00Z' }];
  const en = await ask('en-IN', EN);
  expect(en).toContain('In progress, Ravi. Visit: '); expect(en).toMatch(/Mon,? 5 Oct,? (?:at )?10:30/);
  const ar = await ask('ar-AE', AR);
  expect(ar).toContain('قيد التنفيذ، Ravi. زيارة: '); expect(ar).toContain('أكتوبر'); expect(ar).toContain('10:30');
});

it('gives a passed booking its time, and never invents one', async () => {
  state.jobs = [{ ...pump, status: 'scheduled', scheduled_for: '2026-10-05T06:30:00Z' }];
  expect(await ask('en-IN', EN)).toMatch(/Scheduled, Ravi\. Visit: .*10:30/);
  state.jobs = [{ ...pump, status: 'in_progress', scheduled_for: null }];
  expect(await ask('en-IN', EN)).toMatch(/In progress, Ravi$/);
  state.jobs = [{ ...pump, status: 'open', scheduled_for: null }];
  expect(await ask('en-IN', EN)).toContain('No visit booked yet.');
});

it('keeps the full sentence for a visit still to come', async () => {
  state.jobs = [{ ...pump, status: 'scheduled', scheduled_for: '2042-10-06T06:30:00Z' }];
  expect(await ask('en-IN', EN)).toMatch(/The visit is on .*10:30 with Ravi\./);
});

it('says a named job is finished, with its last visit, instead of not found', async () => {
  state.jobs = [{ ...pump, status: 'done', scheduled_for: '2026-10-05T06:30:00Z' }];
  expect(await ask('en-IN', EN)).toMatch(/^Job #7 Service water pump, Marina Exchange\nThis job is finished\. The visit was on .*5 Oct.*10:30 with Ravi\.$/);
  const ar = await ask('ar-AE', AR);
  expect(ar).toContain('مهمة #7'); expect(ar).toMatch(/هذه المهمة منتهية\. كان موعد الزيارة .*أكتوبر.*10:30 مع Ravi\.$/);
  state.jobs = [{ ...pump, status: 'done', scheduled_for: '2026-10-05T06:30:00Z', assignee_name: null }];
  expect(await ask('en-IN', EN)).toMatch(/The visit was on .*10:30\.$/);
  state.jobs = [{ ...pump, status: 'done', scheduled_for: null }];
  expect(await ask('en-IN', EN)).toMatch(/\nThis job is finished\.$/);
  expect(await ask('ar-AE', AR)).toMatch(/\nهذه المهمة منتهية\.$/);
});

it('answers with the active job before a finished one, and still says when nothing matches', async () => {
  state.jobs = [{ ...pump, status: 'done', scheduled_for: '2026-10-05T06:30:00Z' }, { ...pump, order_number: 9, status: 'scheduled', scheduled_for: '2042-10-06T06:30:00Z' }];
  const reply = await ask('en-IN', EN);
  expect(reply).toContain('Job #9'); expect(reply).not.toContain('finished');
  expect(await ask('en-IN', 'When is the technician coming for the lobby light job?')).toBe('No matching job was found.');
});

const shutter = { id: 'shutter', order_number: 15, title: 'Repair warehouse roller shutter', site_name: 'Northgate West', assignee_name: 'Bilal', status: 'scheduled', scheduled_for: '2042-10-06T06:30:00Z' };
const door = { id: 'door', order_number: 3, title: 'Adjust front door closer', site_name: 'Marina Exchange', assignee_name: 'Ravi', status: 'scheduled', scheduled_for: '2042-10-07T06:30:00Z' };
it.each([
  ['متى سيأتي الفني لمهمة الباب الدوار؟', 15], ['متى سيأتي الفني لمهمة الباب الدوّار؟', 15], ['متى سيأتي الفني لمهمة الشتر؟', 15], ['متى يأتي الفني للشتر؟', 15],
  ['متى سيأتي الفني لمهمة الباب المتحرك؟', 15], ['متى سيأتي الفني للباب المتحرك؟', 15], ['متى سيأتي الفني لمهمة باب الرول؟', 15],
  ['متى سيأتي الفني لمهمة مضخة الماء؟', 7], ['متى سيأتي الفني لمضخة المياه؟', 7], ['متى سيأتي الفني لمهمة المضخة؟', 7], ['متى سيأتي الفني لمهمة الماطور؟', 7], ['متى يأتي الفني للماطور؟', 7],
  ['متى سيأتي الفني لمهمة الباب؟', 3],
])('reads everyday Arabic job words: %s', async (question, number) => {
  state.jobs = [door, { ...pump, status: 'scheduled', scheduled_for: '2042-10-05T06:30:00Z' }, shutter];
  const reply = await ask('ar-AE', question);
  expect(reply.match(/#\d+/g)).toEqual([`#${number}`]);
});
