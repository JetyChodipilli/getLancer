'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {api} from '@/lib/api';
import {observeArtifact} from '@/lib/analytics';
import ComponentSaveButton from './component-save-button';
import ComponentVersionHistory from './component-version-history';
import Link from 'next/link';
import {Code2,Copy,Download,Monitor,Smartphone,Tablet,RotateCcw,Check} from 'lucide-react';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@/components/ui/tabs';
import {componentLabel,componentSeeds,componentZip,componentReportBody,type ComponentEntry} from '@/lib/components';
import {componentPreviewDocument} from '@/lib/component-preview';
import '../kit-browse.css';

export function ComponentArtwork({item}:{item:ComponentEntry}){
 if(item.previewVideoUrl)return <video className="kit-cover-image" src={item.previewVideoUrl+'#t=0.1'} aria-label={item.title+' preview'} muted playsInline preload="metadata"/>;
 if(item.coverUrl)return <img className="kit-cover-image" src={item.coverUrl} alt={item.title+' component screenshot'} loading="lazy"/>;
 return <div className={'kit-art kit-art-'+item.category.toLowerCase()} aria-hidden="true"><div className="kit-mini-window"><div className="kit-mini-bar"><i/><i/><i/><span>studio / {componentLabel(item.category)}</span></div><div className="kit-mini-body">{item.category==='SIDEBAR'&&<div className="kit-mini-rail"><b/><b/><b/><b/></div>}<div className="kit-mini-main"><span className="kit-mini-kicker"/><strong>{item.category==='AUTH'?'Welcome back.':item.category==='FORM'?'Your next idea.':item.category==='DASHBOARD'?'Project pulse.':item.category==='CARD'?'Thoughtfully built.':'Make room for good work.'}</strong>{['AUTH','FORM'].includes(item.category)?<><div className="kit-mini-input"/><div className="kit-mini-input short"/><div className="kit-mini-button"/></>:item.category==='DASHBOARD'?<><div className="kit-mini-stats"><i/><i/></div><div className="kit-mini-line"/><div className="kit-mini-line"/><div className="kit-mini-line"/></>:<><div className="kit-mini-sculpture"><i/><b/></div><div className="kit-mini-line"/></>}</div></div></div></div>;
}
export function ComponentCard({item}:{item:ComponentEntry}){return <article className="kit-card kit-link-card"><div className="kit-card-preview"><ComponentArtwork item={item}/></div><div className="kit-card-copy"><div className="kit-card-meta"><span>{componentLabel(item.category)}</span><span className="kit-free">Free · {item.license}</span></div><h2><Link prefetch={false} href={'/components/'+item.slug} className="kit-card-primary">{item.title}</Link></h2><p>{item.summary}</p><div className="kit-card-foot"><span>{item.creator}</span><span>{item.framework}</span></div></div></article>;}
export default function ComponentDetailView({item,preview}:{item:ComponentEntry;preview:boolean}){
 const [size,setSize]=useState('desktop'),[generation,setGeneration]=useState(0),[file,setFile]=useState('index.html'),[copied,setCopied]=useState(false);
 const [error,setError]=useState<{action:'copy'|'download';message:string}>();
 const setupId=useId(),sourceInfoId=useId();
 const files=item.files,html=files?.['index.html'];
 const setupBaseline=files?.['README.md']?.match(/^Verification baseline: (.+)$/m)?.[1];
 const sandboxDocument=item.uploaded?componentPreviewDocument(item.previewUrl):html;
 const related=(item.related??(preview?componentSeeds:[])).filter(component=>component.slug!==item.slug).slice(0,3);
 useEffect(()=>{if(!preview)observeArtifact('component_view',item.slug);},[item.slug,preview]);
 async function copy(){setCopied(false);try{await navigator.clipboard.writeText(files?.[file]||'');setCopied(true);setError(undefined);}catch{setError({action:'copy',message:'Copy is unavailable. Select the source text or download the ZIP.'});}}
 async function download(){try{if(!files||!html)throw Error('Source is unavailable.');const sha=async(bytes:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.buffer as ArrayBuffer)),x=>x.toString(16).padStart(2,'0')).join('');if(await sha(new TextEncoder().encode(html))!==item.sha256)throw Error('Source integrity could not be verified. Refresh before downloading.');let bytes:Uint8Array;if(item.uploaded){if(!item.archiveSha256)throw Error('The reviewed archive is unavailable.');const response=await fetch('/api/v1/components/'+encodeURIComponent(item.slug)+'/source?sha256='+item.archiveSha256,{credentials:'same-origin'});if(!response.ok)throw Error('The reviewed archive is unavailable. Refresh before downloading.');bytes=new Uint8Array(await response.arrayBuffer());if(await sha(bytes)!==item.archiveSha256)throw Error('Archive integrity could not be verified. Refresh before downloading.');}else bytes=componentZip(files);if(!preview)observeArtifact('component_source_view',item.slug);const url=URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer],{type:'application/zip'})),link=document.createElement('a');link.href=url;link.download=item.slug+'-'+item.version+'.zip';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);setError(undefined);}catch(e){setError({action:'download',message:(e as Error).message});}}
 return <main id="main" className="kit-page">
 <Link prefetch={false} href="/components" className="kit-back">← All components</Link>
 <header className="kit-detail-head">
  <div>
   <div className="kit-badges"><span>{item.executionMode}</span><span>v{item.version}</span></div>
   <h1>{item.title}</h1><p>{item.summary}</p>
   <p className="kit-credit">{item.builderSlug?<Link prefetch={false} href={'/builders/'+item.builderSlug}>{item.creator} ↗</Link>:item.creator}{item.recipeSlug&&' · Based on an original getLancer curated recipe'}</p>
  </div>
  <section className="kit-source-package" aria-label="Source package">
   <dl className="kit-package-facts">
    <div><dt>Framework</dt><dd>{item.framework}</dd></div>
    <div><dt>Dependencies</dt><dd>No package install</dd></div>
    <div><dt>Licence</dt><dd>{item.license}</dd></div>
   </dl>
   <p id={setupId}>Extract the free ZIP and open <code>index.html</code>.</p>
   <div className="kit-detail-actions">
    <button className="button primary" onClick={download} aria-describedby={setupId}><Download size={17} aria-hidden="true"/>Download source</button>
    <ComponentSaveButton slug={item.slug} preview={preview}/>
   </div>
   {error?.action==='download'&&<p className="error" role="alert">{error.message}</p>}
  </section>
 </header>
 {preview&&<p className="kit-notice">These curated components and downloads are real. Account and community records use the separate design preview.</p>}
 {item.status==='ARCHIVED'&&<p className="kit-notice">This component is archived. Its published MIT source remains free.</p>}
 <Tabs defaultValue="preview" className="kit-detail-tabs" onValueChange={value=>{if(value==='source'&&!preview)observeArtifact('component_source_view',item.slug);}}><TabsList aria-label="Component details"><TabsTrigger value="preview">Preview</TabsTrigger><TabsTrigger value="source">Source</TabsTrigger><TabsTrigger value="setup">Setup & licence</TabsTrigger><TabsTrigger value="history">Version history</TabsTrigger></TabsList>
 <TabsContent value="preview">
  {(item.previewVideoUrl||item.coverUrl)&&<figure className="kit-uploaded-media">
   <figcaption>{item.previewVideoUrl?'Uploaded video':'Uploaded screenshot'}</figcaption>
   {item.previewVideoUrl
    ?<video className="listing-preview-video" src={item.previewVideoUrl} aria-label={item.title+' video preview'} controls playsInline preload="metadata"/>
    :<img className="kit-cover-image" src={item.coverUrl} alt={item.title+' component screenshot'}/>}
  </figure>}
  <section className="kit-preview-panel" aria-label="Interactive sandbox">
   <div className="kit-preview-toolbar">
    <strong>{item.uploaded?'Hosted sandbox':'Browser sandbox'}</strong>
    {sandboxDocument&&<div className="kit-device-controls" role="group" aria-label="Preview viewport">
     {([['desktop','Desktop',Monitor],['tablet','Tablet',Tablet],['phone','Phone',Smartphone]] as const).map(([key,label,Icon])=>
      <button key={key} aria-label={label} aria-pressed={size===key} onClick={()=>setSize(key)}><Icon size={18} aria-hidden="true"/><span>{label}</span></button>)}
     <button aria-label="Reset preview" onClick={()=>setGeneration(n=>n+1)}><RotateCcw size={17} aria-hidden="true"/></button>
    </div>}
   </div>
   {sandboxDocument
    ?<><div className={'kit-preview-stage '+size}><iframe key={generation} title={item.title+' working preview'} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" srcDoc={sandboxDocument}/></div>
      <div className="kit-preview-note"><Code2 size={18} aria-hidden="true"/><div><strong>Try it: {item.scenario}</strong><p>Synthetic data only. Reset clears preview changes. Your account and payment services are untouched.</p></div></div>
    </>
    :<p className="kit-preview-unavailable" role="status">A reviewed hosted preview is unavailable for this version. Source and setup remain free.</p>}
  </section>
  {item.contribution&&<section className="kit-info-panel"><h2>Creator contribution</h2><p>{item.contribution}</p></section>}
 </TabsContent>
 <TabsContent value="source">
  <section className="kit-source-panel">
   <div className="kit-source-toolbar">
    <div role="group" aria-label="Source files">{Object.keys(files||{}).map(name=><button key={name} className={file===name?'selected':''} aria-pressed={file===name} onClick={()=>{setFile(name);setCopied(false);}}>{name}</button>)}</div>
    <button className="button" onClick={copy} aria-describedby={sourceInfoId}>{copied?<Check size={16} aria-hidden="true"/>:<Copy size={16} aria-hidden="true"/>} {copied?'Copied':'Copy file'}</button>
    <p id={sourceInfoId} className="kit-source-context">{item.framework} · {item.license} licence · Open <code>index.html</code> directly in a browser.</p>
    {error?.action==='copy'&&<p className="error kit-source-context" role="alert">{error.message}</p>}
   </div>
   <pre tabIndex={0} aria-label={file+' source'}><code>{files?.[file]}</code></pre>
   <p className="kit-source-hash">index.html SHA-256: <code>{item.sha256}</code></p>
  </section>
 </TabsContent>
 <TabsContent value="setup"><div className="kit-setup-grid"><section className="kit-info-panel"><h2>Open it. Make it yours.</h2><p>No dependencies, API keys or build tools are required. Download the ZIP, extract it and open <code>index.html</code> in your browser.</p>{setupBaseline&&<p>Package verification baseline: {setupBaseline}</p>}<p>Optional local server, from the extracted folder:</p><pre><code>python3 -m http.server 8000 --bind 127.0.0.1</code></pre><p>Open <code>http://127.0.0.1:8000/index.html</code> and stop the server with Ctrl+C. If the port is busy, choose another free port in both the command and URL.</p><h3>Version {item.version}</h3><p>Read the included README for tested runtime evidence and licence, and test keyboard controls, focus and responsive behavior before using this source.</p></section><section className="kit-info-panel"><h2>MIT licence</h2><p>Use and modify the component for personal or commercial projects. Keep the copyright and licence notices in redistributed source.</p><details><summary>Read the full licence</summary><pre className="kit-license">{files?.LICENSE}</pre></details><p className="kit-credit">No external fonts, images or packages. Source and standard preview stay free.</p></section></div></TabsContent><TabsContent value="history"><ComponentVersionHistory slug={item.slug} preview={preview} version={item.version} sha256={item.sha256}/></TabsContent></Tabs>
 {!preview&&(item.reportTargetId||item.id)&&<ComponentReport key={(item.reportTargetId||item.id)+':'+(item.reportRevision??item.revision)+':'+item.sha256} item={item}/>}
 {related.length>0&&<section className="kit-related"><h2>Keep building.</h2><div className="kit-grid related">{related.map(c=><ComponentCard key={c.slug} item={c}/>)}</div></section>}</main>;
}

function ComponentReport({item}:{item:ComponentEntry}){
 const id=useId(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[receipt,setReceipt]=useState('');
 const alert=useRef<HTMLParagraphElement>(null),generation=useRef(0),pending=useRef(false);
 useEffect(()=>()=>{generation.current++;},[]);
 useEffect(()=>{if(error)alert.current?.focus();},[error]);
 return <details className="kit-info-panel"><summary style={{minHeight:44}}>Report this exact component</summary><p>Report source abuse, ownership concerns, or a misleading execution claim.</p><p>Version {item.version} · revision {item.reportRevision??item.revision}</p><p className="kit-source-hash">Reported source SHA-256: {item.sha256}</p>{receipt?<p role="status">Report received. Reference: {receipt}</p>:<form className="form" onSubmit={async event=>{
  event.preventDefault();if(pending.current)return;pending.current=true;setBusy(true);setError('');const current=generation.current;
  try{const data=new FormData(event.currentTarget);const body=componentReportBody(item,String(data.get('reason')||''),String(data.get('detail')||''));const result=await api('/reports',{method:'POST',body:JSON.stringify(body)});if(current!==generation.current)return;if(typeof result.reference!=='string'||! /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(result.reference))throw Error('The report receipt is unavailable. Try again.');setReceipt(result.reference);}
  catch(problem){if(current===generation.current)setError((problem as Error).message);}
  finally{pending.current=false;if(current===generation.current)setBusy(false);}
 }}><label htmlFor={id+'-reason'}>Report reason</label><select id={id+'-reason'} name="reason" defaultValue="MISLEADING_CLAIM"><option value="MISLEADING_CLAIM">Misleading claim</option><option value="COPYRIGHT_IP">Copyright or intellectual property</option><option value="STOLEN_WORK">Stolen work</option><option value="MALICIOUS_LINK">Malicious link</option><option value="CONFIDENTIAL_DATA">Confidential data</option><option value="OTHER">Other</option></select><label htmlFor={id+'-detail'}>What happened?</label><textarea id={id+'-detail'} name="detail" required minLength={10} maxLength={3000}/>{error&&<p ref={alert} role="alert" tabIndex={-1} className="error">{error}</p>}<button className="button" disabled={busy}>{busy?'Sending report…':'Submit component report'}</button></form>}</details>;
}
