'use client';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,ArrowUpRight,Check,Code2,FileCheck2,PackageCheck,Search,ShieldCheck} from 'lucide-react';
import {Card,CardContent} from '@/components/ui/card';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {accountApi,api,ApiError} from '@/lib/api';
import {canOpenTemplateCheckout,loadTemplateCheckout,templateFilterParams,templatePrice,templateStatus,type SourceTemplate,type TemplateFilters,type TemplateOrder} from '@/lib/templates';
import '@/app/templates.css';

export function TemplateCatalog({items,preview,filters,page,totalPages,totalItems}:{items:SourceTemplate[];preview:boolean;filters:TemplateFilters;page:number;totalPages:number;totalItems:number}){
 const categories=[...new Set(items.map(item=>item.category).concat(filters.category?[filters.category]:[]))],technologies=[...new Set(items.map(item=>item.technology).concat(filters.technology?[filters.technology]:[]))];
 return <main id="main" className="commerce-public">
  <div className="commerce-catalog-head"><div><p className="eyebrow">Source marketplace</p><h1>A head start, with the source.</h1><p>Explore reviewed releases from approved builders. Read the license and inspect the project proof before buying.</p></div><Link className="button" href={preview?'/preview/templates':'/workspace/templates'}>Your templates & purchases <ArrowUpRight size={16} aria-hidden="true"/></Link></div>
  {preview&&<p className="commerce-notice sample" role="status"><Code2 size={18} aria-hidden="true"/><span>Sample catalogue · Explore listings and license steps. No real sellers, payments or source downloads.</span></p>}
  <form method="get" action="/templates" className="commerce-filters" role="search" aria-label="Search source templates"><label className="commerce-search"><span>Search templates</span><div><Search size={18} aria-hidden="true"/><input type="search" name="q" defaultValue={filters.q} maxLength={100} placeholder="A project, a stack, a starting point…"/></div></label><label>Category<select name="category" defaultValue={filters.category}><option value="">All categories</option>{categories.map(value=><option key={value} value={value}>{templateStatus(value)}</option>)}</select></label><label>Technology<select name="technology" defaultValue={filters.technology}><option value="">All technologies</option>{technologies.map(value=><option key={value} value={value}>{templateStatus(value)}</option>)}</select></label><button className="button primary">Find templates</button>{(filters.q||filters.category||filters.technology)&&<Link href="/templates" className="button">Clear filters</Link>}</form>
  <div className="commerce-results"><p>{totalItems} {totalItems===1?'template':'templates'}{filters.q?' matching “'+filters.q+'”':''}</p><span><ShieldCheck size={15} aria-hidden="true"/>{preview?'Sample review statuses':'Approved packages only'}</span></div>
  {items.length?<div className="commerce-cards">{items.map(item=><Card className="commerce-card" key={item.id}><CardContent><div className="commerce-package-art" aria-hidden="true"><div className="commerce-package-window"><div><i/><i/><i/><span>{item.technology.replaceAll('_',' ')}</span></div><Code2 size={34}/><span>{item.title}</span><small>{item.version?'Release '+item.version:'Source package'}</small></div></div><div className="commerce-card-heading"><span className="commerce-kicker">{templateStatus(item.category)}</span><span className="commerce-badge">{preview?'Sample release':'Reviewed release'}</span></div><h2><Link href={'/templates/'+item.slug}>{item.title}</Link></h2><p>{item.summary}</p><div className="commerce-card-byline"><span>{item.sellerName}</span><strong>{templatePrice(item.priceMinor)}</strong></div><span className="commerce-card-link" aria-hidden="true">View release & license <ArrowUpRight size={17}/></span></CardContent></Card>)}</div>:<section className="commerce-empty"><Search size={28} aria-hidden="true"/><h2>{filters.q||filters.category||filters.technology?'No releases match these filters.':'No templates published yet.'}</h2><p>{filters.q||filters.category||filters.technology?'Try a broader search or clear the filters.':'Approved source releases appear here after review. You can create a draft in your template workspace.'}</p><Link className="button" href={filters.q||filters.category||filters.technology?'/templates':preview?'/preview/templates':'/workspace/templates'}>{filters.q||filters.category||filters.technology?'Clear filters':'Open template workspace'}</Link></section>}
  {totalPages>1&&<nav className="commerce-pagination" aria-label="Template pages">{page>0&&<Link className="button" href={'/templates?'+templateFilterParams(filters,page-1)}>Previous page</Link>}<span>Page {page+1} of {totalPages}</span>{page+1<totalPages&&<Link className="button" href={'/templates?'+templateFilterParams(filters,page+1)}>Next page</Link>}</nav>}
  <div className="commerce-trust-strip"><span><FileCheck2 size={20} aria-hidden="true"/>Versioned release & license</span><span><PackageCheck size={20} aria-hidden="true"/>Private source delivery</span><span><ShieldCheck size={20} aria-hidden="true"/>Ownership evidence & package review</span></div>
 </main>;
}

export function TemplateDetailView({template,preview}:{template:SourceTemplate;preview:boolean}){
 // Consent, idempotency and provider recovery belong to the selected release and terms.
 return <TemplateDetail key={JSON.stringify([template.id,template.versionId,template.priceMinor,template.licenseTerms,template.currency,template.status,template.educationProduct,preview])} template={template} preview={preview}/>;
}
type PurchaseAccess={state:'checking'|'signed-out'|'unavailable'}|{state:'held';reason:string}|{state:'ready';id:string;mode:'test'|'live'};

function TemplateDetail({template,preview}:{template:SourceTemplate;preview:boolean}){
 const [open,setOpen]=useState(false),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[order,setOrder]=useState<TemplateOrder|null>(null);
 const [session,setSession]=useState<PurchaseAccess>({state:'checking'});
 const [sessionAttempt,setSessionAttempt]=useState(0);
 const [canResume,setCanResume]=useState(false),[requiresHistory,setRequiresHistory]=useState(false);
 const loginHref='/login?'+new URLSearchParams({next:'/templates/'+template.slug});
 const canReview=canOpenTemplateCheckout(template);
 const recoveryAction=useRef<HTMLButtonElement>(null),historyLink=useRef<HTMLAnchorElement>(null);
 const key=useRef(''),alive=useRef(true),pending=useRef(false),checkoutGeneration=useRef(0),gatewayRef=useRef<{close?:()=>void}|null>(null),summary=useRef<HTMLParagraphElement>(null),opener=useRef<HTMLElement|null>(null);
 function invalidateCheckout(){checkoutGeneration.current++;const previous=gatewayRef.current;gatewayRef.current=null;try{previous?.close?.();}catch{/* Late callbacks stay invalid if the SDK cannot close. */}}
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;invalidateCheckout();};},[]);useEffect(()=>{if(error)summary.current?.focus();},[error]);
 useEffect(()=>{
  if(preview||!canReview)return;
  const controller=new AbortController(),signal=controller.signal;
  async function checkAccess(){
   try{
    const user=await api('/me',{signal});
    if(signal.aborted)return;
    if(typeof user.id!=='string'||!user.id)throw Error('Could not confirm the active account.');
    const config=await accountApi<{enabled?:boolean;mode?:string;reason?:string}>(user.id,'/payments/config',{signal});
    if(signal.aborted)return;
    if(config.enabled===false){
     setSession({state:'held',reason:config.reason||'Checkout is awaiting operator approval.'});
    }else if(config.enabled===true&&(config.mode==='test'||config.mode==='live')){
     setSession({state:'ready',id:user.id,mode:config.mode});
    }else setSession({state:'unavailable'});
   }catch(problem){if(!signal.aborted)setSession({state:problem instanceof ApiError&&problem.status===401?'signed-out':'unavailable'});}
  }
  void checkAccess();
  return()=>controller.abort();
 },[preview,canReview,sessionAttempt]);
 function lostSession(problem:unknown){
  if(!(problem instanceof ApiError)||(problem.status!==401&&problem.code!=='ACCOUNT_CHANGED'))return false;
  invalidateCheckout();pending.current=false;key.current='';setOpen(false);setConsent(false);setOrder(null);setCanResume(false);setRequiresHistory(false);
  setNote('Sign in to check any existing order in your purchase history.');setSession({state:'signed-out'});setBusy(false);
  return true;
 }
 async function reconcile(){
  if(!order||preview||pending.current||session.state!=='ready')return;
  pending.current=true;setBusy(true);setError('');setCanResume(false);
  try{
   const purchase=await accountApi<TemplateOrder>(session.id,'/template-purchases/'+order.id+'/reconcile',{method:'POST',body:'{}'});
   if(!alive.current)return;
   setOrder(previous=>previous?{...previous,status:purchase.status}:previous);
   setCanResume(purchase.status==='ORDER_CREATED'&&Boolean(order.orderId));
   setNote('Provider status: '+templateStatus(purchase.status)+'. Your purchase history shows the current download eligibility.');
  }catch(problem){if(alive.current&&!lostSession(problem))setError((problem as Error).message);}
  finally{pending.current=false;if(alive.current)setBusy(false);}
 }
 async function checkout(){
  if(pending.current||!consent||preview||!canReview||!template.versionId||session.state!=='ready'||requiresHistory||(order&&!canResume))return;
  invalidateCheckout();
  const run=checkoutGeneration.current,currentCheckout=()=>alive.current&&run===checkoutGeneration.current;
  pending.current=true;setBusy(true);setError('');setNote('');setCanResume(false);
  let prepared=order;
  try{
   key.current||=crypto.randomUUID();const result=await accountApi<TemplateOrder>(session.id,'/templates/'+template.id+'/orders',{method:'POST',headers:{'Idempotency-Key':key.current},body:JSON.stringify({versionId:template.versionId,licenseConsent:true})});if(!currentCheckout())return;prepared=result;setOrder(result);
   if(result.status!=='ORDER_CREATED'||!result.orderId||!result.keyId){pending.current=false;setOpen(false);setBusy(false);setNote('Purchase status: '+templateStatus(result.status)+'. Refresh the provider status or review your purchase history.');return;}
   const Gateway=await loadTemplateCheckout();if(!currentCheckout())return;let verifying=false;setOpen(false);if(result.mode==='test')setNote('Razorpay test checkout is active. Test capture never unlocks real source.');
   const gateway=new Gateway({key:result.keyId,order_id:result.orderId,amount:result.amountMinor,currency:result.currency,name:result.mode==='test'?'getLancer · test checkout':'getLancer',description:template.title+' · '+template.version,
    handler:async(payload:{razorpay_payment_id:string;razorpay_signature:string})=>{if(!currentCheckout()||verifying)return;verifying=true;try{const purchase=await accountApi<TemplateOrder>(session.id,'/template-purchases/'+result.id+'/verify',{method:'POST',body:JSON.stringify({razorpay_payment_id:payload.razorpay_payment_id,razorpay_signature:payload.razorpay_signature})});if(currentCheckout()){setOrder({...result,status:purchase.status});setNote('Server-verified purchase status: '+templateStatus(purchase.status)+'. Open your purchase history for the frozen license and download eligibility.');}}catch(problem){if(currentCheckout()&&!lostSession(problem))setError((problem as Error).message+' Reconcile this purchase before retrying.');}finally{if(currentCheckout()){pending.current=false;setBusy(false);}}},
    modal:{ondismiss:()=>{if(currentCheckout()&&!verifying){invalidateCheckout();pending.current=false;setBusy(false);setNote('Checkout closed. Reconcile the purchase if you completed payment.');}}},theme:{color:'#2563eb'}});
   gatewayRef.current=gateway;gateway.on('payment.failed',payload=>{if(currentCheckout()&&!verifying){invalidateCheckout();pending.current=false;setBusy(false);setNote(payload.error?.description||'Payment was not completed. Reconcile before retrying.');}});gateway.open();
  }catch(problem){
   if(!currentCheckout()||lostSession(problem))return;
   pending.current=false;setBusy(false);
   if(problem instanceof ApiError&&problem.code==='PAYMENTS_UNAVAILABLE'){
    setSession({state:'held',reason:problem.message});setOpen(false);
   }else{
    if(prepared||problem instanceof ApiError&&['PAYMENT_ORDER_UNKNOWN','PAYMENT_ORDER_REJECTED','PAYMENT_REQUIRES_RECONCILIATION'].includes(problem.code)){
     setRequiresHistory(!prepared);setOpen(false);
    }
    setError((problem as Error).message);
   }
  }
 }
 const checkoutAction=preview?<Link className="button primary" href="/preview/templates?tab=purchases">Try the sample purchase flow</Link>
  :!canReview?<p className="commerce-notice">A purchase is unavailable for this release.</p>
    :session.state==='signed-out'?<><Link className="button primary" href={loginHref}>Log in to review license</Link><p className="commerce-muted">After sign-in you can return here to review the terms.</p></>
      :session.state==='checking'?<p className="commerce-muted" role="status">Checking sign-in…</p>
        :session.state==='unavailable'?<><p role="alert">We couldn’t check your sign-in.</p><button className="button" onClick={()=>{setSession({state:'checking'});setSessionAttempt(attempt=>attempt+1);}}>Try checking again</button></>
          :session.state==='held'?<p className="commerce-notice" role="status">{session.reason}</p>
            :requiresHistory||(order&&!canResume)?null
              :<button className="button primary" disabled={busy} onClick={event=>{opener.current=event.currentTarget;setConsent(false);setError('');setOpen(true);}}>{busy?'Confirming purchase…':order?'Resume checkout':'Review license & buy'}</button>;
 return <main id="main" className="commerce-public commerce-detail"><Link className="commerce-back" href="/templates"><ArrowLeft size={17} aria-hidden="true"/>All source templates</Link>{preview&&<p className="commerce-notice sample">Sample listing · Payments and source downloads are unavailable in this preview.</p>}
  <div className="commerce-detail-grid"><div><p className="eyebrow">{templateStatus(template.category)} / {template.technology.replaceAll('_',' ')}</p><h1>{template.title}</h1><p className="commerce-lede">{template.summary}</p><div className="commerce-detail-proof"><Code2 size={44} aria-hidden="true"/><div><strong>Versioned source package</strong><span>{template.technology.replaceAll('_',' ')} · {template.version||'Release unavailable'}</span></div><PackageCheck size={24} aria-hidden="true"/></div><section className="commerce-section"><h2>What you’re starting with</h2><p className="commerce-prose">{template.description}</p>{template.productSlug&&<Link className="button" href={'/products/'+template.productSlug}>See the builder’s project proof <ArrowUpRight size={16} aria-hidden="true"/></Link>}</section><section className="commerce-section"><h2>Release notes</h2><p className="commerce-prose">{template.releaseNotes||'No release notes available.'}</p>{(template.versions?.length||0)>1&&<details><summary>Earlier reviewed versions</summary>{template.versions?.filter(version=>version.id!==template.versionId).map(version=><article key={version.id}><h3>{version.version}</h3><p className="commerce-prose">{version.releaseNotes}</p></article>)}</details>}</section><section className="commerce-section" id="template-license"><h2>Your license</h2><p className="commerce-prose">{template.licenseTerms}</p><p className="commerce-muted">The purchased version, package digest, price and license are frozen in your purchase record. Ownership verification records repository evidence; it is not a copyright warranty.</p></section></div>
  <aside className="commerce-checkout-card">{template.educationProduct&&<p className="commerce-notice">{template.educationProjectSlug?<Link className="button" href={'/college-projects/'+template.educationProjectSlug}>Review the college package & license ↗</Link>:'This college source requires an approved education release before purchase.'}</p>}<span className="commerce-badge"><ShieldCheck size={14} aria-hidden="true"/>{preview?'Sample approved release':'Approved release'}</span><h2>{templatePrice(template.priceMinor)}</h2><p>INR · One commercial end product</p><dl className="commerce-facts"><div><dt>Seller</dt><dd>{template.sellerName}</dd></div><div><dt>Version</dt><dd>{template.version||'Unavailable'}</dd></div><div><dt>Delivery</dt><dd>Private ZIP after verified live payment</dd></div></dl><ul className="commerce-benefits"><li><Check size={16} aria-hidden="true"/>Modify for your licensed project</li><li><Check size={16} aria-hidden="true"/>Version and terms pinned at purchase</li><li><Check size={16} aria-hidden="true"/>Review history and raise a concern</li></ul>{checkoutAction}<p className="commerce-muted">{session.state==='ready'&&session.mode==='test'?'Test checkout is active. Test payments never unlock real source.':'Private source becomes available after verified live payment and entitlement checks.'}</p>{error&&<p ref={summary} tabIndex={-1} className="commerce-notice error" role="alert">{error}</p>}{note&&<p className="commerce-notice" role="status">{note}</p>}{order&&<div className="commerce-recovery"><span>Purchase {templateStatus(order.status)}</span><button ref={recoveryAction} className="button" disabled={busy} onClick={()=>void reconcile()}>Refresh provider status</button></div>}<Link ref={historyLink} className="commerce-text-link" href="/workspace/templates?tab=purchases">Your purchase history <ArrowUpRight size={15} aria-hidden="true"/></Link></aside></div>
  <Dialog open={open} onOpenChange={value=>{if(!busy)setOpen(value);}}><DialogContent className="commerce-dialog" onCloseAutoFocus={event=>{event.preventDefault();const target=opener.current?.isConnected&&!opener.current.hasAttribute("disabled")?opener.current:recoveryAction.current&&!recoveryAction.current.disabled?recoveryAction.current:historyLink.current;target?.focus();}}><DialogHeader><DialogTitle>Review your license</DialogTitle><DialogDescription>{template.title} · Version {template.version} · {templatePrice(template.priceMinor)}</DialogDescription></DialogHeader><div className="commerce-license-text">{template.licenseTerms}</div><label className="commerce-consent"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/><span>I have read and accept this version’s license. It permits one commercial end product and prohibits redistribution as a competing template.</span></label><p className="commerce-muted">The server fixes the version, price and license before opening Razorpay. A completed checkout must still be verified.</p>{error&&<p className="commerce-notice error" role="alert">{error}</p>}<button className="button primary" disabled={busy||!consent} onClick={()=>void checkout()}>{busy?'Preparing checkout…':'Accept license & continue to payment'}</button></DialogContent></Dialog>
 </main>;
}
