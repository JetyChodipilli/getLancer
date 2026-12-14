'use client';
import {useEffect,useId,useLayoutEffect,useRef,useState,useTransition} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {Search,SlidersHorizontal,X,ArrowUpDown} from 'lucide-react';
import {Dialog,DialogTrigger,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {label} from '@/lib/catalog';
import {discoveryCollectionHref,emptyFilters,type Filters} from '@/lib/discovery';
import {useTaxonomy} from '@/lib/use-taxonomy';

type Props={filters:Filters;query:string;onQuery:(value:string)=>void;onChange:(value:Partial<Filters>)=>void;onReset:()=>void;count?:number;categories:string[];technologies:string[];pending?:boolean;workspace?:boolean;compact?:boolean;saved?:boolean;illustrative?:boolean;liveDemo?:boolean;fixedFilter?:'category'|'technology';sortOptions?:{value:string;label:string}[]};
export default function BrowseToolbar({filters,query,onQuery,onChange,onReset,count,categories,technologies,pending=false,workspace=false,compact=false,saved=false,illustrative=false,liveDemo=true,fixedFilter,sortOptions=[{value:'relevance',label:'Most relevant'},{value:'newest',label:'Newest first'},{value:'updated',label:'Recently updated'}]}:Props){
 const [open,setOpen]=useState(false),[draft,setDraft]=useState(filters);
 const filterId=useId();
 const anchor=useRef<HTMLDivElement>(null);
 const controls=useRef<HTMLDivElement>(null);
 const focusControl=useRef<string|undefined>(undefined);
 const [dock,setDock]=useState<{target:HTMLElement;height:number}|null>(null);
 useEffect(()=>{
  const inline=anchor.current;
  const target=document.getElementById('workspace-project-dock');
  const header=target?.parentElement?.querySelector('#site-navigation-bar');
  if(!workspace||open||!inline||!target||!header)return;
  let frame=0;
  const measure=()=>{
   frame=0;
   const box=inline.getBoundingClientRect();
   const passed=box.bottom<=header.getBoundingClientRect().bottom;
   if(passed===!!dock)return;
   const active=document.activeElement;
   focusControl.current=active instanceof HTMLElement&&controls.current?.contains(active)?active.dataset.dockControl:undefined;
   setDock(passed?{target,height:box.height}:null);
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
  const resize=new ResizeObserver(schedule);
  resize.observe(inline);
  resize.observe(header);
  window.addEventListener('scroll',schedule,{passive:true});
  schedule();
  return()=>{resize.disconnect();window.removeEventListener('scroll',schedule);cancelAnimationFrame(frame);};
 },[workspace,open,dock]);
 useLayoutEffect(()=>{
  if(focusControl.current)controls.current?.querySelector<HTMLElement>(`[data-dock-control="${focusControl.current}"]`)?.focus({preventScroll:true});
  focusControl.current=undefined;
 },[dock]);
 const selected:[keyof Filters,string][]=[];
 if(filters.q)selected.push(['q',`Search: ${filters.q}`]);
 if(filters.category)selected.push(['category',filters.category]);
 if(filters.technology)selected.push(['technology',filters.technology]);
 if(filters.projectType)selected.push(['projectType',filters.projectType==='SAAS'?'SaaS':label(filters.projectType)]);
 if(filters.availability)selected.push(['availability','Available for work']);
 if(filters.liveDemo)selected.push(['liveDemo','Live demo']);
 const filterCount=selected.filter(([key])=>key!=='q').length;
 const actions=<div className="browse-controls" ref={controls}>
   {!compact&&<form className="browse-search" role="search" onSubmit={event=>{event.preventDefault();if(!pending)onChange({q:query});}}><Search size={19} aria-hidden="true"/><input data-dock-control="query" aria-label={illustrative?'Search demo projects':'Search the collection'} placeholder={saved?'Search saved projects…':dock?'Search projects…':'Search projects, builders or technology…'} maxLength={200} value={query} onChange={event=>onQuery(event.target.value)}/>{query&&<button type="button" className="iconbutton" data-dock-control="clear" aria-label="Clear search" disabled={pending} onClick={()=>{onQuery('');onChange({q:''});controls.current?.querySelector('input')?.focus({preventScroll:true});}}><X size={17} aria-hidden="true"/></button>}<button className="browse-search-submit" data-dock-control="submit" aria-label="Search projects" disabled={pending}><span>{pending?'Searching…':'Search'}</span>{workspace&&<Search className="dock-control-icon" size={17} aria-hidden="true"/>}</button></form>}
   <Dialog open={open} onOpenChange={value=>{if(value)setDraft(filters);setOpen(value)}}><DialogTrigger asChild><button className="button browse-filter" data-dock-control="filters" aria-label={filterCount?`Filters (${filterCount} active)`:'Filters'} disabled={pending}><SlidersHorizontal size={17} aria-hidden="true"/><span>Filters</span>{filterCount>0&&<span className="filter-count">{filterCount}</span>}</button></DialogTrigger><DialogContent className="browse-filter-sheet"><DialogHeader><DialogTitle>Find your next project</DialogTitle><DialogDescription>Choose what matters to you. Apply when you’re ready.</DialogDescription></DialogHeader>
    <form onSubmit={event=>{event.preventDefault();if(pending)return;onChange({category:draft.category,technology:draft.technology,projectType:draft.projectType,availability:draft.availability,liveDemo:draft.liveDemo});setOpen(false)}}>
     <div className="browse-filter-body">{([{key:'category',title:'Business category',options:categories},{key:'technology',title:'Technology',options:technologies},{key:'projectType',title:'Project type',options:['SAAS','CLIENT','COMMERCIAL','OPEN_SOURCE','PERSONAL','PROTOTYPE','HACKATHON','LEARNING']}] as const).filter(field=>field.key!==fixedFilter).map(field=><div className="browse-filter-field" key={field.key}><label htmlFor={filterId+'-'+field.key}>{field.title}</label><select id={filterId+'-'+field.key} value={draft[field.key]} onChange={event=>setDraft({...draft,[field.key]:event.target.value})}><option value="">All {field.key==='category'?'categories':field.key==='technology'?'technologies':'project types'}</option>{field.options.map(option=><option key={option} value={option}>{field.key==='projectType'?(option==='SAAS'?'SaaS':label(option)):option}</option>)}</select></div>)}
      <label className="browse-check"><input type="checkbox" checked={!!draft.availability} onChange={event=>setDraft({...draft,availability:event.target.checked?'AVAILABLE_NOW':''})}/><span>Available for work<small>Builders currently accepting client inquiries</small></span></label>
      {liveDemo&&<label className="browse-check"><input type="checkbox" checked={draft.liveDemo} onChange={event=>setDraft({...draft,liveDemo:event.target.checked})}/><span>Live demo<small>Projects with a live demo link</small></span></label>}
     </div><div className="browse-filter-footer"><button type="button" className="link" onClick={()=>setDraft({...emptyFilters,q:filters.q,sort:filters.sort})}>Clear filters</button><button className="button primary" type="submit" disabled={pending}>Apply filters</button></div>
    </form>
   </DialogContent></Dialog>
   <label className="browse-sort"><ArrowUpDown size={16} aria-hidden="true"/><span className="sr-only">Sort projects</span><select data-dock-control="sort" value={filters.sort} disabled={pending} onChange={event=>onChange({sort:event.target.value})}>{sortOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
  </div>;
 return <section className={`browse-toolbar${workspace?' workspace-browse-toolbar':''}${compact?' browse-toolbar-compact':''}`} aria-label="Project search and filters" aria-busy={pending}>
  {workspace?<div ref={anchor} style={dock?{height:dock.height}:undefined}>{!dock&&actions}</div>:actions}
  {dock&&createPortal(actions,dock.target)}
  <div className="browse-results"><span role="status" aria-live="polite">{pending?'Updating results…':count===undefined?'Results unavailable':`${count} ${saved?'saved ':''}project${count===1?'':'s'}`}{illustrative&&' · sample data'}</span>{selected.length>0&&<div className="browse-chips" aria-label="Active filters">{selected.map(([key,text])=><button key={key} className="browse-chip" disabled={pending} aria-label={`Remove ${text}`} onClick={()=>{if(key==='q')onQuery('');onChange({[key]:key==='liveDemo'?false:''})}}>{text}<X size={13} aria-hidden="true"/></button>)}<button type="button" className="link" disabled={pending} onClick={onReset}>Clear all</button></div>}</div>
 </section>;
}

const returnPositionKey='getlancer:discovery-results-position';

export function DiscoveryResultsHistory({collection,filters}:{collection:string;filters:Filters}){
 const key=discoveryCollectionHref(collection,filters);
 useEffect(()=>{
  let frame=0;
  const restore=()=>{
   try{
    const stored=sessionStorage.getItem(returnPositionKey);
    if(!stored)return;
    const position=JSON.parse(stored) as {key?:unknown;top?:unknown};
    if(position?.key!==key||typeof position.top!=='number'||!Number.isFinite(position.top)||position.top<0)return;
    sessionStorage.removeItem(returnPositionKey);
    window.scrollTo({top:position.top,behavior:'instant'});
   }catch{/* Discovery also works without browser storage. */}
  };
  const afterNavigation=()=>{
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(restore);});
  };
  const remember=(event:MouseEvent)=>{
   if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
   const link=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('main a[href^="/products/"]'):null;
   if(!link||link.origin!==window.location.origin||link.target||link.hasAttribute('download'))return;
   try{sessionStorage.setItem(returnPositionKey,JSON.stringify({key,top:Math.max(0,window.scrollY)}));}catch{/* Browser storage is optional. */}
  };
  afterNavigation();
  document.addEventListener('click',remember,true);
  window.addEventListener('pageshow',afterNavigation);
  return()=>{
   cancelAnimationFrame(frame);
   document.removeEventListener('click',remember,true);
   window.removeEventListener('pageshow',afterNavigation);
  };
 },[key]);
 return null;
}

export function TaxonomyBrowseControls({collection,fixedFilter,filters,count,pages}:{collection:string;fixedFilter:'category'|'technology';filters:Filters;count:number;pages:number}){
 const router=useRouter();
 const {categories,technologies}=useTaxonomy();
 const [draft,setDraft]=useState({search:filters.q,query:filters.q});
 if(draft.search!==filters.q)setDraft({search:filters.q,query:filters.q});
 const [pending,startTransition]=useTransition();
 const setQuery=(query:string)=>setDraft({search:filters.q,query});
 const update=(change:Partial<Filters>)=>{
  const target=discoveryCollectionHref(collection,{...filters,page:0,...change});
  if(!window.crypto?.subtle){window.location.assign(target);return;}
  startTransition(()=>router.push(target,{scroll:true}));
 };
 const reset=()=>{setQuery('');update(emptyFilters);};
 return <>
  <DiscoveryResultsHistory collection={collection} filters={filters}/>
  <BrowseToolbar fixedFilter={fixedFilter} filters={filters} query={draft.query} onQuery={setQuery} onChange={update} onReset={reset} count={count} categories={categories} technologies={technologies} pending={pending}/>
  {count===0&&Boolean(filters.q.trim()||filters.category||filters.technology||filters.projectType||filters.availability||filters.liveDemo)&&<div className="paper-no-results">
   <Search size={30} aria-hidden="true"/><h2>No projects match these filters.</h2>
   <p>Change your search or remove an active filter to see more projects in this collection.</p>
   <button type="button" className="button primary" disabled={pending} onClick={reset}>Clear search and filters</button>
  </div>}
  {count>0&&filters.page>=pages&&<div className="paper-no-results"><h2>This page is empty.</h2><button type="button" className="button primary" disabled={pending} onClick={()=>update({page:0})}>Go to the first page</button></div>}
 </>;
}
