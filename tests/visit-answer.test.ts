import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ jobs: [] as Record<string, unknown>[] }));
vi.mock('../lib/agent/tools', () => ({ callTool: async () => ({ isError: false, structuredContent: { result: { data: state.jobs } } }) }));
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
