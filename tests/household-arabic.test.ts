import { afterAll, expect, it } from 'vitest';
import { closePools, withSystem } from '../lib/db';
import { startDemo } from '../lib/services/demo';
import { householdIntake } from '../lib/services/household';

afterAll(closePools);

// Common Modern Standard Arabic ways to say something leaks or is broken start a home request
// without the AI model. Gulf dialect words (خربان، عطلان) are deliberately not listed.
it.each(['صنبور المطبخ يسرّب', 'صنبور المطبخ يسرب', 'يوجد تسرب تحت المغسلة', 'باب الحمام مكسور', 'المكيف لا يعمل'])('Faisal: "%s" starts a home request', async words => {
  const ws = (await startDemo({ persona: 'faisal', language: 'ar-AE' }, `household-ar-${Math.random()}`)).body.workspace_id;
  const faisal = await withSystem(async db => (await db.query("SELECT id FROM users WHERE demo_workspace_id=$1 AND demo_persona='faisal'", [ws])).rows[0].id as string);
  const reply = await householdIntake(faisal, ws, [{ role: 'user', content: words }]);
  expect(reply, words).not.toBeNull();
  expect(String((reply as { reply: string }).reply)).not.toMatch(/Which home/);
});
