'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {ArrowDownToLine,ArrowLeft,ArrowUpRight,Check,CheckCircle2,Cpu,Power,Radio,RefreshCw,ShieldCheck,Thermometer,Wifi,WifiOff} from 'lucide-react';
import {createIotSession,iotAction,type IotSession} from '@/lib/iot';
import './iot-workbench.css';
type Field='temperatureC'|'humidityPercent'|'thresholdC'|'topic';
type InputValues=Record<Field,string>;
const initialInputs:InputValues={temperatureC:'24',humidityPercent:'45',thresholdC:'30',topic:''};
const fields:[Exclude<Field,'topic'>,string,string,number,number][]=[['temperatureC','Temperature','°C',-20,80],['humidityPercent','Humidity','%',0,100],['thresholdC','Alarm threshold','°C',0,60]];
const message=(problem:unknown)=>problem instanceof Error?problem.message:'The action was rejected. Check the values and retry.';
export default function IotWorkbench(){
 const [session,setSession]=useState<IotSession|null>(null),[inputs,setInputs]=useState<InputValues>(initialInputs),[errors,setErrors]=useState<Partial<Record<Field,string>>>({}),[problem,setProblem]=useState(''),[notice,setNotice]=useState('');
 const errorSummary=useRef<HTMLDivElement>(null),topicDetails=useRef<HTMLDetailsElement>(null);
 // Per-tab IDs and timestamps must be created after hydration, never during server render.
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;const next=createIotSession();setSession(next);setInputs({...initialInputs,topic:next.topic});});return()=>{active=false;};},[]);
 useEffect(()=>{if(problem||Object.keys(errors).length)errorSummary.current?.focus({preventScroll:false});},[problem,errors]);
 function act(type:'connect'|'disconnect'|'reset'){
  if(!session)return;
  try{const next=iotAction(session,{type});setSession(next);setErrors({});setProblem('');if(type==='reset')setInputs({...initialInputs,topic:next.topic});setNotice(type==='reset'?'Device model reset. This run keeps its topic and sequence.':type==='connect'?'Protocol model connected. Publish to observe recovery.':'Protocol model disconnected. Publishing will be rejected.');}catch(error){setProblem(message(error));setNotice('');}
 }
 function startNew(){const next=createIotSession();setSession(next);setInputs({...initialInputs,topic:next.topic});setErrors({});setProblem('');setNotice('New isolated session created. Previous topic and messages are no longer active.');}
 function publish(event:FormEvent){event.preventDefault();if(!session)return;const found:Partial<Record<Field,string>>={};for(const [key,label,unit,min,max] of fields){const raw=inputs[key].trim(),value=Number(raw);if(!raw||!Number.isFinite(value)||value<min||value>max)found[key]=`Enter ${label.toLowerCase()} from ${min} to ${max} ${unit}.`;}
  if(inputs.topic!==session.topic){
   found.topic='Use the exact topic assigned to this session.';
   if(topicDetails.current)topicDetails.current.open=true;
  }
  setErrors(found);setProblem('');if(Object.keys(found).length){setNotice('');return;}
  try{const next=iotAction(session,{type:'publish',temperatureC:Number(inputs.temperatureC),humidityPercent:Number(inputs.humidityPercent),thresholdC:Number(inputs.thresholdC),topic:inputs.topic});setSession(next);setNotice(`Message ${next.sequence} published. Synthetic actuator ${next.actuatorOn?'ON':'OFF'}.`);}catch(error){setProblem(message(error));setNotice('');}
 }
 return <main id="main" className="iot-shell">
  <header className="iot-header"><div><span className="iot-kicker"><Radio size={18} aria-hidden="true"/>IoT lab</span><h1>A device model you can inspect.</h1><p>Publish synthetic readings, change the alarm threshold, and test disconnect and recovery.</p></div><Link className="iot-button" href="/labs/scenarios"><ArrowLeft size={18} aria-hidden="true"/>All backend labs</Link></header>
  <div className="iot-boundary"><ShieldCheck size={22} aria-hidden="true"/><div><p><strong>Device / protocol simulation.</strong> Runs locally in this browser. No physical device is connected; no hardware proof has been supplied.</p><nav aria-label="IoT lab steps" className="iot-connection-controls"><a className="iot-button" href="#iot-input-heading">Enter readings</a><a className="iot-button" href="#iot-device-heading">View device state</a><a className="iot-button" href="/iot/source.tar.gz" download><ArrowDownToLine size={18} aria-hidden="true"/>Download IoT source</a></nav></div></div>
  <div className="iot-layout">
   <section className="iot-controls iot-panel" aria-labelledby="iot-input-heading"><div className="iot-section-head"><div><span className="iot-kicker">Synthetic inputs</span><h2 id="iot-input-heading" tabIndex={-1} style={{scrollMarginBlockStart:"var(--nav-height, 80px)"}}>Publish telemetry</h2></div><Cpu size={22} aria-hidden="true"/></div>
    <form onSubmit={publish} noValidate>
     {(problem||Object.keys(errors).length>0)&&<div className="iot-error-summary" role="alert" tabIndex={-1} ref={errorSummary}><strong>Publication could not complete.</strong>{problem&&<p>{problem}</p>}{Object.entries(errors).length>0&&<ul>{Object.entries(errors).map(([key,error])=><li key={key}><a href={'#iot-'+key} onClick={event=>{
      const field=document.getElementById('iot-'+key);
      if(!(field instanceof HTMLInputElement))return;
      if(key==='topic'&&topicDetails.current)topicDetails.current.open=true;
      event.preventDefault();
      field.focus();
     }}>{error}</a></li>)}</ul>}</div>}
     <div className="iot-fields">{fields.map(([key,label,unit,min,max])=><div className="iot-field" key={key}><label htmlFor={'iot-'+key}>{label}<span aria-hidden="true">{unit}</span></label><input id={'iot-'+key} type="number" min={min} max={max} step="any" inputMode="decimal" value={inputs[key]} onChange={event=>setInputs(previous=>({...previous,[key]:event.target.value}))} disabled={!session} aria-invalid={Boolean(errors[key])} aria-describedby={'iot-'+key+'-hint'+(errors[key]?' iot-'+key+'-error':'')}/><span className="iot-hint" id={'iot-'+key+'-hint'}>{min} to {max} {unit}</span>{errors[key]&&<p className="iot-field-error" id={'iot-'+key+'-error'}>{errors[key]}</p>}</div>)}</div>
     <details className="iot-topic-control" ref={topicDetails}><summary>Session topic</summary><div className="iot-field"><label htmlFor="iot-topic">Publish topic</label><input id="iot-topic" type="text" value={inputs.topic} onChange={event=>setInputs(previous=>({...previous,topic:event.target.value}))} maxLength={80} spellCheck={false} autoComplete="off" disabled={!session} aria-invalid={Boolean(errors.topic)} aria-describedby={"iot-topic-hint"+(errors.topic?" iot-topic-error":"")}/><p id="iot-topic-hint" className="iot-hint">Only this run’s exact topic is accepted.</p>{errors.topic&&<p id="iot-topic-error" className="iot-field-error">{errors.topic}</p>}</div></details>
     <button className="iot-button primary iot-publish" type="submit" disabled={!session}><ArrowUpRight size={18} aria-hidden="true"/>Publish readings</button>
    </form>
    <div className="iot-connection-controls" aria-label="Protocol recovery controls"><button className="iot-button" type="button" disabled={!session} onClick={()=>act(session?.connected?'disconnect':'connect')}>{session?.connected?<WifiOff size={18} aria-hidden="true"/>:<Wifi size={18} aria-hidden="true"/>}{session?.connected?'Disconnect':'Reconnect'}</button><button className="iot-button" type="button" disabled={!session} onClick={()=>act('reset')}><RefreshCw size={18} aria-hidden="true"/>Reset device</button></div>
    <p className="iot-notice" role="status" aria-live="polite">{notice||(!session?'Preparing a new local session…':'Ready. Publish a reading to begin.')}</p>
   </section>
   <section className="iot-device iot-panel" aria-labelledby="iot-device-heading"><div className="iot-section-head"><div><span className="iot-kicker">Browser protocol model</span><h2 id="iot-device-heading" tabIndex={-1} style={{scrollMarginBlockStart:"var(--nav-height, 80px)"}}>Device state</h2></div><span className={'iot-state '+(session?.connected?'online':'offline')}>{session?.connected?<Wifi size={16} aria-hidden="true"/>:<WifiOff size={16} aria-hidden="true"/>}{session?'Model '+(session.connected?'connected':'disconnected'):'Preparing'}</span></div>
    <dl className="iot-readings">{fields.map(([key,label,unit])=><div key={key}><dt>{label}</dt><dd data-testid={'iot-state-'+key}>{session?.[key]??'—'}<span>{unit}</span></dd></div>)}</dl>
    <div className={'iot-actuator '+(session?.actuatorOn?'active':'')}><div className="iot-actuator-icon"><Power size={26} aria-hidden="true"/></div><div><span className="iot-kicker">Synthetic actuator</span><h3 data-testid="iot-actuator">{session?.actuatorOn?'ON':'OFF'}</h3><p>Turns on at or above the alarm threshold.</p></div></div>
    <dl className="iot-session-details"><div><dt>Message sequence</dt><dd data-testid="iot-sequence">{session?.sequence??0}</dd></div><div><dt>Run ID</dt><dd><code data-testid="iot-run-id">{session?.runId??'Preparing'}</code></dd></div><div><dt>Assigned topic</dt><dd><code data-testid="iot-assigned-topic">{session?.topic??'Preparing'}</code></dd></div></dl>
    <button className="iot-button" type="button" onClick={startNew} disabled={!session}><RefreshCw size={18} aria-hidden="true"/>New isolated session</button>
   </section>
  </div>
  <section className="iot-panel iot-log" aria-labelledby="iot-log-heading"><div className="iot-section-head"><div><span className="iot-kicker">Observed local state</span><h2 id="iot-log-heading">Protocol messages & events</h2></div><span className="iot-hint">Latest 20 · 100 actions per session</span></div>
   <div className="iot-log-grid"><section aria-labelledby="iot-messages-heading"><h3 id="iot-messages-heading">Published messages</h3>{session?.messages.length?<ol className="iot-message-list" tabIndex={0} aria-labelledby="iot-messages-heading">{session.messages.slice().reverse().map(entry=><li key={entry.sequence}><div><strong>Message {entry.sequence}</strong><span>{entry.temperatureC} °C · {entry.humidityPercent}% · actuator {entry.actuatorOn?'ON':'OFF'}</span></div><details><summary>Raw message</summary><pre>{JSON.stringify(entry,null,2)}</pre></details></li>)}</ol>:<p className="iot-empty">No telemetry published in this session.</p>}</section><section aria-labelledby="iot-events-heading"><h3 id="iot-events-heading">Session events</h3>{session?.events.length?<ol className="iot-event-list" tabIndex={0} aria-labelledby="iot-events-heading">{session.events.slice().reverse().map(entry=><li key={entry.sequence}><CheckCircle2 size={16} aria-hidden="true"/><div><strong>{entry.type} · sequence {entry.sequence}</strong><p>{entry.detail}</p><span>{new Date(entry.at).toLocaleTimeString()}</span></div></li>)}</ol>:<p className="iot-empty">Events appear after a protocol action.</p>}</section></div>
  </section>
  <section className="iot-panel iot-source" aria-labelledby="iot-source-heading"><div className="iot-section-head"><div><span className="iot-kicker">Free original source</span><h2 id="iot-source-heading">Reproduce beyond the browser</h2></div></div><p>Original C++ and MicroPython firmware, a loopback MQTT broker/device example, BOM and wiring instructions. The archive’s README defines the local run and packet contract.</p>
   <div className="iot-proof-grid"><div><Check size={18} aria-hidden="true"/><h3>Source rights</h3><p>Original firmware under MIT. Runtime and hardware dependencies keep their own licenses.</p></div><div><Cpu size={18} aria-hidden="true"/><h3>Hardware proof</h3><p>None supplied. Browser activity is simulation evidence; it cannot confirm a physical board or circuit.</p></div><div><Thermometer size={18} aria-hidden="true"/><h3>Setup & cost boundaries</h3><p>Board, sensor, wiring, power, USB, computer and internet costs are excluded. No paid cloud account is required.</p></div></div>
   <details><summary>BOM, wiring and firmware setup</summary><p className="iot-source-links"><a href="/iot/BOM.md">BOM</a> · <a href="/iot/WIRING.md">Wiring</a> · <a href="/iot/PROTOCOL.md">Packet contract</a> · <a href="/iot/README.md">Local setup</a></p><p>Example BOM: one ESP32 development board, one DHT22 sensor, one 10 kΩ pullup resistor, one breadboard, one USB data cable and four jumper wires. No physical actuator is wired by this example.</p><p>Read the source README and wiring document before powering a board. The reviewed example uses only synthetic/local telemetry; credentials and physical control are outside this browser model.</p><p>The firmware examples require their documented ESP32 toolchain or MicroPython firmware, MQTT library and sensor dependencies. Verify pin mapping, 3.3 V logic and power requirements against your exact board and sensor. The source does not supply hardware or measured physical proof.</p></details>
  </section>
 </main>;
}
