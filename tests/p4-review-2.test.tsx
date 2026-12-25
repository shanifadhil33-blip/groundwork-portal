import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const rows = vi.hoisted(() => ({ jobs: [] as { order_number: number; title: string; site_name: string | null }[], sql: '' }));
vi.mock('../lib/services/shared', async original => ({
  ...(await original<typeof import('../lib/services/shared')>()),
  inWorkspace: async (_u: string, _w: string, fn: (c: unknown) => unknown) => fn({ role: 'admin', db: { query: async (sql: string) => { rows.sql = sql; return { rows: rows.jobs }; } } }),
}));

import { priorityRequest } from '../lib/agent/fixed-answers';
import { jobChoiceLabels } from '../lib/agent/note-target';
import { AppWords } from '../components/app/app-words';
import { LocalTime, RelativeTime } from '../components/ui/time';

describe('a typed priority change is read as typed', () => {
  it('reads the job number and the one priority named', () => {
    expect(priorityRequest('Change job 37 priority to low')).toMatchObject({ number: 37, priority: 'low' });
    expect(priorityRequest('Set job #37 to high priority')).toMatchObject({ number: 37, priority: 'high' });
    expect(priorityRequest('Make job 37 urgent')).toMatchObject({ number: 37, priority: 'urgent' });
    expect(priorityRequest('Please set WO 12 to medium priority.')).toMatchObject({ number: 12, priority: 'normal' });
    expect(priorityRequest('اجعل المهمة 37 عاجلة')).toMatchObject({ number: 37, priority: 'urgent' });
    expect(priorityRequest('غيّر أولوية المهمة #٣٧ إلى منخفضة')).toMatchObject({ number: 37, priority: 'low' });
  });
  it('leaves questions, other changes and mixed asks to the Agent', () => {
    for (const q of ['What is the priority of job 37?', 'Tell me about job #37', 'Move job 37 to Ravi', 'Make job 37 high and assign it to Ravi', 'Change job 37 from high to urgent', 'Make job 37 not urgent', 'Change the priority to low']) expect(priorityRequest(q)).toBeNull();
  });
  it('ships the already set line in Arabic', () => {
    const ar = JSON.parse(readFileSync('public/i18n/ar-AE.json', 'utf8'));
    expect(ar['Job #{number} is already set to {priority} priority. Nothing was changed.']).toContain('{priority}');
  });
});

describe('"Which job do you mean?" choices show the site name', () => {
  it('rebuilds a job choice from the job, never an id the model wrote', async () => {
    rows.jobs = [{ order_number: 37, title: 'Fix lobby lights', site_name: 'Pine Terrace' }];
    const out = await jobChoiceLabels('u', 'w', ['Job #37 Fix lobby lights, 3101419a-097c-4257-bd49-2e311efb37ea', 'Give a job number']);
    expect(out).toEqual(['Job #37 Fix lobby lights, Pine Terrace', 'Give a job number']);
    expect(rows.sql).toContain('s.name AS site_name');
    expect(await jobChoiceLabels('u', 'w', ['مهمة #37 إصلاح'], t => t, true)).toEqual(['مهمة #37 Fix lobby lights، Pine Terrace']);
  });
});

describe('Requests page words are Arabic from the first paint', () => {
  const arabic = (node: React.ReactNode) => renderToStaticMarkup(<AppWords language="ar-AE" words={{ 'Not set': 'غير محدد' }}>{node}</AppWords>);
  it('draws the time placeholder in Arabic before the browser formats the time', () => {
    expect(arabic(<LocalTime value="2026-12-10T10:00:00Z" />)).toContain('غير محدد');
    expect(arabic(<RelativeTime value="2026-12-10T10:00:00Z" />)).toContain('غير محدد');
    expect(renderToStaticMarkup(<LocalTime value="2026-12-10T10:00:00Z" />)).toContain('Not set');
  });
  it('gives the Sent card sample titles their fixed translation', () => {
    expect(readFileSync('components/app/request-suggestions.tsx', 'utf8')).toContain('{shown(s.title)}');
  });
});
