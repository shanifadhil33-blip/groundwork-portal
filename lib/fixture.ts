import { sampleDocumentPdf } from './fixture-documents';
import { DEMO_JOB_TITLES, DEMO_JOB_COMMENTS, demoJobDescription } from './demo-job-copy';
import { populateQuoteFixture } from './fixture-quotes';
import { populateChecklistFixture } from './fixture-checklists';
import { populateCompanyJoiningFixture } from './fixture-company-joining';
import { populateIdentityFixture } from './fixture-identity';
import { localDate, scheduledInstant } from './dates';
import type { PoolClient } from 'pg';
import { populateNotificationFixture } from './fixture-notifications';
import { populateProofFixture } from './fixture-proof';
import { populateDecisionFixture } from './fixture-decisions';
import { populateFollowUpFixture } from './fixture-follow-ups';
import { populateCompanyMemoryFixture } from './fixture-company-memory';
import { tidyDemoStates } from './fixture-tidy';
export const ids = {
  imran: '10000000-0000-4000-8000-000000000001', sam: '10000000-0000-4000-8000-000000000002',
  pranav: '10000000-0000-4000-8000-000000000003', omar: '10000000-0000-4000-8000-000000000004',
  summitAdmin: '10000000-0000-4000-8000-000000000005', ravi: '10000000-0000-4000-8000-000000000006',
  nabil: '10000000-0000-4000-8000-000000000007', kevin: '10000000-0000-4000-8000-000000000008', faisal: '10000000-0000-4000-8000-000000000009',
  ridgeline: '20000000-0000-4000-8000-000000000001', summit: '20000000-0000-4000-8000-000000000002',
  harbor: '30000000-0000-4000-8000-000000000001', northgate: '30000000-0000-4000-8000-000000000002',
  larkspur: '30000000-0000-4000-8000-000000000003', summitClient: '30000000-0000-4000-8000-000000000004',
};
export const siteId = (n: number) => `40000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
export const orderId = (n: number) => `50000000-0000-4000-8000-${String(n).padStart(12,'0')}`;

// Preserve the early lifecycle examples and Northgate pagination fixtures.
export function fixtureStatus(n:number) {
 if([13,37,43,12].includes(n))return 'in_progress';
 if([8,14,20,26,32,10,16,22,28,34,40,46,18,24,30,36,42,48,54].includes(n))return 'done';
 return ['open','scheduled','in_progress','waiting_on_parts','done','cancelled'][(n-1)%6];
}

const dayOffset=(day:string,offset:number)=>new Date(Date.parse(`${day}T12:00:00Z`)+offset*86400000).toISOString().slice(0,10);
// Repeatable values for a given workspace day; independent of the seed's clock time.
export function fixtureDates(n:number,today:string,timezone:string) {
 const createdDay=dayOffset(today,-(8+(n*13)%74));
 const created=new Date(scheduledInstant(createdDay,timezone,[8,10,14,16,11,9,15][n%7])!);
 created.setUTCMinutes([5,20,35,45,10,25][n%6]);
 // Bug 3: a job is never due before it was created, and its visit falls between the two.
 // A finished job's visit is in the past.
 const raw=n%11===0?null:dayOffset(today,(n*17)%47-25);
 const due=raw===null?null:raw<=createdDay?dayOffset(createdDay,2+n%5):raw;
 const status=fixtureStatus(n),finished=status==='done'||status==='cancelled';
 let visitDay=dayOffset(due??today,-(n%3));
 if(visitDay<=createdDay)visitDay=dayOffset(createdDay,1);
 if(finished&&visitDay>=today)visitDay=dayOffset(today,-1-(n%3));
 const visit=status==='open'?null:scheduledInstant(visitDay,timezone,[9,11,14,16][n%4]);
 return {created,due,visit,updated:new Date(created.getTime()+2*86400000+((n*23)%180)*60000)};
}
type FixtureIds=typeof ids;
export async function populateFixture(client:PoolClient,ids:FixtureIds,siteId:(n:number)=>string,orderId:(n:number)=>string,demo=false,supplierSandbox=false) {
 const prefix=demo?ids.ridgeline+':':''; // Supplier references and event IDs stay unique across sandboxes.
  for (const [id,name] of ([[ids.imran,'Imran'],[ids.sam,'Sam'],[ids.pranav,'Pranav'],[ids.omar,'Omar'],[ids.ravi,'Ravi'],[ids.nabil,'Nabil'],[ids.kevin,'Kevin'],[ids.faisal,'Faisal'],...(demo?[]:[[ids.summitAdmin,'Alex']])])) {
   await client.query('INSERT INTO users(id,name,email,is_demo,demo_workspace_id,demo_persona) VALUES($1,$2,$3,$4,$5,$6)',[id,name,(demo||supplierSandbox)?`${name.toLowerCase()}.${ids.ridgeline}@demo.groundwork.invalid`:`${name.toLowerCase()}@${name==='Alex'?'summit':'ridgeline'}.demo`,(demo||supplierSandbox),(demo||supplierSandbox)?(name==='Alex'?ids.summit:ids.ridgeline):null,(demo||supplierSandbox)?(name==='Alex'?'imran':name.toLowerCase()):null]);
  }
  await client.query("SELECT set_config('app.user_id',$1,true)",[ids.imran]);
  if(!demo) await client.query("INSERT INTO workspaces(id,name,is_demo,demo_expires_at,country,region,currency) VALUES($1,$2,$5,CASE WHEN $5 THEN now()+interval '24 hours' END,'AE','Dubai','AED'),($3,$4,$5,CASE WHEN $5 THEN now()+interval '24 hours' END,'AE','Abu Dhabi','AED')",[ids.ridgeline,'Ridgeline Facility Services',ids.summit,'Summit Property Care',supplierSandbox]);
  // Fictional UAE client records (the demo workspace is in the UAE): unallocated 000 numbers, .example mail domains.
  const clientRecords:[string,string,string,string,string,string,string,string,string,string,string|null][]=[
   [ids.harbor,ids.ridgeline,'Harbor & Pine Coworking','Pranav Menon','+971500000142','accounts@harborpine.example','Pine House, Office 1204','Al Marsa Street','Dubai Marina','Dubai','Monthly maintenance retainer. Put the PO number on every invoice.'],
   [ids.northgate,ids.ridgeline,'Northgate Self Storage','Omar Al Mansoori','+97140000198','facilities@northgate.example','Northgate Logistics Centre, Unit 7','Street 21','Al Quoz Industrial Area 3','Dubai','Warehouse work only between 7 am and 3 pm.'],
   [ids.larkspur,ids.ridgeline,'Larkspur Coworking Studio','Laith Haddad','+97140000172','hello@larkspur.example','Larkspur Studio, Floor 3','Al Khan Street','Al Majaz 3','Sharjah',null],
   ...(demo?[]:[[ids.summitClient,ids.summit,'Juniper Business Park','Rashid Al Nuaimi','+97140000145','estates@juniper.example','Juniper Tower, Floor 18','Hamdan Bin Mohammed Street','Al Danah','Abu Dhabi',null] as [string,string,string,string,string,string,string,string,string,string,string|null]])];
  for (const [id,ws,name,contact,phone,email,building,street,area,city,notes] of clientRecords) await client.query('INSERT INTO clients(id,workspace_id,name,contact_name,phone,email,billing_building,billing_street,billing_area,billing_city,billing_region,notes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[id,ws,name,contact,phone,email,building,street,area,city,city,notes]);
  // Insert final persona roles directly: setup must not emit an Imran "changed your roles" notice.
  // Nabil is office staff; Kevin is facility staff at Harbor & Pine; Faisal is a household at Northgate.
  for (const [ws,user,role,company] of [[ids.ridgeline,ids.imran,'admin',null],[ids.ridgeline,ids.sam,'staff',null],[ids.ridgeline,ids.ravi,'technician',null],[ids.ridgeline,ids.pranav,'client',ids.harbor],[ids.ridgeline,ids.nabil,'staff',null],[ids.ridgeline,ids.kevin,'client',ids.harbor],[ids.ridgeline,ids.faisal,'client',ids.northgate],[ids.ridgeline,ids.omar,'client',ids.northgate],...(demo?[]:[[ids.summit,ids.summitAdmin,'admin',null]])]) await client.query('INSERT INTO members(workspace_id,user_id,role,client_id,staff_kind,client_kind) VALUES($1,$2,$3,$4,$5,$6)',[ws,user,role,company,user===ids.nabil?'office':null,user===ids.kevin?'office':user===ids.faisal?'household':null]);
  await client.query('UPDATE members SET is_owner=(user_id=$2) WHERE workspace_id=$1',[ids.ridgeline,ids.imran]);
  // The demo company is based in Dubai: UAE emirates, +971 numbers and AED.
  if(demo) await client.query("UPDATE workspaces SET country='AE',region='Dubai',currency='AED' WHERE id=$1",[ids.ridgeline]);
  const names=['Marina Exchange','Pine Terrace','Harbor Annex','Northgate East','Northgate West','Larkspur Loft','Juniper Court'];
  const siteRecords=[
   ['Marina Exchange, Tower B','Al Marsa Street','Dubai Marina','Visitor parking at P2. Sign in at the ground floor security desk with your Emirates ID.','Karim Saleh','+971500000117'],
   ['Pine Terrace, Building 4','Cluster D Road','Jumeirah Lake Towers','Use the loading bay on the lake side. Keys are at reception until 6 pm.','Arif Rahman','+971500000163'],
   ['Harbor Annex, Unit G03','King Salman Bin Abdulaziz Al Saud Street','Dubai Media City','Service lift only for tools and ladders. Book it a day ahead with building management.','Joseph Mathew','+971500000189'],
   ['Warehouse 14','Street 21','Al Quoz Industrial Area 3','The gate code changes monthly. Call the site contact on arrival.','Yousef Qureshi','+971500000124'],
   ['Warehouse 9','Street 4A','Dubai Investments Park 1','Hard hats and safety shoes past the yellow line.','Faisal Al Zaabi','+971500000136'],
   ['Larkspur Loft, Floor 3','Al Khan Street','Al Majaz 3','Street parking only. Ring the studio bell; the door faces the corniche.','Laith Haddad','+97140000172'],
   ['Juniper Court, Block A','Hamdan Bin Mohammed Street','Al Danah','Report to the concierge. Contractor passes are issued at the desk.','Rashid Al Nuaimi','+97140000145'],
  ];
  for (let n=1;n<=(demo?6:7);n++){const [building,address,area,access,contact,phone]=siteRecords[n-1],region=n===6?'Sharjah':n===7?'Abu Dhabi':'Dubai';await client.query('INSERT INTO sites(id,workspace_id,client_id,name,address,building,area,region,access_notes,contact_name,contact_phone) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[siteId(n),n===7?ids.summit:ids.ridgeline,n<=3?ids.harbor:n<=5?ids.northgate:n===6?ids.larkspur:ids.summitClient,names[n-1],address,building,area,region,access,contact,phone]);}
  const tasks=DEMO_JOB_TITLES;
  const priorities=['low','normal','high','urgent'];
  await client.query("UPDATE workspaces SET visit_charge=150,visit_charge_regions='{\"Sharjah\":200}',visit_charge_sample=true WHERE id=$1",[ids.ridgeline]);
  // Sample setup, not a user change: keep it out of History.
  await client.query("DELETE FROM audit_log WHERE workspace_id=$1 AND entity='workspaces'",[ids.ridgeline]);
  const timezone=(await client.query('SELECT timezone FROM workspaces WHERE id=$1',[ids.ridgeline])).rows[0].timezone;
  const today=localDate(Date.now(),timezone);
  // Bug 101: rows are collected per acting person and inserted with one statement per table,
  // so a sandbox costs a few dozen statements instead of about 300. History still names who did each change.
  type Batch={orders:unknown[];events:unknown[];comments:unknown[];supplier:unknown[]};
  const batches=new Map<string,Batch>();
  for(let n=1;n<=(demo?60:66);n++) {
   const summit=n>60; const site=summit?7:((n-1)%5)+1;
   const ws=summit?ids.summit:ids.ridgeline; const company=summit?ids.summitClient:site<=3?ids.harbor:ids.northgate; const actor=summit?ids.summitAdmin:n%3===0?ids.sam:ids.imran;
   const batch=batches.get(actor)??{orders:[],events:[],comments:[],supplier:[]};batches.set(actor,batch);
   const dates=fixtureDates(n,today,timezone);
   // Existing Harbor jobs retain their people and titles; their response clock starts near build time.
   if(n===1||n===7){dates.created=new Date(Date.now()-(n===1?3.5:5)*3600000);dates.updated=new Date(dates.created.getTime()+2*3600000);if(dates.due&&dates.due<today)dates.due=dayOffset(today,n===1?1:2);if(dates.visit&&dates.visit<dates.created.toISOString())dates.visit=scheduledInstant(today,timezone,16);}
   const assigned=summit?ids.summitAdmin:[ids.sam,ids.imran,null,ids.ravi,ids.sam,ids.ravi,null][(n-1)%7];
   const title=tasks[(n-1)%tasks.length];
   {const row=[orderId(n),ws,company,siteId(site),title,demoJobDescription(n),fixtureStatus(n),n===1?'low':priorities[(n*7+Math.floor(n/5))%4],assigned,dates.visit,dates.due,summit?n-60:n,n===1?'QA-1001':null,actor,dates.created,dates.updated];batch.orders.push(Object.fromEntries('id,workspace_id,client_id,site_id,title,description,status,priority,assignee_id,scheduled_for,due_on,order_number,external_ref,created_by,created_at,updated_at'.split(',').map((k,i)=>[k,row[i]])));}
   const history: {kind:string;body:string;details:Record<string,unknown>}[]=[];
   const finalStatus=fixtureStatus(n);
   const stages=finalStatus==='open'?[]:finalStatus==='cancelled'?['scheduled','cancelled']:finalStatus==='scheduled'?['scheduled']:finalStatus==='in_progress'?['scheduled','in_progress']:finalStatus==='waiting_on_parts'?['scheduled','in_progress','waiting_on_parts']:['scheduled','in_progress','done'];
   for(const [index,to_status] of stages.entries())history.push({kind:'status_changed',body:'Status updated',details:{from_status:stages[index-1]??'open',to_status}});
   for(const [index,event] of history.entries())batch.events.push({workspace_id:ws,client_id:company,work_order_id:orderId(n),actor_id:actor,kind:event.kind,body:event.body,details:event.details,created_at:new Date(dates.created.getTime()+(index+1)*7200000)});
   if(n<=18) for(const [index,visibility] of ['client','internal'].entries()) batch.comments.push({workspace_id:ws,client_id:company,work_order_id:orderId(n),body:DEMO_JOB_COMMENTS[visibility as keyof typeof DEMO_JOB_COMMENTS],visibility,author_id:actor,created_at:new Date(dates.updated.getTime()-(2-index)*3600000)});
   if(n<=4) batch.supplier.push({workspace_id:ws,work_order_id:orderId(n),cobalt_ref:`${prefix}COBALT-DEMO-${n}`});
  }
  for(const [actor,batch] of batches){
   await client.query("SELECT set_config('app.user_id',$1,true)",[actor]);
   await client.query(`INSERT INTO work_orders(id,workspace_id,client_id,site_id,title,description,status,priority,assignee_id,scheduled_for,due_on,order_number,external_ref,created_by,created_at,updated_at)
    SELECT id,workspace_id,client_id,site_id,title,description,status,priority,assignee_id,scheduled_for,due_on,order_number,external_ref,created_by,created_at,updated_at
    FROM jsonb_to_recordset($1::jsonb) AS x(id uuid,workspace_id uuid,client_id uuid,site_id uuid,title text,description text,status work_order_status,priority work_order_priority,assignee_id uuid,scheduled_for timestamptz,due_on date,order_number int,external_ref text,created_by uuid,created_at timestamptz,updated_at timestamptz)`,[JSON.stringify(batch.orders)]);
   if(batch.events.length)await client.query(`INSERT INTO work_order_events(workspace_id,client_id,work_order_id,actor_id,kind,body,details,created_at)
    SELECT workspace_id,client_id,work_order_id,actor_id,kind,body,details,created_at FROM jsonb_to_recordset($1::jsonb) AS x(workspace_id uuid,client_id uuid,work_order_id uuid,actor_id uuid,kind text,body text,details jsonb,created_at timestamptz)`,[JSON.stringify(batch.events)]);
   if(batch.comments.length)await client.query(`INSERT INTO comments(workspace_id,client_id,work_order_id,body,visibility,author_id,created_at)
    SELECT workspace_id,client_id,work_order_id,body,visibility,author_id,created_at FROM jsonb_to_recordset($1::jsonb) AS x(workspace_id uuid,client_id uuid,work_order_id uuid,body text,visibility text,author_id uuid,created_at timestamptz)`,[JSON.stringify(batch.comments)]);
   if(batch.supplier.length)await client.query(`INSERT INTO supplier_orders(workspace_id,work_order_id,cobalt_ref)
    SELECT workspace_id,work_order_id,cobalt_ref FROM jsonb_to_recordset($1::jsonb) AS x(workspace_id uuid,work_order_id uuid,cobalt_ref text)`,[JSON.stringify(batch.supplier)]);
  }
  await client.query("UPDATE work_orders SET tenant_unit='1204',tenant_name='Hassan',tenant_phone='+971 50 000 1204' WHERE id=$1",[orderId(1)]);
  // Trades and areas so assigning by trade and area shows real matches in the demo.
  await client.query(`UPDATE work_orders SET trade=CASE WHEN title ~* '(leak|pipe|drain|water|toilet|tap)' THEN 'plumbing' WHEN title ~* '(\\mac\\M|air con|cool|hvac|chiller)' THEN 'ac' WHEN title ~* '(light|power|socket|electric|breaker)' THEN 'electrical' WHEN title ~* '(door|cabinet|wood)' THEN 'carpentry' WHEN title ~* 'paint' THEN 'painting' WHEN title ~* 'clean' THEN 'cleaning' ELSE (ARRAY['plumbing','ac','electrical','general'])[1+(order_number%4)] END WHERE workspace_id=$1`,[ids.ridgeline]);
  const areas=siteRecords.map(s=>s[2]);
  await client.query("UPDATE members SET trades='{plumbing,ac}', areas=$3 WHERE workspace_id=$1 AND user_id=$2",[ids.ridgeline,ids.ravi,areas.slice(0,3)]);
  await client.query("UPDATE members SET trades='{electrical,general}', areas=$3 WHERE workspace_id=$1 AND user_id=$2",[ids.ridgeline,ids.sam,areas.slice(2,6)]);
  await client.query("SELECT set_config('app.user_id',$1,true)",[ids.imran]);
  // Simulated supplier, part of this portfolio demo: four matching source orders, with
  // one delivered event deliberately absent from the portal receipt ledger.
  await client.query('INSERT INTO cobalt_state(workspace_id,sequence) VALUES($1,6)',[ids.ridgeline]);
  for(let n=1;n<=4;n++) {
   const ref=`${prefix}COBALT-DEMO-${n}`;
   await client.query("INSERT INTO cobalt_orders(workspace_id,work_order_id,cobalt_ref,status) VALUES($1,$2,$3,$4)",[ids.ridgeline,orderId(n),ref,n===4?'delivered':'ordered']);
   await client.query("INSERT INTO cobalt_events(workspace_id,cobalt_ref,event_id,sequence,status) VALUES($1,$2,$3,$4,'ordered')",[ids.ridgeline,ref,`${prefix}demo-ordered-${n}`,n]);
   await client.query("INSERT INTO supplier_events(workspace_id,cobalt_ref,event_id,sequence,status,received_via) VALUES($1,$2,$3,$4,'ordered','webhook')",[ids.ridgeline,ref,`${prefix}demo-ordered-${n}`,n]);
   await client.query('UPDATE supplier_orders SET last_sequence=$3 WHERE workspace_id=$1 AND cobalt_ref=$2',[ids.ridgeline,ref,n]);
  }
  await client.query("INSERT INTO cobalt_events(workspace_id,cobalt_ref,event_id,sequence,status,dropped) VALUES($1,$2,$3,5,'shipped',false),($1,$2,$4,6,'delivered',true)",[ids.ridgeline,prefix+'COBALT-DEMO-4',prefix+'demo-shipped-4',prefix+'demo-delivered-4'].slice(0,4));
  await client.query("INSERT INTO supplier_events(workspace_id,cobalt_ref,event_id,sequence,status,received_via) VALUES($1,$2,$3,5,'shipped','webhook')",[ids.ridgeline,prefix+'COBALT-DEMO-4',prefix+'demo-shipped-4',prefix+'demo-delivered-4'].slice(0,3));
  await client.query("UPDATE supplier_orders SET local_status='shipped',last_sequence=5 WHERE workspace_id=$1 AND cobalt_ref=$2",[ids.ridgeline,prefix+'COBALT-DEMO-4',prefix+'demo-shipped-4',prefix+'demo-delivered-4'].slice(0,2));
  await client.query('INSERT INTO notifications(user_id,workspace_id,kind,entity_id) VALUES($1,$2,$3,$4)',[ids.pranav,ids.ridgeline,'request_created',orderId(1)]);

 if(demo){
 const imp=(await client.query("INSERT INTO imports(workspace_id,filename,row_count,status,created_by) VALUES($1,'sample.csv',1,'queued',$2) RETURNING id",[ids.ridgeline,ids.sam])).rows[0].id;
 await client.query("INSERT INTO import_rows(workspace_id,import_id,row_number,data,queued) VALUES($1,$2,1,$3,true)",[ids.ridgeline,imp,JSON.stringify({title:'Inspect reception lighting',site:'Marina Exchange',client:'Harbor & Pine Coworking',site_id:siteId(1),client_id:ids.harbor,priority:'normal',description:'Two reception downlights flicker after switching on. Check the drivers and replace any failed units.',due_on:dayOffset(today,8),scheduled_for:dayOffset(today,6),external_ref:''})]);
 // Sample company documents, stamped SAMPLE in the name and on the page: two expiring soon, one valid, one expired. Tiny one page PDFs.
 for(const [type,title,issued,expires,who] of [['trade_licence','SAMPLE Trade licence',-345,20,ids.imran],['certificate','SAMPLE Civil Defence certificate',-358,6,ids.imran],['insurance','SAMPLE Public liability insurance',-120,245,ids.sam],['permit','SAMPLE Hot work permit, Marina Exchange',-60,-3,ids.sam]] as const)
  await client.query("INSERT INTO company_documents(workspace_id,doc_type,title,issued_on,expires_on,responsible_id,file_name,mime,bytes,added_by) VALUES($1,$2,$3,$4,$5,$6,$7,'application/pdf',$8,$9)",[ids.ridgeline,type,title,dayOffset(today,issued),dayOffset(today,demo && type==='certificate'?7:expires),who,title.replace(/[^\w]+/g,'-').toLowerCase()+'.pdf',sampleDocumentPdf(`${title}. Sample document, not a real licence.`),ids.imran]);
 // Two more technicians (no sign in) so weekly days off and leave mean something in the demo.
 const extra:string[]=[];
 for(const [name,trades,off] of [['Bilal','{electrical,ac}',[0]],['Anil','{plumbing,general}',[6]]] as const){
  const id=(await client.query("INSERT INTO users(name,email,is_demo,demo_workspace_id,demo_persona) VALUES($1,$2,true,$3,lower($1)) RETURNING id",[name,`${name.toLowerCase()}.${ids.ridgeline}@demo.groundwork.invalid`,ids.ridgeline])).rows[0].id;extra.push(id);
  await client.query("INSERT INTO members(workspace_id,user_id,role,trades,areas,off_days) VALUES($1,$2,'technician',$3,$4,$5)",[ids.ridgeline,id,trades,areas.slice(0,5),off]);
 }
 await client.query("UPDATE members SET off_days='{5}' WHERE workspace_id=$1 AND user_id=$2",[ids.ridgeline,ids.ravi]);
 await client.query("INSERT INTO time_off(workspace_id,user_id,kind,starts_on,ends_on,note,created_by) VALUES($1,$2,'leave',$3,$4,'Family visit',$5),($1,$6,'sick',$7,$7,null,$5)",[ids.ridgeline,extra[1],dayOffset(today,0),dayOffset(today,3),ids.sam,extra[0],dayOffset(today,9)]);
 // Unassigned finished jobs go to the new technicians so everyone has a job count.
 await client.query("UPDATE work_orders SET assignee_id=CASE WHEN order_number%2=0 THEN $2::uuid ELSE $3::uuid END WHERE workspace_id=$1 AND status='done' AND assignee_id IS NULL",[ids.ridgeline,extra[0],extra[1]]);
 // Every booked or started sample job has a technician: Bilal or Anil, never one who is away on the visit day (Anil's leave, Bilal's sick day).
 await client.query(`UPDATE work_orders SET assignee_id=CASE WHEN (scheduled_for AT TIME ZONE $6)::date BETWEEN $4::date AND $4::date+3 THEN $2::uuid WHEN (scheduled_for AT TIME ZONE $6)::date=$5::date THEN $3::uuid WHEN order_number%2=0 THEN $2::uuid ELSE $3::uuid END
  WHERE workspace_id=$1 AND status IN ('scheduled','in_progress','waiting_on_parts') AND assignee_id IS NULL`,[ids.ridgeline,extra[0],extra[1],dayOffset(today,0),dayOffset(today,9),timezone]);
 for(const user of [ids.sam,ids.omar])await client.query("INSERT INTO notifications(user_id,workspace_id,kind,entity_id) VALUES($1,$2,'request_created',$3)",[user,ids.ridgeline,orderId(user===ids.sam?1:4)]);
 }
 // Faisal (household) raised two Northgate requests himself. One Harbor job and one of Faisal's wait for a price answer; one booked visit waits for a confirmation.
 // AI13: each price note matches its own job title, so a price never reads as if it belongs to another job.
 await client.query("UPDATE work_orders SET created_by=$3 WHERE id IN (SELECT id FROM work_orders WHERE workspace_id=$1 AND client_id=$2 AND status NOT IN ('done','cancelled') ORDER BY order_number LIMIT 2)",[ids.ridgeline,ids.northgate,ids.faisal]);
 await client.query("UPDATE work_orders SET quote_amount=CASE WHEN client_id=$2 THEN 850 ELSE 320 END, quote_note=CASE WHEN title ~* 'light' THEN 'New LED light fitting and one hour of work.' WHEN title ~* 'pump' THEN 'New pump motor and two hours of work.' WHEN title ~* 'tap' THEN 'Replace the tap cartridge, parts and labour.' WHEN title ~* 'door' THEN 'New door closer, parts and labour.' WHEN title ~* '(cool|ventilation)' THEN 'Clean the unit and top up the gas.' ELSE 'Parts and labour for this repair.' END, quote_status='pending' WHERE id IN ((SELECT id FROM work_orders WHERE workspace_id=$1 AND client_id=$2 AND status NOT IN ('done','cancelled') ORDER BY order_number LIMIT 1),(SELECT id FROM work_orders WHERE workspace_id=$1 AND created_by=$3 ORDER BY order_number LIMIT 1))",[ids.ridgeline,ids.harbor,ids.faisal]);
 // HOME05 and HOME07: each client persona owns a scheduled visit with Ravi; Pranav and Kevin also a finished one (Faisal's household thread with Ravi stays tied to an open request).
 for(const [person,company,offset] of [[ids.pranav,ids.harbor,0],[ids.kevin,ids.harbor,1],[ids.faisal,ids.northgate,0]] as const){
  for(const state of person===ids.faisal?['scheduled']:['scheduled','done'])await client.query(`UPDATE work_orders SET created_by=$3,assignee_id=$4 WHERE id=(SELECT id FROM work_orders WHERE workspace_id=$1 AND client_id=$2 AND status=$5::work_order_status ORDER BY order_number OFFSET $6 LIMIT 1)`,[ids.ridgeline,company,person,ids.ravi,state,offset]);
 }
 // Job reports on finished work, in the technician's own words, plus one waiting for a part and one the supervisor must decide on.
 await client.query(`UPDATE work_orders SET report_outcome=CASE WHEN order_number%5=0 THEN 'temporary' ELSE 'fixed' END, report_by=assignee_id,
   -- LEARN10: the report is written at the end of the visit (45 to 120 minutes after it starts), so the company history has real visit times.
   report_at=CASE WHEN scheduled_for IS NOT NULL AND scheduled_for<now()-interval '3 hours' THEN scheduled_for+make_interval(mins=>45+(order_number%4)*25) ELSE updated_at END,
   report_problem=CASE WHEN title ~* 'light' THEN 'The light did not turn on.' WHEN title ~* '(tap|pump|drain)' THEN 'Water was leaking.' WHEN title ~* 'door' THEN 'The door did not close by itself.' WHEN title ~* '(cool|ventilation)' THEN 'The room was too warm.' ELSE 'It was broken.' END,
   report_work=CASE WHEN order_number%5=0 THEN 'Made it safe and working for now. A new unit is needed.' WHEN title ~* 'light' THEN 'Changed the driver and the bulb.' WHEN title ~* '(tap|pump|drain)' THEN 'Changed the seal and cleaned the pipe.' WHEN title ~* 'door' THEN 'Set the closer again and tightened the screws.' ELSE 'Fixed it and tested it.' END
   WHERE workspace_id=$1 AND status='done' AND assignee_id IS NOT NULL`,[ids.ridgeline]);
 await client.query(`UPDATE work_orders SET report_outcome='needs_part', report_by=assignee_id, report_at=updated_at, report_problem='The motor is burnt.', report_work='Checked the wiring. The motor must be changed.' WHERE workspace_id=$1 AND status='waiting_on_parts' AND assignee_id IS NOT NULL`,[ids.ridgeline]);
 await client.query(`UPDATE work_orders SET report_outcome='cant_fix', report_by=assignee_id, report_at=updated_at, report_problem='The wall behind it is wet.', report_work='Looked at it. This needs a mason first.' WHERE id=(SELECT id FROM work_orders WHERE workspace_id=$1 AND status='in_progress' AND assignee_id=$2 ORDER BY order_number LIMIT 1)`,[ids.ridgeline,ids.ravi]);
 // Harbor & Pine has a maintenance contract: two finished jobs are covered by it, one was paid, the rest are to bill.
 await client.query("UPDATE clients SET contract_visits=12, contract_response_hours=4, contract_ends_on=$3 WHERE workspace_id=$1 AND id=$2",[ids.ridgeline,ids.harbor,dayOffset(today,170)]);
 await client.query(`UPDATE work_orders SET payment_status=CASE WHEN r<=2 THEN 'contract' ELSE 'paid' END FROM (SELECT id, row_number() OVER (ORDER BY order_number) r FROM work_orders WHERE workspace_id=$1 AND client_id=$2 AND status='done') d WHERE work_orders.id=d.id AND d.r<=3`,[ids.ridgeline,ids.harbor]);
 // Recorded receipts and supplier costs support the overview with the same jobs and contract shown elsewhere.
 await client.query("UPDATE work_orders SET quote_amount=480,quote_status='approved',quote_note='Parts and labour for the completed repair.' WHERE workspace_id=$1 AND payment_status='paid' AND status='done'",[ids.ridgeline]);
 await client.query("INSERT INTO workspace_money(workspace_id,direction,amount,currency,note,created_by) VALUES($1,'in',7200,'AED','Harbor and Pine annual maintenance contract payment',$2)",[ids.ridgeline,ids.imran]);
 const supplierCosts=[145,90,220,360];
 for(const [index,amount] of supplierCosts.entries())await client.query("INSERT INTO workspace_money(workspace_id,direction,amount,currency,note,created_by) VALUES($1,'out',$2,'AED',$3,$4)",[ids.ridgeline,amount,`Cobalt parts for job #${index+1}`,ids.imran]);
 // Decision log: two past agent actions with a why note; the second was undone by its owner.
 const past=(await client.query("SELECT id,order_number,title,assignee_id,priority FROM work_orders WHERE workspace_id=$1 AND status IN ('open','scheduled') ORDER BY order_number LIMIT 2",[ids.ridgeline])).rows;
 if(past.length===2){
  await client.query(`INSERT INTO assistant_actions(workspace_id,user_id,tool,args,summary,why,before,consumed_at,outcome,expires_at) VALUES
   ($1,$2,'set_priority',$3,$4,'The client said water is reaching the corridor, so it should go first.',$5,now()-interval '3 hours','done',now()-interval '3 hours'),
   ($1,$2,'set_priority',$6,$7,'You asked me to move it down because the client is away this week.',$8,now()-interval '1 day','done',now()-interval '1 day')`,
   [ids.ridgeline,ids.imran,JSON.stringify({id:past[0].id,priority:'high'}),`Change priority for job #${past[0].order_number} ${past[0].title}: ${past[0].priority} to high`,JSON.stringify({id:past[0].id,priority:past[0].priority,status:'open'}),
    JSON.stringify({id:past[1].id,priority:'low'}),`Change priority for job #${past[1].order_number} ${past[1].title}: ${past[1].priority} to low`,JSON.stringify({id:past[1].id,priority:past[1].priority,status:'open'})]);
  await client.query("UPDATE assistant_actions SET undone_at=now()-interval '20 hours', undone_by=$2 WHERE workspace_id=$1 AND consumed_at < now()-interval '20 hours'",[ids.ridgeline,ids.imran]);
 }
 // Creation events are inserted at record creation; updates/comments follow them.
 await client.query("UPDATE notifications n SET created_at=o.updated_at FROM work_orders o WHERE n.workspace_id=$1 AND n.entity_id=o.id",[ids.ridgeline]);
 await client.query("UPDATE audit_log a SET at=o.created_at FROM work_orders o WHERE a.workspace_id=$1 AND a.entity_id=o.id AND a.entity='work_orders' AND a.action='insert'",[ids.ridgeline]);
 await client.query("UPDATE audit_log a SET at=e.created_at FROM work_order_events e WHERE a.workspace_id=$1 AND a.entity_id=e.id AND a.entity='work_order_events'",[ids.ridgeline]);
 await client.query("UPDATE audit_log a SET at=c.created_at FROM comments c WHERE a.workspace_id=$1 AND a.entity_id=c.id AND a.entity='comments'",[ids.ridgeline]);
 // Waiting items so the Suggested and Team space screens are never empty in the demo.
 if(demo){
  const job=(await client.query("SELECT id,client_id,site_id FROM work_orders WHERE workspace_id=$1 AND client_id IS NOT NULL AND site_id IS NOT NULL ORDER BY order_number LIMIT 1",[ids.ridgeline])).rows[0];
  if(job){
   await client.query("INSERT INTO job_suggestions(workspace_id,source,sender_user_id,sender_name,client_id,site_id,from_work_order_id,title,problem,priority) VALUES($1,'technician',$2,'Ravi',$3,$4,$5,'Replace the second pump seal','The pump next to this one is also leaking a little. Better to change the seal before it gets worse.','normal')",[ids.ridgeline,ids.ravi,job.client_id,job.site_id,job.id]);
   await client.query("INSERT INTO job_suggestions(workspace_id,source,sender_name,sender_phone,client_id,site_id,title,problem,priority,preferred_window) VALUES($1,'whatsapp','Kevin','+971 50 000 0142',$2,$3,'Lobby lights flickering','Two lights in the lobby keep flickering since this morning.','high','Tomorrow morning')",[ids.ridgeline,job.client_id,job.site_id]);
  }
  const team=(await client.query("SELECT id FROM conversations WHERE workspace_id=$1 AND kind='team' LIMIT 1",[ids.ridgeline])).rows[0];
  if(team){
   await client.query("SELECT set_config('app.user_id',$1,true)",[ids.imran]);
   await client.query("INSERT INTO messages(workspace_id,conversation_id,sender_id,sender_name,body,created_at) VALUES($1,$2,$3,'Imran','Good morning team. Northgate asked for an early visit today, please check your jobs.',now()-interval '2 hours')",[ids.ridgeline,team.id,ids.imran]);
   await client.query("SELECT set_config('app.user_id',$1,true)",[ids.sam]);
   await client.query("INSERT INTO messages(workspace_id,conversation_id,sender_id,sender_name,body,created_at) VALUES($1,$2,$3,'Sam','On my way. I have the spare filters in the van.',now()-interval '90 minutes')",[ids.ridgeline,team.id,ids.sam]);
   await client.query("SELECT set_config('app.user_id',$1,true)",[ids.imran]);
  }
 }
  // CLIENT05: equipment at two sites, one finished job linked to each so the unit history is not empty. People and job assignments stay as they are.
  await client.query("SELECT set_config('app.user_id',$1,true)",[ids.imran]);
  for(const [site,name,kind,location] of [[1,'Roof AC 1','ac','Roof'],[1,'Roof AC 2','ac','Roof'],[1,'Main panel','panel','Ground floor'],[4,'Water pump','pump','Plant room'],[4,'Office water heater','water_heater','Office kitchen']] as const){
   const asset=(await client.query('INSERT INTO assets(workspace_id,site_id,name,kind,location,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[ids.ridgeline,siteId(site),name,kind,location,ids.imran])).rows[0];
   if(name==='Roof AC 1'||name==='Water pump')await client.query("UPDATE work_orders SET asset_id=$3 WHERE id=(SELECT id FROM work_orders WHERE workspace_id=$1 AND site_id=$2 AND status='done' ORDER BY order_number LIMIT 1)",[ids.ridgeline,siteId(site),asset.id]);
  }
  await client.query(`INSERT INTO agent_words(workspace_id,user_id,phrase,means_kind,means_id,means_text,created_by)
   SELECT $1::uuid,NULL::uuid,'the tower','site',id,name,$2::uuid FROM sites WHERE workspace_id=$1 AND name='Marina Exchange'
   UNION ALL SELECT $1::uuid,NULL::uuid,'big chiller','asset',id,name,$2::uuid FROM assets WHERE workspace_id=$1 AND name='Roof AC 1'`,[ids.ridgeline,ids.imran]);
  await client.query(`INSERT INTO agent_words(workspace_id,user_id,phrase,means_kind,means_id,means_text,created_by)
   SELECT $1,$2,'the annex','site',id,name,$2 FROM sites WHERE workspace_id=$1 AND name='Harbor Annex'`,[ids.ridgeline,ids.ravi]);

  if(demo) {
    await populateProofFixture(client,ids,siteId,orderId,today,timezone);
    await populateFollowUpFixture(client,ids,siteId,today,timezone);
    // Keep a working visit on the workspace day, including when the sample is reset on Friday.
    await client.query('UPDATE members SET off_days=array_remove(off_days,extract(dow FROM $3::date)::smallint) WHERE workspace_id=$1 AND user_id=$2',[ids.ridgeline,ids.ravi,today]);
    await client.query("UPDATE work_orders SET assignee_id=$2,scheduled_for=$3,due_on=$4 WHERE id=$1 AND status='scheduled'",[orderId(2),ids.ravi,scheduledInstant(today,timezone,14),today]);
    await populateDecisionFixture(client,ids,today);
    await populateCompanyMemoryFixture(client,ids);
    await populateNotificationFixture(client,ids);
    await populateIdentityFixture(client,ids);
    await populateCompanyJoiningFixture(client,ids);
    await populateChecklistFixture(client,ids.ridgeline,ids.imran);
    await populateQuoteFixture(client,ids);
    // Bug 28 and the Dec 7 live check: Faisal is a home client with his own household account and one home,
    // Villa 12. He is never part of a company client, so Omar never sees his jobs and he never sees Northgate sites.
    const home=(await client.query(`INSERT INTO clients(workspace_id,name,contact_name,phone,billing_building,billing_street,billing_area,billing_city,billing_region)
      VALUES($1,'Faisal','Faisal','+971500000199','Villa 12','Street 7','Al Barsha South','Dubai','Dubai') RETURNING id`,[ids.ridgeline])).rows[0].id;
    const villa=(await client.query(`INSERT INTO sites(workspace_id,client_id,name,address,building,area,region,access_notes,contact_name,contact_phone)
      VALUES($1,$2,'Villa 12','Street 7','Villa 12','Al Barsha South','Dubai','Ring the gate bell. Parking is in front of the villa.','Faisal','+971500000199') RETURNING id`,[ids.ridgeline,home])).rows[0].id;
    await client.query('UPDATE members SET client_id=$3 WHERE workspace_id=$1 AND user_id=$2',[ids.ridgeline,ids.faisal,home]);
    // One statement, so the job and everything that hangs off it move to his household together.
    await client.query(`WITH mine AS (SELECT id,row_number() OVER (ORDER BY order_number)-1 AS i,
        EXISTS (SELECT 1 FROM job_photos p WHERE p.work_order_id=w.id) AS photos FROM work_orders w WHERE workspace_id=$1 AND created_by=$2),
      titles(i,title,description,trade,note) AS (VALUES
        (0,'Replace washroom tap','The washroom tap will not turn off fully.','plumbing','Replace the tap cartridge, parts and labour.'),
        (1,'Service water pump','The water pump runs all night and the pressure is low.','plumbing','New pump motor and two hours of work.'),
        (2,'Clear courtyard drainage','Water stays in the courtyard after cleaning.','plumbing','Clear the drain and check the flow, parts and labour.'),
        (3,'Service bedroom AC','The bedroom AC does not cool at night.','ac','Parts and labour for this repair.'),
        (4,'Repair entry door closer','The front door slams shut instead of closing slowly.','carpentry','New door closer, parts and labour.')),
      -- His finished job with before and after photos keeps its own story.
      moved AS (UPDATE work_orders w SET client_id=$4,site_id=$3,asset_id=NULL,
          title=CASE WHEN mine.photos THEN w.title ELSE h.title END,description=CASE WHEN mine.photos THEN w.description ELSE h.description END,
          trade=CASE WHEN mine.photos THEN w.trade ELSE h.trade END,quote_note=CASE WHEN w.quote_amount IS NULL OR mine.photos THEN w.quote_note ELSE h.note END
        FROM mine JOIN titles h ON h.i=mine.i%5 WHERE w.id=mine.id RETURNING w.id),
      c1 AS (UPDATE comments SET client_id=$4 WHERE work_order_id IN (SELECT id FROM moved) RETURNING 1),
      c2 AS (UPDATE work_order_events SET client_id=$4 WHERE work_order_id IN (SELECT id FROM moved) RETURNING 1),
      c3 AS (UPDATE job_photos SET client_id=$4 WHERE work_order_id IN (SELECT id FROM moved) RETURNING 1),
      c4 AS (UPDATE job_ratings SET client_id=$4 WHERE work_order_id IN (SELECT id FROM moved) RETURNING 1),
      c5 AS (UPDATE job_prechecks SET client_id=$4 WHERE work_order_id IN (SELECT id FROM moved) RETURNING 1)
      SELECT (SELECT count(*) FROM moved) AS n`,[ids.ridgeline,ids.faisal,villa,home]);
    await tidyDemoStates(client,ids.ridgeline,ids.ravi,home,today,timezone);
    // A private household preview, not a second membership: demo identity rules allow one workspace only.
    await client.query("INSERT INTO idempotency_keys(user_id,scope,key,fingerprint,result) VALUES($1,$2,'household','preview',$3)",[ids.ravi,`household_preview:${ids.ridgeline}`,JSON.stringify({workspace_id:ids.ridgeline,address:'Flat 12, Sample Court',simulated:true})]);
    await client.query("UPDATE users SET phone='+971000000000' WHERE id=$1",[ids.ravi]);
    // Bug 29: building the sample company is not something a person did. Keep the history a visitor can read:
    // jobs created, people assigned, status changes, people added. Drop setup edits and "Imran added Imran".
    await client.query(`DELETE FROM audit_log WHERE workspace_id=$1 AND (
      (entity='work_orders' AND action='update' AND before->>'assignee_id' IS NOT DISTINCT FROM after->>'assignee_id' AND before->>'status' IS NOT DISTINCT FROM after->>'status')
      OR (entity='members' AND action='update')
      OR (entity='members' AND action='insert' AND actor_id::text=after->>'user_id')
      OR (entity IN ('supplier_orders','comments') AND action='update'))`,[ids.ridgeline]);
  }
}
