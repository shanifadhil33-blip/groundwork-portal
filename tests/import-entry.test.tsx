import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ role: 'admin', resource: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('../components/app/notification-language', () => ({ useNotificationLanguage: () => ({ words: state.role === 'arabic' ? { Photos: 'الصور' } : {}, language: state.role === 'arabic' ? 'ar-AE' : 'en-IN' }) }));
vi.mock('../components/app/resource', () => ({ useResource: (url: string | null) => state.resource(url) }));
vi.mock('../components/ui/toast', () => ({ useToast: () => vi.fn() }));
vi.mock('../components/app/context', async original => ({ ...await original<object>(), useApp: () => ({ member: { role: state.role === 'arabic' ? 'client' : state.role, client_kind: state.role === 'client' || state.role === 'arabic' ? 'manager' : null, workspace_id: 'ws' }, workspace: { id: 'ws', name: 'Company', timezone: 'Asia/Dubai' }, me: { user: { id: 'me', name: 'Sam' }, memberships: [] }, reload: vi.fn() }) }));
import { ToApprove } from '../components/app/to-approve';
import { SettingsPage } from '../components/app/settings-groups';
import { WorkOrderDetail } from '../components/app/work-order-detail';

beforeEach(() => { state.role = 'admin'; state.resource.mockReset(); state.resource.mockReturnValue({ loading: true, error: null, data: null, reload: vi.fn() }); });

it('keeps spreadsheet import out of To approve and in Settings for everyone who can use it', () => {
  state.resource.mockImplementation((url: string | null) => ({ loading: false, error: null, reload: vi.fn(), data: url?.includes('/queue') || url?.includes('suggestions') ? { data: [], total: 0, page: 1, pageSize: 25 } : url?.endsWith('/imports') ? [] : null }));
  const queue = renderToStaticMarkup(<ToApprove/>);
  expect(queue).toContain('Nothing to review yet'); expect(queue).not.toContain('href="/import"');
  state.resource.mockReturnValue({ loading: true, error: null, data: null, reload: vi.fn() });
  expect(renderToStaticMarkup(<SettingsPage group="company"/>)).toContain('href="/import"');
  state.role = 'staff'; expect(renderToStaticMarkup(<SettingsPage group="you"/>)).toContain('href="/import"');
  for (const role of ['client', 'technician']) { state.role = role; expect(renderToStaticMarkup(<SettingsPage group="you"/>)).not.toContain('href="/import"'); }
});

it('puts a space before the Photos link in job history, in English and Arabic', () => {
  state.resource.mockImplementation((url: string | null) => ({ loading: false, error: null, reload: vi.fn(), data: url?.endsWith('/checklist') ? { steps: [], materials: [], editable: false } : url?.includes('/work-orders/') ? { id: 'job', order_number: 1, title: 'Repair tap', status: 'done', priority: 'normal', description: '', client: { name: 'Client' }, site: { name: 'Site', address: '' }, comments: [], timeline: [{ id: 'e', kind: 'status_changed', to_status: 'done', created_at: '2026-10-11T10:00:00Z', actor_id: null, message_template: { key: '{job} is done. See them.', values: { job: 'Repair tap' }, photoLink: '/work-orders/job#photos' } }] } : { data: [] } }));
  state.role = 'client'; expect(renderToStaticMarkup(<WorkOrderDetail id="job"/>)).toMatch(/ <a [^>]*#photos"[^>]*>Photos</);
  state.role = 'arabic'; expect(renderToStaticMarkup(<WorkOrderDetail id="job"/>)).toMatch(/ <a [^>]*#photos"[^>]*>الصور</);
});
