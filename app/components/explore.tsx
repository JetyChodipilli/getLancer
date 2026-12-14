'use client';

import {useEffect, useId, useRef, useState, useTransition} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {demoProjectPath,demoPublishingPath} from '@/lib/demo-links';
import {ArrowRight, ArrowUpRight, Bookmark, Check, CheckCircle2, Code2, RotateCcw, Search, X} from 'lucide-react';
import BrowseToolbar,{DiscoveryResultsHistory} from './browse-toolbar';
import DiscoveryDock from './discovery-dock';
import Preview from './preview';
import ProjectStack from './project-stack';
import {useTaxonomy} from '@/lib/use-taxonomy';
import {api,accountApi,ApiError} from '@/lib/api';
import {track} from '@/lib/analytics';
import {discoveryProjectHref,emptyFilters, filterParams, type Filters} from '@/lib/discovery';
import type {Catalog} from '@/lib/server';

function searchCriteria(filters:Filters){
 return JSON.stringify([filters.q.trim(),filters.category,filters.technology,filters.projectType,filters.availability,filters.liveDemo]);
}

/** A small, local control preview. It never writes to an account or server. */
function ComponentSpecimen() {
 const id=useId();
 const [example,setExample]=useState('Fields');
 const [saved,setSaved]=useState(false);
 return <div className="paper-specimen" data-ui="component-preview">
  <div className="paper-specimen-top"><span><Code2 size={17} aria-hidden="true"/>Interface essentials</span><span>Interactive preview</span></div>
  <div className="paper-specimen-switch" role="group" aria-label="Component examples">{['Fields','Selection','Feedback'].map(name=><button key={name} type="button" aria-pressed={example===name} onClick={()=>{setExample(name);setSaved(false)}}>{name}</button>)}</div>
  <div className="paper-specimen-body">
   {example==='Fields'&&<><label htmlFor={id+'-name'}>Project name<input id={id+'-name'} defaultValue="Customer portal" maxLength={100}/></label><label htmlFor={id+'-email'}>Contact email<input id={id+'-email'} type="email" placeholder="you@example.com"/></label><p className="paper-specimen-hint">Try these fields. Changes stay in this preview.</p></>}
   {example==='Selection'&&<><div className="paper-specimen-field"><label htmlFor={id+'-kind'}>What are you building?</label><select id={id+'-kind'} defaultValue="Website"><option>Website</option><option>Web application</option><option>Component library</option></select></div><fieldset><legend>Project stage</legend><label><input type="radio" name={id+'-stage'} defaultChecked/> Exploring</label><label><input type="radio" name={id+'-stage'}/> Building</label></fieldset><p className="paper-specimen-hint">Choose a project type and stage.</p></>}
   {example==='Feedback'&&<><div className="paper-feedback-example"><CheckCircle2 size={25} aria-hidden="true"/><div><strong>{saved?'Preview saved.':'Ready to save your changes?'}</strong><p>{saved?'This is a local example. No data was sent.':'Try the button to see a sample confirmation.'}</p></div></div><button type="button" className="button primary" onClick={()=>setSaved(value=>!value)}>{saved?<><Check size={16} aria-hidden="true"/>Reset preview</>:'Try feedback'}</button><p role="status" className="sr-only">{saved?'Preview saved. No data was sent.':''}</p></>}
  </div>
  <div className="paper-specimen-foot"><span>Made to be made your own.</span><Link prefetch={false} href="/components">Explore the library <ArrowRight size={15} aria-hidden="true"/></Link></div>
 </div>;
}

export default function Explore({items, preview, totalItems, totalPages, filters, catalogFailure}:Catalog & {catalogFailure?:{message:string;reference:string}}) {
 const {categories,technologies}=useTaxonomy(preview);
 const heroSearch=useRef<HTMLFormElement>(null);
 const router=useRouter();
 const draftKey=JSON.stringify([filters.q,filters.category,filters.technology]);
 const [draft,setDraft]=useState({key:draftKey,q:filters.q});
 if(draft.key!==draftKey)setDraft({key:draftKey,q:filters.q});
 const q=draft.q;
 const setQ=(value:string)=>setDraft(previous=>({...previous,q:value}));
 const [pending,startTransition]=useTransition();
 const [error,setError]=useState('');
 const [saveNotice,setSaveNotice]=useState('');
 const [saved,setSaved]=useState<string[]>([]);
 const [saving,setSaving]=useState<string[]>([]);
 const savingRef=useRef(new Set<string>());
 const savedRevision=useRef(0),account=useRef<string|null>(null),accessEpoch=useRef(0);
 const savedChanges=useRef(new Map<string,{revision:number;saved:boolean}>());
 const visibleIds=items.map(product=>product.id).join(',');
 const [loadedSavedIds,setLoadedSavedIds]=useState('');
 const savedReady=preview||loadedSavedIds===visibleIds;
 const refined=!!(filters.q||filters.category||filters.technology||filters.projectType||filters.availability||filters.liveDemo||filters.page||filters.sort!=='relevance');
 const criteria=searchCriteria(filters),requestedCriteria=useRef<string|null>(null),seenCriteria=useRef<string|null>(null);
 const hasCriteria=!!(filters.q.trim()||filters.category||filters.technology||filters.projectType||filters.availability||filters.liveDemo);

 useEffect(()=>{
  if(preview||!visibleIds)return;
  const controller=new AbortController(),revision=savedRevision.current;
  const epoch=accessEpoch.current;
  async function loadSaved(){
   if(!account.current){const user=await api('/me',{signal:controller.signal});if(controller.signal.aborted||epoch!==accessEpoch.current)return;account.current=user.id;}
   const result=await accountApi(account.current,'/me/saved-products?ids='+encodeURIComponent(visibleIds),{signal:controller.signal});
   if(controller.signal.aborted||epoch!==accessEpoch.current)return;
   const next=new Set<string>(result.items.map((product:{id:string})=>product.id));
   for(const [id,change] of savedChanges.current)if(change.revision>revision){if(change.saved)next.add(id);else next.delete(id);}
   setSaved([...next]);setLoadedSavedIds(visibleIds);
  }
  void loadSaved().catch(problem=>{if(controller.signal.aborted||epoch!==accessEpoch.current)return;if(problem instanceof ApiError&&[401,403].includes(problem.status)){accessEpoch.current++;savedChanges.current.clear();setSaveNotice('');setSaved([]);setLoadedSavedIds(visibleIds);}else setError('Saved projects could not be loaded. Refresh the page to try again.');});
  return()=>controller.abort();
 },[preview,visibleIds]);
 useEffect(()=>{
  if(preview||catalogFailure)return;
  const previous=seenCriteria.current;
  if(previous!==criteria){
   if(hasCriteria&&(requestedCriteria.current===criteria||previous===null&&filters.page===0)){
    track('search_performed',undefined,{resultCount:totalItems,queryLength:filters.q.trim().length,searchCriteriaVersion:2});
   }else if(previous===null&&!hasCriteria&&filters.page===0&&filters.sort==='relevance')track('home_view');
   seenCriteria.current=criteria;
   requestedCriteria.current=null;
  }
 },[preview,catalogFailure,criteria,hasCriteria,totalItems,filters.q,filters.page,filters.sort]);
 useEffect(()=>{
  if(preview||catalogFailure)return;
  items.forEach(product=>track('product_impression',product.id));
 },[items,preview,catalogFailure]);

 function update(change:Partial<Filters>) {
  const next={...filters,page:0,...change},nextCriteria=searchCriteria(next);
  if(nextCriteria!==criteria)requestedCriteria.current=nextCriteria;
  const target='/?'+filterParams(next)+'#project-collection';
  if(!window.crypto?.subtle){window.location.assign(target);return;}
  startTransition(()=>router.push(target,{scroll:true}));
 }
 function reset(){setQ('');update(emptyFilters);}
 async function save(id:string,title:string) {
  if(preview)return;
  if(savingRef.current.has(id))return;
  const wasSaved=saved.includes(id),epoch=accessEpoch.current;
  savingRef.current.add(id);setSaving([...savingRef.current]);setError('');setSaveNotice((wasSaved?'Removing ':'Saving ')+title+'…');
  try{
   await accountApi(account.current,'/products/'+encodeURIComponent(id)+'/save',{method:wasSaved?'DELETE':'POST'});
   if(epoch!==accessEpoch.current)return;
   savedChanges.current.set(id,{revision:++savedRevision.current,saved:!wasSaved});
   setSaved(current=>wasSaved?current.filter(value=>value!==id):current.includes(id)?current:[...current,id]);
   setSaveNotice(wasSaved?title+' removed from saved projects.':title+' saved to your collection.');
  }catch(problem){if(epoch!==accessEpoch.current)return;if(problem instanceof ApiError&&[401,403].includes(problem.status)){accessEpoch.current++;savedChanges.current.clear();setSaved([]);}setSaveNotice('');setError((problem as Error).message);}
  finally{savingRef.current.delete(id);setSaving([...savingRef.current]);}
 }

 const discovery = <div className="paper-home-story">
    <div className="paper-home-intro"><h1 id="paper-home-title">See the work. Hire the builder.</h1><p>Search by business need, technology, or builder. Explore demos and case studies before you reach out.</p></div>
    <div className="paper-discovery-row">
     <form id="paper-search" className="paper-home-search" ref={heroSearch} role="search" tabIndex={-1} onSubmit={event=>{event.preventDefault();if(!pending)update({q});}}>
      <label className="sr-only" htmlFor="paper-project-search">Search projects</label><Search size={21} aria-hidden="true"/>
      <input id="paper-project-search" name="q" aria-label="Search projects" maxLength={200} value={q} onChange={event=>setQ(event.target.value)} placeholder="Try inventory software"/>
      {q&&<button type="button" className="paper-search-clear" aria-label="Clear search" onClick={()=>{setQ('');if(filters.q)update({q:''});}}><X size={18} aria-hidden="true"/></button>}
      <button type="submit" className="paper-search-submit" disabled={pending}>{pending?'Searching…':'Search'}<ArrowRight size={17} aria-hidden="true"/></button>
     </form>
     <nav className="paper-discovery-paths" aria-label="Explore getLancer"><a href="#project-collection">Projects <ArrowRight size={16} aria-hidden="true"/></a><Link prefetch={false} href="/components">Components <ArrowRight size={16} aria-hidden="true"/></Link><Link prefetch={false} href="/college-projects">College projects <ArrowRight size={16} aria-hidden="true"/></Link><Link prefetch={false} href="/labs">Learning <ArrowRight size={16} aria-hidden="true"/></Link></nav>
    </div>
 </div>;

 return <main id="main" className={'paper-marketplace'+(refined?' paper-marketplace-refined':'')}>
  {!catalogFailure&&<DiscoveryResultsHistory collection="/" filters={filters}/>}
  <DiscoveryDock anchor={heroSearch} q={q} setQ={setQ} filters={filters} pending={pending} update={update} reset={reset} categories={categories} technologies={technologies}/>
  <section className="paper-exhibition" aria-labelledby="paper-home-title">
   <div className={refined ? undefined : 'paper-home-hero'}>
    {!refined && (
      // eslint-disable-next-line @next/next/no-img-element -- The responsive WebP variants are pre-optimized static assets.
      <img
        className="paper-home-hero-photo"
        src="/brand/project-discovery-1440.webp"
        srcSet="/brand/project-discovery-640.webp 640w, /brand/project-discovery-960.webp 960w, /brand/project-discovery-1440.webp 1440w"
        sizes="(max-width: 800px) 100vw, 68vw"
        width={1440}
        height={960}
        alt=""
        fetchPriority="high"
      />
    )}
    <div className="paper-home-frame">{discovery}</div>
   </div>
   {!refined && (items.length > 0 || preview) && <div className="paper-home-frame">
    {items.length > 0 && <ProjectStack products={items}/>}
    {preview && <p className="paper-sample-note">Illustrative projects and creators. <Link prefetch={false} href="/preview/workspace">Explore the workspace preview <ArrowUpRight size={14} aria-hidden="true"/></Link></p>}
   </div>}
  </section>

  {!refined&&<div className="paper-chapters paper-home-frame">
   <section className="paper-component-chapter" aria-labelledby="paper-components-title"><div className="paper-chapter-copy"><span className="paper-chapter-label">Components</span><h2 id="paper-components-title">Small pieces.<br/>Better products.</h2><p>Thoughtful frontend components for whatever comes next. Try the details before you make them yours.</p><Link prefetch={false} className="button primary" href="/components">View components <ArrowRight size={17} aria-hidden="true"/></Link></div><ComponentSpecimen/></section>
   <div className="paper-learning-chapters">
    <section className="paper-learning-chapter" aria-labelledby="paper-college-title"><div><span className="paper-chapter-label">College projects</span><h2 id="paper-college-title">Ideas in practice.</h2><p>Explore student work across full stack, analytics, AI and IoT. See the problem, the approach and the contribution.</p><Link prefetch={false} href="/college-projects">Browse college projects <ArrowRight size={16} aria-hidden="true"/></Link></div><div className="paper-college-specimen" data-ui="college-preview"><span>Explore by discipline</span><Link prefetch={false} href="/college-projects?category=FULL_STACK">Full stack <ArrowUpRight size={17} aria-hidden="true"/></Link><Link prefetch={false} href="/college-projects?category=DATA_ANALYTICS">Data analytics <ArrowUpRight size={17} aria-hidden="true"/></Link><Link prefetch={false} href="/college-projects?category=AI_ML">AI & machine learning <ArrowUpRight size={17} aria-hidden="true"/></Link><Link prefetch={false} href="/college-projects?category=IOT">IoT <ArrowUpRight size={17} aria-hidden="true"/></Link></div></section>
    <section className="paper-learning-chapter" aria-labelledby="paper-learning-title"><div><span className="paper-chapter-label">Learning</span><h2 id="paper-learning-title">Build and grow.</h2><p>Learn by exploring the work. Open practical backend labs, source packages and framework previews.</p><Link prefetch={false} href="/labs">Explore learning <ArrowRight size={16} aria-hidden="true"/></Link></div><div className="paper-lab-specimen" data-ui="learning-preview"><div><span>Hands-on learning</span><Code2 size={20} aria-hidden="true"/></div><strong>From a question<br/>to working code.</strong><Link prefetch={false} href="/labs">Backend labs <ArrowRight size={16} aria-hidden="true"/></Link><Link prefetch={false} href="/components/frameworks">Framework previews <ArrowRight size={16} aria-hidden="true"/></Link></div></section>
   </div>
  </div>}

  <section className="paper-collection paper-home-frame" id="project-collection" aria-labelledby="paper-collection-title" data-catalog-state={catalogFailure?'unavailable':items.length?'ready':'empty'} tabIndex={-1}>
   <div className="paper-collection-heading"><div><h2 id="paper-collection-title">Explore the collection</h2><p>{refined?'Find the work that fits your next idea.':'A closer look at what independent builders are making.'}</p></div><Link prefetch={false} className="paper-publish-link" href={preview?demoPublishingPath:"/workspace"}>{preview?"Try publishing":"Share your work"} <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
   <BrowseToolbar filters={filters} query={q} onQuery={setQ} onChange={update} onReset={reset} count={catalogFailure?undefined:totalItems} categories={categories} technologies={technologies} pending={pending} illustrative={preview}/>
   {error&&<p role="alert" className="error">{error}</p>}
   <p role="status" className="paper-save-notice">{saveNotice}</p>
   <div className="paper-project-grid" aria-label="Project demos" aria-busy={pending}>{items.map(product=><article className="paper-project" key={product.id}>
    <div className="paper-project-media"><Link prefetch={false} href={discoveryProjectHref(product.slug,'/',filters)} className="paper-project-preview" data-ui="project-preview" aria-label={'Explore '+product.title}><Preview product={product} hoverVideo/></Link>{preview
     ? <Link className="paper-project-save" href={demoProjectPath('project',product.slug)} aria-label={'Save '+product.title+' in the demo'} prefetch={false} tabIndex={0}><Bookmark size={19} aria-hidden="true"/></Link>
     : <button className="paper-project-save" type="button" disabled={saving.includes(product.id)||!savedReady} aria-label={(saved.includes(product.id)?'Unsave ':'Save ')+product.title} aria-busy={saving.includes(product.id)} aria-pressed={saved.includes(product.id)} onClick={()=>save(product.id,product.title)}><Bookmark size={19} fill={saved.includes(product.id)?'currentColor':'none'} aria-hidden="true"/></button>}</div>
    <div className="paper-project-title"><h3>{product.title}</h3><span>{product.technology.split(',')[0]}</span></div><p>{product.summary}</p>
    <div className="paper-project-byline"><Link prefetch={false} href={'/builders/'+product.builderSlug}><span className="paper-maker-avatar" aria-hidden="true">{product.builder.split(' ').map(value=>value[0]).slice(0,2).join('')}</span>{product.builder}</Link></div>
   </article>)}</div>
   {catalogFailure?<div className="paper-no-results">
     <div role="alert"><h3>We couldn’t load the projects.</h3><p>{catalogFailure.message}</p><p>Support reference: {catalogFailure.reference}</p></div>
     <button type="button" className="button primary" disabled={pending} onClick={()=>startTransition(()=>router.refresh())}>{pending?'Loading projects…':'Try loading again'} <RotateCcw size={16} aria-hidden="true"/></button>
   </div>:!items.length&&<div className="paper-no-results"><Search size={30} aria-hidden="true"/><h3>No projects found.</h3>
     {filters.page>0&&totalItems>0?<>
      <p>Earlier pages still have matching projects.</p>
      <button type="button" className="button primary" disabled={pending} onClick={()=>update({page:0})}>Go to the first page</button>
     </>:hasCriteria?<>
      <p>Try a broader search or remove an active filter above.</p>
      <button type="button" className="button primary" disabled={pending} onClick={reset}>Clear search and filters <X size={16} aria-hidden="true"/></button>
     </>:<p>Published projects will appear here.</p>}</div>}
   {!preview&&totalPages>1&&<nav className="pagination" aria-label="Results pages"><button className="button" disabled={pending||filters.page===0} onClick={()=>update({page:filters.page-1})}>Previous</button><span>Page {filters.page+1} of {totalPages}</span><button className="button" disabled={pending||filters.page+1>=totalPages} onClick={()=>update({page:filters.page+1})}>Next</button></nav>}
  </section>
 </main>;
}
