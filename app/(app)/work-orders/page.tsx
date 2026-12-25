import { WorkOrderList } from '../../../components/app/work-order-list';
import { ToApprove } from '../../../components/app/to-approve';
import { InitialResourceProvider } from '../../../components/app/initial-resources';
import { getAppPageData, initialResources } from '../../../lib/server-page-data';
import { listWorkOrders } from '../../../lib/services/work-orders';
import { listClients } from '../../../lib/services/clients';
import { listMembers } from '../../../lib/services/members';
import { listSuggestions } from '../../../lib/services/suggestions';
import { isOffice } from '../../../lib/roles';
import { jobsQuery } from '../../../lib/ui/work-orders';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const app=await getAppPageData(),member=app?.me.memberships[0];
  if((await searchParams).tab==='approve'&&member&&isOffice(member.role))return <ToApprove/>;
  if(!app||!member)return <WorkOrderList/>;
  const query=new URLSearchParams();
  // The tab word is for this page, not a filter for the list.
  for(const [key,value] of Object.entries(await searchParams))for(const item of Array.isArray(value)?value:value===undefined?[]:[value])query.append(key,item);
  const base=`/api/workspaces/${member.workspace_id}`,api=new URLSearchParams(query);
  jobsQuery(api,member.role);
  const resources=await initialResources(app.user,[
    [`${base}/work-orders?${api}`,()=>listWorkOrders(app.user,member.workspace_id,api)],
    ...(isOffice(member?.role)?[[`${base}/clients`,()=>listClients(app.user,member.workspace_id)] as const,[`${base}/members`,()=>listMembers(app.user,member.workspace_id)] as const]:[]),
    // A client's Sent card comes with the page, so it never pops in above the list and pushes it down.
    ...(member.role==='client'?[[`${base}/suggestions`,()=>listSuggestions(app.user,member.workspace_id)] as const]:[]),
  ]);
  return <InitialResourceProvider resources={resources}><WorkOrderList/></InitialResourceProvider>;
}
