'use client';
import {OpenChat} from '../components/project-messaging';
import ExternalLink from '@/app/components/external-link';

import {WorkspaceFrame} from '@/app/components/workspace-frame';
import ProfileForm from '../components/profile-form';
import ProfileAvatar from '../components/profile-avatar';
import {profileAvatarUrl} from '@/lib/profile-avatar';
import {tabMediaUrl} from '@/lib/private-media';
import './personal-workspace.css';
import ProposalReport from '../components/proposal-report';
import {useEffect,useMemo,useCallback,useRef,useState,FormEvent} from 'react';import Link from 'next/link';import {api,accountApi,ApiError} from '@/lib/api';import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';import {label} from '@/lib/catalog';import Preview from '../components/preview';import {Plus,ArrowUpRight,Layers,Inbox,UserRound,ChartNoAxesCombined,ShieldCheck} from 'lucide-react';
import ClientRequests from '../components/client-requests';
import WorkspaceOverview,{readModerationTotals,useWorkspaceModerationTotals} from '../components/workspace-overview';
import NextAction from '../components/next-action';
import {useEffectEvent} from 'react';
import PrivateAccess from '../components/private-access';
import ProofEditor from '../components/proof-editor';
import ShowcaseEditor,{showcaseDefaults,showcaseFields,type ShowcaseEdit} from '../components/showcase-editor';
import AdminTools from '../components/admin-tools';
import {ReportDecision} from '../components/report-triage';
import MoreRecords,{type PageInfo} from '../components/more-records';
import {useTaxonomy} from '@/lib/use-taxonomy';
import AccountSettings from '../components/account-settings';
import type {Product} from '@/lib/catalog';
import {focusPublishingDraftAnchor,publishingSlotsHref,type ProjectCapacity} from '@/lib/publishing';
type User={id:string;email:string;displayName?:string;avatarUrl?:string|null;roles:string[];emailVerified:boolean;activeSlotLimit?:number;profile:Record<string,string|null|undefined>};
type WorkspaceProduct=Product&{moderationReason?:string;rightsConfirmed?:boolean;draft?:Partial<Product>;draftStatus?:string;draftReviewId?:string};
type ProfileQueue={id:string;displayName:string;headline:string;approval_status:string;bio:string};
type ReportItem={id:string;reason:string;status:string;detail:string;target_type:string;resolution?:string;updated_at?:string;enforcement_action?:string};
type ReviewItem={id:string;rating:number;review_text:string};
type ModerationItem={id:string;imageUrl?:string;previewVideoUrl?:string;draftReviewId?:string;title?:string;category?:string;technology?:string;visibility?:string;videoUrl?:string;description?:string;bio?:string;detail?:string;review_text?:string;contribution?:string;country?:string;time_zone?:string;languages?:string;github_url?:string;linkedin_url?:string;website_url?:string;approvalStatus?:string;approval_status?:string;target_type?:string;liveUrl?:string;media?:{id:string;url:string;alt?:string}[]};
type ReportTarget={title?:string;display_name?:string;review_text?:string;description?:string;bio?:string;imageUrl?:string;approvalStatus?:string;approval_status?:string;moderation_status?:string};
type Inquiry={chatAvailable?:boolean;id:string;clientName:string;projectTitle:string;description:string;budgetBand:string;timelineBand:string;status:string;clientEmail:string};
type InquiryPage=PageInfo&Collection<Inquiry>;
const waitingInquiryFilter='?status=INQUIRY_RECEIVED';
type InquiryHistory={events:{event_type:string;actor_type:string;created_at:string}[]};
type Analytics=Partial<Record<'savedCount'|'qualifiedInquiries'|'completed'|'confirmedHires'|'product_view'|'live_demo_click'|'demo_video_click'|'build_similar_click'|'responseRate'|'averageResponseHours'|'responseSample',number>>;
type Collection<T>={items:T[]};
type ProductPage=PageInfo&Collection<WorkspaceProduct>&{activeCount?:number;capacity?:ProjectCapacity;totalOwned?:number};
const sectionNames={showcases:'showcases',inquiries:'inquiries',analytics:'analytics',moderation:'moderation queue'};
type WorkspaceSection=keyof typeof sectionNames;
type SectionIssue={message:string;denied:boolean};

function approvedBuilder(user:User){
 return user.roles.includes('DEVELOPER')&&user.emailVerified&&user.profile?.approval_status==='APPROVED';
}
function requestedTab(user:User){
 const queryTab=new URLSearchParams(window.location.search).get('tab');
 const tab=queryTab==='projects'?'showcases':queryTab;
 if(tab&&(['showcases','inquiries','requests','profile','account','analytics'].includes(tab)||(tab==='admin'&&user.roles.includes('ADMIN'))))return tab;
}
function identityDenied(problem:unknown){
 return problem instanceof ApiError&&(problem.status===401||problem.code==='ACCOUNT_CHANGED');
}
function moderationList(kind:'projects'|'reports') {
 const focused = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('queue') === kind;
 if (kind === 'projects') return '/admin/products/pending' + (focused ? '?status=PENDING_REVIEW' : '');
 return '/admin/reports' + (focused ? '?status=UNRESOLVED' : '');
}
const moderationAnchors = new Set([
 'moderation-queue', 'moderation-projects', 'moderation-reports', 'delivery-disputes-title',
 'payment-attention-title', 'admin-email-jobs', 'admin-accounts', 'admin-audit', 'operator-metrics-title', 'moderation-report-triage',
]);
type ReportDestination='moderation-reports'|'moderation-report-triage'|'admin-audit';
function setReportLocation(id?:string,destination?:ReportDestination){
 const url=new URL(window.location.href);
 if(id){
  url.searchParams.set('tab','admin');
  url.searchParams.set('reportId',id);
  if(destination)url.hash=destination;
 }else{
  if(!url.searchParams.has('reportId'))return;
  url.searchParams.delete('reportId');
 }
 window.history.replaceState(window.history.state,'',url);
}
function uncertain(problem:unknown){return !(problem instanceof ApiError)||problem.status===0||problem.status>=500;}
function sessionDenied(problem: unknown) {
 return problem instanceof ApiError
  && (problem.status===401||(problem.status===403&&problem.code!=='BUILDER_APPROVAL_REQUIRED'));
}
export default function Workspace(){const {categories,technologies,taxonomyError}=useTaxonomy();const profileTab=useRef<HTMLButtonElement>(null);const [formError,setFormError]=useState<ApiError|null>(null);const [inquiryFilter,setInquiryFilter]=useState('');const [generation,setGeneration]=useState(0);const [activeCount,setActiveCount]=useState(0);const [publishing,setPublishing]=useState<ProjectCapacity|null>(null);const [productPage,setProductPage]=useState({page:0,hasMore:false});const [me,setMe]=useState<User|null>(null);const [error,setError]=useState('');const [loading,setLoading]=useState(true);const [items,setItems]=useState<WorkspaceProduct[]>([]);const [inquiries,setInquiries]=useState<Inquiry[]>([]);const [inquiryPage,setInquiryPage]=useState<PageInfo|null>(null);const [stats,setStats]=useState<Analytics>({});const [tab,setTab]=useState('showcases');const [status,setStatus]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('status')==='DRAFT'?'DRAFT':'ACTIVE');const [edit,setEdit]=useState<ShowcaseEdit|null>(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [needsReload,setNeedsReload]=useState(false);const [writeFence,setWriteFence]=useState(false);const [review,setReview]=useState<{kind:string;item:ModerationItem;target?:ReportTarget;report?:ReportItem}|null>(null);const [queue,setQueue]=useState<WorkspaceProduct[]>([]);const [profiles,setProfiles]=useState<ProfileQueue[]>([]);const [reports,setReports]=useState<ReportItem[]>([]);const [reviews,setReviews]=useState<ReviewItem[]>([]);const [history,setHistory]=useState<InquiryHistory|null>(null);const loadGeneration=useRef(0),inquiryGeneration=useRef(0),historyGeneration=useRef(0),mounted=useRef(true),currentUser=useRef<User|null>(null),mutation=useRef<symbol|null>(null),writeGeneration=useRef(0),pendingWrites=useRef(new Set<symbol>());
const [moderationPages,setModerationPages]=useState<PageInfo[]>([]);
const moderationTotalsEpoch=useRef(-1);
const [sectionIssues,setSectionIssues]=useState<Partial<Record<WorkspaceSection,SectionIssue>>>({});
const [identityIssue,setIdentityIssue]=useState('');
const [totalOwned,setTotalOwned]=useState<number|null>(null);
const [returnedTask,setReturnedTask]=useState<{version:number;draft:WorkspaceProduct}|null>(null);
const [inquiryTask,setInquiryTask]=useState<{version:number;page:InquiryPage}|null>(null);
const [productVersion,setProductVersion]=useState(0);
const [galleryDirty,setGalleryDirty]=useState(false);
const [coverNeedsRetry,setCoverNeedsRetry]=useState(false);
const resumeDraft=useRef(false);
const [reportRefresh,setReportRefresh]=useState(0);
const reportRead=useRef(0);
const reportFocus=useRef<{opener:HTMLElement|null}|null>(null);
const editorOpener=useRef<HTMLButtonElement|null>(null);
const authority=useRef<{actor:string|null;epoch:number;fenced:boolean}>({actor:null,epoch:0,fenced:false}),[actorEpoch,setActorEpoch]=useState(0),[inquiryVersion,setInquiryVersion]=useState(0);
const clearPrivate=useCallback((invalidate=true)=>{
 authority.current={actor:null,epoch:authority.current.epoch+1,fenced:false};writeGeneration.current++;pendingWrites.current.clear();setWriteFence(false);setActorEpoch(authority.current.epoch);
 if(invalidate){loadGeneration.current++;setLoading(false);}currentUser.current=null;inquiryGeneration.current++;setInquiryVersion(inquiryGeneration.current);historyGeneration.current++;setHistory(null);setInquiryPage(null);setBusy(false);setMe(null);setItems([]);setReturnedTask(null);setInquiries([]);setInquiryTask(null);setStats({});setQueue([]);setModerationPages([]);setProfiles([]);setReports([]);setReviews([]);setReview(null);setEdit(null);setFormError(null);setInquiryFilter('');setActiveCount(0);setPublishing(null);setMessage('');setNeedsReload(false);setSectionIssues({});setIdentityIssue('');setTotalOwned(null);setProductPage({page:0,hasMore:false});setGalleryDirty(false);editorOpener.current=null;mutation.current=null;
},[]);
// This facade outlives its children; its captured actor and epoch never follow a cookie handoff.
const request=useMemo(()=>{
 const actor=me?.id,epoch=actorEpoch;
 const isCurrent=()=>mounted.current&&!!actor&&authority.current.actor===actor&&authority.current.epoch===epoch;
 const onDenied=(problem:unknown)=>{
  if(!isCurrent()||!(problem instanceof ApiError))return;
  if(sessionDenied(problem)){clearPrivate();setError(problem.message);}
 };
 const changed=()=>new ApiError('Your account changed. Reload the workspace before continuing.','ACCOUNT_CHANGED',401);
 return Object.assign(async(path:string,init:RequestInit={})=>{
  if(!isCurrent())throw changed();
  const write=!['GET','HEAD','OPTIONS'].includes((init.method||'GET').toUpperCase());
  if(write&&(authority.current.fenced||pendingWrites.current.size))throw new ApiError('Reload current workspace records before another change.','RECONCILIATION_REQUIRED',409);
  const operation=write?Symbol('private write'):null;
  if(operation){pendingWrites.current.add(operation);writeGeneration.current++;authority.current.fenced=true;setWriteFence(true);}
  try{const result=await accountApi(actor,path,init);if(!isCurrent())throw changed();return result;}
  catch(problem){
   onDenied(problem);
   if(write&&isCurrent()&&!uncertain(problem)){authority.current.fenced=false;setWriteFence(false);}
   throw problem;
  }finally{if(operation){pendingWrites.current.delete(operation);if(isCurrent())writeGeneration.current++;}}
 },{isCurrent,onDenied});
},[me?.id,actorEpoch,clearPrivate]);
async function load(only?:WorkspaceSection){
 const reconciliation=writeGeneration.current,run=++loadGeneration.current;
 let inquiryRun=inquiryGeneration.current;
 if(!only||only==='inquiries'){
  inquiryRun=++inquiryGeneration.current;
  setInquiryVersion(inquiryRun);
  closeHistory();
 }
 setLoading(true);
 try{
  const user:User=await api('/me');
  if(!mounted.current||run!==loadGeneration.current)return false;
  const previous=currentUser.current;
  const changed=authority.current.actor!==user.id;
  const accessChanged=previous&&(previous.roles.length!==user.roles.length||previous.roles.some(role=>!user.roles.includes(role)));
  if(changed||accessChanged){
   clearPrivate(false);
   authority.current.actor=user.id;
   inquiryRun=inquiryGeneration.current;
  }else if(reconciliation!==writeGeneration.current||pendingWrites.current.size)return false;

  const initial=!currentUser.current;
  const admin=user.roles.includes('ADMIN');
  const explicit=initial?requestedTab(user):undefined;
  if(initial)setTab(explicit||(admin?'admin':approvedBuilder(user)?'showcases':'requests'));
  currentUser.current=user;
  setMe(user);
  setIdentityIssue('');
  const scope=changed||accessChanged?undefined:only;
  const includes=(section:WorkspaceSection)=>!scope||scope===section;
  const epoch=authority.current.epoch,expectedWriteGeneration=writeGeneration.current;
  const current=()=>mounted.current&&run===loadGeneration.current&&expectedWriteGeneration===writeGeneration.current&&!pendingWrites.current.size&&epoch===authority.current.epoch&&authority.current.actor===user.id;
  const readModeration=admin&&includes('moderation');
  async function read<T>(enabled:boolean,path:string):Promise<PromiseSettledResult<T|null>>{
   try{
    return {status:'fulfilled',value:enabled?await accountApi<T>(user.id,path):null};
   }catch(problem){
    if(identityDenied(problem))throw problem;
    return {status:'rejected',reason:problem};
   }
  }
  const [p,i,a,projects,people,reportItems,reviewItems]=await Promise.all([
   read<ProductPage>(includes('showcases'),'/developer/products?lifecycleStatus='+status),
   read<PageInfo&Collection<Inquiry>>(includes('inquiries'),'/developer/inquiries'+(changed||accessChanged?'':inquiryFilter)),
   read<Analytics>(includes('analytics'),'/developer/analytics'),
   read<PageInfo&Collection<WorkspaceProduct>>(readModeration,moderationList('projects')),
   read<PageInfo&Collection<ProfileQueue>>(readModeration,'/admin/profiles/pending'),
   read<PageInfo&Collection<ReportItem>>(readModeration,moderationList('reports')),
   read<PageInfo&Collection<ReviewItem>>(readModeration,'/admin/reviews'),
  ] as const);
  if(!current())return false;
  const responses=[p,i,a,projects,people,reportItems,reviewItems];

  const updates:Partial<Record<WorkspaceSection,SectionIssue|undefined>>={};
  function failed(section:WorkspaceSection,result:PromiseSettledResult<unknown>){
   if(result.status==='fulfilled'){
    updates[section]=undefined;
    return false;
   }
   const problem=result.reason;
   const denied=problem instanceof ApiError&&problem.status===403;
   updates[section]={message:problem instanceof ApiError?problem.message:'This section could not be loaded. Try again.',denied};
   return denied;
  }
  if(includes('showcases')){
   const denied=failed('showcases',p);
   if(p.status==='fulfilled'&&p.value){
    const page=p.value;
    setItems(page.items);
    setProductPage({page:page.page,hasMore:page.hasMore});
    setActiveCount(page.activeCount||0);
    setPublishing(page.capacity||null);
    setTotalOwned(page.totalOwned??null);
    setProductVersion(value=>value+1);
    if(initial&&!explicit&&!admin&&!approvedBuilder(user)&&page.totalOwned){
     setTab(tab=>tab==='requests'?'showcases':tab);
    }
   }else if(denied){
    setItems([]);
    setProductPage({page:0,hasMore:false});
    setActiveCount(0);
    setPublishing(null);
    setTotalOwned(null);
    setEdit(null);
   }
  }
  if(includes('inquiries')&&inquiryRun===inquiryGeneration.current){
   const denied=failed('inquiries',i);
   if(i.status==='fulfilled'&&i.value){setInquiries(i.value.items);setInquiryPage(i.value);}
   else if(denied){setInquiries([]);setInquiryPage(null);}
  }
  if(includes('analytics')){
   const denied=failed('analytics',a);
   if(a.status==='fulfilled'&&a.value)setStats(a.value);
   else if(denied)setStats({});
  }

  if(readModeration){
   const moderation=[projects,people,reportItems,reviewItems];
   const rejected=moderation.find(result=>result.status==='rejected'&&result.reason instanceof ApiError&&result.reason.status===403)
    ??moderation.find(result=>result.status==='rejected');
   const denied=failed('moderation',rejected??projects);
   if(projects.status==='fulfilled'&&projects.value&&people.status==='fulfilled'&&people.value&&reportItems.status==='fulfilled'&&reportItems.value&&reviewItems.status==='fulfilled'&&reviewItems.value){
    setModerationPages([projects.value,people.value,reportItems.value,reviewItems.value].map(({page,hasMore,size})=>({page,hasMore,size})));
    setQueue(projects.value.items);setProfiles(people.value.items);setReports(reportItems.value.items);setReviews(reviewItems.value.items);
   }else if(denied){
    setModerationPages([]);setQueue([]);setProfiles([]);setReports([]);setReviews([]);setReview(null);
   }
  }else if(!admin){
   updates.moderation=undefined;
   setModerationPages([]);setQueue([]);setProfiles([]);setReports([]);setReviews([]);setReview(null);
  }
  setSectionIssues(previous=>({...previous,...updates}));
  if(!scope||scope==='moderation'){
   if(readModeration)moderationTotalsEpoch.current=epoch;
   setGeneration(value=>value+1);
  }
  const complete=responses.every(result=>result.status==='fulfilled');
  if(!scope&&complete){
   authority.current.fenced=false;
   setWriteFence(false);
   setNeedsReload(false);
   setError('');
  }
  return complete;
 }catch(problem){
  if(!mounted.current||run!==loadGeneration.current)return false;
  if(identityDenied(problem)||sessionDenied(problem)){
   clearPrivate();
   setError((problem as Error).message);
  }else if(!currentUser.current){
   setIdentityIssue(problem instanceof ApiError?problem.message:'Your workspace could not be loaded. Try again.');
  }else{
   setError(problem instanceof ApiError?problem.message:'Your workspace could not be refreshed. Try again.');
  }
  return false;
 }finally{
  if(mounted.current&&run===loadGeneration.current)setLoading(false);
 }
}
useEffect(()=>{
 if(tab!=='admin'||!me?.roles.includes('ADMIN'))return;
 const hash=window.location.hash.slice(1);
 if(!moderationAnchors.has(hash))return;
 let active=true;
 function reveal(){
  const target=document.getElementById(hash);
  if(!target)return false;
  const details=target.closest('details');
  if(details)details.open=true;
  target.scrollIntoView({block:'start'});
  return true;
 }
 if(reveal())return;
 // Marketplace metrics arrive after the moderation tab mounts.
 const observer=new MutationObserver(()=>{if(active&&reveal())observer.disconnect()});
 const main=document.getElementById('main');
 if(main)observer.observe(main,{childList:true,subtree:true});
 return()=>{active=false;observer.disconnect()};
},[tab,me?.roles]);
useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;loadGeneration.current++;inquiryGeneration.current++;historyGeneration.current++;};},[]);
useEffect(()=>{let live=true;queueMicrotask(()=>{if(live)void load();});return()=>{live=false;loadGeneration.current++;};},[status]);
useEffect(()=>{
 if(!loading&&tab==='showcases'&&status==='DRAFT'&&!resumeDraft.current&&items.length)resumeDraft.current=focusPublishingDraftAnchor('showcase');
},[items,loading,status,tab]);
const setModerationTotals=useWorkspaceModerationTotals()?.setTotals;
const returningToModeration=useEffectEvent(()=>{
 if(document.visibilityState!=='visible'||loading||busy||needsReload||authority.current.fenced
   ||mutation.current||document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]'))return;
 void load();
});
const adminAccount=!!me?.roles.includes('ADMIN');
const currentReply=inquiries.find(inquiry=>inquiry.status==='INQUIRY_RECEIVED');
const currentReturned=items.find(item=>item.lifecycleStatus!=='SUSPENDED'&&item.lifecycleStatus!=='ARCHIVED'
 &&(item.draftStatus==='CHANGES_REQUESTED'||item.approvalStatus==='CHANGES_REQUESTED'));
const canReadReturnedTask=!!me&&!adminAccount&&approvedBuilder(me)&&!loading&&tab==='showcases'
 &&!currentReturned&&totalOwned!==null&&totalOwned>activeCount&&!sectionIssues.showcases;
const canReadInquiryTask=!!me?.roles.includes('DEVELOPER')&&!adminAccount&&!loading
 &&!currentReply&&!!inquiryPage&&(inquiryPage.hasMore||!!inquiryFilter)&&!sectionIssues.inquiries;
useEffect(()=>{
 if(!canReadReturnedTask)return;
 const controller=new AbortController();
 void request('/developer/products?lifecycleStatus=DRAFT&approvalStatus=CHANGES_REQUESTED&size=1',{signal:controller.signal}).then((page:ProductPage)=>{
  if(controller.signal.aborted||!request.isCurrent())return;
  const draft=Array.isArray(page?.items)?page.items.find(item=>item?.approvalStatus==='CHANGES_REQUESTED'&&item.lifecycleStatus==='DRAFT'&&typeof item.id==='string'&&typeof item.title==='string'):undefined;
  setReturnedTask(draft?{version:productVersion,draft}:null);
 }).catch(()=>{/* The primary showcase list handles its own recovery. */});
 return()=>controller.abort();
},[canReadReturnedTask,productVersion,request]);
useEffect(()=>{
 if(!canReadInquiryTask)return;
 const controller=new AbortController();
 void request('/developer/inquiries'+waitingInquiryFilter,{signal:controller.signal}).then((page:InquiryPage)=>{
  if(controller.signal.aborted||!request.isCurrent())return;
  const items=Array.isArray(page?.items)?page.items.filter(item=>item?.status==='INQUIRY_RECEIVED'&&typeof item.id==='string'&&typeof item.projectTitle==='string'):[];
  setInquiryTask(items.length?{version:inquiryVersion,page:{...page,items}}:null);
 }).catch(()=>{/* The primary inquiries list handles its own recovery. */});
 return()=>controller.abort();
},[canReadInquiryTask,inquiryVersion,request]);
const viewingAdmin=tab==='admin'&&adminAccount;
useEffect(()=>{
 if(!viewingAdmin)return;
 const refresh=()=>returningToModeration();
 document.addEventListener('visibilitychange',refresh);
 return ()=>document.removeEventListener('visibilitychange',refresh);
},[viewingAdmin]);
useEffect(()=>{
 if(!setModerationTotals||!adminAccount||moderationTotalsEpoch.current!==actorEpoch)return;
 const controller=new AbortController();
 void request('/admin/metrics?section=moderation',{cache:'no-store',signal:controller.signal}).then(raw=>{
  if(!controller.signal.aborted&&request.isCurrent())setModerationTotals(readModerationTotals(raw));
 }).catch(()=>{
  if(!controller.signal.aborted&&request.isCurrent())setModerationTotals(null);
 });
 return ()=>{controller.abort();setModerationTotals(undefined);};
},[generation,adminAccount,actorEpoch,request,setModerationTotals]);
function openTaskDestination(tab:'profile'|'inquiries',id:string){
 setTab(tab);
 requestAnimationFrame(()=>{
  if(!request.isCurrent())return;
  const target=document.getElementById(id);
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'start'});
 });
}
function openInquiryTask(inquiry:Inquiry,result?:InquiryPage){
 if(result){
  setInquiryVersion(++inquiryGeneration.current);
  setInquiries(result.items);
  setInquiryPage(result);
  setInquiryFilter(waitingInquiryFilter);
  closeHistory();
 }
 openTaskDestination('inquiries','workspace-inquiry-'+inquiry.id);
}
function closeHistory(){historyGeneration.current++;setHistory(null);}
function inquiryFailure(problem:unknown){if(request.isCurrent())setError((problem as Error).message);}
async function openHistory(id:string){
 const run=++historyGeneration.current,context=inquiryGeneration.current;setError('');
 try{const detail:InquiryHistory=await request('/developer/inquiries/'+id);if(!mounted.current||run!==historyGeneration.current||context!==inquiryGeneration.current)return;setHistory(detail);}
 catch(problem){if(mounted.current&&run===historyGeneration.current&&context===inquiryGeneration.current)inquiryFailure(problem);}
}
async function filterInquiries(event:FormEvent<HTMLFormElement>){
 event.preventDefault();const params=new URLSearchParams();new FormData(event.currentTarget).forEach((value,key)=>{if(value)params.set(key,String(value))});
 const suffix='?'+params,run=++inquiryGeneration.current;setInquiryVersion(run);closeHistory();setInquiryPage(null);setBusy(true);setError('');
 try{const response:PageInfo&Collection<Inquiry>=await request('/developer/inquiries'+suffix);if(!mounted.current||run!==inquiryGeneration.current)return;setInquiries(response.items);setInquiryFilter(suffix);setInquiryPage(response);setGeneration(value=>value+1);}
 catch(problem){if(mounted.current&&run===inquiryGeneration.current)inquiryFailure(problem);}
 finally{if(mounted.current&&run===inquiryGeneration.current)setBusy(false);}
}

async function openReport(id:string,fallback?:ReportItem,destination?:ReportDestination){
 const run=++reportRead.current;
 const opener=document.activeElement;
 setError('');
 try{
  const details:{report?:ReportItem;target:ReportTarget}=await request('/admin/reports/'+encodeURIComponent(id));
  if(run!==reportRead.current||!request.isCurrent())return;
  const report=details.report??fallback;
  if(!report)return;
  reportFocus.current={opener:opener instanceof HTMLElement&&opener!==document.body?opener:null};
  setReportLocation(id,destination);
  setReview({kind:'reports',item:report,target:details.target,report});
 }catch(problem){
  if(run===reportRead.current&&request.isCurrent())setError((problem as Error).message);
 }
}
const openLinkedReport=useEffectEvent(()=>{
 const id=new URLSearchParams(window.location.search).get('reportId');
 if(id&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))void openReport(id);
});
const moderationActor=me?.roles.includes('ADMIN')?me.id:null;
useEffect(()=>{
 if(tab!=='admin'||!moderationActor)return;
 let active=true;
 const followLocation=()=>openLinkedReport();
 queueMicrotask(()=>{if(active)followLocation()});
 window.addEventListener('popstate',followLocation);
 return()=>{active=false;reportRead.current++;window.removeEventListener('popstate',followLocation);};
},[tab,moderationActor]);
function closeReview(){
 reportRead.current++;
 if(review?.kind==='reports')setReportLocation();
 setReview(null);
}
function restoreReportFocus(event:Event){
 const focus=reportFocus.current;
 if(!focus)return;
 event.preventDefault();
 reportFocus.current=null;
 const fallback=document.querySelector<HTMLElement>('#moderation-report-triage h3, #moderation-queue, #admin-audit h3');
 if(focus.opener?.isConnected){
  focus.opener.focus({preventScroll:true});
 }else{
  fallback?.scrollIntoView({block:'center'});
  fallback?.focus({preventScroll:true});
 }
}

async function act(path:string,body:Record<string,unknown>={}){if(mutation.current||needsReload||writeFence)return false;const operation=Symbol('workspace action');mutation.current=operation;setBusy(true);setError('');let saved=false;try{await request(path,{method:'POST',body:JSON.stringify(body)});saved=true;if(!request.isCurrent())return false;setNeedsReload(true);setMessage('Changes saved.');const refreshed=await load();if(!refreshed&&request.isCurrent())setMessage('The change was recorded, but current workspace details could not be refreshed. Reload the workspace before another change.');return refreshed&&request.isCurrent();}catch(e){if(request.isCurrent()){if(saved||uncertain(e)){setNeedsReload(true);setMessage('This change could not be confirmed. Reload the workspace before trying again.');}setError((e as Error).message);}return false;}finally{if(mutation.current===operation)mutation.current=null;if(request.isCurrent())setBusy(false);}}
function openEditor(value:ShowcaseEdit,opener:HTMLButtonElement){
 setCoverNeedsRetry(false);
 editorOpener.current=opener;
 setGalleryDirty(false);
 setFormError(null);
 setError('');
 setEdit(value);
}
function restoreEditorFocus(){
 const opener=editorOpener.current;
 if(opener?.isConnected&&!opener.disabled){opener.focus();return;}
 document.querySelector<HTMLElement>('.workspace-tabs [aria-selected=true]')?.focus();
}
function retrySection(section:WorkspaceSection){
 void load(section).then(recovered=>{
  if(!recovered)return;
  requestAnimationFrame(()=>{
   if(document.activeElement===document.body)document.querySelector<HTMLElement>('.workspace-tabs [aria-selected=true]')?.focus();
  });
 });
}
async function save(e:FormEvent<HTMLFormElement>){
 e.preventDefault();
 if(!edit||mutation.current||needsReload||writeFence)return;
 const cover=new FormData(e.currentTarget).get('cover');
 const operation=Symbol('showcase save');
 mutation.current=operation;setFormError(null);setError('');setCoverNeedsRetry(false);setBusy(true);
 try{
  const saved:{id:string}=await request('/developer/products'+(edit.id?'/'+edit.id:''),{method:edit.id?'PATCH':'POST',body:JSON.stringify(Object.fromEntries(showcaseFields.filter(key=>edit[key]!==undefined).map(key=>[key,edit[key]])))});
  if(!request.isCurrent())return;
  if(cover instanceof File&&cover.size){
   setEdit(previous=>previous?{...previous,id:saved.id||edit.id}:previous);
   // A confirmed draft write must reconcile the active account before the separate media write.
   if(!await load()||!request.isCurrent()){
    if(request.isCurrent())setError('The draft was saved. Close the editor and reload the workspace before retrying the preview upload.');
    return;
   }
   const upload=new FormData();upload.set('file',cover);
   try{
    await request('/developer/products/'+(saved.id||edit.id)+'/cover',{method:'POST',body:upload});
   }catch(problem){
    if(problem instanceof ApiError&&[401,403].includes(problem.status))throw problem;
    if(request.isCurrent()){
     setCoverNeedsRetry(true);
     setError('The draft was saved. Check the preview file and save the draft again to retry. '+(problem as Error).message);
    }
    return;
   }
  }
  if(!request.isCurrent())return;
  setNeedsReload(true);setEdit(null);
  setMessage(cover instanceof File&&cover.size?'Preview uploaded. Submit the draft for review when ready.':'Draft saved. Submit it for review when ready.');
  if((!edit.id||edit.lifecycleStatus==='DRAFT')&&status!=='DRAFT'){
   setStatus('DRAFT');
   return;
  }
  if(!await load()&&request.isCurrent())setMessage('The draft was saved, but current workspace details could not be refreshed. Reload before another change.');
 }catch(problem){
  if(request.isCurrent()){
   if(uncertain(problem)){setNeedsReload(true);setMessage('This draft save could not be confirmed. Reload the workspace before another change.');}
   setError((problem as Error).message);if(problem instanceof ApiError)setFormError(problem);
  }
 }finally{if(mutation.current===operation)mutation.current=null;if(request.isCurrent())setBusy(false);}
}
if(loading&&!me)return <WorkspaceFrame section="personal" title="Your workspace" description="Your work, your inquiries, your next opportunity."><p role="status">Loading your workspace…</p></WorkspaceFrame>;
if(!me&&identityIssue)return <WorkspaceFrame section="personal" title="Your workspace" description="Your work, your inquiries, your next opportunity."><div className="panel workspace-section-issue" role="alert"><h2>Your workspace is temporarily unavailable</h2><p>{identityIssue}</p><button type="button" className="button" onClick={()=>void load()}>Retry workspace</button></div></WorkspaceFrame>;
if(!me)return <WorkspaceFrame section="personal" title="Your workspace" description="Make your best work visible."><div className="panel" style={{maxWidth:650,margin:'35px auto'}}><span className="eyebrow">Your builder workspace</span><h2 style={{fontSize:32,margin:'15px 0'}}>Make your best work visible.</h2><p>Manage your showcases, receive qualified inquiries, and follow the work they create.</p>{error&&<p className="error" role="alert">{error}</p>}<Link href="/login" className="button primary">Log in</Link> <Link href="/signup" className="button">Create an account</Link></div></WorkspaceFrame>;
const isAdmin=me.roles.includes('ADMIN');
const builderEligible=approvedBuilder(me);
const returnedDraft=currentReturned??(returnedTask?.version===productVersion?returnedTask.draft:undefined);
const editedShowcase=edit?.id?(items.find(item=>item.id===edit.id)??(returnedDraft?.id===edit.id?returnedDraft:undefined)):undefined;
const editIsLive=!!editedShowcase&&builderEligible&&editedShowcase.visibility==='PUBLIC'&&editedShowcase.approvalStatus==='APPROVED'&&editedShowcase.lifecycleStatus==='ACTIVE';
const publication=editedShowcase?{
 live:editIsLive,
 revision:editedShowcase.draftStatus??(editIsLive?undefined:editedShowcase.approvalStatus),
 visibility:editedShowcase.visibility,
}:undefined;
const firstShowcase=builderEligible&&totalOwned===0&&!sectionIssues.showcases;
const canDraft=builderEligible&&!sectionIssues.showcases?.denied&&!loading&&!busy&&!needsReload&&!writeFence;
const capacity=publishing?.limit??me.activeSlotLimit??3;
const summary=!sectionIssues.analytics&&!sectionIssues.showcases&&(
 <WorkspaceOverview moderation={isAdmin} saves={stats.savedCount||0} active={activeCount} capacity={capacity} inquiries={stats.qualifiedInquiries||0} completed={stats.completed||0} onSelect={setTab}/>
);
const publishingTools=(
 <div className="personal-publishing-tools">
  <p className="muted">
   <Link href="/workspace/slots?pool=PROJECT">Publishing slots: 3 free regular projects + 3 free college projects</Link>
   {publishing&&<> · {publishing.regular.used} regular, {publishing.college.used} college, {publishing.extraUsed}/{publishing.extraLimit} shared extras in use</>}
  </p>
  <p className="muted"><Link href="/workspace/hosting">Host a reviewed static frontend demo</Link></p>
 </div>
);
const taskReplyList=canReadInquiryTask&&inquiryTask?.version===inquiryVersion?inquiryTask.page:undefined;
const waitingInquiry=!loading&&!busy&&!sectionIssues.inquiries&&!isAdmin&&me.roles.includes('DEVELOPER')
 ?(currentReply??taskReplyList?.items.find(item=>item.status==='INQUIRY_RECEIVED')):undefined;
const profileState=me.profile?.approval_status;
const profileTask=!isAdmin&&!loading&&me.emailVerified&&me.roles.includes('DEVELOPER')&&tab!=='profile'
 &&(profileState==='DRAFT'||profileState==='CHANGES_REQUESTED');
const draftTask=tab==='showcases'&&canDraft&&!isAdmin&&!sectionIssues.showcases?returnedDraft:undefined;
const inquiryParams=new URLSearchParams(inquiryFilter);
const inquiryRead=inquiryVersion;const active=activeCount;const filtered=items.filter(p=>status==='ACTIVE'?p.lifecycleStatus==='ACTIVE':status==='ARCHIVED'?p.lifecycleStatus==='ARCHIVED':status==='SUSPENDED'?p.lifecycleStatus==='SUSPENDED':p.lifecycleStatus==='DRAFT');const allowed:Record<string,[string,string]>={INQUIRY_RECEIVED:['responded','Mark responded'],RESPONDED:['discussion','Start discussion'],DISCUSSION:['proposal-sent','Mark proposal sent'],PROPOSAL_SENT:['request-hire-confirmation','Request hire confirmation'],HIRED:['in-progress','Mark in progress'],IN_PROGRESS:['request-completion-confirmation','Request completion confirmation']};return <WorkspaceFrame key={me.id+':'+actorEpoch} section="personal" className="workspace-page personal-workspace" title={isAdmin?'Welcome, '+(me.displayName||'there')+'.':'Your workspace'} description={isAdmin?'Support great builders. Keep real work at the heart of getLancer.':me.displayName?'Welcome, '+me.displayName+'.':'Manage your showcases, inquiries, and builder profile.'}
 actions={<>
  {tab==='showcases'&&!firstShowcase&&<button type="button" className="button primary" disabled={!canDraft} onClick={event=>openEditor({...showcaseDefaults},event.currentTarget)}>
   <Plus size={17} aria-hidden="true"/>New draft
  </button>}
  <Link href="/" className="button">Explore projects <ArrowUpRight size={16} aria-hidden="true"/></Link>
 </>}>{!me.emailVerified&&<div className="samplebar">Confirm your email to manage your requests and submit a builder profile. <button className="link" disabled={busy||needsReload||writeFence} onClick={()=>act("/auth/resend-verification")}>Resend email</button></div>}{['showcases','profile'].includes(tab)&&me.roles.includes('DEVELOPER')&&me.profile.approval_status!=='APPROVED'&&(
 <div className="samplebar">
  {me.profile.approval_status==='PROFILE_PENDING'
   ? 'Your builder profile is in review. Approved, active public showcases return to Explore and search after profile approval.'
   : 'Explore and search require an approved builder profile. Your active public showcases are hidden while your profile needs approval.'}
  {tab==='showcases'&&!profileTask&&<button type="button" className="link" onClick={()=>openTaskDestination('profile','workspace-builder-profile')}>Open builder profile</button>}
 </div>
)}{message&&<div className="success" role="status">{message}</div>}{error&&<div className="error" role="alert">{error}{!writeFence&&<button className="button" disabled={loading||busy} onClick={()=>void load()}>Reload workspace</button>}</div>}{writeFence&&<div className="samplebar" role="status">Check current workspace records before another change. <button type="button" className="button" disabled={loading||busy} onClick={()=>void load()}>Reload workspace</button></div>}{(waitingInquiry||draftTask||profileTask)&&<div className="personal-next-steps">
 {waitingInquiry&&<NextAction title="An inquiry is waiting for your reply" detail={waitingInquiry.projectTitle}
  action="View inquiries" onAction={()=>openInquiryTask(waitingInquiry,currentReply?undefined:taskReplyList)}/>}
 {draftTask&&<section className="next-action" aria-labelledby="returned-showcase-title">
  <div><h2 id="returned-showcase-title">Showcase changes requested</h2><p>{draftTask.title}</p></div>
  <button className="button" type="button" onClick={event=>openEditor({...showcaseDefaults,...draftTask,...draftTask.draft},event.currentTarget)}>Edit showcase <ArrowUpRight size={16} aria-hidden="true"/></button>
 </section>}
 {profileTask&&<NextAction title={profileState==='CHANGES_REQUESTED'?'Builder profile changes requested':'Finish your builder profile'}
  detail={profileState==='CHANGES_REQUESTED'?'Review the feedback before submitting again.':'Add your work and expertise, then submit it for approval.'}
  action="Open builder profile" onAction={()=>openTaskDestination('profile','workspace-builder-profile')}/>}
</div>}{Object.entries(sectionIssues).map(([key,issue])=>issue&&<section key={key} className="workspace-section-issue panel"><p role="alert"><strong>{sectionNames[key as WorkspaceSection][0].toUpperCase()+sectionNames[key as WorkspaceSection].slice(1)} {issue.denied?'access is restricted.':'could not be refreshed.'}</strong> {issue.message}</p><button type="button" className="button" disabled={loading||busy} onClick={()=>retrySection(key as WorkspaceSection)}>Retry {sectionNames[key as WorkspaceSection]}</button></section>)}{isAdmin&&<>{summary}{publishingTools}</>}<Tabs className="workspace-layout" orientation="horizontal" value={tab} onValueChange={setTab}><TabsList className="workspace-tabs personal-workspace-tabs" variant="line" aria-label="Personal workspace"><TabsTrigger value="showcases"><Layers size={16}/>Showcases</TabsTrigger><TabsTrigger value="inquiries"><Inbox size={16}/>Inquiries ({inquiries.length})</TabsTrigger><TabsTrigger value="requests">My requests</TabsTrigger><TabsTrigger value="profile" ref={profileTab}><UserRound size={16}/>Profile</TabsTrigger><TabsTrigger value="account">Account</TabsTrigger><TabsTrigger value="analytics"><ChartNoAxesCombined size={16}/>Analytics</TabsTrigger>{me.roles.includes('ADMIN')&&<TabsTrigger value="admin"><ShieldCheck size={16}/>Moderation</TabsTrigger>}</TabsList><TabsContent value="showcases">{taxonomyError&&<p role="alert" className="error">{taxonomyError}</p>}<header className="personal-showcase-heading">
  <h2>Your showcases</h2>
  <p className="muted">{sectionIssues.showcases?.denied?'Showcase capacity is unavailable.':<>{active} / {capacity} active · Drafts and archives do not use capacity.</>}</p>
 </header>{firstShowcase&&<section className="next-action" aria-labelledby="first-showcase-title"><div><span className="next-action-caption">Your next step</span><h2 id="first-showcase-title">Show what you built</h2><p>Start with one project, describe your contribution, and add a screenshot or demo.</p></div><button type="button" className="button" disabled={!canDraft} onClick={event=>openEditor({...showcaseDefaults},event.currentTarget)}>Create your first draft <ArrowUpRight size={16} aria-hidden="true"/></button></section>}<Tabs value={status} onValueChange={setStatus}><TabsList className="showcase-status-tabs" aria-label="Showcase status"><TabsTrigger value="ACTIVE">Active ({active})</TabsTrigger><TabsTrigger value="DRAFT">Drafts & review</TabsTrigger><TabsTrigger value="ARCHIVED">Archived</TabsTrigger><TabsTrigger value="SUSPENDED">Restricted</TabsTrigger></TabsList><TabsContent value={status}>{filtered.length?<div className="personal-showcase-list">{filtered.map(p=>{
   const published=builderEligible&&p.visibility==='PUBLIC'&&p.approvalStatus==='APPROVED'&&p.lifecycleStatus==='ACTIVE';
   return <article key={p.id} id={'showcase-'+p.id} className="panel personal-showcase-row" tabIndex={-1} style={{scrollMarginTop:'var(--nav-height, 80px)'}}>
    <div className="thumbnail personal-showcase-preview"><Preview product={published?p:{...p,imageUrl:tabMediaUrl(p.imageUrl),previewVideoUrl:tabMediaUrl(p.previewVideoUrl)}} playVideo/></div>
    <div className="personal-showcase-info">
     <div className="personal-showcase-title">
      <h3>{p.title}</h3>
      <span className="personal-showcase-state" data-published={published}>
       {published?'Published':p.approvalStatus===p.lifecycleStatus?label(p.approvalStatus):label(p.approvalStatus)+' · '+label(p.lifecycleStatus)}
      </span>
     </div>{p.visibility!=='PUBLIC'?<p className="muted">Private showcase. Use access grants to share it with specific people.</p>:p.approvalStatus==='APPROVED'&&p.lifecycleStatus==='DRAFT'&&me.profile.approval_status==='APPROVED'&&<p className="samplebar">This showcase is approved. Select Activate to list it in Explore and search.</p>}{p.draftStatus&&<p className="samplebar"><strong>{p.draftStatus==='PENDING_REVIEW'?'Update in review':p.draftStatus==='CHANGES_REQUESTED'?'Changes requested for update':'Draft update'}</strong>{published&&<> · Visitors continue to see the published version.</>}</p>}{p.moderationReason&&<p className="samplebar">{p.moderationReason} <Link href={'/report?product='+p.id}>Request a moderation review</Link></p>}</div>
    <div className="personal-showcase-actions">
     {p.lifecycleStatus==='DRAFT'&&<Link className="button" href={publishingSlotsHref('regular',p.id)}>Manage publishing capacity</Link>}
     {published&&p.slug&&<Link href={'/products/'+encodeURIComponent(p.slug)} className="button">View showcase <ArrowUpRight size={16} aria-hidden="true"/></Link>}
     <button className="button" disabled={busy||needsReload||writeFence||p.lifecycleStatus==='SUSPENDED'||p.draftStatus==='PENDING_REVIEW'} onClick={event=>openEditor({...showcaseDefaults,...p,...p.draft},event.currentTarget)}>Edit showcase</button>{p.draftStatus&&p.draftStatus!=='PENDING_REVIEW'&&p.lifecycleStatus!=='SUSPENDED'&&<button className="button primary" disabled={busy||needsReload||writeFence} onClick={()=>act('/developer/products/'+p.id+'/submit')}>Submit update for review</button>}{p.lifecycleStatus==='ACTIVE'?<button className="button" disabled={busy||needsReload||writeFence} onClick={()=>act('/developer/products/'+p.id+'/archive')}>Archive</button>:p.approvalStatus==='APPROVED'?<button className="button primary" disabled={busy||needsReload||writeFence} onClick={()=>act('/developer/products/'+p.id+'/activate')}>Activate</button>:['DRAFT','CHANGES_REQUESTED'].includes(p.approvalStatus)?<><label className="button" style={{cursor:'pointer'}}>Upload proof image<input type="file" accept="image/png,image/jpeg" style={{display:'none'}} disabled={busy||needsReload||writeFence} onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(!f||mutation.current||needsReload||writeFence)return;const operation=Symbol('proof upload');mutation.current=operation;const form=new FormData();form.set('file',f);setBusy(true);setError('');try{await request('/developer/products/'+p.id+'/media',{method:'POST',body:form});if(!request.isCurrent())return;setNeedsReload(true);if(await load()&&request.isCurrent())setMessage('Proof image uploaded.');else if(request.isCurrent())setMessage('Proof was uploaded, but current workspace details could not be refreshed. Reload before another change.');}catch(e){if(request.isCurrent()){if(uncertain(e)){setNeedsReload(true);setMessage('This upload could not be confirmed. Reload the workspace before trying again.');}setError((e as Error).message);}}finally{if(mutation.current===operation)mutation.current=null;if(request.isCurrent())setBusy(false);}}}/></label><button className="button primary" disabled={busy||needsReload||writeFence} onClick={()=>act('/developer/products/'+p.id+'/submit')}>Submit for review</button></>:null}</div>
   </article>;
  })}</div>:!firstShowcase&&!sectionIssues.showcases&&!loading&&<div className="empty"><Layers size={30} style={{margin:'auto'}}/><h2>{status==='ACTIVE'?'Your best work belongs here.':'Nothing here yet.'}</h2><p>Create a draft and add proof of what you built.</p></div>}</TabsContent></Tabs><MoreRecords<WorkspaceProduct> request={request} key={"products"+status+productVersion} firstPage={productPage} path={"/developer/products?lifecycleStatus="+status} onItems={rows=>setItems(old=>[...old,...rows.filter(r=>!old.some(x=>x.id===r.id))])}/>
  {me.roles.includes('DEVELOPER')&&<section className="panel personal-builder-profile" aria-labelledby="personal-builder-profile-heading">
   <h2 id="personal-builder-profile-heading">Builder profile</h2>
   <div className="personal-builder-profile-row">
    <ProfileAvatar name={me.displayName||me.profile.display_name||'Builder'} src={tabMediaUrl(profileAvatarUrl(me.avatarUrl))}/>
    <div className="personal-builder-profile-identity">
     <strong>{me.displayName||me.profile.display_name||'Your profile'}</strong>
     {me.profile.headline&&<p className="muted">{me.profile.headline}</p>}
    </div>
    <button type="button" className="button" onClick={()=>{
     setTab('profile');
     profileTab.current?.focus();
    }}>Edit profile <ArrowUpRight size={16} aria-hidden="true"/></button>
   </div>
  </section>}
 </TabsContent><TabsContent value="inquiries"><h2 style={{fontSize:25}}>Qualified inquiries</h2><form className="form panel" aria-label="Filter qualified inquiries" key={inquiryFilter} onSubmit={filterInquiries}><label htmlFor="inquiry-status">Status</label><select id="inquiry-status" name="status" defaultValue={inquiryParams.get('status')??''}><option value="">All statuses</option>{['INQUIRY_RECEIVED','RESPONDED','DISCUSSION','PROPOSAL_SENT','HIRE_PENDING_CONFIRMATION','HIRED','IN_PROGRESS','COMPLETION_PENDING_CONFIRMATION','COMPLETED','NOT_HIRED'].map(s=><option key={s} value={s}>{label(s)}</option>)}</select><div className="split"><label>From<input type="date" name="from" defaultValue={inquiryParams.get('from')??''}/></label><label>Through<input type="date" name="to" defaultValue={inquiryParams.get('to')??''}/></label></div><button className="button" disabled={busy||needsReload||writeFence||sectionIssues.inquiries?.denied}>Apply filters</button></form><p className="muted">Only email-confirmed inquiries appear here. Open Delivery & payments to propose scope, record an agreement and manage accepted milestones.</p>{inquiries.length?inquiries.map(i=><article className="row personal-task-destination" key={i.id} id={'workspace-inquiry-'+i.id} tabIndex={-1}><div className="grow"><h3>{i.clientName} · {i.projectTitle}</h3><p className="summary">{i.description}</p><p className="muted">{label(i.budgetBand)} · {label(i.timelineBand)} · {label(i.status)}</p><a className="link" href={'mailto:'+i.clientEmail}>{i.clientEmail}</a></div>{i.chatAvailable&&<OpenChat room={'project-'+i.id} label="Reply in chat"/>}<Link className="button" href={'/workspace/delivery?inquiryId='+i.id}>Discuss a proposal</Link><button className="button" onClick={()=>void openHistory(i.id)}>History</button>{i.status==='DISCUSSION'?<ProposalReport disabled={busy||needsReload||writeFence} onSubmit={body=>act('/inquiries/'+i.id+'/proposal-sent',body)}/>:allowed[i.status]&&<button className="button primary" disabled={busy||needsReload||writeFence} onClick={()=>act('/inquiries/'+i.id+'/'+allowed[i.status][0])}>{allowed[i.status][1]}</button>}{['INQUIRY_RECEIVED','RESPONDED','DISCUSSION','PROPOSAL_SENT'].includes(i.status)&&<button className="button" disabled={busy||needsReload||writeFence} onClick={()=>act('/inquiries/'+i.id+'/not-hired')}>Close as not hired</button>}</article>):!sectionIssues.inquiries&&!loading&&<div className="empty"><Inbox style={{margin:'auto'}}/><h2>No qualified inquiries yet.</h2><p>Share your published projects to help clients discover your work.</p></div>}{!loading&&!busy&&inquiryPage&&<MoreRecords<Inquiry> request={request} key={"inquiries"+inquiryRead} firstPage={inquiryPage} path={"/developer/inquiries"+inquiryFilter} onItems={rows=>{if(inquiryRead===inquiryGeneration.current)setInquiries(old=>[...old,...rows.filter(r=>!old.some(x=>x.id===r.id))]);}} onError={problem=>{if(inquiryRead===inquiryGeneration.current)inquiryFailure(problem);}}/>}</TabsContent><TabsContent value="requests"><ClientRequests reload={load} request={request} key={me.id+':'+actorEpoch} verified={me.emailVerified}/></TabsContent><TabsContent value="profile"><div id="workspace-builder-profile" className="personal-task-destination" tabIndex={-1}><ProfileForm request={request} key={me.id+':'+actorEpoch} me={me} reload={load} setError={setError}/></div></TabsContent><TabsContent value="account"><AccountSettings reload={load} request={request} key={me.id+':'+actorEpoch} email={me.email} emailVerified={me.emailVerified} builderStatus={me.roles.includes("DEVELOPER")?me.profile.approval_status:undefined} resendVerification={()=>act("/auth/resend-verification")} isAdmin={me.roles.includes("ADMIN")}/></TabsContent><TabsContent value="analytics"><h2>Your marketplace outcomes</h2>{!sectionIssues.analytics&&<><div className="catalog-grid" style={{marginTop:25}}>{[['Qualified inquiries',stats.qualifiedInquiries],['Client-confirmed hires',stats.confirmedHires],['Completed engagements',stats.completed],['Project views',stats.product_view],['Live demo clicks',stats.live_demo_click],['Video clicks',stats.demo_video_click],['Saved by clients',stats.savedCount],['Similar-build interest',stats.build_similar_click]].map(([k,v])=><div className="panel" key={k}><p>{k}</p><strong style={{fontSize:40}}>{v||0}</strong></div>)}</div><p className="muted">Response rate: {stats.responseRate==null?'Not enough data':Math.round(stats.responseRate)+'%'} · Average first response: {stats.averageResponseHours==null?'Not available':Number(stats.averageResponseHours).toFixed(1)+' hours'} · Sample: {stats.responseSample||0}</p><p className="muted" style={{marginTop:24}}>Unconfirmed and restricted inquiries are excluded. Response measurements include inquiries confirmed at least 48 hours ago.</p></>}</TabsContent>{me.roles.includes('ADMIN')&&<TabsContent value="admin"><AdminTools reload={load} onDenied={request.onDenied} request={request} openReport={(id,destination)=>void openReport(id,undefined,destination)} reportRefresh={reportRefresh} queue={!sectionIssues.moderation?.denied&&<div className="control-center-review-list"><h2 id="moderation-queue" tabIndex={-1}>Review queue</h2><div className="control-center-review-actions"><Link prefetch={false} className="button" href="/admin">Admin Dashboard</Link><button type="button" className="button" disabled={loading||busy||writeFence} onClick={()=>void load()}>{loading?'Refreshing review queue…':'Refresh review queue'}</button></div><p className="muted">Check proof, contribution, ownership, links and confidentiality before approval.</p>{profiles.map(p=><div className="row" key={p.id}><div className="grow"><h3>{p.displayName}</h3><p>{p.headline} · {label(p.approval_status)}</p><p className="muted">{p.bio}</p></div><button className="button" onClick={()=>setReview({kind:'profiles',item:p})}>Review profile</button></div>)}<h3 id="moderation-projects">Projects to review</h3>{queue.map(p=><div className="row" key={p.id}><div className="grow"><h3>{p.title}</h3><p className="muted">{p.builder} · {label(p.approvalStatus)} · {p.summary}</p></div><button className="button" onClick={()=>setReview({kind:'products',item:p})}>Review project</button></div>)}<MoreRecords<WorkspaceProduct> request={request} key={"queue"+generation} path={moderationList('projects')} firstPage={moderationPages[0]} onItems={rows=>setQueue(old=>[...old,...rows.filter(r=>!old.some(x=>x.id===r.id))])}/><MoreRecords<ProfileQueue> request={request} key={"profiles"+generation} path="/admin/profiles/pending" firstPage={moderationPages[1]} onItems={rows=>setProfiles(old=>[...old,...rows.filter(r=>!old.some(x=>x.id===r.id))])}/><h2 id="moderation-reports" style={{marginTop:35}}>Reports</h2>{reports.map(p=><div className="row" key={p.id}><div className="grow"><h3>{label(p.reason)} · {label(p.status)}</h3><p>{p.detail}</p></div><button className="button" type="button" onClick={()=>void openReport(p.id,p,'moderation-reports')}>{p.status==='RESOLVED'?'View decision':'Review report'}</button></div>)}<MoreRecords<ReportItem> request={request} key={"reports"+generation} path={moderationList('reports')} firstPage={moderationPages[2]} onItems={rows=>setReports(old=>[...old,...rows.filter(r=>!old.some(x=>x.id===r.id))])}/><h2 style={{marginTop:35}}>Review moderation</h2>{reviews.map(p=><div className="row" key={p.id}><div className="grow"><h3>{p.rating} / 5</h3><p>{p.review_text}</p></div><button className="button" onClick={()=>setReview({kind:'reviews',item:p})}>Moderate review</button></div>)}<MoreRecords<ReviewItem> request={request} key={"reviews"+generation} path="/admin/reviews" firstPage={moderationPages[3]} onItems={rows=>setReviews(old=>[...old,...rows.filter(r=>!old.some(x=>x.id===r.id))])}/></div>}/></TabsContent>}</Tabs>{!isAdmin&&<>{summary}{publishingTools}</>}{edit&&<ShowcaseEditor edit={edit} publication={publication} coverNeedsRetry={coverNeedsRetry} onEdit={setEdit} onSave={save} onClose={()=>setEdit(null)} onProfile={()=>{setEdit(null);setTab('profile');}} onRestoreFocus={restoreEditorFocus}
 busy={busy} blocked={busy||needsReload||writeFence} categories={categories} technologies={technologies} formError={formError} error={error} galleryDirty={galleryDirty}
 privateAccess={edit.id&&edit.visibility!=='PUBLIC'&&edit.lifecycleStatus!=='SUSPENDED'?<PrivateAccess reload={load} request={request} product={{id:edit.id}}/>:undefined}
 proofImages={edit.id&&['DRAFT','CHANGES_REQUESTED'].includes(edit.approvalStatus||'DRAFT')?<ProofEditor request={request} key={edit.id} product={{id:edit.id,approvalStatus:edit.approvalStatus||'DRAFT'}} onChange={load} onDraftChange={setGalleryDirty}/>:undefined}/>}<Dialog open={!!review} onOpenChange={v=>!v&&closeReview()}><DialogContent className="workspace-dialog" onCloseAutoFocus={restoreReportFocus} style={{maxHeight:'88vh',overflowY:'auto',maxWidth:700}}><DialogHeader><DialogTitle>{review?.report?.status==='RESOLVED'?'Report decision history':'Moderation decision'}</DialogTitle><DialogDescription>{review?.report?.status==='RESOLVED'?'This report has been resolved.':'Every decision records your identity and a reason.'}</DialogDescription></DialogHeader>{review?.report?.status==='RESOLVED'?<ReportDecision report={review.report}/>:review&&<form className="form showcase-moderation-form" onSubmit={async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget));const ok=await act('/admin/'+review.kind+'/'+review.item.id+'/'+data.action+(review.item.draftReviewId?'?draftReviewId='+encodeURIComponent(review.item.draftReviewId):''),{reason:data.reason,targetAction:data.targetAction});if(ok){if(review.kind==="reports")setReportRefresh(value=>value+1);closeReview()}}}>{review.item.previewVideoUrl?<video className="listing-preview-video" src={tabMediaUrl(review.item.previewVideoUrl)} aria-label="Submitted video preview" controls playsInline preload="metadata"/>:review.item.imageUrl&&<img src={tabMediaUrl(review.item.imageUrl)} alt="Submitted cover image"/>}{review.item.media?.map((m)=><img key={m.id} src={tabMediaUrl(m.url)} alt={m.alt||"Submitted proof"} loading="lazy"/>)}{[review.item.category,review.item.technology,review.item.visibility].some(Boolean)&&<p>{[review.item.category,review.item.technology,review.item.visibility].filter(Boolean).join(' · ')}</p>}{review.item.liveUrl&&<ExternalLink href={review.item.liveUrl} target="_blank" rel="noopener noreferrer">Inspect live demo ↗</ExternalLink>}{review.item.videoUrl&&<ExternalLink href={review.item.videoUrl} target="_blank" rel="noopener noreferrer">Inspect demo video ↗</ExternalLink>}<p>{review.item.description||review.item.bio||review.item.detail||review.item.review_text}</p>{review.item.contribution&&<p>{review.item.contribution}</p>}{review.kind==='profiles'&&<section className="stack"><p>{[review.item.country,review.item.time_zone,review.item.languages].filter(Boolean).join(' · ')}</p>{([['github_url','GitHub'],['linkedin_url','LinkedIn'],['website_url','Personal website']] as const).map(([field,title])=>review.item[field]&&<ExternalLink key={field} className="link" href={review.item[field]||''} target="_blank" rel="noopener noreferrer">{title} ↗</ExternalLink>)}</section>}{(review.item.approvalStatus==="SUSPENDED"||review.item.approval_status==="SUSPENDED")&&<p className="samplebar">This item is suspended. Approve only after checking that the reason for suspension is resolved.</p>}{review.target&&<section className="panel reported-evidence"><h3>Reported {(review.item.target_type||'content').toLowerCase()}</h3><p>{review.target.title||review.target.display_name||review.target.review_text}</p><p>{review.target.description||review.target.bio}</p>{review.target.imageUrl&&<img src={tabMediaUrl(review.target.imageUrl)} alt="Reported project proof"/>}<p className="muted">State: {review.target.approvalStatus||review.target.approval_status||review.target.moderation_status}</p><div className="showcase-field"><label htmlFor="report-action">Action on reported content</label><select id="report-action" name="targetAction" defaultValue="NONE"><option value="NONE">Resolve without restriction</option>{['PRODUCT','USER'].includes(review.item.target_type||'')&&<option value="SUSPEND">Suspend project or account</option>}{review.item.target_type==='INQUIRY'&&<><option value="QUARANTINE">Quarantine inquiry</option><option value="BLOCK">Block spam inquiry</option><option value="RESTORE">Restore inquiry</option></>}{review.item.target_type==='REVIEW'&&<option value="HIDE">Hide reported review</option>}</select></div></section>}{review.item.liveUrl&&<ExternalLink href={review.item.liveUrl} target="_blank" rel="noopener noreferrer" className="link">Inspect external demo ↗</ExternalLink>}<div className="showcase-field"><label htmlFor="reason">Reason</label><textarea id="reason" name="reason" required minLength={3} maxLength={2000}/></div><div className="stack moderation-actions">{(review.kind==='reports'?['resolve']:review.kind==='reviews'?['publish','hide']:review.kind==='profiles'?['approve','request-changes','suspend']:review.item.draftReviewId?['approve','request-changes','reject']:['approve','request-changes','reject','suspend']).map(a=><button key={a} name="action" value={a} className="button" disabled={busy||needsReload||writeFence} onClick={e=>{const form=e.currentTarget.form;if(form){let input=form.querySelector('input[name=action]') as HTMLInputElement;if(!input){input=document.createElement('input');input.type='hidden';input.name='action';form.appendChild(input)}input.value=a}}}>{label(a.replaceAll('-',' '))}</button>)}</div>{error&&<div className="error">{error}</div>}</form>}</DialogContent></Dialog><Dialog open={!!history} onOpenChange={v=>!v&&closeHistory()}><DialogContent className="workspace-dialog"><DialogHeader><DialogTitle>Inquiry history</DialogTitle><DialogDescription>Status changes are recorded with the actor and date.</DialogDescription></DialogHeader>{history?.events.map((e,i)=><div className="row" key={i}><div><strong>{label(e.event_type)}</strong><p className="muted">{label(e.actor_type)} · {new Date(e.created_at).toLocaleString()}</p></div></div>)}</DialogContent></Dialog></WorkspaceFrame>}
