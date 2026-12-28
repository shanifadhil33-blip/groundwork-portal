import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ role: 'admin', words: {} as Record<string, string>, resource: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('../components/app/notification-language', () => ({ useNotificationLanguage: () => ({ words: state.words, language: state.role === 'arabic' ? 'ar-AE' : 'en-IN' }) }));
vi.mock('../components/app/resource', () => ({ useResource: (url: string | null) => state.resource(url) }));
vi.mock('../components/ui/toast', () => ({ useToast: () => vi.fn() }));
vi.mock('../components/app/context', async original => ({ ...await original<object>(), useApp: () => ({ member: { role: state.role === 'arabic' ? 'client' : state.role, client_kind: state.role === 'client' || state.role === 'arabic' ? 'manager' : null, workspace_id: 'ws' }, workspace: { id: 'ws', name: 'Company', timezone: 'Asia/Dubai' }, me: { user: { id: 'me', name: 'Sam' }, memberships: [] }, reload: vi.fn() }) }));
import { ToApprove } from '../components/app/to-approve';
import { SettingsPage } from '../components/app/settings-groups';
import { WorkOrderDetail } from '../components/app/work-order-detail';
import { notificationTemplate, notificationTemplates } from '../lib/ui/notifications';

beforeEach(() => { state.role = 'admin'; state.words = {}; state.resource.mockReset(); state.resource.mockReturnValue({ loading: true, error: null, data: null, reload: vi.fn() }); });

it('keeps spreadsheet import out of To approve and in Settings for everyone who can use it', () => {
  state.resource.mockImplementation((url: string | null) => ({ loading: false, error: null, reload: vi.fn(), data: url?.includes('/queue') || url?.includes('suggestions') ? { data: [], total: 0, page: 1, pageSize: 25 } : url?.endsWith('/imports') ? [] : null }));
  const queue = renderToStaticMarkup(<ToApprove/>);
  expect(queue).toContain('Nothing to review yet'); expect(queue).not.toContain('href="/import"');
  state.resource.mockReturnValue({ loading: true, error: null, data: null, reload: vi.fn() });
  expect(renderToStaticMarkup(<SettingsPage group="company"/>)).toContain('href="/import"');
  state.role = 'staff'; expect(renderToStaticMarkup(<SettingsPage group="you"/>)).toContain('href="/import"');
  for (const role of ['client', 'technician']) { state.role = role; expect(renderToStaticMarkup(<SettingsPage group="you"/>)).not.toContain('href="/import"'); }
});

it.each([
  ['client', '{job} is done. {count} after photos. Open the job to see them.', 'Check fire alarm panel is done. 0 after photos. Open the job to see them.'],
  ['arabic', 'اكتملت {job}. توجد {count} صور بعد العمل. افتح المهمة لرؤيتها.', 'اكتملت Check fire alarm panel. توجد 0 صور بعد العمل. افتح المهمة لرؤيتها.'],
])('ends the finished job history line with the sentence, with no Photos label after it (%s)', (role, words, sentence) => {
  state.role = role; state.words = { [notificationTemplates.client_done]: words, Photos: role === 'arabic' ? 'الصور' : 'Photos' };
  const event = { id: 'e', kind: 'status_changed', to_status: 'done', created_at: '2026-10-11T10:00:00Z', actor_id: null };
  const message_template = notificationTemplate({ ...event, work_order_id: 'job', work_order_title: 'Check fire alarm panel', after_photos: 0 }, true);
  // The notifications list still opens the photos from this saved link.
  expect(message_template.photoLink).toBe('/work-orders/job#photos');
  state.resource.mockImplementation((url: string | null) => ({ loading: false, error: null, reload: vi.fn(), data: url?.endsWith('/checklist') ? { steps: [], materials: [], editable: false } : url?.includes('/work-orders/') ? { id: 'job', order_number: 54, title: 'Check fire alarm panel', status: 'done', priority: 'normal', description: '', client: { name: 'Client' }, site: { name: 'Site', address: '' }, comments: [], timeline: [{ ...event, message_template }] } : { data: [] } }));
  const html = renderToStaticMarkup(<WorkOrderDetail id="job"/>);
  const line = html.match(/<ol class="timeline">.*?<strong[^>]*>(.*?)<\/strong>/)![1];
  expect(line.replace(/<[^>]+>/g, '')).toBe(sentence);
  expect(line).not.toContain('<a ');
  // The photos themselves stay on the job page, where that link lands.
  expect(html).toMatch(/<[a-z]+[^>]* id="photos"/);
});
