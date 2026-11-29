'use client';

import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {api} from '@/lib/api';
import type {CollegeProject} from '@/lib/component-server';
import type {ComponentEntry} from '@/lib/components';
import {ComponentCard} from './component-library';

type PortfolioItems<T> = {items:T[];hasMore:boolean};
type ContributionProps<T> = {
  title:string; path:string; browseLink:string; browseLabel:string; className:string; showBrowseLink?:boolean;
  initial:PortfolioItems<T>|null; renderItems:(items:T[])=>ReactNode;
};

function ContributionSection<T>({title,path,browseLink,browseLabel,className,showBrowseLink,initial,renderItems}:ContributionProps<T>) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const request = useRef<AbortController|null>(null);
  const [retry,setRetry] = useState<PortfolioItems<T>|null>(null);
  const [loading,setLoading] = useState(false);
  const data = retry ?? initial;

  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{if (retry) heading.current?.focus();},[retry]);

  async function load() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const result = await api(path,{signal:controller.signal});
      if (!Array.isArray(result?.items)) throw Error('Contributions are temporarily unavailable.');
      if (!controller.signal.aborted) setRetry({items:result.items,hasMore:result.hasMore===true});
    } catch {
      if (!controller.signal.aborted) setRetry(null);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  if (initial?.items.length===0) return null;

  return <section className={className} aria-labelledby={id} aria-busy={loading}>
    <h2 id={id} ref={heading} tabIndex={-1}>{title}</h2>
    {data ? <>
      {data.items.length ? renderItems(data.items) : <p>No public {title.toLowerCase()} yet.</p>}
      {(data.hasMore || showBrowseLink && data.items.length>0) &&
        <Link prefetch={false} className="button" href={browseLink}>{browseLabel} ↗</Link>}
    </> : <>
      <p role="status">{loading ? 'Loading '+title.toLowerCase()+'…' : title+' are temporarily unavailable.'}</p>
      <button className="button" type="button" aria-disabled={loading} onClick={()=>void load()}>Retry {title.toLowerCase()}</button>
    </>}
  </section>;
}

export function BuilderComponents({slug,initialItems}:{slug:string;initialItems:ComponentEntry[]|null}) {
  const path = '/components?' + new URLSearchParams({builder:slug});
  return <ContributionSection title="Component contributions" path={path} browseLink={path} browseLabel="All component contributions" showBrowseLink
    className="kit-related" initial={initialItems ? {items:initialItems,hasMore:false} : null}
    renderItems={items=><div className="kit-grid related">{items.map(item=><ComponentCard key={item.slug} item={item}/>)}</div>}/>;
}

export function BuilderCollegeProjects({slug,initialItems,hasMore}:{slug:string;initialItems:CollegeProject[]|null;hasMore:boolean}) {
  const path = '/college-projects?' + new URLSearchParams({builder:slug});
  return <ContributionSection title="College project contributions" path={path} browseLink={path} browseLabel="More college projects"
    className="kit-info-panel builder-college-contributions" initial={initialItems ? {items:initialItems,hasMore} : null}
    renderItems={items=>items.map(item=><p key={item.id}><Link className="link" href={'/college-projects/'+encodeURIComponent(item.slug)}>
      {item.title} · {item.education.language} ↗
    </Link></p>)}/>;
}
