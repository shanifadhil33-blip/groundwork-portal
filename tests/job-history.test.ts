import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { historyEventTemplates } from '../lib/ui/job-history';
import { notificationTemplate, renderNotification } from '../lib/ui/notifications';
import { nextStepLabel } from '../lib/services/job-next-step';

const arabic = JSON.parse(readFileSync('public/i18n/ar-AE.json', 'utf8')) as Record<string, string>;
const TITLE = 'Repair warehouse roller shutter', OLD = 'Service water pump';
// A job renamed after these events were saved: each event still holds the old name.
const events = [
  { kind: 'created' }, { kind: 'status_changed', details: { from_status: 'in_progress', to_status: 'done' } }, { kind: 'on_the_way' },
  { kind: 'schedule_changed', details: { scheduled_for: '2032-10-12T06:00:00Z' } }, { kind: 'price_change', body: 'Price approved' }, { kind: 'quote_sent' },
].map((event, index) => ({ id: String(index), created_at: '2032-10-11T06:00:00Z', actor_id: null, work_order_title: OLD, ...event })) as any[];

it('names only this job in every history line, for the client and the team', () => {
  for (const client of [true, false]) for (const event of events) {
    const row = client ? { ...event, message_template: notificationTemplate({ ...event, timeline: true, after_photos: 2, work_order_id: 'job' }, true) } : event;
    for (const message of historyEventTemplates(row, 'Ravi', TITLE, client)) for (const [language, words] of [['en-IN', {}], ['ar-AE', arabic]] as const) {
      const line = renderNotification(message, words, language);
      expect(line, `${client} ${event.kind}`).not.toContain(OLD);
      if (message.values.job !== undefined) expect(message.values.job).toBe(TITLE);
    }
  }
});

it('tells the client to review and sign off, and keeps the team wording', () => {
  expect(nextStepLabel(false, 'fixed')).toBe('Review the work and sign off');
  expect(nextStepLabel(false, 'temporary')).toBeNull();
  expect(nextStepLabel(true, 'fixed')).toBe('Ask the client to sign off');
  expect(nextStepLabel(true, 'needs_part')).toBe('Prepare a follow up visit');
  expect(nextStepLabel(true, null)).toBeNull();
  expect(arabic['Review the work and sign off']).toMatch(/\p{Script=Arabic}/u);
});
