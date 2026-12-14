'use client';
import {useState} from 'react';
import Link from 'next/link';
import {ArrowDownToLine,ArrowLeft,Code2,Monitor,RefreshCw,ShieldCheck,Smartphone} from 'lucide-react';
import index from './frameworks/index.json';
import './framework-previews.css';
type FrameworkId='vue'|'svelte'|'angular';
export default function FrameworkPreviews(){
 const [selected,setSelected]=useState<FrameworkId>('vue'),[viewport,setViewport]=useState<'full'|'phone'>('full'),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true);
 const entry=index.items.find(item=>item.id===selected)!;
 function choose(id:FrameworkId){if(id===selected)return;setSelected(id);setRevision(0);setLoading(true);}
 return <main id="main" className="framework-shell"><header className="framework-header"><div><span className="framework-kicker"><Code2 size={18} aria-hidden="true"/>Original framework components</span><h1>Three frameworks. Real native components.</h1><p>Try a small component, inspect its setup, and download the original source for free.</p></div><Link className="framework-button" href="/components"><ArrowLeft size={18} aria-hidden="true"/>All components</Link></header>
 <div className="framework-boundary"><ShieldCheck size={22} aria-hidden="true"/><p><strong>Compiled native previews.</strong> Try Vue, Svelte and Angular components. Changes stay inside each preview and never affect your account.</p></div>
 <div className="framework-layout"><section className="framework-catalogue" aria-labelledby="framework-catalogue-heading"><h2 id="framework-catalogue-heading">Choose a framework</h2><div className="framework-cards">{index.items.map(item=><button className={'framework-card'+(item.id===selected?' selected':'')} key={item.id} type="button" aria-pressed={item.id===selected} onClick={()=>choose(item.id as FrameworkId)}><span className="framework-card-top"><span className="framework-language">{item.label}</span><span>{item.version}</span></span><strong>{item.title}</strong><p>{item.summary}</p><span className="framework-card-foot">MIT original source · Free download</span></button>)}</div></section>
 <section className="framework-inspector" aria-labelledby="framework-preview-heading"><div className="framework-inspector-header"><div><span className="framework-kicker">{entry.label} {entry.version}</span><h2 id="framework-preview-heading">{entry.title}</h2></div><div className="framework-controls" aria-label="Preview viewport"><button className="framework-button" type="button" aria-pressed={viewport==='full'} onClick={()=>setViewport('full')}><Monitor size={16} aria-hidden="true"/>Full width</button><button className="framework-button" type="button" aria-pressed={viewport==='phone'} onClick={()=>setViewport('phone')}><Smartphone size={16} aria-hidden="true"/>Phone</button><button className="framework-button" type="button" onClick={()=>{setLoading(true);setRevision(value=>value+1);}}><RefreshCw size={16} aria-hidden="true"/>Reset preview</button></div></div>
 <p className="framework-status" role="status" aria-live="polite">{loading?'Loading native '+entry.label+' preview…':'Preview document loaded. Changes stay in this frame.'}</p>
 <div className={'framework-stage'+(viewport==='phone'?' phone':'')}><iframe key={selected+'-'+revision} title={entry.label+' native '+entry.title+' preview'} src={entry.previewUrl} sandbox="allow-scripts" referrerPolicy="no-referrer" onLoad={()=>setLoading(false)} allow="camera 'none'; microphone 'none'; geolocation 'none'"/></div>
 <section className="framework-source" aria-label="Framework source package">
  <div className="framework-source-heading">
   <h3>Use the original {entry.label} source</h3>
   <a href={entry.sourceUrl} download className="framework-button primary" aria-describedby="framework-source-guide"><ArrowDownToLine size={18} aria-hidden="true"/>Download {entry.label} source</a>
  </div>
  <dl className="framework-package-facts">
   <div><dt>Framework</dt><dd>{entry.label} {entry.version}</dd></div>
   <div><dt>Compiler</dt><dd>{entry.compiler}</dd></div>
   <div><dt>Local setup</dt><dd>Node 24.22.3 or later 24.x and npm</dd></div>
   <div><dt>Licence</dt><dd>MIT for original source</dd></div>
  </dl>
  <p id="framework-source-guide" className="framework-source-guide">The download contains editable source and its lockfile. Extract the archive, then follow the setup commands below.</p>
  <details><summary>Setup, source files & rights</summary><p>Node 24.22.3 or later 24.x and npm. Extract the archive, then run these commands from its root:</p><pre>npm ci --ignore-scripts --no-audit --no-fund{'\n'}npm run build</pre><p>Read README.md for local HTTP mounting. The framework compiler and runtime are isolated from getLancer’s application dependencies. Build execution is limited to reviewed source during trusted CI.</p><ul>{entry.files.map(file=><li key={file.name}><code>{file.name}</code><span>{file.bytes.toLocaleString('en-IN')} bytes</span></li>)}</ul><p>Original component and build source: MIT. Framework and transitive dependencies retain their own licenses in THIRD_PARTY_NOTICES.md, full texts in THIRD_PARTY_LICENSES.md and versions in package-lock.json. Local hardware, software setup and internet costs are excluded.</p></details><details><summary>Preview isolation & source checksums</summary><p>Scripts use exact build hashes. Network, app cookies and storage, form submission, workers, popups, downloads and top navigation are blocked inside the iframe. Native controls change only local synthetic state; resetting reloads the frame.</p><dl><div><dt>Source SHA-256</dt><dd><code>{entry.sourceSha256}</code></dd></div><div><dt>Archive SHA-256</dt><dd><code>{entry.archiveSha256}</code></dd></div><div><dt>Preview SHA-256</dt><dd><code>{entry.previewSha256}</code></dd></div></dl><p>Checksums bind the reviewed source, archive and compiled preview bytes. They do not certify hosted runtime or a user-uploaded component.</p></details>
 </section>
 </section></div></main>;
}
