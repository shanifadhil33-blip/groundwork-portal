import type { PoolClient } from 'pg';
import { scheduledInstant } from './dates';
import { DEMO_EXTRA_JOBS, DEMO_JOB_DESCRIPTIONS, DEMO_JOB_FIXES, DEMO_NEEDS_PART } from './demo-job-copy';

type Job = { id: string; order_number: number; status: string; assignee_id: string | null; client_id: string; due: string | null; visit_day: string | null; hour: number | null };

/**
 * Dec 7 live check: the sample company reads like a calm, real week. Demo sandboxes only, run last, after every
 * other sample. Dates stay relative to the company's today.
 * - A scheduled visit is today or later. Late jobs are open or in progress: at most three, and one for Ravi.
 * - A visit that already happened (done, in progress, waiting for parts) is confirmed.
 * - Waiting for parts means the price was already approved.
 */
export async function tidyDemoStates(db: PoolClient, ws: string, ravi: string, household: string, today: string, timezone: string) {
  await giveOwnTitles(db, ws, household);
  const day = (offset: number) => new Date(Date.parse(`${today}T12:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
  // The reminder samples (late, stalled) carry back dated times on purpose: an update would reset them, so they
  // are read first and never touched. The late one is Ravi's one late job.
  const jobs = (await db.query(`SELECT id,order_number,status,assignee_id,client_id,due_on::text AS due,
      (scheduled_for AT TIME ZONE $2)::date::text AS visit_day,extract(hour FROM scheduled_for AT TIME ZONE $2)::int AS hour,
      EXISTS (SELECT 1 FROM notifications n WHERE n.workspace_id=w.workspace_id AND n.entity_id=w.id AND n.kind IN ('demo_late','demo_stalled')) AS reminder
    FROM work_orders w WHERE workspace_id=$1 ORDER BY reminder DESC,order_number`, [ws, timezone])).rows as (Job & { reminder: boolean })[];
  const set = (job: Job, due: string | null, visit?: string | null) => db.query(
    `UPDATE work_orders SET due_on=$2${visit === undefined ? '' : ',scheduled_for=$3'} WHERE id=$1`, visit === undefined ? [job.id, due] : [job.id, due, visit]);

  // A booked visit in the past moves into the coming week, at the same hour. The due day is never before it.
  for (const job of jobs) {
    if (job.reminder || job.status !== 'scheduled' || !job.visit_day || job.visit_day >= today) continue;
    const visitDay = day(1 + job.order_number % 7);
    job.visit_day = visitDay;
    job.due = !job.due || job.due < visitDay ? visitDay : job.due;
    await set(job, job.due, scheduledInstant(visitDay, timezone, job.hour ?? 9));
  }
  // Keep three late jobs (open or in progress, one of them Ravi's). The rest are due today or in the next 7 days.
  let kept = 0, raviKept = 0;
  for (const job of jobs) {
    if (['done', 'cancelled'].includes(job.status) || !job.due || job.due >= today) continue;
    const mine = job.assignee_id === ravi;
    if (job.reminder || (['open', 'in_progress'].includes(job.status) && kept < 3 && (!mine || raviKept < 1))) { kept++; if (mine) raviKept++; continue; }
    let due = day(job.order_number % 8);
    if (job.status === 'scheduled' && job.visit_day && job.visit_day > due) due = job.visit_day;
    job.due = due;
    await set(job, due);
  }
  await db.query(`UPDATE work_orders SET visit_confirmed_for=scheduled_for,visit_confirmed_by=created_by
    WHERE workspace_id=$1 AND scheduled_for IS NOT NULL AND scheduled_for<now() AND status IN ('done','in_progress','waiting_on_parts')
      AND visit_confirmed_for IS DISTINCT FROM scheduled_for`, [ws]);
  // A job waiting for a part says what is wrong with it, not a motor it does not have.
  for (const job of (await db.query(`SELECT id,title FROM work_orders WHERE workspace_id=$1 AND status='waiting_on_parts'
      AND report_problem='The motor is burnt.' AND title !~* 'motor|pump|fan|shutter|ventilation'`, [ws])).rows)
    if (DEMO_JOB_DESCRIPTIONS[job.title]) await db.query('UPDATE work_orders SET report_problem=$2,report_work=$3 WHERE id=$1', [job.id, DEMO_JOB_DESCRIPTIONS[job.title], DEMO_NEEDS_PART]);
  // Job #4 said both "Waiting for parts" and "Waiting for the client": parts are only ordered once the price is approved.
  await db.query("UPDATE work_orders SET quote_status='approved' WHERE workspace_id=$1 AND status='waiting_on_parts' AND quote_status='pending'", [ws]);
  // Faisal still has one price to answer, on a job that has not started yet.
  await db.query(`UPDATE work_orders SET quote_amount=850,quote_status='pending',
    quote_note=CASE WHEN title ~* 'door' THEN 'New door closer, parts and labour.' WHEN title ~* 'drain' THEN 'Clear the drain and check the flow, parts and labour.' ELSE 'Parts and labour for this repair.' END WHERE id=(SELECT id FROM work_orders WHERE workspace_id=$1 AND client_id=$2
    AND status IN ('open','scheduled') AND quote_amount IS NULL ORDER BY order_number LIMIT 1)
    AND NOT EXISTS (SELECT 1 FROM work_orders WHERE workspace_id=$1 AND client_id=$2 AND quote_status='pending')`, [ws, household]);
  // These touch ups are part of building the sample, not edits anyone made: keep them off the job history.
  await db.query("DELETE FROM work_order_events WHERE workspace_id=$1 AND kind='details_changed' AND created_at=now()", [ws]);
}

/**
 * No title more than twice in the company, and nobody has two jobs with the same title. A job that would break
 * this gets the next sample title (a home one for Faisal's villa), with its own description and trade.
 * Every finished job's report then reads its own problem and fix, so My record never repeats a row.
 */
async function giveOwnTitles(db: PoolClient, ws: string, household: string) {
  // Jobs whose report names a part, follow ups, visited, photographed and rated jobs keep their titles: other samples point at them.
  const rows = (await db.query(`SELECT id,order_number,title,assignee_id,client_id,status,quote_status FROM work_orders w WHERE workspace_id=$1
    ORDER BY EXISTS (SELECT 1 FROM notifications n WHERE n.workspace_id=w.workspace_id AND n.entity_id=w.id AND n.kind IN ('demo_late','demo_stalled')) DESC,
      (report_part IS NOT NULL OR follow_up_of IS NOT NULL OR EXISTS (SELECT 1 FROM job_visits v WHERE v.work_order_id=w.id)
        OR EXISTS (SELECT 1 FROM job_photos p WHERE p.work_order_id=w.id) OR EXISTS (SELECT 1 FROM job_ratings r WHERE r.work_order_id=w.id)) DESC,order_number`, [ws])).rows;
  const count = new Map<string, number>(), mine = new Set<string>();
  const free = (title: string, who: string | null) => (count.get(title) ?? 0) < 2 && !(who && mine.has(`${who}|${title}`));
  const use = (title: string, who: string | null) => { count.set(title, (count.get(title) ?? 0) + 1); if (who) mine.add(`${who}|${title}`); };
  for (const row of rows) {
    if (free(row.title, row.assignee_id)) { use(row.title, row.assignee_id); continue; }
    const pool = DEMO_EXTRA_JOBS.filter(job => !job.followUp && !!job.home === (row.client_id === household));
    const next = pool.find(job => !count.get(job.title) && free(job.title, row.assignee_id)) ?? pool.find(job => free(job.title, row.assignee_id));
    if (!next) { use(row.title, row.assignee_id); continue; }
    use(next.title, row.assignee_id);
    await db.query(`UPDATE work_orders SET title=$2,description=$3,trade=$4,quote_note=CASE WHEN quote_status='pending' THEN 'Parts and labour for this repair.' ELSE quote_note END WHERE id=$1`,
      [row.id, next.title, next.description, next.trade]);
    await db.query('UPDATE notifications SET work_order_title=$2 WHERE workspace_id=$3 AND entity_id=$1', [row.id, next.title, ws]);
  }
  // The client's first message on a renamed job says what the job now says.
  await db.query(`UPDATE comments c SET body=w.description FROM work_orders w WHERE c.work_order_id=w.id AND w.workspace_id=$1
    AND c.body='The pantry tap drips all day.' AND w.title<>'Fix the leaking pantry tap'`, [ws]);
  // Reports on finished work: the job's own problem and fix. One "made it safe for now" per technician.
  const done = (await db.query(`SELECT id,title,report_by,report_outcome FROM work_orders WHERE workspace_id=$1 AND status='done' AND report_by IS NOT NULL
    AND report_outcome IN ('fixed','temporary') AND report_part IS NULL ORDER BY order_number`, [ws])).rows;
  const temporary = new Set<string>();
  for (const job of done) {
    if (!DEMO_JOB_FIXES[job.title] || job.title === 'Fix the leaking pantry tap') continue;
    const keepTemporary = job.report_outcome === 'temporary' && !temporary.has(job.report_by);
    if (keepTemporary) temporary.add(job.report_by);
    await db.query('UPDATE work_orders SET report_problem=$2,report_work=$3,report_outcome=$4 WHERE id=$1',
      [job.id, DEMO_JOB_DESCRIPTIONS[job.title] ?? null, keepTemporary ? 'Made it safe and working for now. A new unit is needed.' : DEMO_JOB_FIXES[job.title], keepTemporary ? 'temporary' : 'fixed']);
  }
}
