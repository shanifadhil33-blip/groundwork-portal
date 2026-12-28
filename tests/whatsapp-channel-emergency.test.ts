import { readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
const { alert, inserted } = vi.hoisted(() => ({ alert: vi.fn(), inserted: [] as { sql: string; values: unknown[] }[] }));
const query = async (sql: string, values: unknown[] = []) => {
  if (sql.startsWith('INSERT INTO job_suggestions')) { inserted.push({ sql, values }); return { rows: [{ id: 'request' }], rowCount: 1 }; }
  return { rows: [], rowCount: 0 };
};
vi.mock('../lib/services/shared', async original => ({ ...await original<typeof import('../lib/services/shared')>(),
  inWorkspace: async (user: string, ws: string, fn: (c: unknown) => unknown) => fn({ user, ws, role: 'admin', db: { query } }),
  replay: async (_db: unknown, _user: string, _scope: string, _key: string | undefined, _body: unknown, run: () => unknown) => run() }));
vi.mock('../lib/db', async original => ({ ...await original<typeof import('../lib/db')>(), withSystem: async (fn: (db: unknown) => unknown) => fn({ query }) }));
vi.mock('../lib/services/emergencies', () => ({ reportEmergency: alert }));
vi.mock('../lib/services/assistant', () => ({ assistant: vi.fn(), UNANSWERED: 'Try again.' }));
vi.mock('../lib/env', async original => ({ ...await original<typeof import('../lib/env')>(), requiredEnv: () => 'x'.repeat(32) }));
import { answerChannel } from '../lib/services/channel';
import { detectEmergency, SAFETY } from '../lib/emergency';

const ar = JSON.parse(readFileSync('public/i18n/ar-AE.json', 'utf8')) as Record<string, string>;
const ALERTED = 'The emergency alert was sent to the supervisors and admins.';
beforeEach(() => { inserted.length = 0; alert.mockReset(); alert.mockImplementation(async (_u, _w, words: string) => detectEmergency(words) ? { emergency: true, kind: detectEmergency(words), reply: 'alert', job: null, request: null } : null); });
const send = (text: string) => answerChannel('00000000-0000-4000-8000-000000000001', 'ws', { from: '+971500001234', name: 'Faisal', text });
const priority = () => { const { sql, values } = inserted[0]; return values[sql.slice(sql.indexOf('(') + 1, sql.indexOf(')')).split(',').indexOf('priority')]; };

it.each([['There is a strong gas smell in the pantry', 'gas', false], ['في رائحة غاز قوية في المطبخ', 'gas', true]] as const)('a new number with an emergency gets the safety line, and the request is filed as urgent: %s', async (text, kind, arabic) => {
  const { text: reply } = await send(text);
  expect(reply).toBe([SAFETY[kind], ALERTED].map(k => arabic ? ar[k] : k).join('\n\n'));
  expect(alert).toHaveBeenCalledTimes(1); expect(alert.mock.calls[0][3]).toMatchObject({ prepareCard: false });
  expect(inserted).toHaveLength(1); expect(priority()).toBe('urgent');
});
it('a routine message from a new number keeps the normal reply', async () => {
  expect((await send('The kitchen tap is leaking')).text).toBe('Faisal, thanks. The team will review this request.');
  expect(inserted).toHaveLength(1); expect(priority()).toBe('normal');
});
