import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Faisal's Settings, You: one home address card, full width like Profile (Dec 8: it showed twice, narrow and off centre).
it('the home address card is shown once, by the You group, as a plain full width form', () => {
  const settings = readFileSync('components/app/settings.tsx', 'utf8');
  const groups = readFileSync('components/app/settings-groups.tsx', 'utf8');
  const form = readFileSync('components/app/company-joining.tsx', 'utf8');
  expect(settings).not.toContain('<HomeAddress');
  expect(groups.match(/<HomeAddress\b/g)).toHaveLength(1);
  const address = form.slice(form.indexOf('function AddressForm'));
  expect(address).toContain('<form className="stack"');
  expect(address).not.toContain('site-row');
});
