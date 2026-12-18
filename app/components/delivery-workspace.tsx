'use client';
import ExternalLink from '@/app/components/external-link';


import {useCallback,useEffect,useEffectEvent,useRef,useState,type FormEvent,type ReactNode} from 'react';
import Link from 'next/link';
import {ArrowUpRight,CheckCircle2,Clock3,Plus,ShieldCheck} from 'lucide-react';
import {api,ApiError} from '@/lib/api';
import {createDeliveryPreview,deliveryStatus,engagementPage,mergeEngagements,inr,rupeesToMinor,type CheckoutOrder,type Engagement,type EngagementDetail,type EngagementPage,type EngagementSource,type PaymentConfig,type PaymentSummary,type Proposal,type ProposalMilestone} from '@/lib/delivery';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {WorkspaceFrame,PreviewControls} from './workspace-frame';
import {Field,TeamForm} from './workspace-form';
import MoreRecords from './more-records';
import './teams.css';

type CheckoutResult={razorpay_payment_id:string;razorpay_signature:string};
type RazorpayInstance={open:()=>void;close?:()=>void;on:(event:string,handler:(value:{error?:{description?:string}})=>void)=>void};
type RazorpayConstructor=new(options:Record<string,unknown>)=>RazorpayInstance;
declare global{interface Window{Razorpay?:RazorpayConstructor}}
let checkoutLoading:Promise<RazorpayConstructor>|undefined;

function loadCheckout():Promise<RazorpayConstructor>{
 if(window.Razorpay)return Promise.resolve(window.Razorpay);
 if(checkoutLoading)return checkoutLoading;
 checkoutLoading=new Promise<RazorpayConstructor>((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.async=true;
  const timeout=window.setTimeout(()=>{script.remove();checkoutLoading=undefined;reject(new Error('Razorpay Checkout could not load. Refresh the payment status before trying again.'));},15000);
  script.onload=()=>{window.clearTimeout(timeout);if(window.Razorpay)resolve(window.Razorpay);else{checkoutLoading=undefined;reject(new Error('Razorpay Checkout is unavailable. Please refresh the payment status.'));}};
  script.onerror=()=>{window.clearTimeout(timeout);script.remove();checkoutLoading=undefined;reject(new Error('Razorpay Checkout could not load. Your order remains available for reconciliation.'));};document.head.append(script);
 });
 return checkoutLoading;
}

const disabledConfig:PaymentConfig={enabled:false,mode:'disabled',reason:'Payments are not enabled.'};
const records=<T,>(value:T[]|{items:T[]}):T[]=>Array.isArray(value)?value:value.items;
const engagementRequest=async(path:string,init?:RequestInit)=>engagementPage(await api(path,init));
const confirmedPaid=(payment:PaymentSummary|undefined)=>!!payment&&payment.status==='CAPTURED'&&payment.refundedMinor===0;
const milestonePayment=(payments:PaymentSummary[],id:string)=>payments.find(p=>p.milestoneId===id&&confirmedPaid(p))||payments.find(p=>p.milestoneId===id&&['CREATING','UNKNOWN','ORDER_CREATED','AUTHORIZED','DISPUTED'].includes(p.status))||payments.filter(p=>p.milestoneId===id).at(-1);
const uncertainPaymentStatuses=['CREATING','UNKNOWN'];
const heldPaymentStatuses=['PARTIALLY_REFUNDED','REFUNDED','DISPUTED'];

function milestoneNextStep(status:string,side:Engagement['side'],active:boolean,demo:boolean,config:PaymentConfig,payment?:PaymentSummary){
 if(!active)return;
 if(status==='SUBMITTED')return side==='BUYER'
  ?'The buyer can accept the deliverable or request a revision. Acceptance is required before checkout.'
  :'Awaiting the buyer’s review. Checkout requires the buyer’s acceptance.';
 if(status!=='ACCEPTED')return 'The seller submits the deliverable for buyer review. Checkout opens after acceptance.';
 if(confirmedPaid(payment))return;
 if(payment&&heldPaymentStatuses.includes(payment.status))return 'An operator must review this payment before another checkout. The provider handles refunds and transfer reversals.';
 if(payment&&uncertainPaymentStatuses.includes(payment.status))return 'The order is unconfirmed. Use the payment record ID to ask an operator to reconcile it before trying again.';
 if(!demo&&!config.enabled)return config.reason||'The milestone is accepted. Payment collection is currently unavailable.';
 if(payment&&['ORDER_CREATED','AUTHORIZED'].includes(payment.status))return side==='BUYER'
  ?'A checkout already exists. Refresh provider status if you completed it before resuming.'
  :'A buyer checkout exists. Payment status updates after provider confirmation.';
 if(side==='SELLER')return 'Accepted by the buyer. Awaiting buyer payment.';
 return demo?'The milestone is accepted. The buyer can simulate payment.':'The buyer can start checkout once the seller’s linked payment account is ready.';
}

function actionAvailable(record:EngagementDetail|null,dialog:string){
 if(!dialog||dialog==='source')return true;if(!record)return false;
 const [action,id]=dialog.split(':'),proposal=record.proposals.slice().sort((a,b)=>b.revision-a.revision)[0];
 if(action==='proposal')return record.side==='SELLER'&&record.status==='OPEN'&&(!proposal||['DRAFT','WITHDRAWN','REJECTED'].includes(proposal.status));
 if(['send','withdraw','reject','accept-proposal'].includes(action))return record.status==='OPEN'&&!!proposal&&(action==='send'?proposal.status==='DRAFT':proposal.status==='SENT');
 if(action==='completion')return record.status===(record.side==='BUYER'?'COMPLETION_PENDING':'ACTIVE');
 if(action==='dispute')return ['OPEN','ACTIVE','COMPLETION_PENDING','COMPLETED'].includes(record.status);
 const milestone=record.milestones.find(item=>item.id===id);return record.status==='ACTIVE'&&!!milestone&&milestone.status===(action==='submit'?'IN_PROGRESS':'SUBMITTED');
}
const date=(value:string)=>new Date(/^\d{4}-\d{2}-\d{2}$/.test(value)?value+'T00:00:00':value).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});

export default function DeliveryWorkspace({demo=false}:{demo?:boolean}){
 const [preview]=useState(()=>demo?createDeliveryPreview():null);
 const [section,setSection]=useState('proposal');
 const sectionTabs=useRef<HTMLDivElement>(null);
 const [actor,setActor]=useState<'BUYER'|'SELLER'>('SELLER'),[items,setItems]=useState<Engagement[]>([]),[selected,setSelected]=useState(''),[detail,setDetail]=useState<EngagementDetail|null>(null),[payments,setPayments]=useState<PaymentSummary[]>([]),[config,setConfig]=useState<PaymentConfig>(disabledConfig),[authenticated,setAuthenticated]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[dialog,setDialog]=useState(''),[source,setSource]=useState<Partial<EngagementSource>>({}),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [page,setPage]=useState<EngagementPage>({items:[],page:0,hasMore:false}),[listVersion,setListVersion]=useState(0),[selecting,setSelecting]=useState(false);
 const errorSummary=useRef<HTMLDivElement>(null),generation=useRef(0),listGeneration=useRef(0),selectedId=useRef(''),opener=useRef<HTMLElement|null>(null),paymentKeys=useRef(new Map<string,string>()),checkoutAlive=useRef(true),checkoutGeneration=useRef(0),gatewayRef=useRef<RazorpayInstance|null>(null),mutating=useRef(false);
 const side=detail?.side,base='/engagements/'+selected,blocked=!!detail&&['DISPUTED','CANCELLED','COMPLETED'].includes(detail.status),proposal=detail?.proposals.slice().sort((a,b)=>a.revision-b.revision).at(-1),milestone=detail?.milestones.find(m=>m.id===dialog.split(':')[1]);
 function showDialog(value:string,button:HTMLButtonElement){opener.current=button;setDialog(value);setError('');}
 function invalidateCheckout(){checkoutGeneration.current++;const previous=gatewayRef.current;gatewayRef.current=null;try{previous?.close?.();}catch{/* Ignore SDK close errors; callbacks are already invalid. */}}
 function clearProtected(){setSection('proposal');invalidateCheckout();listGeneration.current=-1;setItems([]);setDetail(null);setPayments([]);setAuthenticated(false);setConfig(disabledConfig);setDialog('');setPage({items:[],page:0,hasMore:false});setSelecting(false);}
 useEffect(()=>{if(error)errorSummary.current?.focus();},[error]);
 async function engagement(id:string):Promise<[EngagementDetail,PaymentSummary[]]>{
  if(preview)return [preview.detail(id),preview.payments(id)];
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))throw new Error('This engagement link is invalid. Open a valid engagement link and retry.');
  const path='/engagements/'+encodeURIComponent(id),[record,paymentResponse]=await Promise.all([api(path),api(path+'/payments')]);return [record,records<PaymentSummary>(paymentResponse)];
 }
 async function load(id=selectedId.current,keepDetail=false){
  invalidateCheckout();const run=++generation.current;listGeneration.current=run;selectedId.current=id;setSelected(id);setLoading(true);setSelecting(false);if(!keepDetail){setDetail(null);setPayments([]);}setError('');
  try{
   let collection:EngagementPage,paymentConfig:PaymentConfig;
   if(preview){collection=engagementPage(preview.list());paymentConfig={enabled:false,mode:'disabled',reason:'Preview payments are local simulations. No gateway is contacted.'};}
   else{await api('/me');const [response,paymentResponse]=await Promise.all([api('/engagements'),api('/payments/config')]);collection=engagementPage(response);paymentConfig=paymentResponse;}
   if(collection.page!==0)throw new Error('The first engagement page could not be verified. Please retry.');
   const next=id||collection.items[0]?.id||'';
   let record:EngagementDetail|null=null,summary:PaymentSummary[]=[];
   if(next)[record,summary]=await engagement(next);
   if(run!==generation.current)return;
   setItems(record?mergeEngagements(collection.items,[record]):collection.items);setPage(collection);setListVersion(run);selectedId.current=next;setSelected(next);setDetail(record);setPayments(summary);setConfig(paymentConfig);setAuthenticated(true);return {record};
  }catch(e){if(run===generation.current){clearProtected();setError((e as Error).message);return false;}}finally{if(run===generation.current)setLoading(false);}
 }
 async function selectEngagement(id:string){
  setSection('proposal');
  invalidateCheckout();const run=++generation.current;selectedId.current=id;setSelected(id);setSelecting(true);setDetail(null);setPayments([]);setMessage('');setError('');setDialog('');
  try{const [record,summary]=await engagement(id);if(run!==generation.current)return;setItems(current=>mergeEngagements(current,[record]));setDetail(record);setPayments(summary);}
  catch(e){if(run===generation.current){clearProtected();setError((e as Error).message);}}
  finally{if(run===generation.current)setSelecting(false);}
 }
 function pageError(e:unknown){if(listVersion===listGeneration.current&&e instanceof ApiError&&(e.status===401||e.status===403)){generation.current++;listGeneration.current++;clearProtected();setError(e.message);}}
 const invalidateDeliveryReads=useCallback(()=>{
  generation.current++;
  listGeneration.current++;
 },[]);
 const loadFromLocation=useEffectEvent(()=>{
  const query=new URLSearchParams(window.location.search),inquiry=query.get('inquiryId'),business=query.get('businessRequestId');
  if(inquiry){setSource({inquiryId:inquiry});setDialog('source');}else if(business){setSource({businessRequestId:business,candidateKind:query.get('candidateKind')==='TEAM'?'TEAM':'BUILDER',candidateId:query.get('candidateId')||''});setDialog('source');}
  void load(query.get('engagementId')||query.get('id')||'');
 });
 useEffect(()=>{
  let active=true;checkoutAlive.current=true;
  queueMicrotask(()=>{if(active)loadFromLocation();});
  return()=>{active=false;invalidateDeliveryReads();checkoutAlive.current=false;invalidateCheckout();};
 },[invalidateDeliveryReads]);
 async function change(work:()=>Promise<unknown>|unknown,note='Changes saved.',nextId=selected){
  if(mutating.current)throw new Error('An update is already in progress.');mutating.current=true;let run=generation.current,saved=false;
  setBusy(true);setError('');setMessage('');
  try{const result=await work();if(!checkoutAlive.current||run!==generation.current)return false;const resultId=typeof result==='object'&&result&&'id'in result?String(result.id):nextId;saved=true;const refresh=load(nextId||resultId,true);run=generation.current;const refreshed=await refresh;if(!checkoutAlive.current||run!==generation.current)return false;if(!refreshed)throw new Error('The action was saved, but the workspace could not be refreshed. Reload to verify its current state.');setMessage(preview?'Local sample: '+note:note);setDialog('');return result;}
  catch(e){if(!checkoutAlive.current||run!==generation.current)return false;if(!preview&&!saved){if(e instanceof ApiError&&[401,403,404].includes(e.status))clearProtected();else if(!(e instanceof ApiError&&[400,422].includes(e.status))){const refresh=load(nextId,true);run=generation.current;const refreshed=await refresh;if(!checkoutAlive.current||run!==generation.current)return false;if(refreshed&&!actionAvailable(refreshed.record,dialog))setDialog('');}}setError((e as Error).message);throw e;}finally{mutating.current=false;if(checkoutAlive.current)setBusy(false);}
 }
 function act(work:()=>Promise<unknown>|unknown,note?:string){void change(work,note).catch(()=>{});}
 const post=(path:string,body:unknown={})=>api(path,{method:'POST',body:JSON.stringify(body)});
 async function saveSource(body:EngagementSource){
  const saved=await change(()=>preview?preview.create(body):post('/engagements',body),'Engagement created.','');
  if(saved)setSection('proposal');
  return saved;
 }
 async function saveProposal(body:{scope:string;terms:string;milestones:ProposalMilestone[]}){if(!detail)return false;return change(()=>preview?preview.proposal(selected,body):post(base+'/proposals',body),'Proposal draft saved.');}
 async function proposalAction(action:string,consent=false){if(!proposal)return false;return change(()=>preview?preview.proposalAction(selected,proposal.id,action,consent):post(base+'/proposals/'+proposal.id+'/'+action,consent?{consent:true}:{}),'Proposal '+action+' recorded.');}
 async function milestoneAction(id:string,action:string,body:Record<string,string>={}){if(!detail?.milestones.some(item=>item.id===id))return false;return change(()=>preview?preview.milestoneAction(selected,id,action,body):post(base+'/milestones/'+id+'/'+action,body),action==='submit'?'Deliverable submitted for buyer review.':action==='request-revision'?'Revision request recorded.':action==='accept'?'Deliverable acceptance recorded. Payment is separate.':'Milestone started.');}
 async function reconcile(paymentId:string){return change(()=>post('/payments/'+paymentId+'/reconcile'),'Provider payment status refreshed.');}
 async function pay(milestoneId:string){
  if(preview){act(()=>preview.simulatePayment(selected,milestoneId),'Payment simulated locally. No money moved.');return;}
  if(!config.enabled||!detail||detail.side!=='BUYER'||blocked)return;
  invalidateCheckout();const checkoutRun=checkoutGeneration.current,currentCheckout=()=>checkoutAlive.current&&checkoutRun===checkoutGeneration.current;setBusy(true);setError('');setMessage('');
  const current=selected;
  try{
   if(milestonePayment(payments,milestoneId)?.status==='REJECTED')paymentKeys.current.delete(milestoneId);
   const key=paymentKeys.current.get(milestoneId)||crypto.randomUUID();paymentKeys.current.set(milestoneId,key);
   const order:CheckoutOrder=await api('/milestones/'+milestoneId+'/payment-order',{method:'POST',headers:{'Idempotency-Key':key},body:'{}'});
   if(!currentCheckout())return;
   if(order.status!=='ORDER_CREATED'||!order.orderId||!order.keyId){await load(current);setMessage('The order is pending confirmation. Reconcile its status before attempting another payment.');setBusy(false);return;}
   const Razorpay=await loadCheckout();if(!currentCheckout())return;let verifying=false;
   const checkout=new Razorpay({key:order.keyId,order_id:order.orderId,amount:order.amountMinor,currency:order.currency,name:'getLancer',description:detail.title,
    handler:async(result:CheckoutResult)=>{
     if(!currentCheckout()||verifying)return;verifying=true;
     try{await post('/payments/'+order.id+'/verify',{razorpay_payment_id:result.razorpay_payment_id,razorpay_signature:result.razorpay_signature});if(currentCheckout()&&await load(current))setMessage('Provider confirmation received. The payment status below reflects server verification.');}
     catch(e){if(currentCheckout()){await load(current);setError((e as Error).message+' Refresh the workspace to reconcile the payment.');}}
     finally{if(checkoutAlive.current)setBusy(false);}
    },modal:{ondismiss:()=>{if(currentCheckout()&&!verifying){invalidateCheckout();setBusy(false);setMessage('Checkout closed. Refresh the provider status if you completed a payment.');void load(current);}}},theme:{color:'#175CD3'}});
   gatewayRef.current=checkout;checkout.on('payment.failed',value=>{if(currentCheckout()&&!verifying){setMessage(value.error?.description||'The payment was not completed. Refresh the provider status before retrying.');}});checkout.open();
  }catch(e){if(currentCheckout()){if(e instanceof ApiError&&e.code==='PAYMENT_ORDER_REJECTED')paymentKeys.current.delete(milestoneId);await load(current);setError((e as Error).message);setBusy(false);}}
 }
 const allPaid=!!detail?.milestones.length&&detail.milestones.every(m=>m.status==='ACCEPTED'&&confirmedPaid(milestonePayment(payments,m.id))&&(demo||milestonePayment(payments,m.id)?.mode==='live'));
 const completed=detail?.milestones.filter(m=>m.status==='ACCEPTED').length||0;

 return <WorkspaceFrame section="delivery" preview={demo} className="delivery-page delivery-workspace" title="Delivery & payments" actions={authenticated&&<button className="button" disabled={busy} onClick={event=>{setSource({});showDialog('source',event.currentTarget);}}><Plus size={16} aria-hidden="true"/>Create engagement</button>}>
  {demo&&<PreviewControls title="Interactive delivery preview" note="This is an isolated UI exercise. Agreements, deliveries and payment statuses are sample data; no gateway, account or money is involved."><label className="delivery-field">Preview actor<select aria-label="Preview actor" value={actor} disabled={busy} onChange={e=>{const value=e.target.value as 'BUYER'|'SELLER';preview!.setSide(value);setActor(value);setSection('proposal');setDialog('');setMessage('');void load();}}><option value="SELLER">Seller · independent builder</option><option value="BUYER">Buyer · project client</option></select></label><button className="button" disabled={busy} onClick={()=>{preview!.reset();paymentKeys.current.clear();setSection('proposal');setDialog('');setMessage('Sample data reset.');void load('');}}>Reset sample data</button></PreviewControls>}
  {error&&<div ref={errorSummary} tabIndex={-1} className="delivery-feedback error" role="alert"><p>{error}</p><button className="button" disabled={busy} onClick={()=>load()}>Reload workspace</button></div>}
  {message&&<p className="delivery-feedback success" role="status">{message}</p>}
  {loading?<p role="status" className="delivery-loading">Loading delivery workspace…</p>:!authenticated?<Empty title="Open your delivery workspace." description="Sign in with a verified account to see engagements you can access."><Link className="button primary" href="/login">Log in</Link><button className="button" onClick={()=>load()}>Retry</button></Empty>:!items.length?<Empty title="Give an agreed project its own workspace." description="Start from a qualified inquiry or select an eligible candidate from an open business request. Your proposals and delivery records stay private to the parties."><Link className="button" href={demo?'/preview/workspace':'/workspace'}>View inquiries</Link><Link className="button" href={demo?'/preview/business':'/workspace/business'}>View business requests</Link></Empty> :<>
    <section className="delivery-engagement-bar" aria-label="Engagements">
      <label className="delivery-engagement-field">
        <span>Engagement</span>
        <select value={selected} disabled={busy} onChange={event=>{void selectEngagement(event.target.value);}}>
          {items.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      {detail&&<Badge status={detail.status==='OPEN'&&proposal?proposal.status:detail.status} label={detail.status==='OPEN'&&proposal?.status==='DRAFT'?'Draft proposal':undefined}/>}
      {!preview&&<MoreRecords<Engagement>
        key={listVersion} path="/engagements" request={engagementRequest} firstPage={page} label="Load more engagements"
        onItems={rows=>{if(listVersion===listGeneration.current)setItems(current=>mergeEngagements(current,rows));}} onError={pageError}
      />}
      {detail&&<p className="delivery-engagement-context">Private engagement · {side==='SELLER'?'seller workspace':'buyer workspace'}</p>}
    </section>
    {selecting&&<p role="status" className="delivery-loading">Loading engagement…</p>}
    {detail&&<Tabs className="delivery-detail delivery-tabset" value={section} onValueChange={setSection}>
      <TabsList ref={sectionTabs} className="delivery-section-tabs" variant="line" aria-label="Delivery workspace sections">
        <TabsTrigger value="proposal">Proposal</TabsTrigger>
        <TabsTrigger value="milestones">Milestones</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
      </TabsList>
      {detail.status==='DISPUTED'&&<p className="delivery-notice warning">An open dispute pauses checkout and completion. An administrator must record a resolution. Opening a dispute does not issue a refund.</p>}
      {detail.status==='CANCELLED'&&<p className="delivery-notice">This engagement has been cancelled. Its agreement and payment history remain available.</p>}
      {detail.status==='COMPLETED'&&<p className="delivery-notice success">Both parties acknowledged completion. Payment capture and bank settlement are separate statuses.</p>}
      <TabsContent value="proposal" className="delivery-tab-panel">
        {detail.agreement?
          <section className="delivery-section"><div className="delivery-section-head"><div><p className="delivery-kicker">Immutable accepted agreement</p><h2>Your agreed scope</h2></div><ShieldCheck size={20} aria-hidden="true"/></div><p className="delivery-prose">{detail.agreement.scope}</p><details className="delivery-agreement-details"><summary>Commercial terms and consent record</summary><p className="delivery-prose">{detail.agreement.terms}</p><dl className="delivery-facts"><div><dt>Agreed amount</dt><dd>{inr(detail.agreement.amountMinor)} · INR</dd></div><div><dt>Seller consent</dt><dd>{date(detail.agreement.sellerConsentedAt)}</dd></div><div><dt>Buyer consent</dt><dd>{date(detail.agreement.buyerConsentedAt)}</dd></div></dl><p className="delivery-digest"><strong>Agreement digest</strong><code>{detail.agreement.digest}</code></p><p className="delivery-small">A record of both parties’ consent, scope and terms. This record does not claim a certified electronic signature.</p></details></section>
        :proposal?<div className="delivery-proposal-layout">
          <aside className="delivery-proposal-summary" aria-label="Proposal summary">
            <h2>Proposal total</h2>
            <p className="delivery-proposal-total"><strong>{inr(proposal.amountMinor)}</strong></p>
            <p className="delivery-small">Payment follows milestone acceptance.</p>
            <div className="delivery-proposal-actions">
              {side==='SELLER'&&!blocked&&proposal.status==='DRAFT'&&<>
                <button className="button primary" disabled={busy} onClick={event=>showDialog('send',event.currentTarget)}>Review and send proposal</button>
                <button className="button" disabled={busy} onClick={event=>showDialog('proposal',event.currentTarget)}>Edit proposal</button>
              </>}
              {side==='SELLER'&&!blocked&&proposal.status==='SENT'&&<button className="button" disabled={busy} onClick={event=>showDialog('withdraw',event.currentTarget)}>Withdraw proposal</button>}
              {side==='BUYER'&&!blocked&&proposal.status==='SENT'&&<>
                <button className="button primary" disabled={busy} onClick={event=>showDialog('accept-proposal',event.currentTarget)}>Review and accept proposal</button>
                <button className="button" disabled={busy} onClick={event=>showDialog('reject',event.currentTarget)}>Reject proposal</button>
              </>}
              {side==='SELLER'&&!blocked&&['REJECTED','WITHDRAWN'].includes(proposal.status)&&<button className="button primary" disabled={busy} onClick={event=>showDialog('proposal',event.currentTarget)}>Draft new revision</button>}
              {proposal.status==='SENT'&&side==='SELLER'&&<p className="delivery-small">Awaiting the buyer’s explicit acceptance.</p>}
              {proposal.status==='DRAFT'&&side==='BUYER'&&<p className="delivery-small">The seller is preparing this offer. Acceptance becomes available once it is sent.</p>}
            </div>
          </aside>
          <section className="delivery-proposal-copy">
            <h2>Proposal · revision {proposal.revision}</h2>
            <p className="delivery-prose">{proposal.scope}</p>
            <h3>Proposed milestones</h3>
            <ol className="delivery-proposal-milestones">
              {proposal.milestones.map((m,i)=><li key={i} className="delivery-milestone-preview">
                <div>
                  <strong>{m.title}</strong>
                  <p>{m.description}</p>
                  <span>Due {date(m.dueDate)}</span>
                </div>
                <strong>{inr(m.amountMinor)}</strong>
              </li>)}
            </ol>
            <div className="delivery-terms">
              <h3>Terms</h3>
              <p className="delivery-prose">{proposal.terms}</p>
              <p className="delivery-small">No advance payment or escrow balance.</p>
            </div>
          </section>
        </div>:<section className="delivery-section">
          <h2>Prepare the proposal</h2>
          <p>The seller can propose a scope, commercial terms and payable milestones. The buyer reviews before accepting.</p>
          {side==='SELLER'&&!blocked&&<button className="button primary" disabled={busy} onClick={event=>showDialog('proposal',event.currentTarget)}>Draft proposal</button>}
        </section>}
        {!detail.agreement&&detail.proposals.length>1&&<details className="delivery-history">
          <summary>Earlier proposal revisions ({detail.proposals.length-1})</summary>
          {detail.proposals.filter(p=>p.id!==proposal?.id).sort((a,b)=>b.revision-a.revision).map(p=><article key={p.id}>
            <div className="delivery-section-head"><strong>Revision {p.revision}</strong><Badge status={p.status}/></div>
            <p>{p.scope}</p><p>{p.terms}</p><span>{inr(p.amountMinor)}</span>
          </article>)}
        </details>}
      </TabsContent>
      <TabsContent value="milestones" className="delivery-tab-panel">
        {!detail.milestones.length&&<Empty title="No agreed milestones yet" description="Milestones appear here after both parties agree to a proposal."/>}
        {!!detail.milestones.length&&<section className="delivery-section delivery-milestones">
          <div className="delivery-section-head">
            <div><p className="delivery-kicker">Deliver · review · pay</p><h2>Milestones</h2></div>
            <span className="delivery-small">{completed} of {detail.milestones.length} milestones accepted</span>
          </div>
          {!demo&&config.enabled&&<p className="delivery-notice">{config.mode==='test'
            ?'Razorpay test mode is active. Provider test payments do not move real money.'
            :'Payments use Razorpay. Available UPI apps, cards and other methods depend on your device and the merchant account.'}</p>}
          {detail.milestones.map((m,index)=>{
            const payment=milestonePayment(payments,m.id);
            const active=detail.status==='ACTIVE';
            const accepted=m.status==='ACCEPTED';
            const paid=confirmedPaid(payment);
            const held=!!payment&&heldPaymentStatuses.includes(payment.status);
            const unconfirmed=!!payment&&uncertainPaymentStatuses.includes(payment.status);
            const buyer=detail.side==='BUYER';
            const showCheckout=buyer&&active&&accepted&&!paid&&!held;
            const existingCheckout=unconfirmed||!!payment&&['ORDER_CREATED','AUTHORIZED'].includes(payment.status);
            const nextStep=milestoneNextStep(m.status,detail.side,active,demo,config,payment);
            const nextStepId=nextStep?'delivery-next-'+m.id:undefined;
            return <article className="delivery-milestone" data-testid="delivery-milestone" key={m.id}>
              <div className="delivery-milestone-heading">
                <span className="delivery-step" aria-hidden="true">{index+1}</span>
                <div><h3>{m.title}</h3><p>{m.description}</p></div>
                <Badge status={m.status}/>
              </div>
              <div className="delivery-milestone-facts">
                <strong>{inr(m.amountMinor)}</strong>
                <span><Clock3 size={14} aria-hidden="true"/>Due {date(m.dueDate)}</span>
              </div>
              {m.deliveryNote&&<div className="delivery-submission">
                <strong>Seller’s delivery note</strong>
                <p>{m.deliveryNote}</p>
                {m.deliveryUrl&&/^https:\/\//i.test(m.deliveryUrl)&&<ExternalLink className="link" href={m.deliveryUrl} target="_blank" rel="noopener noreferrer">Open deliverable <ArrowUpRight size={14} aria-hidden="true"/></ExternalLink>}
              </div>}
              {payment&&<PaymentRecord payment={payment} demo={demo}/>}
              {(nextStep||buyer&&!demo&&payment)&&<div className="delivery-milestone-next">
                {nextStep&&<p id={nextStepId} className="delivery-small">{nextStep}</p>}
                <div className="delivery-actions">
                  {!buyer&&active&&['PLANNED','REVISION_REQUESTED'].includes(m.status)&&<button className="button" aria-describedby={nextStepId} disabled={busy} onClick={()=>{void milestoneAction(m.id,'start').catch(()=>{});}}>Start milestone</button>}
                  {!buyer&&active&&m.status==='IN_PROGRESS'&&<button className="button primary" aria-describedby={nextStepId} disabled={busy} onClick={event=>showDialog('submit:'+m.id,event.currentTarget)}>Submit deliverable</button>}
                  {buyer&&active&&m.status==='SUBMITTED'&&<>
                    <button className="button primary" aria-describedby={nextStepId} disabled={busy} onClick={event=>showDialog('accept-milestone:'+m.id,event.currentTarget)}>Accept deliverable</button>
                    <button className="button" aria-describedby={nextStepId} disabled={busy} onClick={event=>showDialog('revision:'+m.id,event.currentTarget)}>Request revision</button>
                  </>}
                  {showCheckout&&<button className="button primary" aria-describedby={nextStepId} disabled={busy||(!demo&&!config.enabled)||unconfirmed} onClick={()=>pay(m.id)}>
                    {demo?'Simulate confirmed payment':existingCheckout?'Resume Razorpay checkout':'Pay with Razorpay'}
                  </button>}
                  {buyer&&!demo&&payment&&<button className="button" aria-describedby={nextStepId} disabled={busy} onClick={()=>{void reconcile(payment.id).catch(()=>{});}}>Refresh provider status</button>}
                </div>
              </div>}
            </article>;
          })}
        </section>}
        <section className="delivery-section delivery-completion"><div><h2>Project completion</h2><p>{detail.status==='COMPLETION_PENDING'?'The seller requested completion. The buyer can acknowledge the final handover.':detail.status==='COMPLETED'?'Final handover is acknowledged by both parties.':(demo?'Every sample milestone must be accepted and its payment simulated before both parties acknowledge completion.':'Every milestone must be accepted and confirmed paid in live mode before both parties acknowledge completion. Test payments do not complete a real project.')}</p></div>{!blocked&&side==='SELLER'&&detail.status==='ACTIVE'&&<button className="button primary" disabled={busy||!allPaid} onClick={event=>showDialog('completion',event.currentTarget)}>Request project completion</button>}{!blocked&&side==='BUYER'&&detail.status==='COMPLETION_PENDING'&&<button className="button primary" disabled={busy||!allPaid} onClick={event=>showDialog('completion',event.currentTarget)}>Confirm project completion</button>}{detail.status==='COMPLETED'&&<Link className="button" href={(demo?'/preview':'/workspace')+'/maintenance?engagementId='+detail.id}>{side==='SELLER'?'Create support offer':'View maintenance'}</Link>}{detail.status==='COMPLETION_PENDING'&&side==='SELLER'&&<span className="delivery-small">Awaiting the buyer’s completion acknowledgement.</span>}</section>
      </TabsContent>
      <TabsContent value="activity" className="delivery-tab-panel">
        <section className="delivery-section">
          <div className="delivery-section-head">
            <div><h2>Issues and activity</h2><p>Keep scope, delivery and payment concerns attached to this engagement.</p></div>
            {!blocked&&<div className="delivery-issue-action">
              <p id="delivery-dispute-effect" className="delivery-small">An administrator reviews the concern. Checkout and completion pause while the dispute is open.</p>
              <button className="button" aria-describedby="delivery-dispute-effect" disabled={busy} onClick={event=>showDialog('dispute',event.currentTarget)}>Raise a dispute</button>
            </div>}
          </div>
          {detail.disputes.map(dispute=><article className="delivery-dispute" key={dispute.id}>
            <div className="delivery-section-head"><h3>Dispute</h3><Badge status={dispute.status}/></div>
            <p>{dispute.reason}</p>
            {dispute.status==='OPEN'&&<p className="delivery-small">Awaiting an administrator’s resolution.</p>}
            {dispute.resolution&&<p>Resolution: {deliveryStatus(dispute.resolution)}</p>}
            <p className="delivery-small">Recorded <time dateTime={dispute.createdAt}>{date(dispute.createdAt)}</time>. Refund status is in the milestone payment record.</p>
          </article>)}
          <h3>Engagement activity ({detail.activity.length})</h3>
          {detail.activity.length?<ol className="delivery-activity">
            {detail.activity.map(entry=><li key={entry.id}>
              <div><strong>{deliveryStatus(entry.kind||entry.action||'Update')}</strong><p>{entry.detail}</p></div>
              <time dateTime={entry.createdAt}>{date(entry.createdAt)}</time>
            </li>)}
          </ol>:<p className="delivery-small">No activity has been recorded yet.</p>}
        </section>
      </TabsContent>
    </Tabs>}
  </>}
  <Dialog open={!!dialog} onOpenChange={open=>{if(!open&&!busy)setDialog('');}}><DialogContent className="workspace-dialog delivery-dialog" onCloseAutoFocus={event=>{
    const target=opener.current?.isConnected?opener.current:sectionTabs.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    opener.current=null;
    if(target){event.preventDefault();target.focus({preventScroll:true});}
  }}><DialogHeader><DialogTitle>{dialog==='source'?'Create an engagement':dialog==='proposal'?'Prepare a proposal':dialog==='send'?'Consent and send proposal':dialog==='accept-proposal'?'Consent and accept proposal':dialog==='withdraw'?'Withdraw this proposal?':dialog==='reject'?'Reject this proposal?':dialog.startsWith('submit:')?'Submit this deliverable':dialog.startsWith('revision:')?'Request a delivery revision':dialog.startsWith('accept-milestone:')?'Accept this deliverable?':dialog==='completion'?(side==='SELLER'?'Request project completion?':'Confirm project completion?'):'Raise a project dispute'}</DialogTitle><DialogDescription>{dialog==='source'?'Use a qualified inquiry or an open private business request with a current eligible candidate.':dialog==='proposal'?'Amounts are in INR. The accepted scope and milestones become immutable.':dialog==='send'||dialog==='accept-proposal'?'Read the scope, commercial terms and milestone amounts before recording your explicit consent.':dialog==='dispute'?'This pauses new checkout and completion until an administrator records a resolution. It does not issue a refund.':dialog.startsWith('accept-milestone:')?'Accepting records your approval of this deliverable. Checkout still depends on payment availability.':'This action is recorded in the private engagement history.'}</DialogDescription></DialogHeader>
   {dialog==='source'&&<SourceForm initial={source} busy={busy} demo={demo} onSave={saveSource}/>}
   {dialog==='proposal'&&<ProposalForm initial={proposal} busy={busy} onSave={saveProposal}/>}
   {(dialog==='send'||dialog==='accept-proposal')&&proposal&&<ConsentForm proposal={proposal} busy={busy} buyer={dialog==='accept-proposal'} onSave={()=>proposalAction(dialog==='send'?'send':'accept',true)}/>}
   {(dialog==='withdraw'||dialog==='reject')&&<button className="button primary" disabled={busy} onClick={()=>{void proposalAction(dialog).catch(()=>{});}}>{dialog==='withdraw'?'Withdraw proposal':'Reject proposal'}</button>}
   {dialog.startsWith('submit:')&&milestone&&<TeamForm busy={busy} pendingLabel="Submitting deliverable…" pendingMessage={demo?'Simulating deliverable submission locally…':'Waiting for deliverable submission confirmation…'} successMessage={demo?'Sample deliverable submitted locally for simulated review.':'Deliverable submitted for buyer review.'} label="Submit for buyer review" onSave={body=>milestoneAction(milestone.id,'submit',body)}><Field name="deliveryNote" label="What was delivered?" type="textarea" minLength={10} maxLength={5000} value={milestone.deliveryNote}/><Field name="deliveryUrl" label="Deliverable URL (optional, HTTPS)" type="url" required={false} maxLength={2000} value={milestone.deliveryUrl}/><p>Share a secure review link. Do not include passwords, access tokens or private credentials.</p></TeamForm>}
   {dialog.startsWith('revision:')&&milestone&&<TeamForm busy={busy} pendingLabel="Recording revision…" pendingMessage={demo?'Recording a local sample revision request…':'Waiting for revision request confirmation…'} successMessage={demo?'Local sample revision request recorded.':'Revision request recorded.'} label="Send revision request" onSave={body=>milestoneAction(milestone.id,'request-revision',body)}><Field name="reason" label="What needs revision?" type="textarea" minLength={10} maxLength={2000}/></TeamForm>}
   {dialog.startsWith('accept-milestone:')&&milestone&&<><p className="delivery-small">{milestone.title} · {inr(milestone.amountMinor)}. No money moves until you explicitly pay.</p><button className="button primary" disabled={busy} onClick={()=>{void milestoneAction(milestone.id,'accept').catch(()=>{});}}>Accept deliverable</button></>}
   {dialog==='dispute'&&<TeamForm busy={busy} pendingLabel="Recording dispute…" pendingMessage={demo?'Recording a local sample dispute…':'Waiting for dispute confirmation…'} successMessage={demo?'Local sample dispute recorded. No money moved.':'Dispute recorded. No refund has been issued.'} label="Record dispute" onSave={body=>change(()=>preview?preview.dispute(selected,body.reason):post(base+'/disputes',body),'Dispute recorded. No refund has been issued.')}><Field name="reason" label="Describe the project concern" type="textarea" minLength={10} maxLength={3000}/></TeamForm>}
   {dialog==='completion'&&<button className="button primary" disabled={busy||!allPaid} onClick={()=>{void change(()=>preview?preview.completion(selected):post(base+'/completion'),side==='SELLER'?'Completion requested. The buyer must confirm.':'Both parties acknowledged completion.').catch(()=>{});}}>{side==='SELLER'?'Request completion':'Confirm completion'}</button>}
  </DialogContent></Dialog>
 </WorkspaceFrame>;
}

function Badge({status,label}:{status:string;label?:string}){return <span className={'delivery-badge '+(['ACCEPTED','CAPTURED','COMPLETED'].includes(status)?'positive':['DISPUTED','CANCELLED','REJECTED'].includes(status)?'concern':['SENT','SUBMITTED','COMPLETION_PENDING','UNKNOWN'].includes(status)?'waiting':'')}>{label??deliveryStatus(status)}</span>;}

function PaymentRecord({payment,demo}:{payment:PaymentSummary;demo:boolean}){
 const paid=confirmedPaid(payment);
 const receipt=!demo&&payment.mode==='live'&&!!payment.paymentId&&(paid||payment.refundedMinor>0);
 return <section className="delivery-payment-record" aria-label={receipt?'Payment receipt':'Payment status'}>
  <div className="delivery-payment-heading">
   <h4>{demo?'Sample payment':receipt?'Payment receipt':'Payment status'}</h4>
   <span className={paid?'delivery-payment-confirmed':''}>
    {paid?<CheckCircle2 size={16} aria-hidden="true"/>:<Clock3 size={16} aria-hidden="true"/>}
    {deliveryStatus(payment.status)} · {inr(payment.amountMinor)}
   </span>
  </div>
  {payment.refundedMinor>0&&<p>Provider-confirmed refund: {inr(payment.refundedMinor)}</p>}
  {demo&&<p>Local sample status; no money moved.</p>}
  {!demo&&<p>Transfer: {deliveryStatus(payment.transferStatus||'Pending confirmation')}.{paid&&' Capture does not confirm bank settlement.'}</p>}
  {!demo&&payment.mode==='test'&&<p>Razorpay test payment. No real money moved.</p>}
  {!demo&&<dl className="delivery-payment-references">
   <div><dt>Payment record ID</dt><dd>{payment.id}</dd></div>
   {payment.orderId&&<div><dt>Razorpay order ID</dt><dd>{payment.orderId}</dd></div>}
   {payment.paymentId&&<div><dt>Razorpay payment ID</dt><dd>{payment.paymentId}</dd></div>}
  </dl>}
 </section>;
}

function Empty({title,description,children}:{title:string;description:string;children?:ReactNode}){return <section className="delivery-empty"><h2>{title}</h2><p>{description}</p>{children&&<div className="delivery-actions">{children}</div>}</section>;}

function SourceForm({initial,busy,demo,onSave}:{initial:Partial<EngagementSource>;busy:boolean;demo:boolean;onSave:(source:EngagementSource)=>Promise<unknown>}){
 const [kind,setKind]=useState('businessRequestId'in initial?'business':'inquiry');
 return <TeamForm busy={busy} pendingLabel="Creating engagement…" pendingMessage={demo?'Creating an engagement in the local sample…':'Waiting for engagement creation confirmation…'} successMessage={demo?'Local sample engagement created.':'Engagement created.'} label="Create engagement" onSave={body=>onSave(kind==='inquiry'?{inquiryId:body.inquiryId}:{businessRequestId:body.businessRequestId,candidateKind:body.candidateKind as 'BUILDER'|'TEAM',candidateId:body.candidateId})}><label className="team-field">Project source<select aria-label="Project source" value={kind} onChange={e=>setKind(e.target.value)}><option value="inquiry">Qualified inquiry</option><option value="business">Open business request</option></select></label>{kind==='inquiry'?<Field name="inquiryId" label="Qualified inquiry ID" value={'inquiryId'in initial?initial.inquiryId:demo?'preview-qualified-inquiry':''} minLength={demo?1:36} maxLength={36}/>:<><Field name="businessRequestId" label="Business request ID" value={'businessRequestId'in initial?initial.businessRequestId:''} minLength={36} maxLength={36}/><Field name="candidateKind" label="Candidate type" value={'candidateKind'in initial?initial.candidateKind:'BUILDER'} options={[{value:'BUILDER',label:'Independent builder'},{value:'TEAM',label:'Team or studio'}]}/><Field name="candidateId" label="Eligible candidate ID" value={'candidateId'in initial?initial.candidateId:''} minLength={36} maxLength={36}/></>}<p>{demo?'A sample engagement will be created locally. Source IDs are not sent to any service.':'The server checks current source status, account verification and permission. Use the inquiry or candidate’s Discuss a proposal action to prefill these fields.'}</p></TeamForm>;
}

function ConsentForm({proposal,busy,buyer,onSave}:{proposal:Proposal;busy:boolean;buyer:boolean;onSave:()=>Promise<unknown>}){
 const [consent,setConsent]=useState(false),[error,setError]=useState('');const summary=useRef<HTMLParagraphElement>(null);
 return <form className="delivery-form" onSubmit={async event=>{event.preventDefault();if(!consent)return;setError('');try{await onSave();}catch(e){setError((e as Error).message);requestAnimationFrame(()=>summary.current?.focus());}}}><fieldset disabled={busy}><p className="delivery-prose">{proposal.scope}</p><h3>Commercial terms</h3><p className="delivery-prose">{proposal.terms}</p><ol className="delivery-consent-milestones">{proposal.milestones.map((m,i)=><li key={i}><span>{m.title} · due {date(m.dueDate)}</span><strong>{inr(m.amountMinor)}</strong></li>)}</ol><p><strong>Total {inr(proposal.amountMinor)} · INR</strong></p><label className="delivery-checkbox"><input type="checkbox" required checked={consent} onChange={event=>setConsent(event.target.checked)}/><span>{buyer?'I have read and accept this proposal, its commercial terms and milestone amounts.':'I have read and consent to send this scope, commercial terms and milestone amounts as my offer.'}</span></label><p className="delivery-small">The consent record is preserved with the agreement. Payments follow milestone acceptance; no escrow balance is held.</p>{error&&<p ref={summary} tabIndex={-1} role="alert" className="team-error">{error}</p>}<button className="button primary" disabled={busy||!consent}>{busy?'Recording consent…':buyer?'Accept proposal and consent':'Send proposal with consent'}</button></fieldset></form>;
}

type MilestoneDraft={key:string;title:string;description:string;amount:string;dueDate:string};
function ProposalForm({initial,busy,onSave}:{initial?:Proposal;busy:boolean;onSave:(body:{scope:string;terms:string;milestones:ProposalMilestone[]})=>Promise<unknown>}){
 const [scope,setScope]=useState(initial?.scope||''),[terms,setTerms]=useState(initial?.terms||''),[error,setError]=useState('');const summary=useRef<HTMLParagraphElement>(null);
 const [milestones,setMilestones]=useState<MilestoneDraft[]>(()=>initial?.milestones.map(m=>({key:crypto.randomUUID(),title:m.title,description:m.description,amount:(m.amountMinor/100).toFixed(2),dueDate:m.dueDate}))||[{key:crypto.randomUUID(),title:'',description:'',amount:'',dueDate:''}]);
 function update(key:string,field:keyof Omit<MilestoneDraft,'key'>,value:string){setMilestones(rows=>rows.map(row=>row.key===key?{...row,[field]:value}:row));}
 let total:number|null=null;try{total=milestones.reduce((sum,m)=>sum+rupeesToMinor(m.amount),0);}catch{}
 async function save(event:FormEvent<HTMLFormElement>){event.preventDefault();setError('');try{const items=milestones.map(({title,description,amount,dueDate})=>({title,description,dueDate,amountMinor:rupeesToMinor(amount)}));const amount=items.reduce((sum,m)=>sum+m.amountMinor,0);if(!Number.isSafeInteger(amount)||amount>1_000_000_000)throw new Error('The proposal total cannot exceed ₹1,00,00,000.');await onSave({scope,terms,milestones:items});}catch(e){setError((e as Error).message);requestAnimationFrame(()=>summary.current?.focus());}}
 return <form className="delivery-form" onSubmit={save}><fieldset disabled={busy}><label className="delivery-field">Scope and deliverables<textarea aria-label="Scope and deliverables" required minLength={20} maxLength={10000} value={scope} onChange={e=>setScope(e.target.value)}/></label><label className="delivery-field">Commercial terms<textarea aria-label="Commercial terms" required minLength={10} maxLength={5000} value={terms} onChange={e=>setTerms(e.target.value)}/></label><p className="delivery-small">Describe what is included, review expectations and how scope changes are agreed. Milestones are paid after acceptance.</p>{milestones.map((m,index)=><fieldset key={m.key} className="delivery-milestone-editor"><legend>Milestone {index+1}</legend><label className="delivery-field">Milestone {index+1} title<input aria-label={'Milestone '+(index+1)+' title'} required minLength={2} maxLength={120} value={m.title} onChange={e=>update(m.key,'title',e.target.value)}/></label><label className="delivery-field">Milestone {index+1} deliverables<textarea aria-label={'Milestone '+(index+1)+' deliverables'} required minLength={10} maxLength={3000} value={m.description} onChange={e=>update(m.key,'description',e.target.value)}/></label><div className="delivery-form-pair"><label className="delivery-field">Milestone {index+1} amount (INR)<input aria-label={'Milestone '+(index+1)+' amount (INR)'} type="text" inputMode="decimal" required pattern="[0-9]+([.][0-9]{1,2})?" value={m.amount} onChange={e=>update(m.key,'amount',e.target.value)} placeholder="25000.00"/></label><label className="delivery-field">Milestone {index+1} due date<input aria-label={'Milestone '+(index+1)+' due date'} type="date" required value={m.dueDate} onChange={e=>update(m.key,'dueDate',e.target.value)}/></label></div>{milestones.length>1&&<button type="button" className="button" onClick={()=>setMilestones(rows=>rows.filter(row=>row.key!==m.key))}>Remove milestone {index+1}</button>}</fieldset>)}<div className="delivery-editor-actions"><button type="button" className="button" disabled={milestones.length>=20} onClick={()=>setMilestones(rows=>[...rows,{key:crypto.randomUUID(),title:'',description:'',amount:'',dueDate:''}])}><Plus size={16} aria-hidden="true"/>Add milestone</button><strong>{total===null?'Enter amounts to calculate total':inr(total)+' total'}</strong></div>{error&&<p ref={summary} tabIndex={-1} role="alert" className="team-error">{error}</p>}<button className="button primary" disabled={busy}>{busy?'Saving…':'Save proposal draft'}</button></fieldset></form>;
}
