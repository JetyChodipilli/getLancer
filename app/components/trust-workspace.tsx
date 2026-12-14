'use client';
import ExternalLink from '@/app/components/external-link';

import {WorkspaceFrame,PreviewControls} from './workspace-frame';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {api,accountApi,ApiError} from '@/lib/api';
import {availabilityLabel,label} from '@/lib/catalog';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import MoreRecords,{type PageInfo} from './more-records';

type Project={id:string;title:string;repository_url:string|null;demo_health:string;demo_checked_at:string|null;verification_status:string|null;challenge?:string;expires_at?:string;reason?:string};
type Award={inquiry_id:string;reason:string;created_at:string};
type Verified={product_id:string;title:string;repository_url:string};
type Verification=Verified&{challenge:string};
type Outcome={id:string;display_name:string;title:string};
const trustKeys={projects:'id',awards:'inquiry_id',verified:'product_id',verifications:'product_id',eligibleOutcomes:'id'} as const;
type TrustCollection=keyof typeof trustKeys;
type TrustPages=Partial<Record<TrustCollection,PageInfo>>;
type Data={publishingCapacity?:import('@/lib/publishing').ProjectCapacity;profile:{availability_status:string;booked_until:string|null;availability_confirmed_at:string|null};activeSlotLimit:number;projects:Project[];awards:Award[];pages?:TrustPages};
type Queue={verified?:Verified[];verifications:Verification[];eligibleOutcomes:Outcome[];pages?:TrustPages};
const emptyQueue=():Queue=>({verified:[],verifications:[],eligibleOutcomes:[]});
export function trustCollectionPage(response:unknown,collection:TrustCollection,expectedPage:number):PageInfo{
 const data=response as ({pages?:TrustPages}&Partial<Record<TrustCollection,unknown>>)|null;
 const page=data?.pages?.[collection],items=data?.[collection];
 if(!page||!Array.isArray(items)||page.page!==expectedPage||!Number.isInteger(page.size)||page.size!<1||page.size!>100||typeof page.hasMore!=='boolean'||items.length>page.size!||items.some(row=>!row||typeof row!=='object'||typeof row[trustKeys[collection]]!=='string'||!row[trustKeys[collection]]))
  throw new Error('Trust records could not be verified. Please retry.');
 return page;
}
export function appendTrustRecords<T extends object>(current:T[],items:T[],key:string):T[]{
 const records=new Map(current.map(row=>[(row as Record<string,unknown>)[key],row]));
 for(const row of items)records.set((row as Record<string,unknown>)[key],row);
 return Array.from(records.values());
}
const sample:Data={profile:{availability_status:'AVAILABLE_NOW',booked_until:null,availability_confirmed_at:null},activeSlotLimit:3,projects:[{id:'stockroom',title:'Stockroom',repository_url:'https://github.com/example/stockroom',demo_health:'UNKNOWN',demo_checked_at:null,verification_status:null},{id:'booklane',title:'Booklane',repository_url:null,demo_health:'UNKNOWN',demo_checked_at:null,verification_status:null}],awards:[]};
const date=(value:string|null|undefined)=>value?new Date(value).toLocaleDateString():'Not yet confirmed';
type TrustTab='availability'|'evidence'|'capacity'|'review';
function trustTab(value:string|null):TrustTab{
 switch(value){
  case 'evidence':case 'capacity':case 'review':return value;
  default:return 'availability';
 }
}

export default function TrustWorkspace({demo=false}:{demo?:boolean}){
 const [data,setData]=useState<Data|null>(demo?sample:null),[queue,setQueue]=useState<Queue>(emptyQueue),[admin,setAdmin]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0),[error,setError]=useState(''),[message,setMessage]=useState('');
 const generation=useRef(0),mounted=useRef(true),mutating=useRef(false),account=useRef<{id:string;admin:boolean}|null>(null);
 const request=useCallback((path:string,init?:RequestInit)=>accountApi(account.current?.id,path,init),[]);
 const [status,setStatus]=useState('AVAILABLE_NOW'),[until,setUntil]=useState('');
 const [tab,setTab]=useState<TrustTab>('availability');
 const memberTab=useRef<Exclude<TrustTab,'review'>>('availability');
 const tools=useRef<HTMLDivElement>(null);
 const activeTab=admin&&!demo?'review':!admin&&tab==='review'?'availability':tab;
 useEffect(()=>{
  const syncTab=()=>{
   const current=trustTab(new URLSearchParams(window.location.search).get('tab'));
   if(demo&&current==='review')setAdmin(true);
   if(current!=='review')memberTab.current=current;
   setTab(current);
  };
  const frame=requestAnimationFrame(syncTab);
  window.addEventListener('popstate',syncTab);
  return()=>{cancelAnimationFrame(frame);window.removeEventListener('popstate',syncTab);};
 },[demo]);
 function chooseTab(value:string){
  const next=trustTab(value);
  if(next!=='review')memberTab.current=next;
  setTab(next);
  const url=new URL(window.location.href);
  if(url.searchParams.get('tab')===next)return;
  url.searchParams.set('tab',next);
  window.history.pushState(window.history.state,'',url);
 }
 function openMemberTool(next:Exclude<TrustTab,'review'>){
  chooseTab(next);
  tools.current?.querySelector<HTMLElement>('[data-trust-tab="'+next+'"]')?.focus();
 }
 const denied=useCallback((problem:unknown)=>{if(problem instanceof ApiError&&[401,403,404].includes(problem.status)){generation.current++;account.current=null;setData(null);setQueue(emptyQueue());setAdmin(false);setLoading(false);setRevision(value=>value+1)}},[]);
 const load=useCallback(async()=>{
  const current=++generation.current;setLoading(true);setError('');setMessage('');
  try{
   const me=await api('/me'),isAdmin=me.roles.includes('ADMIN');
   if(!mounted.current||current!==generation.current)return false;
   if(account.current&&account.current.id!==me.id){denied(new ApiError('Your account changed. Reload trust details.','ACCOUNT_CHANGED',401));setError('Your account changed. Reload trust details.');return false;}
   if(account.current&&account.current.admin!==isAdmin){
    setData(null);
    setQueue(emptyQueue());
    setAdmin(false);
   }
   const response=await accountApi(me.id,isAdmin?'/admin/trust':'/developer/trust');
   if(!mounted.current||current!==generation.current)return false;
   for(const collection of (isAdmin?['verified','verifications','eligibleOutcomes']:['projects','awards']) as TrustCollection[])trustCollectionPage(response,collection,0);
   account.current={id:me.id,admin:isAdmin};setAdmin(isAdmin);setQueue(isAdmin?response:emptyQueue());
   setData(isAdmin?{profile:{availability_status:'NOT_ACCEPTING',booked_until:null,availability_confirmed_at:null},activeSlotLimit:0,projects:[],awards:[]}:response);
   if(!isAdmin){setStatus(response.profile.availability_status);setUntil(response.profile.booked_until||'')}
   setRevision(value=>value+1);return true;
  }catch(e){if(mounted.current&&current===generation.current){denied(e);setError((e as Error).message)}return false}
  finally{if(mounted.current&&current===generation.current)setLoading(false)}
 },[denied]);
 // Start browser account loading after hydration; cancellation prevents a Strict Mode replay from starting a stale request.
 useEffect(()=>{let active=true;mounted.current=true;queueMicrotask(()=>{if(active&&!demo)void load()});return()=>{active=false;mounted.current=false;generation.current++}},[demo,load]);
 const pageRequest=useCallback(async(path:string)=>{
  const current=generation.current;
  try{const response=await request(path);if(!mounted.current||current!==generation.current)throw new Error('Trust details changed. Please load this page again.');const params=new URLSearchParams(path.split('?')[1]);trustCollectionPage(response,params.get('collection') as TrustCollection,Number(params.get('page')));return response}
  catch(e){if(mounted.current&&current===generation.current){denied(e);if(e instanceof ApiError&&[401,403,404].includes(e.status))setError(e.message)}throw e}
 },[denied,request]);
 function ownerMore(collection:'projects'|'awards',title:string){
  const page=data?.pages?.[collection];
  return !demo&&!busy&&!loading&&page&&<MoreRecords<Project|Award> key={collection+':'+revision} path={'/developer/trust?collection='+collection} collection={collection} firstPage={page} request={pageRequest} label={title} onItems={items=>setData(current=>current?{...current,[collection]:appendTrustRecords<Project|Award>(current[collection],items,collection==='projects'?'id':'inquiry_id')}:current)} onPage={value=>setData(current=>current?{...current,pages:{...current.pages,[collection]:{...current.pages?.[collection],...value}}}:current)}/>;
 }
 function queueMore(collection:'verified'|'verifications'|'eligibleOutcomes',title:string){
  const page=queue.pages?.[collection];
  return !demo&&!busy&&!loading&&page&&<MoreRecords<Verified|Verification|Outcome> key={collection+':'+revision} path={'/admin/trust?collection='+collection} collection={collection} firstPage={page} request={pageRequest} label={title} onItems={items=>setQueue(current=>({...current,[collection]:appendTrustRecords<Verified|Verification|Outcome>(current[collection]||[],items,collection==='eligibleOutcomes'?'id':'product_id')}))} onPage={value=>setQueue(current=>({...current,pages:{...current.pages,[collection]:{...current.pages?.[collection],...value}}}))}/>;
 }
 async function run(action:()=>Promise<void>){
  if(mutating.current)return;mutating.current=true;const current=++generation.current;setBusy(true);setError('');setMessage('');
  try{await action();if(!mounted.current||current!==generation.current)return;if(!demo&&!await load())return;setMessage(demo?'Simulation updated. No live account or external service changed.':'Your changes have been saved.')}
  catch(e){if(mounted.current&&current===generation.current){denied(e);setError((e as Error).message)}}
  finally{mutating.current=false;if(mounted.current)setBusy(false)}
 }
 async function decision(id:string,action:string,reason:string){await run(async()=>{if(demo){setData(old=>old&&({...old,projects:old.projects.map(p=>p.id===id?{...p,verification_status:action==='approve'?'VERIFIED':'REJECTED',reason}:p)}));setQueue(old=>({...old,verifications:old.verifications.filter(v=>v.product_id!==id)}));}else await request('/admin/verifications/'+id+'/'+action,{method:'POST',body:JSON.stringify({reason})});});}
 const reviewing=admin&&activeTab==='review';
 const verifiedCount=data?.projects.filter(project=>project.verification_status==='VERIFIED').length??0;
 const latestDemoCheck=data?.projects.reduce<string|null>((latest,project)=>{
  const checked=project.demo_checked_at;
  return checked&&(!latest||Date.parse(checked)>Date.parse(latest))?checked:latest;
 },null);
 const capacity=data?.publishingCapacity?.limit??(data?.activeSlotLimit?6+Math.max(0,data.activeSlotLimit-3):0);
 return <WorkspaceFrame section="trust" preview={demo} className="trust-workspace" title="Trust & availability" description="Keep your availability current, show evidence and help clients choose confidently.">
 {demo&&<PreviewControls title="Trust & availability preview" note="Sample records reset when you leave this page. These controls never change a live account."><button className="button" onClick={()=>{setAdmin(!admin);chooseTab(admin?memberTab.current:'review');}}>{admin?'View as builder':'Preview administrator tools'}</button></PreviewControls>}
 {error&&<p className="error" role="alert">{error} {!data&&<Link className="link" href="/login">Log in</Link>} {!demo&&<button type="button" className="link" disabled={loading||busy} onClick={()=>void load()}>Retry trust details</button>}</p>}{message&&<p className="success" role="status" aria-atomic="true">{message}</p>}
 {!data&&!error&&<p role="status">Loading trust details…</p>}
 {data&&<>
 <section aria-labelledby="trust-overview-heading" className="panel">
  <h2 id="trust-overview-heading">{reviewing?'Review overview':'Trust overview'}</h2>
  {reviewing
   ?<p className="muted">Review repository control and award capacity for eligible client-confirmed completions.</p>
   :<div className="flex flex-wrap gap-x-6 gap-y-4">
    <section className="flex min-w-0 grow basis-52 flex-col items-start gap-2" aria-labelledby="trust-availability-summary">
     <h3 id="trust-availability-summary">Availability you control</h3>
     <strong>{availabilityLabel(data.profile.availability_status,data.profile.booked_until?date(data.profile.booked_until):undefined)}</strong>
     <p className="muted mb-2">Set when you can take on client work.</p>
     <button type="button" className="button mt-auto" onClick={()=>openMemberTool('availability')}>Update availability</button>
    </section>
    <section className="flex min-w-0 grow basis-52 flex-col items-start gap-2" aria-labelledby="trust-proof-summary">
     <h3 id="trust-proof-summary">Platform-reviewed project proof</h3>
     <strong>Verified repositories: {verifiedCount}</strong>
     <p className="muted mb-2">{latestDemoCheck?'Most recent live link check: '+date(latestDemoCheck)+'.':'No live link checks recorded.'} Based on loaded projects.</p>
     <button type="button" className="button mt-auto" onClick={()=>openMemberTool('evidence')}>View project evidence</button>
    </section>
    <section className="flex min-w-0 grow basis-52 flex-col items-start gap-2" aria-labelledby="trust-capacity-summary">
     <h3 id="trust-capacity-summary">Earned publishing capacity</h3>
     <strong>{capacity} project slots total</strong>
     <p className="muted mb-2">Admins can award extra slots for client-confirmed work.</p>
     <button type="button" className="button mt-auto" onClick={()=>openMemberTool('capacity')}>View earned capacity</button>
    </section>
   </div>}
 </section>
 <Tabs value={activeTab} onValueChange={chooseTab}>
  <TabsList ref={tools} className="studio-tabs" variant="line" aria-label="Trust tools">
   {(!admin||demo)&&<><TabsTrigger value="availability" data-trust-tab="availability">Availability</TabsTrigger><TabsTrigger value="evidence" data-trust-tab="evidence">Project evidence</TabsTrigger><TabsTrigger value="capacity" data-trust-tab="capacity">Earned capacity</TabsTrigger></>}
   {admin&&<TabsTrigger value="review">Administrator review</TabsTrigger>}
  </TabsList>
  <TabsContent value="availability">
   <section className="trust-split" aria-labelledby="trust-availability-heading">
    <form className="form panel" onSubmit={event=>{
     event.preventDefault();
     void run(async()=>{
      if(demo)setData(current=>current&&({...current,profile:{availability_status:status,booked_until:status==='BOOKED_UNTIL'?until:null,availability_confirmed_at:new Date().toISOString()}}));
      else await request('/developer/availability',{method:'PUT',body:JSON.stringify({status,bookedUntil:until})});
     });
    }}>
     <h2 id="trust-availability-heading">Ready for your next project?</h2>
     <p>Tell clients when you can start work. Showcase slots are managed separately.</p>
     <label htmlFor="availability-status">Current availability</label>
     <select id="availability-status" value={status} onChange={event=>setStatus(event.target.value)}>
      {['AVAILABLE_NOW','ONE_SLOT_LEFT','LIMITED','BOOKED_UNTIL','NOT_ACCEPTING'].map(option=><option key={option} value={option}>{label(option)}</option>)}
     </select>
     {status==='BOOKED_UNTIL'&&<>
      <label htmlFor="booked-until">Booked until</label>
      <input id="booked-until" type="date" required min={new Date().toISOString().slice(0,10)} value={until} onChange={event=>setUntil(event.target.value)}/>
     </>}
     <button disabled={busy} className="button primary">{busy?'Saving…':'Confirm availability'}</button>
     <p className="muted">Last confirmed: {date(data.profile.availability_confirmed_at)}</p>
    </form>
    <div>
     <h3>Response reliability</h3>
     <p className="muted">getLancer calculates your response statistics after you reach the minimum number of qualified inquiries. The calculation uses confirmed inquiries that are eligible for reporting.</p>
    </div>
   </section>
  </TabsContent>
 <TabsContent value="evidence"><h2>Evidence, with clear boundaries.</h2><p className="muted">Repository review checks your demonstrated control of one repository. Demo health records reachability, not ownership, security or uptime guarantees.</p>{!data.projects.length&&<p className="empty">Create a showcase to add repository evidence.</p>}{data.projects.map(p=><article className="trust-project panel" key={p.id}><div><h3>{p.title}</h3><p>Repository: {label(p.verification_status||'NOT_REQUESTED')}</p><p className="muted">Demo: {label(p.demo_health)} · {p.demo_checked_at?'Last check '+date(p.demo_checked_at):'No check recorded'}</p>{p.reason&&<p>{p.reason}</p>}{p.challenge&&p.verification_status==='PENDING'&&<div className="trust-challenge"><p>Add this exact challenge to your repository README before the administrator reviews it.</p><code>{p.challenge}</code><p className="muted">Expires: {date(p.expires_at)}</p></div>}</div><div className="stack"><button className="button" disabled={busy||!p.repository_url||p.verification_status==='VERIFIED'} onClick={()=>run(async()=>{if(demo){const challenge='getlancer-proof-demo-'+p.id;setData({...data,projects:data.projects.map(x=>x.id===p.id?{...x,challenge,verification_status:'PENDING',expires_at:new Date(Date.now()+604800000).toISOString()}:x)});setQueue(q=>({...q,verifications:[...q.verifications.filter(x=>x.product_id!==p.id),{product_id:p.id,title:p.title,repository_url:p.repository_url!,challenge}]}));}else await request('/developer/products/'+p.id+'/verification',{method:'POST'});})}>Request repository review</button>{!p.repository_url&&<small>Add a GitHub repository in your showcase editor first.</small>}{demo&&<button className="button" disabled={busy} onClick={()=>run(async()=>setData({...data,projects:data.projects.map(x=>x.id===p.id?{...x,demo_health:x.demo_health==='REACHABLE'?'UNREACHABLE':'REACHABLE',demo_checked_at:new Date().toISOString()}:x)}))}>Simulate demo health change</button>}</div></article>)}{ownerMore('projects','Load more project evidence')}</TabsContent>
 <TabsContent value="capacity"><h2>Capacity earned through real outcomes.</h2><p>You have three free regular-project slots and three free college-project slots. Extra purchased or earned project slots can serve either category. Drafts and archives do not use slots. <Link href={(demo?'/preview':'/workspace')+'/slots?pool=PROJECT'}>View capacity and buy extra slots</Link>.</p><p className="muted">Administrators may award capacity after reviewing a client-confirmed completion. Awards are recorded, cannot be duplicated for the same engagement, and do not buy verification or search position.</p>{data.awards.length?data.awards.map(a=><div className="row" key={a.inquiry_id}><strong>+1 showcase slot</strong><p>{a.reason}</p><span>{date(a.created_at)}</span></div>):<div className="empty">No earned-capacity awards yet.</div>}{ownerMore('awards','Load more earned-capacity awards')}</TabsContent>
 {admin&&<TabsContent value="review"><h2>Review evidence</h2><p className="muted">Inspect the exact repository README and challenge. Record what you checked before approving. Do not approve your own work.</p>{!queue.verifications.length&&<p>No repository requests waiting.</p>}{queue.verifications.map(v=><form className="form panel" key={v.product_id} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);decision(v.product_id,String(f.get('action')),String(f.get('reason')));}}><h3>{v.title}</h3><ExternalLink className="link" href={v.repository_url} target="_blank" rel="noopener noreferrer">Inspect repository ↗</ExternalLink><code className="trust-challenge">{v.challenge}</code><label>Review evidence<textarea name="reason" required minLength={10} maxLength={2000}/></label><label>Decision<select name="action"><option value="approve">Approve repository evidence</option><option value="reject">Reject evidence</option></select></label><button className="button primary" disabled={busy}>Save decision</button></form>)}{queueMore('verifications','Load more repository requests')}<h2>Reviewed repository evidence</h2>{(demo?data.projects.filter(p=>p.verification_status==='VERIFIED').map(p=>({product_id:p.id,title:p.title,repository_url:p.repository_url!})):queue.verified||[]).map(v=><form className="form panel" key={'verified-'+v.product_id} onSubmit={e=>{e.preventDefault();decision(v.product_id,'revoke',String(new FormData(e.currentTarget).get('reason')));}}><h3>{v.title}</h3><ExternalLink className="link" href={v.repository_url} target="_blank" rel="noopener noreferrer">Inspect repository ↗</ExternalLink><label>Reason for revoking evidence<textarea name="reason" required minLength={10} maxLength={2000}/></label><p className="muted">This removes the repository-review label. The showcase remains subject to its existing approval status.</p><button className="button danger" disabled={busy}>Revoke repository evidence</button></form>)}{queueMore('verified','Load more reviewed repository evidence')}<h2>Earned capacity review</h2>{demo&&<button className="button" onClick={()=>setQueue(q=>({...q,eligibleOutcomes:[{id:'demo-completion',display_name:'Leah Morgan',title:'Stockroom'}]}))}>Load sample client-confirmed completion</button>}{!queue.eligibleOutcomes.length&&<p>No eligible completions awaiting an award.</p>}{queue.eligibleOutcomes.map(o=><form className="form panel" key={o.id} onSubmit={e=>{e.preventDefault();const reason=String(new FormData(e.currentTarget).get('reason'));run(async()=>{if(demo){if(!data.awards.some(a=>a.inquiry_id===o.id))setData({...data,activeSlotLimit:data.activeSlotLimit+1,awards:[...data.awards,{inquiry_id:o.id,reason,created_at:new Date().toISOString()}]});setQueue(q=>({...q,eligibleOutcomes:q.eligibleOutcomes.filter(x=>x.id!==o.id)}));}else await request('/admin/earned-capacity/'+o.id,{method:'POST',body:JSON.stringify({reason})});});}}><h3>{o.display_name} · {o.title}</h3><label>Award reason<textarea name="reason" required minLength={10} maxLength={2000}/></label><button className="button" disabled={busy}>Award one showcase slot</button></form>)}{queueMore('eligibleOutcomes','Load more eligible completions')}</TabsContent>}
 </Tabs></>}
 </WorkspaceFrame>;
}
