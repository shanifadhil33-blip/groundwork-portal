/**
 * One job on one short line (Nov 3: a late jobs reply repeated "Site: Marina Exchange", "Priority: Urgent" and blank
 * lines when jobs shared details). Every job line starts with its own WO number, so no two lines can be the same,
 * whatever the jobs have in common. Facts are joined with the comma of the reply language.
 */
const COMMAS: Record<string, string> = { 'ar-AE': '، ', ur: '، ', ps: '، ', 'fa-AF': '، ', 'fa-IR': '، ', 'zh-CN': '，', am: '፣ ', ti: '፣ ' };
export const listComma = (lang?: string | null) => COMMAS[lang ?? ''] ?? ', ';
/** Data from the database on one line: a stray line break or run of spaces in a title or site name becomes one space. */
export const oneLine = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();
/** Plain job wording in the reply language: Job #31, مهمة #31 in Arabic, #31 in the other languages. */
export const jobRef = (number: number | string, lang?: string | null) => { const code = (lang ?? 'en').toLowerCase(); return code.startsWith('en') || !lang ? `Job #${number}` : code.startsWith('ar') ? `مهمة #${number}` : `#${number}`; };
/** "Job #31: Adjust meeting room cooling, Marina Exchange, Urgent, Due: 19 Oct 2026". Empty facts are left out. */
export function jobLine(number: number | string, title: string, facts: unknown[], lang?: string | null, bullet = '') {
  const rest = facts.map(oneLine).filter(Boolean);
  return `${bullet}${jobRef(number, lang)}: ${[oneLine(title), ...rest].join(listComma(lang))}`;
}
/** The same text once only, first place kept, for lists of free text such as notification messages. */
export const distinct = (lines: string[]) => [...new Set(lines.map(oneLine).filter(Boolean))];

/** The link under a short late jobs answer that opens Jobs filtered to late ones. */
export const seeAllLate = (t: (key: string) => string) => `[${t('See all late jobs')}](/work-orders?overdue=true)`;

/** The office's day, as Home counts it: every visit booked for today and every late job in the company.
 * Technicians get null and keep their own day. */
export async function officeDay(user: string, ws: string) {
  const { inWorkspace } = await import('../services/shared');
  const { listWorkOrders } = await import('../services/work-orders');
  const role = await inWorkspace(user, ws, async c => c.role);
  if (!['admin', 'staff'].includes(role)) return null;
  const [today, late] = await Promise.all([
    listWorkOrders(user, ws, new URLSearchParams({ today: 'true', sort: 'scheduled_for', dir: 'asc', pageSize: '6' })),
    listWorkOrders(user, ws, new URLSearchParams({ overdue: 'true', sort: 'due_on', dir: 'asc', pageSize: '3' })),
  ]);
  return { today, late };
}
