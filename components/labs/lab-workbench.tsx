'use client';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowUpRight,BookOpen,Clock3,FlaskConical,RefreshCw,ShieldCheck,Square} from 'lucide-react';
import {Card,CardContent,CardHeader} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {api,accountApi,ApiError,tabHeaders} from '@/lib/api';
import {observeArtifact} from '@/lib/analytics';
import {labApplyEvents,labMergeObservations,labObservation,labAttempt,labCanRequest,labCanStop,labEventsPath,labExpired,labExpiryText,labFieldErrors,labSourceUrl,labRunResponse,labStatusLabel,labTerminal,parseLabEvents,type LabObservation,type LabAttempt,type LabCatalogue,type LabEvent,type LabInput,type LabQuota,type LabRun,type LabRunBody} from '@/lib/labs';
import LiveRunEvidence from './live-run-evidence';
import './labs.css';

const labApi=(path:string,init:RequestInit={})=>api(path,{...init,signal:init.signal??AbortSignal.timeout(15000)});
const privateLabApi=(actor:string|null,path:string,init:RequestInit={})=>accountApi(actor,path,{...init,signal:init.signal??AbortSignal.timeout(15000)});
const message=(problem:unknown)=>problem instanceof Error?problem.message:'The service is unavailable. Try the same request again.';
const definitiveDenial=(problem:unknown)=>problem instanceof ApiError&&([400,401,403,429].includes(problem.status)||problem.code==='LAB_DISABLED');
const emptyInputs=(fields:LabInput[])=>Object.fromEntries(fields.map(field=>[field.name,field.type==='BOOLEAN'?'false':'']));

function Inputs({fields,values,errors,disabled,prefix,onChange}:{fields:LabInput[];values:Record<string,string>;errors:Record<string,string>;disabled:boolean;prefix:string;onChange:(name:string,value:string)=>void}){
 return <div className="lab-fields">{fields.map(field=>{const id=prefix+'-'+field.name,hint=id+'-hint',error=id+'-error',props={id,name:field.name,value:values[field.name]??'',disabled,required:field.required,'aria-invalid':errors[field.name]?'true' as const:undefined,'aria-describedby':hint+(errors[field.name]?' '+error:'')};return <div className="lab-field" key={field.name}><label htmlFor={id}>{field.label}{!field.required&&<span> (optional)</span>}</label>{field.type==='ENUM'||field.type==='BOOLEAN'?<select {...props} onChange={event=>onChange(field.name,event.target.value)}>{field.type==='BOOLEAN'?<><option value="false">No</option><option value="true">Yes</option></>:<><option value="">Choose a value</option>{field.choices.map(choice=><option key={choice} value={choice}>{choice}</option>)}</>}</select>:<input {...props} type="text" inputMode={field.type==='INTEGER'?'numeric':undefined} maxLength={Math.min(field.maxLength||1024,4096)} onChange={event=>onChange(field.name,event.target.value)}/>}<span className="lab-hint" id={hint}>{field.type==='INTEGER'?'Whole number: '+field.min+'–'+field.max:field.type==='BOOLEAN'?'A certified yes or no input.':field.type==='ENUM'?'Choose one of the certified values.':'Maximum '+Math.min(field.maxLength||1024,4096)+' characters.'}</span>{errors[field.name]&&<span className="lab-field-error" id={error}>{errors[field.name]}</span>}</div>;})}</div>;
}

export default function LabWorkbench(){
 const [catalogue,setCatalogue]=useState<LabCatalogue|null>(null),[quota,setQuota]=useState<LabQuota|null>(null),[selected,setSelected]=useState(''),[scenarioId,setScenarioId]=useState(''),[inputs,setInputs]=useState<Record<string,string>>({});
 const [run,setRun]=useState<LabRun|null>(null),[events,setEvents]=useState<LabEvent[]>([]),[requestValues,setRequestValues]=useState<Record<string,string>>({}),[operationId,setOperationId]=useState(''),[response,setResponse]=useState<string|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[passiveError,setPassiveError]=useState(''),[quotaError,setQuotaError]=useState(''),[authenticated,setAuthenticated]=useState(false),[notice,setNotice]=useState(''),[fieldErrors,setFieldErrors]=useState<Record<string,string>>({}),[requestErrors,setRequestErrors]=useState<Record<string,string>>({}),[now,setNow]=useState(Date.now()),[runtimeFallback,setRuntimeFallback]=useState(false);
 const [attempt,setAttempt]=useState<LabAttempt<LabRunBody>|null>(null),[requestAttempt,setRequestAttempt]=useState<LabAttempt<{operationId:string;inputs:Record<string,string>}>|null>(null);
 const [observations,setObservations]=useState<LabObservation[]>([]);const observed=useRef<LabObservation[]>([]);
 const clearObserved=()=>{observed.current=[];setObservations([]);};
 const initializedRun=useRef(''),account=useRef<string|null>(null),alive=useRef(true),epoch=useRef(0),eventAbort=useRef<AbortController|null>(null),eventCursor=useRef(0),eventObservedCursor=useRef(0),summary=useRef<HTMLDivElement>(null);
 const manifest=catalogue?.items.find(item=>item.id===selected),scenario=manifest?.scenarios.find(item=>item.id===scenarioId),runManifest=catalogue?.items.find(item=>item.id===run?.manifestId),runScenario=runManifest?.scenarios.find(item=>item.id===run?.scenarioId);
 const runAvailable=!!runManifest&&!!runScenario&&runManifest.availability?.enabled!==false;
 useEffect(()=>{if(manifest)observeArtifact('lab_view',manifest.id);},[manifest?.id]);
 const clearRun=()=>{setRun(null);setEvents([]);clearObserved();setResponse(null);setRequestAttempt(null);initializedRun.current='';eventCursor.current=0;eventObservedCursor.current=0;eventAbort.current?.abort();};
 const privateReset=()=>{epoch.current++;account.current=null;setBusy(false);setLoading(false);setAuthenticated(false);setQuota(null);clearRun();setAttempt(null);setRequestValues({});setOperationId('');setInputs(emptyInputs(scenario?.inputs||[]));setFieldErrors({});setRequestErrors({});setNotice('');setRuntimeFallback(false);};
 useEffect(()=>{if(error)summary.current?.focus();},[error]);
 useEffect(()=>{alive.current=true;void load();const clock=window.setInterval(()=>setNow(Date.now()),10000);return()=>{alive.current=false;epoch.current++;eventAbort.current?.abort();window.clearInterval(clock);};},[]);
 useEffect(()=>{if(run&&labTerminal(run.status))eventAbort.current?.abort();},[run?.status]);
 useEffect(()=>{if(!run||!runScenario||initializedRun.current===run.id)return;initializedRun.current=run.id;setOperationId(runScenario.operations[0]?.id||'');setRequestValues(previous=>Object.keys(previous).length?previous:emptyInputs(runScenario.inputs));},[run?.id,runScenario]);
 async function load(userInitiated=false){
  let token=++epoch.current;setLoading(true);setAuthenticated(false);setError('');setPassiveError('');setQuotaError('');eventAbort.current?.abort();
  const [catalogueResult,actorResult]=await Promise.allSettled([labApi('/lab-manifests'),labApi('/me')]);
  if(!alive.current||token!==epoch.current)return;
  if(catalogueResult.status==='fulfilled'){
   const next=catalogueResult.value as LabCatalogue;setCatalogue(next);
   if(!selected&&next.items.length){const first=next.items[0],step=first.scenarios[0];setSelected(first.id);setScenarioId(step?.id||'');setInputs(emptyInputs(step?.inputs||[]));}
  }else{setCatalogue(null);if(userInitiated)setError(message(catalogueResult.reason));else setPassiveError(message(catalogueResult.reason));}
  try{
   if(actorResult.status==='rejected')throw actorResult.reason;
   const actor=actorResult.value as {id?:unknown};if(typeof actor.id!=='string'||!actor.id)throw new ApiError('Your current account could not be verified.','ACCOUNT_CHANGED',401);
   if(account.current&&account.current!==actor.id){privateReset();token=epoch.current;setLoading(true);}
   account.current=actor.id;
   const next=await privateLabApi(actor.id,'/lab-quota') as LabQuota;if(!alive.current||token!==epoch.current)return;
   setQuota(next);setAuthenticated(true);
   if(next.activeRunId){const active=labRunResponse(await privateLabApi(actor.id,'/lab-runs/'+encodeURIComponent(next.activeRunId)));if(!alive.current||token!==epoch.current)return;if(run&&run.id!==active.id)clearRun();setRun(previous=>previous?.id===active.id&&labTerminal(previous.status)&&!labTerminal(active.status)?previous:active);}
  }catch(problem){if(alive.current&&token===epoch.current){setQuota(null);setAuthenticated(false);if(actorResult.status==='rejected'||problem instanceof ApiError&&[401,403].includes(problem.status))privateReset();setQuotaError(problem instanceof ApiError&&problem.status===401?'Sign in to check your free run allowance.':message(problem));}}
  if(alive.current&&token===epoch.current)setLoading(false);
 }
 function chooseManifest(id:string){const item=catalogue?.items.find(value=>value.id===id),step=item?.scenarios[0];setSelected(id);setScenarioId(step?.id||'');setInputs(emptyInputs(step?.inputs||[]));setFieldErrors({});setError('');}
 function chooseScenario(id:string){const step=manifest?.scenarios.find(value=>value.id===id);setScenarioId(id);setInputs(emptyInputs(step?.inputs||[]));setFieldErrors({});setError('');}
 async function activity(current:LabRun,actor:string,token:number){
  if(!alive.current||token!==epoch.current||actor!==account.current)return;
  eventAbort.current?.abort();const controller=new AbortController();eventAbort.current=controller;
  const timeout=window.setTimeout(()=>controller.abort(),15000);
  try{
   const headers=await tabHeaders({Accept:'text/event-stream','X-Requested-With':'getlancer','X-GetLancer-Account':actor,'Last-Event-ID':String(eventCursor.current)});
   const reply=await fetch(labEventsPath(current.id),{credentials:'same-origin',headers,signal:controller.signal});
   if(!reply.ok){const body=await reply.json().catch(()=>({}));throw new ApiError(body.error?.message||'Activity is unavailable.',body.error?.code||'REQUEST_FAILED',reply.status,body.error?.requestId);}
   if(!reply.headers.get('Content-Type')?.toLowerCase().includes('text/event-stream'))throw Error('Activity returned an unsupported response.');
   const reader=reply.body?.getReader();if(!reader)throw Error('Activity could not be read.');const decoder=new TextDecoder();let text='',bytes=0;
   try{while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>65536)throw Error('The activity response exceeded its limit.');text+=decoder.decode(chunk.value,{stream:true});}text+=decoder.decode();}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
   if(!alive.current||controller.signal.aborted||token!==epoch.current||actor!==account.current)return;
   const sourceHash=catalogue?.items.find(item=>item.id===current.manifestId)?.sourceSha256;
   const fresh=parseLabEvents(text,current.id,eventCursor.current,sourceHash),incoming=fresh.flatMap(item=>item.data.observation?[item.data.observation]:[]),merged=labMergeObservations(observed.current,incoming,current.id,sourceHash,eventObservedCursor.current);
   if(incoming.length)eventObservedCursor.current=incoming.at(-1)!.events.at(-1)!.sequence;
   observed.current=merged;setObservations(merged);
   if(fresh.length){eventCursor.current=fresh[fresh.length-1].sequence;setEvents(previous=>[...previous,...fresh].slice(-100));setRun(previous=>previous?.id===current.id?labApplyEvents(previous,fresh):previous);}
  }finally{window.clearTimeout(timeout);}
 }
 async function refresh(){const actor=account.current;if(!authenticated||!actor||!run)return;setBusy(true);setError('');setNotice('');const token=epoch.current;
  try{const current=labRunResponse(await privateLabApi(actor,'/lab-runs/'+encodeURIComponent(run.id)));if(!alive.current||token!==epoch.current)return;setRun(previous=>previous&&labTerminal(previous.status)&&!labTerminal(current.status)?previous:current);if(!labTerminal(current.status)&&!labExpired(current))await activity(current,actor,token);else eventAbort.current?.abort();if(alive.current&&token===epoch.current)setNotice('Current run status checked.');}
  catch(problem){if(alive.current&&token===epoch.current){if(problem instanceof ApiError&&[401,403].includes(problem.status))privateReset();else if(problem instanceof ApiError&&[404,410].includes(problem.status))clearRun();setError(message(problem));}}
  finally{if(alive.current&&token===epoch.current)setBusy(false);}
 }
 async function start(event:React.FormEvent){event.preventDefault();const actor=account.current;if(!authenticated||!actor||!manifest||!scenario)return;const errors=labFieldErrors(scenario.inputs,inputs);setFieldErrors(errors);setError('');setNotice('');if(Object.keys(errors).length){setError('Check the labelled inputs before running.');return;}
  setRuntimeFallback(false);const token=epoch.current;let pending:LabAttempt<LabRunBody>;try{pending=labAttempt({manifestId:manifest.id,scenarioId:scenario.id,inputs},attempt);}catch(problem){setError(message(problem));return;}setAttempt(pending);setBusy(true);
  try{const current=labRunResponse(await privateLabApi(actor,'/lab-runs',{method:'POST',headers:{'Idempotency-Key':pending.key},body:JSON.stringify(pending.body)}));if(!alive.current||token!==epoch.current)return;setRun(current);setAttempt(null);setEvents([]);clearObserved();setResponse(null);setRequestAttempt(null);eventCursor.current=0;eventObservedCursor.current=0;setRequestValues({...inputs});setOperationId(scenario.operations[0]?.id||'');setNotice('Run accepted. Execution is verified only after the isolated worker becomes healthy.');try{await activity(current,actor,token);}catch(problem){if(!alive.current||token!==epoch.current)return;if(problem instanceof ApiError&&[401,403].includes(problem.status))privateReset();else if(problem instanceof ApiError&&[404,410].includes(problem.status))clearRun();setError('The run was accepted; '+message(problem)+' Refresh this run to verify its state.');}if(token===epoch.current)void reloadQuota();}
  catch(problem){if(alive.current&&token===epoch.current){if(problem instanceof ApiError&&problem.status===429)setRuntimeFallback(true);const denied=definitiveDenial(problem)&&!attempt,accessDenied=problem instanceof ApiError&&[401,403].includes(problem.status);if(denied)setAttempt(null);if(accessDenied)privateReset();if(problem instanceof ApiError&&!accessDenied)setFieldErrors(problem.fieldErrors);setError(message(problem)+(accessDenied?' Refresh availability to verify your current account.':denied?' Your inputs have been kept.':' The result is uncertain. Retry the same request to recover its original run; its identity and inputs are retained.'));}}
  finally{if(alive.current&&token===epoch.current)setBusy(false);}
 }
 async function reloadQuota(){const token=epoch.current,actor=account.current;try{const next=await privateLabApi(actor,'/lab-quota') as LabQuota;if(alive.current&&token===epoch.current)setQuota(next);}catch(problem){if(alive.current&&token===epoch.current){setQuota(null);setQuotaError(message(problem));if(problem instanceof ApiError&&[401,403].includes(problem.status))privateReset();}}}
 async function stop(){const actor=account.current;if(!authenticated||!actor||!run||!labCanStop(run))return;const token=epoch.current;setBusy(true);setError('');setNotice('');eventAbort.current?.abort();
  try{const current=labRunResponse(await privateLabApi(actor,'/lab-runs/'+encodeURIComponent(run.id)+'/stop',{method:'POST',body:'{}'}));if(!alive.current||token!==epoch.current)return;setRun(current);setNotice(labTerminal(current.status)?'The current run is stopped.':'Stop requested. Cleanup has not yet been confirmed.');void reloadQuota();}
  catch(problem){if(alive.current&&token===epoch.current){const accessDenied=problem instanceof ApiError&&[401,403].includes(problem.status);if(accessDenied)privateReset();else if(problem instanceof ApiError&&[404,410].includes(problem.status))clearRun();setError(message(problem)+(accessDenied?' Refresh availability to verify your current account.':' Refresh this same run to confirm its stop status.'));}}
  finally{if(alive.current&&token===epoch.current)setBusy(false);}
 }
 async function send(event:React.FormEvent){event.preventDefault();const actor=account.current;if(!authenticated||!actor||!run||!runScenario||!runAvailable||!labCanRequest(run)||!operationId)return;const errors=labFieldErrors(runScenario.inputs,requestValues);setRequestErrors(errors);setError('');setNotice('');if(Object.keys(errors).length){setError('Check the operation inputs.');return;}
  const token=epoch.current;let pending:LabAttempt<{operationId:string;inputs:Record<string,string>}>;try{pending=labAttempt({operationId,inputs:requestValues},requestAttempt);}catch(problem){setError(message(problem));return;}setRequestAttempt(pending);setBusy(true);
  try{const result=await privateLabApi(actor,'/lab-runs/'+encodeURIComponent(run.id)+'/requests',{method:'POST',headers:{'Idempotency-Key':pending.key},body:JSON.stringify(pending.body)});if(!alive.current||token!==epoch.current)return;
   const resultValue=result as {runId?:string;observation?:unknown};if(resultValue.runId!==undefined&&resultValue.runId!==run.id)throw Error('The operation response could not be verified.');
   if(resultValue.observation!==undefined&&resultValue.observation!==null){const next=labObservation(resultValue.observation,run.id,runManifest?.sourceSha256),merged=labMergeObservations(observed.current,[next],run.id,runManifest?.sourceSha256);observed.current=merged;setObservations(merged);}
   setRequestAttempt(null);setResponse(JSON.stringify(result,null,2).slice(0,65536));setNotice('Certified operation response received.');}
  catch(problem){if(alive.current&&token===epoch.current){const denied=problem instanceof ApiError&&[400,429].includes(problem.status)&&!requestAttempt;if(denied)setRequestAttempt(null);const accessDenied=problem instanceof ApiError&&[401,403].includes(problem.status);if(accessDenied)privateReset();else if(problem instanceof ApiError&&([404,410].includes(problem.status)||problem.code==='LAB_ISOLATION_LOST'))clearRun();if(problem instanceof ApiError&&!accessDenied)setRequestErrors(problem.fieldErrors);setError(message(problem)+(accessDenied?' Refresh availability to verify your current account.':denied?' Operation inputs have been kept.':' Retry the same operation to recover its response.'));}}
  finally{if(alive.current&&token===epoch.current)setBusy(false);}
 }
 const source=labSourceUrl(manifest?.sourceUrl),runtime=catalogue?.runtime,canStart=!!manifest&&!!scenario&&manifest.availability?.enabled!==false&&authenticated&&(!!attempt||!!quota&&runtime?.enabled&&quota.runtime.enabled&&quota.remaining>0&&!quota.activeRunId&&(!run||labTerminal(run.status)));
 const unavailable=!!run&&!runAvailable,requestAllowed=authenticated&&runAvailable&&labCanRequest(run,now);
 const runtimeUnavailable=!loading&&(runtimeFallback||!runtime?.enabled||quota?.runtime.enabled===false||manifest?.availability?.enabled===false);
 const feedback=error||passiveError;
 const availabilityReason=manifest?.availability?.enabled===false
  ? 'Source only · '+manifest.availability.reason
  : runtimeFallback
   ? 'Current runtime capacity is unavailable.'
   : !runtime?.enabled
    ? runtime?.reason||'The lab service could not be reached. No execution has started.'
    : quota?.runtime.reason;
 return <main id="main" className="lab-shell">
  <header className="lab-page-head"><div><span className="lab-kicker"><FlaskConical size={16} aria-hidden="true"/>Lab workbench</span><h1>Run it. Inspect it. Keep the source.</h1><p>Reviewed source and setup stay free. Isolated execution opens only when its operator admission checks are complete.</p></div><div className="lab-actions"><Link prefetch={false} className="button" href="/labs/data-ai" tabIndex={0}><FlaskConical size={17} aria-hidden="true"/>Explore data & AI</Link><Link prefetch={false} className="button" href="/labs/scenarios" tabIndex={0}><FlaskConical size={17} aria-hidden="true"/>Explore backend scenarios</Link><Link prefetch={false} className="button" href="/components" tabIndex={0}><BookOpen size={17} aria-hidden="true"/>Browse free components</Link></div></header>
  {(feedback||runtimeUnavailable)&&<div ref={summary} className={'lab-notice'+(feedback?' lab-error':'')} role={feedback?'alert':'status'} tabIndex={feedback?-1:undefined}>
   {runtimeUnavailable&&<ShieldCheck size={20} aria-hidden="true"/>}
   <div>
    {runtimeUnavailable&&<strong>Live execution is unavailable</strong>}
    {feedback&&<p>{feedback}</p>}
    {runtimeUnavailable&&<>
     {(!feedback||manifest?.availability?.enabled===false)&&availabilityReason&&<p>{availabilityReason}</p>}
     <div className="lab-actions lab-availability-actions">
      <Link prefetch={false} className="button" href="/labs/scenarios">Inspect recorded Replay evidence</Link>
      <Link prefetch={false} className="button" href="/components">browse free source and setup</Link>
     </div>
    </>}
   </div>
  </div>}
  {notice&&<p className="lab-notice" role="status">{notice}</p>}
  {loading&&<p className="lab-notice" role="status">Loading current lab availability…</p>}
  <div className="lab-layout"><Card className="lab-catalogue"><CardHeader><h2>Certified labs</h2><p className="lab-muted">Reviewed source remains visible when its runtime is disabled or retired. Hosted requests require current operator certification.</p></CardHeader><CardContent>{catalogue?.items.length?<nav aria-label="Certified labs">{catalogue.items.map(item=><button key={item.id} aria-current={selected===item.id?'true':undefined} disabled={busy||!!attempt} onClick={()=>chooseManifest(item.id)}><strong>{item.title}</strong><span>{item.language} · {item.framework}</span><span>{item.summary}</span></button>)}</nav>:<div className="lab-empty"><FlaskConical size={28} aria-hidden="true"/><h3>{loading?'Checking catalogue':'No certified labs yet'}</h3><p>No runtime scenarios are published. Explore free reviewed components while lab admission is prepared.</p><Link prefetch={false} className="button" href="/components">Open component library<ArrowUpRight size={16} aria-hidden="true"/></Link></div>}<button className="button lab-retry" disabled={busy||loading} onClick={()=>void load(true)}><RefreshCw size={16} aria-hidden="true"/>Refresh availability</button></CardContent></Card>
   <div className="lab-main"><Card><CardHeader><div className="lab-heading"><div><h2>{manifest?.title||'A deliberate, bounded run'}</h2><p className="lab-muted">{manifest?.summary||'Choose reviewed source and inspect its current runtime status. Opening this page never reserves a run.'}</p></div>{manifest&&<Badge variant="outline">{manifest.executionMode}</Badge>}</div></CardHeader><CardContent><div className="lab-allowance"><Clock3 size={18} aria-hidden="true"/><div>{quota?<><strong>{quota.remaining} of {quota.dailyLimit} free runs remain today</strong><p>Resets {new Date(quota.resetAt).toLocaleString('en-GB')} · One active run per account.</p>{quota.activeRunId&&<p>An account run already holds a reservation. Check or stop that run below.</p>}</>:<><strong>{authenticated?'Allowance unavailable':'Account allowance'}</strong><p>{quotaError||'Checking current account allowance…'}</p>{!authenticated&&<Link prefetch={false} href="/login">Sign in to check allowance</Link>}</>}</div></div>
    {manifest&&<section className="lab-preparation" aria-label="Setup before execution">
     <h3>Setup before execution</h3>
     <pre className="lab-setup">{manifest.setup}</pre>
     {source
      ?<a className="button" href={source} target={source.startsWith('https:')?'_blank':undefined} rel={source.startsWith('https:')?'noopener noreferrer':undefined}>Free source &amp; setup<ArrowUpRight size={16} aria-hidden="true"/></a>
      :<p className="lab-hint">The source link could not be verified. Use the component library for available reviewed source.</p>}
    </section>}
    {manifest&&scenario?<form className="lab-form" onSubmit={start} noValidate><div className="lab-field"><label htmlFor="lab-scenario">Scenario</label><select id="lab-scenario" value={scenarioId} disabled={busy||!!attempt} onChange={event=>chooseScenario(event.target.value)}>{manifest.scenarios.map(step=><option value={step.id} key={step.id}>{step.title}</option>)}</select><p className="lab-hint">{scenario.description}</p></div><Inputs fields={scenario.inputs} values={inputs} errors={fieldErrors} disabled={busy||!!attempt} prefix="lab-start" onChange={(name,value)=>setInputs(previous=>({...previous,[name]:value}))}/>{attempt&&<p className="lab-hint">The previous response is uncertain. These exact inputs and the same request identity are kept until you recover that run.</p>}<div className="lab-actions"><button className="button primary" type="submit" disabled={busy||loading||!canStart}>{busy?'Checking request…':attempt?'Retry same run request':'Run isolated lab'}</button></div><p className="lab-hint">Five-minute maximum lifetime. Idle cleanup starts after 90 seconds. Publishing slots and payments are separate from lab runs.</p></form>:<div className="lab-empty lab-empty-inline"><h3>Source is useful without a runtime</h3><p>Read and download reviewed frontend components, inspect their setup, and run them in your own environment.</p><div className="lab-actions"><Link prefetch={false} className="button" href="/components">Browse free source</Link><Link prefetch={false} className="button" href="/templates">Explore source templates</Link></div></div>}
   </CardContent></Card>
   <Card><CardHeader><div className="lab-heading"><h2>Current run</h2>{run&&<Badge variant="outline">{labStatusLabel(run.status)}</Badge>}</div></CardHeader><CardContent>{run?<><div className="lab-run-summary"><strong>{requestAllowed?'Isolated execution verified':'Execution not yet verified'}</strong><p>{run.reason||'No additional worker status has been reported.'}</p><p className="lab-hint">{labExpiryText(run,now)}</p>{unavailable&&<p className="lab-field-error">This source or scenario is no longer in the eligible catalogue. Operations are unavailable.</p>}<code>Run {run.id}</code></div><div className="lab-actions"><button className="button" disabled={busy} onClick={()=>void refresh()}><RefreshCw size={16} aria-hidden="true"/>Refresh status & activity</button>{labCanStop(run)&&<button className="button" disabled={busy} onClick={()=>void stop()}><Square size={15} aria-hidden="true"/>Stop current run</button>}</div>
    {runScenario&&<form className="lab-form lab-operation" onSubmit={send} noValidate><h3>Certified operation</h3><div className="lab-field"><label htmlFor="lab-operation">Operation</label><select id="lab-operation" value={operationId||runScenario.operations[0]?.id||''} disabled={busy||!requestAllowed||!!requestAttempt} onChange={event=>setOperationId(event.target.value)}>{runScenario.operations.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</select></div><Inputs fields={runScenario.inputs} values={requestValues} errors={requestErrors} disabled={busy||!requestAllowed||!!requestAttempt} prefix="lab-operation" onChange={(name,value)=>setRequestValues(previous=>({...previous,[name]:value}))}/><button className="button primary" type="submit" disabled={busy||loading||!requestAllowed}>{requestAttempt?'Retry same operation':'Send certified request'}</button>{!requestAllowed&&<p className="lab-hint">Requests require a currently verified Running run before its expiry. Terminal and unavailable runs cannot receive operations.</p>}</form>}
    <LiveRunEvidence run={run} observations={observations} live={requestAllowed}/>{response&&<details className="lab-response lab-diagnostics"><summary>Raw operation response</summary><pre>{response}</pre></details>}<div className="lab-activity"><h3>Recorded activity</h3>{events.length?<ol>{events.map(item=><li key={item.sequence}><span>{item.sequence} · {new Date(item.recordedAt).toLocaleTimeString('en-GB')}</span><strong>{item.type.replaceAll('_',' ').toLowerCase()}</strong><p>{item.data.reason||item.data.status&&labStatusLabel(item.data.status)||'Recorded control-plane event.'}</p></li>)}</ol>:<p className="lab-muted">No activity has been retrieved. Refresh checks your current access before replaying recorded events.</p>}</div></>:<div className="lab-empty lab-empty-inline"><h3>No run has been started here</h3><p>Queued and Starting runs can be cancelled. Terminal runs never become Running again. A lost response is recovered with its original identity.</p>{Object.keys(requestValues).length>0&&<div className="lab-fields lab-retained"><h3>Retained operation inputs</h3><p className="lab-hint">Your entered values remain available to copy. No request can be sent without a current authorized run.</p>{Object.entries(requestValues).map(([name,value])=><div className="lab-field" key={name}><label htmlFor={'lab-retained-'+name}>Retained {name}</label><input id={'lab-retained-'+name} readOnly value={value}/></div>)}</div>}</div>}</CardContent></Card>
   </div></div>
 </main>;
}
