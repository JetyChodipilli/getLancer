'use client';
import {useCallback,useEffect,useEffectEvent,useRef,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {Building2,BriefcaseBusiness,Bookmark,Users,Plus,Search,ShieldCheck} from 'lucide-react';
import {api,accountApi,ApiError} from '@/lib/api';
import MoreRecords from './more-records';
import {appendBusinessRecords,businessCollectionRequest} from '@/lib/business';
import {createBusinessDemo} from '@/lib/business-demo';
import type {Business,Brief,BusinessPage,BusinessRequest,BusinessWorkspaceData,Candidate,SavedCandidate,TalentList} from '@/lib/business';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {WorkspaceFrame,PreviewControls,WorkspaceMetrics} from './workspace-frame';
import {Field,TeamForm} from './workspace-form';
import './teams.css';
import './business.css';

const human=(v:string)=>v.toLowerCase().replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
function briefUpdate(brief:Brief,status:Brief['status']){const {title,description,category,technology,budget,timeline,availableOnly,repositoryVerifiedOnly}=brief;return {title,description,category,technology,budget,timeline,availableOnly,repositoryVerifiedOnly,status};}
type Index={items:Business[];invitations:{id:string;businessName:string;status:string}[];itemsPage?:BusinessPage;invitationsPage?:BusinessPage};
function retainPage(fresh:BusinessPage,previous?:BusinessPage):BusinessPage{return previous?{...fresh,page:previous.page,hasMore:(previous.page+1)*fresh.size<fresh.totalItems}:fresh;}
export default function BusinessWorkspace({demo=false}:{demo?:boolean}){
 const [adapter]=useState(()=>demo?createBusinessDemo():null),account=useRef<string|null>(null);
 const request=useCallback<BusinessRequest>((path,init)=>adapter?adapter.request(path,init):accountApi(account.current,path,init),[adapter]);
 const [actor,setActor]=useState('owner'),[me,setMe]=useState<{id:string;roles:string[]}|null>(null),[index,setIndex]=useState<Index>({items:[],invitations:[]}),[selected,setSelected]=useState(''),[workspace,setWorkspace]=useState<BusinessWorkspaceData|null>(null),[briefs,setBriefs]=useState<Brief[]>([]),[briefId,setBriefId]=useState(''),[lists,setLists]=useState<TalentList[]>([]),[listId,setListId]=useState(''),[saved,setSaved]=useState<SavedCandidate[]>([]),[shortlist,setShortlist]=useState<SavedCandidate[]>([]),[matches,setMatches]=useState<Candidate[]>([]),[tab,setTab]=useState('Requests'),[dialog,setDialog]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[working,setBusy]=useState(false),[needsReload,setNeedsReload]=useState(false);
 const busy=working||needsReload,context=useRef(0),writes=useRef({version:0,pending:false,fenced:false,operation:null as symbol|null});
 const setWriteFence=useCallback((value:boolean)=>{writes.current.fenced=value;setNeedsReload(value)},[]);
 const [pages,setPages]=useState<{briefs?:BusinessPage;lists?:BusinessPage;saved?:BusinessPage;shortlist?:BusinessPage}>({});
 const dialogOpener=useRef<HTMLElement|null>(null);function showDialog(value:string,button:HTMLButtonElement){dialogOpener.current=button;setDialog(value)}
 const generation=useRef(0),brief=briefs.find(r=>r.id===briefId),base='/businesses/'+selected,owner=workspace?.myRole==='OWNER';
 function clearPrivate(){generation.current++;context.current++;writes.current.version++;writes.current.pending=false;writes.current.operation=null;account.current=null;setDialog('');setSelected('');setBriefId('');setListId('');setMessage('');setWorkspace(null);setIndex({items:[],invitations:[]});setBriefs([]);setLists([]);setSaved([]);setShortlist([]);setMatches([]);setPages({});setMe(null);setBusy(false);setLoading(false);}
 function denied(problem:unknown){if([401,403,404].includes((problem as {status?:number}).status||0)){setError(problem instanceof Error?problem.message:'Business access is no longer available.');clearPrivate();}}
 async function load(businessId=selected,requestId=briefId,talentId=listId,removed='',updated?:Brief){
  let run=++generation.current,write=writes.current.version,canReconcile=!writes.current.pending;setLoading(true);setError('');
  try{
   const user=await (adapter?.request||api)('/me');if(run!==generation.current)return;
   const sameActor=account.current===user.id;
   if(account.current&&!sameActor){clearPrivate();run=++generation.current;write=writes.current.version;canReconcile=!writes.current.pending;setLoading(true);}
   const read:BusinessRequest=(path,init)=>adapter?adapter.request(path,init):accountApi(user.id,path,init);
   const idx:Index=await read('/businesses');
   if(sameActor&&businessId){idx.items=appendBusinessRecords(idx.items,index.items);idx.itemsPage=retainPage(idx.itemsPage!,index.itemsPage);}
   const b=idx.items.some(b=>b.id===businessId)?businessId:idx.items[0]?.id||'',same=sameActor&&!!b&&b===workspace?.business.id;
   let ws:BusinessWorkspaceData|null=null,rs:Brief[]=[],ls:TalentList[]=[],ss:SavedCandidate[]=[],sh:SavedCandidate[]=[],cs:Candidate[]=[],r='',l='';
   const nextPages:typeof pages={};
   if(b){
    const root='/businesses/'+b,[data,requests,talent]=await Promise.all([read(root),read(root+'/requests'),read(root+'/talent-lists')]);
    ws=data;rs=same?appendBusinessRecords(requests.items,briefs):requests.items;ls=same?appendBusinessRecords(talent.items,lists):talent.items;
    if(updated)rs=rs.map(row=>row.id===updated.id?updated:row);
    nextPages.briefs=retainPage(requests,same?pages.briefs:undefined);nextPages.lists=retainPage(talent,same?pages.lists:undefined);
    if(same){ws!.members=appendBusinessRecords(ws!.members,workspace!.members).filter(m=>m.userId!==removed);ws!.membersPage=retainPage(ws!.membersPage,workspace!.membersPage);ws!.activity=appendBusinessRecords(ws!.activity,workspace!.activity);ws!.activityPage=retainPage(ws!.activityPage,workspace!.activityPage);}
    r=rs.some(x=>x.id===requestId)?requestId:rs[0]?.id||'';l=ls.some(x=>x.id===talentId)?talentId:ls[0]?.id||'';
    if(r){const result=await read(root+'/requests/'+r+'/shortlist');sh=result.items;nextPages.shortlist=result;if(rs.find(x=>x.id===r)?.status==='OPEN')cs=(await read(root+'/requests/'+r+'/matches')).items;}
    if(l){const result=await read(root+'/talent-lists/'+l+'/entries');ss=result.items;nextPages.saved=result;}
   }
   if(run!==generation.current||write!==writes.current.version)return;
   if(canReconcile&&!writes.current.pending)setWriteFence(false);
   account.current=user.id;setMe(user);setIndex(idx);setSelected(b);setWorkspace(ws);setBriefs(rs);setBriefId(r);setLists(ls);setListId(l);setSaved(ss);setShortlist(sh);setMatches(cs);setPages(nextPages);return true;
  }catch(e){if(run===generation.current){setError((e as Error).message);clearPrivate();}return false;}finally{if(run===generation.current)setLoading(false);}
 }
 async function selectBrief(id:string){const run=++generation.current;setBusy(true);setError('');setBriefId(id);setShortlist([]);setMatches([]);try{const [saved,candidates]=await Promise.all([request(base+'/requests/'+id+'/shortlist'),briefs.find(r=>r.id===id)?.status==='OPEN'?request(base+'/requests/'+id+'/matches'):Promise.resolve({items:[]})]);if(run!==generation.current)return;setShortlist(saved.items);setMatches(candidates.items);setPages(p=>({...p,shortlist:saved}));}catch(e){if(run===generation.current){setError((e as Error).message);denied(e);}}finally{if(run===generation.current)setBusy(false);}}
 async function selectList(id:string){const run=++generation.current;setBusy(true);setError('');setListId(id);setSaved([]);try{const result=await request(base+'/talent-lists/'+id+'/entries');if(run!==generation.current)return;setSaved(result.items);setPages(p=>({...p,saved:result}));}catch(e){if(run===generation.current){setError((e as Error).message);denied(e);}}finally{if(run===generation.current)setBusy(false);}}
 const more=<T,>(path:string,page:BusinessPage|undefined,onItems:(rows:T[])=>void,label:string,collection?:string,onPage?:(page:BusinessPage)=>void)=>page&&<BusinessMore<T> key={path+':'+(collection||'items')} path={path} page={page} request={request} collection={collection} onItems={onItems} onPage={onPage} label={label} onDenied={denied}/>;

 const loadForActor = useEffectEvent(() => {
  void load('', '', '');
 });
 useEffect(() => {
  let active = true;
  const generationRef = generation;
  const contextRef = context;
  queueMicrotask(() => {
   if (active) loadForActor();
  });
  return () => {
   active = false;
   generationRef.current++;
   contextRef.current++;
  };
 }, [actor]);
 async function mutate(path:string,body:unknown={},method='POST',confirmation='Business action recorded.'){
  if(writes.current.operation||writes.current.fenced)return false;
  const operation=Symbol('business change'),run=context.current;let saved=false;
  writes.current.operation=operation;writes.current.pending=true;writes.current.version++;generation.current++;setLoading(false);setWriteFence(true);setBusy(true);setError('');setMessage('');
  try{
   const result=await request(path,{method,body:JSON.stringify(body)});
   if(run!==context.current||writes.current.operation!==operation)return false;
   writes.current.pending=false;writes.current.version++;saved=true;
   const updated=path===base+'/requests/'+briefId?result:path===base+'/requests/'+briefId+'/concierge'&&brief?{...brief,conciergeStatus:'REQUESTED'}:undefined;
   const loaded=await load(path==='/businesses'?result.id:selected,path===base+'/requests'?result.id:briefId,path===base+'/talent-lists'?result.id:listId,method==='DELETE'?path.split('/').at(-1):'',updated);
   if(run!==context.current||loaded===undefined)return false;
   if(!loaded)throw new Error('The change was saved, but the workspace could not be refreshed. Retry loading it.');
   setMessage(demo?'Local sample: '+confirmation:confirmation);return result;
  }catch(problem){
   if(run!==context.current||writes.current.operation!==operation)return false;
   writes.current.pending=false;writes.current.version++;
   const status=problem instanceof ApiError?problem.status:Number((problem as {status?:number})?.status);
   if(!saved&&Number.isInteger(status)&&status>=400&&status<500)setWriteFence(false);
   setError(problem instanceof Error?problem.message:'This business change could not be confirmed.');denied(problem);throw problem;
  }finally{if(writes.current.operation===operation){writes.current.operation=null;if(run===context.current)setBusy(false);}}
 }
 const act=(path:string,body:unknown={},method='POST',confirmation='Business action recorded.')=>{void mutate(path,body,method,confirmation).catch(()=>{});};
 async function closeAfter(path:string,method:string,data:unknown){if(path!=='/businesses'&&!workspace)return false;const confirmation=path==='/businesses'?'Business workspace created.':path===base?'Business settings saved.':path.endsWith('/invitations')?'Invitation recorded. Recipient acceptance is still required.':path.endsWith('/talent-lists')?'Talent list created.':method==='POST'?'Project request created.':'Brief saved.';const result=await mutate(path,data,method,confirmation);if(result!==false)setDialog('');return result;}
 const boundAccount=me?.id||null;
 return <WorkspaceFrame section="business" preview={demo} className="business-page" title="Business hiring" description="Shape a private brief, find proven talent and keep your hiring team aligned." actions={workspace&&<button className="button primary" disabled={busy} onClick={event=>showDialog('request',event.currentTarget)}><Plus size={16} aria-hidden="true"/>New project request</button>}>
  {demo&&<PreviewControls title="Interactive business preview"><label className="team-field">Preview actor<select aria-label="Preview actor" value={actor} disabled={busy} onChange={e=>{adapter!.setActor(e.target.value);setActor(e.target.value);setTab('Requests');setDialog('');setMessage('');setWorkspace(null)}}>{adapter!.actors.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label><button className="button" disabled={busy} onClick={()=>{adapter!.reset();adapter!.setActor(actor);setMessage('Sample data reset.');load('','','')}}>Reset sample data</button></PreviewControls>}
  {error&&<p role="alert" className="team-error">{error}</p>}{needsReload&&<p role="status" className="team-notice">Check current business records before another change. <button type="button" className="button" disabled={working||loading} onClick={()=>void load()}>Reload business workspace</button></p>}{message&&<p role="status" className="team-success">{message}</p>}
  {loading?<p role="status">Loading business workspace…</p>:!me?<Empty title="Sign in to your business workspace." description="Use a verified account to create or join a hiring workspace."><Link href="/login" className="button primary">Log in</Link><button className="button" onClick={()=>load()}>Retry</button></Empty>:<>
   {index.invitations.filter(i=>i.status==='PENDING').map(i=><section className="business-invitation" key={i.id}><div><strong>{i.businessName} invited you to join.</strong><p>You’ll have access to private project requests and shared talent lists.</p></div><div className="team-actions"><button disabled={busy} className="button primary" onClick={()=>act('/business-invitations/'+i.id+'/respond',{action:'ACCEPT'})}>Accept invitation</button><button disabled={busy} className="button" onClick={()=>act('/business-invitations/'+i.id+'/respond',{action:'DECLINE'})}>Decline</button></div></section>)}
   {more<Index['invitations'][number]>('/businesses',index.invitationsPage,rows=>setIndex(old=>({...old,invitations:appendBusinessRecords(old.invitations,rows)})),'Load more invitations','invitations',page=>setIndex(old=>({...old,invitationsPage:page})))}
   {me.roles.includes('ADMIN')&&<ConciergePanel key={boundAccount||actor} request={request} demo={demo} onDenied={problem=>{if(boundAccount===account.current)denied(problem);}}/>}
   {!workspace?<Empty title="A shared place to hire." description="Create a business workspace or accept an invitation to collaborate on private briefs and talent lists."/>:<>
     <div className="business-context"><p>Hiring in <strong>{workspace.business.name}</strong></p><a className="link" href="#business-workspace-controls">Workspace controls</a></div>
    <Tabs value={tab} onValueChange={setTab} className="business-tabs studio-tabset"><TabsList className="studio-tabs" aria-label="Business workspace sections">{['Requests','Saved talent','Hiring team','Activity'].map(t=><TabsTrigger key={t} value={t}>{t}</TabsTrigger>)}</TabsList><TabsContent value={tab}>
     {tab==='Requests'&&(!briefs.length?<Empty title="Give your next project a clear start." description="Describe the problem, budget and timeline. Your brief stays private."/>:<div className="business-request-grid">
     <nav className="business-request-nav" aria-label="Private project requests">
      <div className="business-request-list">
       <div className="business-list-heading"><h2>Project requests</h2><span>{briefs.length}</span></div>
       {briefs.map(r=><button key={r.id} type="button" aria-current={r.id===briefId?'true':undefined} className="business-brief-item" disabled={busy} onClick={()=>selectBrief(r.id)}><span className="team-badge">{human(r.status)}</span><strong>{r.title}</strong><span>{r.budget} · {r.timeline}</span></button>)}
      </div>
      <label className="team-field business-request-picker">Project request
       <select value={briefId} disabled={busy} onChange={event=>selectBrief(event.target.value)}>
        {briefs.map(r=><option key={r.id} value={r.id}>{r.title} · {human(r.status)}</option>)}
       </select>
      </label>
      {more<Brief>(base+'/requests',pages.briefs,rows=>setBriefs(old=>appendBusinessRecords(old,rows)),'Load more project requests',undefined,page=>setPages(old=>({...old,briefs:page})))}
     </nav>
     {brief&&<div className="business-request-detail">
     <section className="business-brief-panel">
      <div className="business-section-head"><div><span className="business-kicker">Private project request</span><h2>{brief.title}</h2></div><span className="team-badge">{human(brief.status)}</span></div>
      <div className="business-brief-actions">
       {brief.status==='DRAFT'&&<button className="button primary" disabled={busy} onClick={()=>act(base+'/requests/'+brief.id,briefUpdate(brief,'OPEN'),'PUT')}>Open for matching</button>}
       {brief.status!=='CLOSED'&&<button className="button" disabled={busy} onClick={event=>showDialog('edit',event.currentTarget)}>Edit brief</button>}
       {brief.status==='OPEN'&&<button className="button" disabled={busy} onClick={event=>showDialog('close',event.currentTarget)}>Close request</button>}
       <span><ShieldCheck size={15} aria-hidden="true"/>Private to your hiring team</span>
      </div>
      <p className="business-brief-description">{brief.description}</p>
      <dl className="business-brief-facts"><div><dt>Budget</dt><dd>{brief.budget}</dd></div><div><dt>Timeline</dt><dd>{brief.timeline}</dd></div><div><dt>Evidence needed</dt><dd>{[brief.category,brief.technology].filter(Boolean).join(' · ')}</dd></div></dl>
     </section>
    <section className="business-candidate-section"><div className="business-section-head"><div><h2>{brief.status==='OPEN'?'Evidence that fits your brief':'Talent matching'}</h2><p>{brief.status==='OPEN'?'Suggestions use approved public work and your criteria.':'Open this request to find approved builders and teams.'}</p></div><Search size={20} aria-hidden="true"/></div>{brief.status==='OPEN'&&(matches.length?<div className="business-candidate-list">{matches.map(c=><CandidateCard key={c.kind+c.targetId} candidate={c} demo={demo}><Link className="button primary" href={(demo?'/preview':'/workspace')+'/delivery?businessRequestId='+brief.id+'&candidateKind='+c.kind+'&candidateId='+c.targetId}>Discuss a proposal</Link><button disabled={busy||shortlist.some(s=>s.kind===c.kind&&s.targetId===c.targetId)} className="button" onClick={()=>act(base+'/requests/'+brief.id+'/shortlist',{kind:c.kind,targetId:c.targetId,reason:'Selected for '+[brief.category,brief.technology].filter(Boolean).join(' and ')+' evidence'})}>{shortlist.some(s=>s.kind===c.kind&&s.targetId===c.targetId)?'Shortlisted':'Shortlist'}</button>{lists.length>0&&<label className="business-save-picker">Save to a talent list<select aria-label={'Save '+c.name+' to a talent list'} value="" disabled={busy} onChange={e=>act(base+'/talent-lists/'+e.target.value+'/entries',{kind:c.kind,targetId:c.targetId},'POST','Candidate saved to talent list.')}><option value="">Choose a list</option>{lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}</CandidateCard>)}</div>:<Empty title="No eligible matches yet." description="Adjust your evidence criteria or request manual sourcing. We’ll never fill this list with sample talent."/>)}</section>
    <section className="business-shortlist"><div className="business-section-head"><h2>Request shortlist</h2><span>{shortlist.length}</span></div>{!shortlist.length?<p className="muted">Shortlist a candidate to compare the people behind the proof.</p>:shortlist.map(s=><CandidateCard key={s.id} candidate={s.candidate} demo={demo}><p>{s.reason}</p><span className="team-badge">{s.source==='CONCIERGE'?'Concierge recommendation':'Hiring team selection'}</span>{brief.status==='OPEN'&&<button className="button" disabled={busy} onClick={()=>act(base+'/requests/'+brief.id+'/shortlist/'+s.id,{},'DELETE')}>Remove</button>}</CandidateCard>)}{more<SavedCandidate>(base+'/requests/'+brief.id+'/shortlist',pages.shortlist,rows=>setShortlist(old=>appendBusinessRecords(old,rows)),'Load more shortlisted candidates',undefined,page=>setPages(old=>({...old,shortlist:page})))}</section>
    {brief.status==='OPEN'&&<section className="business-concierge-callout"><div><strong>Need a closer look?</strong><p>{brief.conciergeStatus?'Manual sourcing: '+human(brief.conciergeStatus):'Ask the platform administrator to review this brief and recommend proven talent.'}</p></div>{!brief.conciergeStatus&&<button className="button" disabled={busy} onClick={event=>showDialog('concierge',event.currentTarget)}>Request concierge sourcing</button>}</section>}
    </div>}</div>)}
    {tab==='Saved talent'&&<section className="business-section"><div className="business-section-head"><div><h2>A shortlist you can return to.</h2><p>Shared lists for this business. Saving talent does not contact or hire anyone.</p></div><button className="button" onClick={event=>showDialog('list',event.currentTarget)}><Plus size={16} aria-hidden="true"/>New talent list</button></div>{lists.length>0&&<label className="team-field business-list-select">Talent list<select aria-label="Talent list" value={listId} disabled={busy} onChange={e=>selectList(e.target.value)}>{lists.map(l=><option value={l.id} key={l.id}>{l.name}</option>)}</select></label>}{more<TalentList>(base+'/talent-lists',pages.lists,rows=>setLists(old=>appendBusinessRecords(old,rows)),'Load more talent lists',undefined,page=>setPages(old=>({...old,lists:page})))}{saved.length?saved.map(s=><CandidateCard key={s.id} candidate={s.candidate} demo={demo}><button disabled={busy} className="button" onClick={()=>act(base+'/talent-lists/'+listId+'/entries/'+s.id,{},'DELETE')}>Remove from list</button></CandidateCard>):<Empty title={lists.length?'Your list is ready.':'Keep the right people in view.'} description={lists.length?'Save builders or teams from an open request’s matching results.':'Create a talent list, then save candidates from matching results.'}/>}{more<SavedCandidate>(base+'/talent-lists/'+listId+'/entries',pages.saved,rows=>setSaved(old=>appendBusinessRecords(old,rows)),'Load more saved candidates',undefined,page=>setPages(old=>({...old,saved:page})))}</section>}
    {tab==='Hiring team'&&<section className="business-section"><div className="business-section-head"><div><h2>Your hiring team</h2><p>Owners manage access. Hiring managers collaborate on briefs and talent lists.</p></div>{owner&&<button className="button" onClick={event=>showDialog('invite',event.currentTarget)}>Invite hiring manager</button>}</div>{workspace.members.map(m=><div className="business-member" key={m.userId}><span className="business-avatar">{m.name.slice(0,1)}</span><div><strong>{m.name}</strong><span>{human(m.role)}</span></div>{owner&&m.role!=='OWNER'&&<button className="button" disabled={busy} onClick={event=>showDialog('remove:'+m.userId,event.currentTarget)}>Remove access</button>}</div>)}{more<BusinessWorkspaceData['members'][number]>(base,workspace.membersPage,rows=>setWorkspace(old=>old&&({...old,members:appendBusinessRecords(old.members,rows)})),'Load more hiring team members','members',page=>setWorkspace(old=>old&&({...old,membersPage:page})))}{workspace.invitations.length>0&&<><h3>Invitations</h3>{workspace.invitations.map(i=><div className="business-member" key={i.id}><strong>{i.email}</strong><span className="team-badge">{human(i.status)}</span></div>)}</>}{owner&&more<BusinessWorkspaceData['invitations'][number]>(base,workspace.invitationsPage,rows=>setWorkspace(old=>old&&({...old,invitations:appendBusinessRecords(old.invitations,rows)})),'Load more hiring invitations','invitations',page=>setWorkspace(old=>old&&({...old,invitationsPage:page})))}</section>}
    {tab==='Activity'&&<section className="business-section"><h2>Workspace activity</h2><ol className="business-activity">{workspace.activity.map(a=><li key={a.id}><div><strong>{human(a.action)}</strong><p>{a.detail}</p></div><time dateTime={a.createdAt}>{new Date(a.createdAt).toLocaleString()}</time></li>)}</ol>{more<BusinessWorkspaceData['activity'][number]>(base,workspace.activityPage,rows=>setWorkspace(old=>old&&({...old,activity:appendBusinessRecords(old.activity,rows)})),'Load more workspace activity','activity',page=>setWorkspace(old=>old&&({...old,activityPage:page})))}</section>}
    </TabsContent></Tabs>
   </>}
    <section id="business-workspace-controls" className="business-workspace-controls" aria-label="Workspace controls" tabIndex={-1}>
     <div className="business-switcher">{index.items.length>0&&<label className="team-field">Business workspace<select aria-label="Business workspace" value={selected} disabled={busy} onChange={e=>{setWorkspace(null);setTab('Requests');load(e.target.value,'','')}}>{index.items.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label>}<button className="button" disabled={busy} onClick={event=>showDialog('business',event.currentTarget)}><Building2 size={16} aria-hidden="true"/>Create business</button>{owner&&<button className="button" onClick={event=>showDialog('settings',event.currentTarget)}>Business settings</button>}</div>
     {more<Business>('/businesses',index.itemsPage,rows=>setIndex(old=>({...old,items:appendBusinessRecords(old.items,rows)})),'Load more workspaces','items',page=>setIndex(old=>({...old,itemsPage:page})))}
     {workspace&&<WorkspaceMetrics items={[{label:'Loaded open requests',value:briefs.filter(r=>r.status==='OPEN').length,detail:'Ready for talent matching',Icon:BriefcaseBusiness},{label:'Loaded draft briefs',value:briefs.filter(r=>r.status==='DRAFT').length,detail:'Visible to your hiring team',Icon:Building2},{label:'Talent lists',value:pages.lists?.totalItems??lists.length,detail:'Shared within this business',Icon:Bookmark},{label:'Hiring team',value:workspace.membersPage.totalItems,detail:human(workspace.myRole),Icon:Users}]}/>}
    </section>
  </>}
  <Dialog open={!!dialog} onOpenChange={v=>{if(!v&&!working)setDialog('')}}><DialogContent className="workspace-dialog business-dialog" onCloseAutoFocus={e=>{e.preventDefault();dialogOpener.current?.focus()}}><DialogHeader><DialogTitle>{dialog==='request'?'New private project request':dialog==='edit'?'Edit private brief':dialog==='business'?'Create a business workspace':dialog==='settings'?'Business settings':dialog==='list'?'Create a talent list':dialog==='invite'?'Invite a hiring manager':dialog==='close'?'Close this project request?':dialog.startsWith('remove:')?'Remove hiring access?':'Request manual sourcing'}</DialogTitle><DialogDescription>{dialog==='concierge'?'This shares your private brief with the platform administrator. Candidates receive no automatic message.':dialog==='close'?'Closed requests remain in your history and cannot be reopened. Unfinished sourcing will be cancelled.':dialog.startsWith('remove:')?'This member will immediately lose access to private business records.':'Only authorized members of your business can access this information.'}</DialogDescription></DialogHeader>
   {(dialog==='request'||dialog==='edit')&&workspace&&<BriefForm key={dialog+briefId} businessName={workspace.business.name} brief={dialog==='edit'?brief:undefined} busy={busy} demo={demo} onSave={d=>{if(dialog==='edit'&&!brief)return Promise.resolve(false);return closeAfter(base+'/requests'+(dialog==='edit'?'/'+brief!.id:''),dialog==='edit'?'PUT':'POST',d);}}/>}
   {(dialog==='business'||dialog==='settings')&&<TeamForm busy={busy} pendingLabel={dialog==='business'?'Creating workspace…':'Saving settings…'} pendingMessage={demo?'Updating the local business sample…':dialog==='business'?'Waiting for workspace creation…':'Waiting for business settings confirmation…'} successMessage={demo?'Local business sample updated.':dialog==='business'?'Business workspace created.':'Business settings saved.'} label={dialog==='business'?'Create workspace':'Save business settings'} onSave={data=>closeAfter(dialog==='business'?'/businesses':base,dialog==='business'?'POST':'PUT',data)}><Field name="name" label="Business name" minLength={2} maxLength={120} value={dialog==='settings'?workspace?.business.name:''}/><Field name="summary" label="What does your business do?" type="textarea" minLength={10} maxLength={2000} value={dialog==='settings'?workspace?.business.summary:''}/></TeamForm>}
   {dialog==='list'&&<TeamForm busy={busy} pendingLabel="Creating list…" pendingMessage={demo?'Creating a local sample talent list…':'Waiting for talent list creation…'} successMessage={demo?'Local sample talent list created.':'Talent list created.'} label="Create talent list" onSave={data=>closeAfter(base+'/talent-lists','POST',data)}><Field name="name" label="List name" minLength={2} maxLength={120}/></TeamForm>}
   {dialog==='invite'&&<TeamForm busy={busy} pendingLabel="Recording invitation…" pendingMessage={demo?'Recording a local sample invitation…':'Waiting for invitation confirmation…'} successMessage={demo?'Local sample invitation recorded.':'Invitation recorded. Recipient acceptance is still required.'} label="Send invitation" onSave={data=>closeAfter(base+'/invitations','POST',data)}><Field name="email" label="Verified account email" type="email" maxLength={254}/><p>The recipient must accept before gaining access.</p></TeamForm>}
   {['close','concierge'].includes(dialog)&&<button className="button primary" disabled={busy} onClick={()=>{void mutate(base+'/requests/'+brief!.id+(dialog==='concierge'?'/concierge':''),dialog==='close'?briefUpdate(brief!,'CLOSED'):{},dialog==='close'?'PUT':'POST').then(result=>{if(result!==false)setDialog('');}).catch(()=>{})}}>{busy?'Saving…':dialog==='close'?'Close request':'Share brief for sourcing'}</button>}
   {dialog.startsWith('remove:')&&<button className="button primary" disabled={busy} onClick={()=>{void mutate(base+'/members/'+dialog.split(':')[1],{},'DELETE').then(result=>{if(result!==false)setDialog('');}).catch(()=>{})}}>Remove access</button>}
  </DialogContent></Dialog>
 </WorkspaceFrame>;
}

function Empty({title,description,children}:{title:string;description:string;children?:ReactNode}){return <div className="business-empty"><h3>{title}</h3><p>{description}</p>{children&&<div className="team-actions">{children}</div>}</div>;}
function CandidateCard({candidate:c,children,demo}:{candidate?:Candidate;children?:ReactNode;demo?:boolean}){return <article className="business-candidate"><div className="business-candidate-identity"><span className="business-avatar">{c?.kind==='TEAM'?<Users size={22} aria-hidden="true"/>:c?.name.slice(0,1)||'?'}</span><div><span className="business-kicker">{c?c.kind==='TEAM'?'Independent studio':'Independent builder':'Unavailable proof'}</span><h3>{c?.name||'Public proof no longer available'}</h3><p>{c?.summary||'You can remove this saved record. Private or withdrawn proof is never displayed.'}</p></div></div>{c&&<><ul className="business-match-reasons">{c.reasons.map(r=><li key={r}>{r}</li>)}</ul><p className="business-proof-count">{c.evidenceCount} eligible public showcase{c.evidenceCount!==1?'s':''}</p><Link className="link" href={demo&&c.kind==='TEAM'?'/preview/teams':c.url}>View {c.kind==='TEAM'?'team':'builder'} profile</Link></>}<div className="business-candidate-actions">{children}</div></article>;}
function BriefForm({businessName,brief,busy,demo,onSave}:{businessName:string;brief?:Brief;busy:boolean;demo:boolean;onSave:(d:Record<string,unknown>)=>Promise<unknown>}){
 return <TeamForm busy={busy} pendingLabel={brief?'Saving brief…':'Creating request…'} pendingMessage={demo?'Updating the local sample brief…':brief?'Waiting for brief save confirmation…':'Waiting for project request creation…'} successMessage={demo?'Local sample brief recorded.':brief?'Brief saved.':'Project request created.'} label={brief?'Save brief':'Create project request'} onSave={d=>onSave({...d,availableOnly:d.availableOnly==='on',repositoryVerifiedOnly:d.repositoryVerifiedOnly==='on'})}>
  <fieldset className="business-form-section">
   <legend>Project scope</legend>
   <div className="business-form-grid business-scope-fields">
    <Field name="title" label="Project title" value={brief?.title} minLength={3} maxLength={120}/>
    <Field name="description" label="Problem, users and essential requirements" type="textarea" value={brief?.description} minLength={20} maxLength={5000}/>
    <Field name="category" label="Business category (optional if technology provided)" required={false} value={brief?.category} maxLength={100}/>
    <Field name="technology" label="Technology (one, optional if category provided)" required={false} value={brief?.technology} maxLength={300}/>
   </div>
  </fieldset>
  <fieldset className="business-form-section">
   <legend>Budget and timing</legend>
   <div className="business-form-grid">
    <Field name="budget" label="Budget range" value={brief?.budget} maxLength={200}/>
    <Field name="timeline" label="Timeline" value={brief?.timeline} maxLength={200}/>
   </div>
  </fieldset>
  <fieldset className="business-form-section">
   <legend>Privacy and matching</legend>
   <div className="business-form-grid">
    <p className="business-private-audience"><ShieldCheck size={18} aria-hidden="true"/><span>This brief stays private to the hiring team at <strong>{businessName}</strong> when you save or open it for matching.</span></p>
    <Field name="status" label="Request status" value={brief?.status||'DRAFT'} options={(brief?.status==='OPEN'?['OPEN']:['DRAFT','OPEN']).map(value=>({value,label:human(value)}))}/>
   </div>
   <div className="business-checks"><label><input type="checkbox" name="availableOnly" defaultChecked={brief?.availableOnly}/>Only available-now candidates</label><label><input type="checkbox" name="repositoryVerifiedOnly" defaultChecked={brief?.repositoryVerifiedOnly}/>Require manually reviewed repository evidence</label></div>
   <p className="muted">Approved public showcases are required for every match. Repository evidence applies to the stated repository and does not verify identity or code quality.</p>
  </fieldset>
 </TeamForm>;
}

type ConciergeRecord=Omit<Brief,'status'>&{id:string;requestId:string;businessName:string;status:string};
function ConciergePanel({request,demo,onDenied}:{request:BusinessRequest;demo:boolean;onDenied:(problem:unknown)=>void}){
 const reportDenied=useRef(onDenied);
 useEffect(()=>{reportDenied.current=onDenied;},[onDenied]);
 const call=useCallback<BusinessRequest>(async(path,init)=>{try{return await request(path,init);}catch(problem){if([401,403,404].includes((problem as {status?:number}).status||0))reportDenied.current(problem);throw problem;}},[request]);
 const [refresh,setRefresh]=useState(0);
 const [items,setItems]=useState<ConciergeRecord[]>([]),[history,setHistory]=useState<ConciergeRecord[]>([]),[pages,setPages]=useState<{items?:BusinessPage;history?:BusinessPage}>({}),[selected,setSelected]=useState(''),[matches,setMatches]=useState<Candidate[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState('');const generation=useRef(0);
 function denied(problem:unknown){if([401,403,404].includes((problem as {status?:number}).status||0)){setError(problem instanceof Error?problem.message:'Administrator access is no longer available.');generation.current++;setItems([]);setHistory([]);setPages({});setMatches([]);setSelected('');setNote('');setBusy(false);}}
 async function load(){const run=++generation.current;setBusy(true);setNote('');try{const result=await call('/admin/concierge');if(run!==generation.current)return;setItems(result.items);setHistory(result.history);setRefresh(old=>old+1);setPages({items:result.itemsPage,history:result.historyPage});setSelected('');setMatches([]);setError('');return true;}catch(e){if(run===generation.current){setItems([]);setHistory([]);setPages({});setSelected('');setMatches([]);setError((e as Error).message);denied(e);}return false;}finally{if(run===generation.current)setBusy(false);}}
 const loadConciergeQueue = useEffectEvent(() => {
  void load();
 });
 useEffect(() => {
  let active = true;
  const generationRef = generation;
  queueMicrotask(() => {
   if (active) loadConciergeQueue();
  });
  return () => {
   active = false;
   generationRef.current++;
  };
 }, []);
 async function select(id:string){const run=++generation.current;setSelected(id);setMatches([]);setBusy(true);setError('');try{const result=await call('/admin/concierge/'+id+'/matches');if(run===generation.current)setMatches(result.items)}catch(e){if(run===generation.current){setError((e as Error).message);denied(e);}}finally{if(run===generation.current)setBusy(false);}}
 async function mutate(id:string,body:unknown,suffix='',method='PATCH'){if(!items.some(item=>item.id===id))return false;const run=generation.current;let saved=false;setBusy(true);setError('');setNote('');try{await call('/admin/concierge/'+id+suffix,{method,body:JSON.stringify(body)});if(run!==generation.current)return false;saved=true;const loaded=await load();if(loaded===undefined)return false;if(!loaded)throw new Error('The sourcing update was saved, but the queue could not be refreshed. Refresh the queue to retry.');const confirmation=suffix==='/shortlist'?'Candidate recommendation recorded. No candidate was contacted.':'Sourcing update recorded.';setNote(demo?'Local sample: '+confirmation:confirmation);return true;}catch(e){if(!saved&&run!==generation.current)return false;setError((e as Error).message);denied(e);throw e}finally{setBusy(false)}}
 return <section className="business-section business-concierge-admin" aria-busy={busy}>
  <div className="business-section-head"><div><span className="business-kicker">Administrator · manual sourcing</span><h2>Concierge requests</h2><p>Actionable requests appear first. Completed sourcing remains available in history.</p></div><button className="button" disabled={busy} onClick={()=>load()}>Refresh queue</button></div>
  {error&&<p role="alert" className="team-error">{error}</p>}{note&&<p role="status" className="team-success">{note}</p>}
  <h3>Actionable requests</h3>{!items.length&&!busy&&!error&&<Empty title="No actionable sourcing requests." description="Businesses can opt in from an open private request."/>}
  {items.map(r=><article className="business-sourcing-record" key={r.id}><div className="business-section-head"><div><span className="business-kicker">{r.businessName}</span><h3>{r.title}</h3></div><span className="team-badge">{human(r.status)}</span></div><p>{r.description}</p><p>{r.budget} · {r.timeline} · {[r.category,r.technology].filter(Boolean).join(' · ')}</p><div className="team-actions">{r.status==='REQUESTED'&&<button className="button primary" disabled={busy} onClick={()=>{void mutate(r.id,{status:'IN_PROGRESS'}).catch(()=>{})}}>Start sourcing</button>}<button className="button" disabled={busy} onClick={()=>select(r.id)}>Review matching evidence</button>{r.status==='IN_PROGRESS'&&<button className="button" disabled={busy} onClick={()=>{void mutate(r.id,{status:'FULFILLED'}).catch(()=>{})}}>Mark fulfilled</button>}</div>{selected===r.id&&<div className="business-candidate-list">{!matches.length?<p>{busy?'Loading eligible candidates…':'No eligible candidates for this brief.'}</p>:matches.map(c=><CandidateCard key={c.kind+c.targetId} candidate={c} demo={demo}>{r.status==='IN_PROGRESS'&&<TeamForm pendingLabel="Recording recommendation…" pendingMessage={demo?'Recording a local sample recommendation…':'Waiting for candidate recommendation confirmation…'} successMessage={demo?'Local sample recommendation recorded.':'Candidate recommendation recorded. No candidate was contacted.'} label="Recommend candidate" busy={busy} onSave={d=>mutate(r.id,{...d,kind:c.kind,targetId:c.targetId},'/shortlist','POST')}><Field name="reason" label="Client-visible recommendation reason" type="textarea" minLength={3} maxLength={2000}/></TeamForm>}</CandidateCard>)}</div>}</article>)}
  {pages.items&&<BusinessMore<ConciergeRecord> key={'actionable:'+refresh} path="/admin/concierge" page={pages.items} request={call} collection="items" onItems={rows=>setItems(old=>appendBusinessRecords(old,rows))} onPage={page=>setPages(old=>({...old,items:page}))} label="Load more actionable requests" onDenied={denied}/>}
  <details><summary>Fulfilled sourcing history ({pages.history?.totalItems??0})</summary>{history.map(r=><article className="business-sourcing-record" key={r.id}><div className="business-section-head"><div><span className="business-kicker">{r.businessName}</span><h3>{r.title}</h3></div><span className="team-badge">Fulfilled</span></div><p>{r.description}</p><p>{r.budget} · {r.timeline}</p></article>)}{!history.length&&<p>No fulfilled sourcing requests.</p>}{pages.history&&<BusinessMore<ConciergeRecord> key={'history:'+refresh} path="/admin/concierge" page={pages.history} request={call} collection="history" onItems={rows=>setHistory(old=>appendBusinessRecords(old,rows))} onPage={page=>setPages(old=>({...old,history:page}))} label="Load more fulfilled sourcing history" onDenied={denied}/>}</details>
 </section>;
}

function BusinessMore<T>({path,page,request,collection,onItems,onPage,label,onDenied}:{path:string;page:BusinessPage;request:BusinessRequest;collection?:string;onItems:(rows:T[])=>void;onPage?:(page:BusinessPage)=>void;label:string;onDenied:(problem:unknown)=>void}){
 const continuation=useCallback<BusinessRequest>((path,init)=>(collection?businessCollectionRequest(request,collection):request)(path,init),[request,collection]);
 return <MoreRecords<T> path={path} request={continuation} firstPage={page} onItems={onItems} onPage={value=>onPage?.({...page,...value})} onError={onDenied} label={label}/>;
}
