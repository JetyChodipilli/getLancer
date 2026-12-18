'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {RefreshCw,ShieldCheck} from 'lucide-react';
import {api,ApiError} from '@/lib/api';
import {operationLabel,operationPercent,operationsFreshnessMs,operationsSnapshot,type OperationsSnapshot} from '@/lib/operations';
import {WorkspaceFrame} from './workspace-frame';
import './operations.css';

const timestamp=(value:string)=>new Date(value).toLocaleString('en-GB',{timeZone:'UTC'})+' UTC';
const number=(value:number)=>value.toLocaleString('en-GB');
const priority={CRITICAL:0,WARNING:1,INFO:2};
type EvidenceIssue={kind:'access'|'stale'|'unavailable';message:string};
export default function OperationsWorkspace({sample=false}:{sample?:boolean}){
 const [snapshot,setSnapshot]=useState<OperationsSnapshot|null>(null),[loading,setLoading]=useState(!sample),[issue,setIssue]=useState<EvidenceIssue|null>(null),[mode,setMode]=useState('ALL_MODES'),[cohortPage,setCohortPage]=useState(0);
 const alive=useRef(true),generation=useRef(0),controller=useRef<AbortController|null>(null),summary=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const notice=summary.current;
  if(!issue||!notice)return;
  notice.focus({preventScroll:true});
  // A retry can leave the breadcrumb behind the sticky header. Keep the page
  // heading and error together when they fit, otherwise prioritize the error.
  if(notice.getBoundingClientRect().bottom+window.scrollY<=window.innerHeight){
   window.scrollTo({top:0,behavior:'instant'});
  }else{
   notice.scrollIntoView({block:'start',behavior:'instant'});
  }
 },[issue]);
 useEffect(()=>{const epoch=generation;alive.current=true;if(!sample)void load();return()=>{alive.current=false;epoch.current++;controller.current?.abort();};},[sample]);
 useEffect(()=>{if(!snapshot)return;const timer=setTimeout(()=>{setSnapshot(null);setIssue({kind:'stale',message:'This snapshot has expired. Refresh to check current operator authority and evidence.'});},Math.max(0,Date.parse(snapshot.window.to)+operationsFreshnessMs-Date.now()));return()=>clearTimeout(timer);},[snapshot]);
 async function load(){
  const current=++generation.current;controller.current?.abort();const pending=new AbortController();controller.current=pending;
  setLoading(true);setSnapshot(null);setIssue(null);
  const timeout=setTimeout(()=>pending.abort(),15000);
  try{const next=operationsSnapshot(await api('/admin/operations',{cache:'no-store',signal:pending.signal}));if(alive.current&&current===generation.current){setSnapshot(next);setMode('ALL_MODES');setCohortPage(0);}}
  catch(problem){if(alive.current&&current===generation.current){
   setSnapshot(null);
   const denied=problem instanceof ApiError&&[401,403].includes(problem.status);
   const message=denied?'Current administrator access and recent multi-factor verification are required. '+problem.message
    :problem instanceof Error&&problem.name==='AbortError'?'The operations request timed out. No current evidence is available.'
    :problem instanceof Error?problem.message:'Operations are unavailable. No current evidence is available.';
   setIssue({kind:denied?'access':'unavailable',message});
  }}
  finally{clearTimeout(timeout);if(alive.current&&current===generation.current)setLoading(false);}
 }
 const rows=snapshot?.funnels.filter(row=>mode==='ALL_MODES'||row.mode===mode)||[];
 const visibleRows=rows.slice(cohortPage*12,(cohortPage+1)*12);
 const alerts=snapshot?[...snapshot.alerts].sort((a,b)=>priority[a.severity]-priority[b.severity]):[];
 return <WorkspaceFrame section="operations" preview={sample} title="Operations & release readiness" description="Review observed activity, admission safety and the separate deployment gates." className="operations-page" actions={!sample&&<button className="button" disabled={loading} onClick={()=>void load()}><RefreshCw size={17} aria-hidden="true"/>{loading?'Checking authority…':'Refresh operations'}</button>}>
  <div className="operations-ui">
   {sample&&<section className="samplebar operations-sample" aria-label="Sample operations disclosure"><strong>Sample interface · No real release evidence</strong><p>This preview contains no observed runs, purchases, uptime or research results. It cannot activate services or change admission controls.</p><button className="button" disabled>Live operator controls unavailable in sample</button></section>}
   {issue&&<div ref={summary} className="error operations-error" role="alert" tabIndex={-1}><h2>Operations evidence unavailable</h2><p><strong>{issue.kind==='access'?'Administrator verification required':issue.kind==='stale'?'Evidence expired':'Evidence unavailable'}</strong></p><p>{issue.message}</p><p>Previously displayed counts have been cleared.</p></div>}
   {loading&&<p role="status">Checking administrator authority and current aggregate evidence…</p>}
   {!sample&&!loading&&!snapshot&&<section className="panel"><ShieldCheck size={24} aria-hidden="true"/><h2>{issue?.kind==='access'?'Administrator verification required':'Refresh release evidence'}</h2><p>{issue?.kind==='access'?'Use a current administrator session with recent multi-factor verification.':'Get a current snapshot before making a release decision.'}</p><div className="operations-actions">{issue?.kind==='access'&&<Link href="/login" className="button">Sign in</Link>}<button className="button" onClick={()=>void load()}>Retry operator connection</button></div></section>}
   {(sample||snapshot)&&<>
    <nav className="operations-actions" aria-label="Operations evidence">
     {snapshot&&<a className="button" href="#operations-alert-title">Alerts</a>}
     <a className="button" href="#operations-readiness-title">Activation gates</a>
     <a className="button" href="#operations-window-title">Observed activity</a>
     <a className="button" href="#operations-handover-title">Release handover</a>
    </nav>
    {snapshot&&<section className="panel" aria-labelledby="operations-alert-title">
     <h2 id="operations-alert-title">Operator alerts</h2>
     <p>Evidence as of <time dateTime={snapshot.window.to}>{timestamp(snapshot.window.to)}</time>.</p>
     {alerts.length?<ul className="operations-alerts">{alerts.map((alert,index)=><li key={alert.code+'-'+index} data-severity={alert.severity}><strong>{alert.severity} · {operationLabel(alert.code)} · {number(alert.count)}</strong><p>{alert.detail}</p></li>)}</ul>:<p>No alert records were returned for this snapshot.</p>}
    </section>}
    <section className="panel" aria-labelledby="operations-readiness-title"><h2 id="operations-readiness-title">Independent activation gates</h2><p>Configuration readiness is separate from production certification. A successful software build does not establish a seven-day soak or merchant LIVE readiness.</p><div className="operations-lanes">{(['runtime','commerce'] as const).map(key=>{const lane=snapshot?.readiness[key];return <article key={key}><h3>{key==='runtime'?'Isolated runtime':'Commerce & payments'}</h3><p className="muted">Owner · {key==='runtime'?'Lab operations':'Payments operations'}</p><strong>{sample?'Unavailable in sample':lane?.enabled?'Configured lane enabled':'Disabled'}</strong><p>{sample?'No production configuration or verification is represented.':lane?.reason}</p><dl><div><dt>Configuration</dt><dd>{sample?'Not assessed':lane?.configurationReady?'Ready':'Unmet'}</dd></div>{key==='commerce'&&<div><dt>Provider mode</dt><dd>{sample?'Unavailable':snapshot!.readiness.commerce.mode}</dd></div>}<div><dt>Production evidence</dt><dd>Unmet · Separate deployment review required</dd></div></dl></article>;})}</div><p className="muted">Source browsing remains independent of paid checkout and isolated runtime admission.</p><div className="operations-actions">{!sample&&<><Link className="button" href="/workspace/labs">Review lab admission controls</Link><Link className="button" href="/workspace?tab=admin">Open administrator review</Link></>}</div></section>
    {sample?<section className="panel"><h2 id="operations-window-title">Observed activity</h2><p>No real observations exist in this preview. Live counts, eligible denominators, mode/version cohorts, budget reservations and alerts appear only after an authorized server response.</p><p className="muted">Real evidence records: 0. Runtime provisioning success: unavailable. Seven-day soak: unmet.</p></section>:snapshot&&<>
     <section className="panel" aria-labelledby="operations-window-title"><h2 id="operations-window-title">Observed marketplace activity</h2><p><strong>30-day event window:</strong> {timestamp(snapshot.window.from)} through {timestamp(snapshot.window.to)}.</p><p className="muted">Instrumentation began {timestamp(snapshot.window.observationStartedAt)}. {snapshot.window.privacy}</p><div className="operations-filter"><label htmlFor="operations-mode">Observation mode</label><select id="operations-mode" value={mode} onChange={event=>{setMode(event.target.value);setCohortPage(0);}}><option value="ALL_MODES">All recorded modes</option>{Array.from(new Set(snapshot.funnels.map(row=>row.mode))).sort().map(value=><option key={value} value={value}>{operationLabel(value)}</option>)}</select></div><p>Each stage names its own eligible denominator. Browser observations are consented activity; inquiries and purchases derive from authoritative server records. These cohorts do not establish causal conversion or uptime.</p><div className="operations-funnels">{visibleRows.map(row=><article key={JSON.stringify([row.stage,row.mode,row.version])}><h3>{operationLabel(row.stage)}</h3><p className="operations-cohort">{operationLabel(row.mode)} · Version {row.version}</p><dl><div><dt>Observed</dt><dd>{number(row.observations)}</dd></div><div><dt>Eligible denominator</dt><dd>{number(row.denominator)}</dd></div><div><dt>Rate</dt><dd>{operationPercent(row.ratePercent)}</dd></div></dl><p>{row.denominatorLabel}</p></article>)}</div>{rows.length>0&&<nav className="operations-actions" aria-label="Observation cohort pages"><button className="button" disabled={cohortPage===0} onClick={()=>setCohortPage(value=>value-1)}>Previous observation cohorts</button><p role="status">Showing {cohortPage*12+1}–{Math.min((cohortPage+1)*12,rows.length)} of {rows.length} cohorts</p><button className="button" disabled={(cohortPage+1)*12>=rows.length} onClick={()=>setCohortPage(value=>value+1)}>Next observation cohorts</button></nav>}{!rows.length&&<p>No observations in this mode and window. A zero denominator has no rate.</p>}</section>
     <section className="panel" aria-labelledby="operations-runtime-title"><h2 id="operations-runtime-title">Admitted runtime provisioning</h2><p>Measured since {timestamp(snapshot.runtime.measuredFrom)}. Counter epoch: <code>{snapshot.runtime.counterEpoch}</code>. Operator authority epoch: <code>{snapshot.runtime.operatorEpoch||'Unavailable · Restore authority evidence unmet'}</code>.</p><p>Live admitted infrastructure only. Illustrative previews and recorded replays are excluded. Scenario failures, quota denials and validation denials are reported separately.</p><dl className="operations-runtime">{[['Admitted runs',number(snapshot.runtime.admitted)],['Completed provisioning observations',number(snapshot.runtime.completed)],['Verified healthy',number(snapshot.runtime.healthy)],['Pending observations',number(snapshot.runtime.pending)],['Infrastructure failures',number(snapshot.runtime.infraFailures)],['Provisioning success',operationPercent(snapshot.runtime.infraSuccessPercent)],['Observation coverage',operationPercent(snapshot.runtime.coveragePercent)],['Intentional scenario failures',number(snapshot.runtime.scenarioFailures)],['Quota denials',number(snapshot.runtime.quotaDenials)],['Validation denials',number(snapshot.runtime.validationDenials)]].map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl><p className="muted">Provisioning success = verified healthy / completed observations. Coverage = completed / admitted. Pending runs are visible and cannot certify a completed soak.</p></section>
     <section className="panel" aria-labelledby="operations-resources-title"><h2 id="operations-resources-title">Current resource reservations</h2><p>Reservations retain cleanup obligations. Monetary values below use the control plane’s configured micro budget units.</p><dl className="operations-runtime">{[['Active reservations',number(snapshot.resources.active)],['Reserved memory',number(snapshot.resources.memoryMiB)+' MiB'],['Daily reserved / budget',number(snapshot.resources.dailyReservedMicros)+' / '+number(snapshot.resources.dailyBudgetMicros)],['Monthly reserved / budget',number(snapshot.resources.monthlyReservedMicros)+' / '+number(snapshot.resources.monthlyBudgetMicros)]].map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl></section>
    </>}
    <section className="panel"><h2 id="operations-handover-title">Release decision & handover</h2><p>Seven elapsed days of admitted-runtime observations, declared load measurements, rights and source reproduction, restore/revocation/rollback drills, accessibility research and independent production provider evidence must pass the release ledger before limited-cohort launch approval.</p><p className="muted">This operational snapshot is not a launch approval. Missing external or manual evidence remains unmet.</p></section>
   </>}
  </div>
 </WorkspaceFrame>;
}
