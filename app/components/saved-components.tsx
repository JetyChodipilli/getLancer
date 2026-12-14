'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, accountApi, ApiError } from '@/lib/api';
import { componentSeeds, type ComponentEntry } from '@/lib/components';
import { componentSaveKey, parseComponentSaves, setComponentSave } from '@/lib/component-saves';
import SavedWorkNavigation,{sortSavedWork,useSavedWorkNavigation} from './saved-work-navigation';
export default function SavedComponents({ preview }: { preview: boolean }) {
  return <SavedList key={String(preview)} preview={preview}/>;
}
function SavedList({ preview }: { preview: boolean }) {
  const [items,setItems]=useState<(ComponentEntry&{available:boolean})[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState<string|null>(null),[needsLogin,setNeedsLogin]=useState(false);
  const active=useRef(true),generation=useRef(0),pending=useRef(false),account=useRef<string|null>(null);
  const [notice,setNotice]=useState('');
  const navigation=useSavedWorkNavigation('components',!loading&&!error);
  const ordered=sortSavedWork(items,navigation.order);
  const rows=useRef(new Map<string,HTMLButtonElement>()),empty=useRef<HTMLHeadingElement>(null);
  const focusAfterRemove=useRef<{trigger:HTMLButtonElement;next?:string}|null>(null);
  function current(value:number){return active.current&&value===generation.current;}
  function denied(e:unknown){if(e instanceof ApiError&&[401,403].includes(e.status)){setItems([]);setNeedsLogin(true);}}
  async function load(){const value=++generation.current;setLoading(true);setError('');try{if(!preview&&!account.current){const user=await api('/me');if(!current(value))return;account.current=user.id;}const data=preview?parseComponentSaves(sessionStorage.getItem(componentSaveKey('visitor'))).map(slug=>{const seed=componentSeeds.find(item=>item.slug===slug);return seed?{...seed,available:true}:{slug,available:false} as ComponentEntry&{available:boolean};}):(await accountApi(account.current,'/me/saved-components')).items;if(current(value)){setItems(data);setNeedsLogin(false);}}catch(e){if(current(value)){denied(e);setError((e as Error).message);}}finally{if(current(value))setLoading(false);}}
  useEffect(()=>{active.current=true;queueMicrotask(()=>{if(active.current)void load();});return()=>{active.current=false;generation.current++;}},[]);
  useEffect(()=>{
    const intent=focusAfterRemove.current;if(!intent)return;
    focusAfterRemove.current=null;
    if(document.activeElement!==document.body&&document.activeElement!==intent.trigger)return;
    (intent.next?rows.current.get(intent.next):empty.current)?.focus();
  },[items]);
  async function remove(item:ComponentEntry,trigger:HTMLButtonElement){
    if(pending.current||loading||needsLogin)return;
    const {slug}=item,value=generation.current,index=ordered.findIndex(row=>row.slug===slug);
    const next=(ordered[index+1]||ordered[index-1])?.slug,restoreFocus=document.activeElement===trigger;
    pending.current=true;setBusy(slug);setError('');
    try{
      if(preview){const key=componentSaveKey('visitor');sessionStorage.setItem(key,JSON.stringify(setComponentSave(parseComponentSaves(sessionStorage.getItem(key)),slug,false)));}
      else await accountApi(account.current,'/components/'+encodeURIComponent(slug)+'/save',{method:'DELETE'});
      if(current(value)){
        if(restoreFocus)focusAfterRemove.current={trigger,next};
        setNotice('Removed '+(item.title||'the unavailable component')+' from saved components.');
        setItems(old=>old.filter(row=>row.slug!==slug));
      }
    }catch(e){if(current(value)){denied(e);setError((e as Error).message);}}
    finally{pending.current=false;if(current(value))setBusy(null);}
  }
  return <main id="main" className="kit-page"><header className="kit-detail-head"><div><h1>Saved components</h1><p>Keep useful building blocks close.</p></div></header>
  <SavedWorkNavigation kind="components" order={navigation.order} onOrder={navigation.changeOrder} showSort={items.length>0}/>
  <p role="status" className="sr-only">{notice}</p>{preview&&<p className="kit-notice">Sample visitor saves in this browser. No real account data is changed.</p>}{error&&<p className="error" role="alert">{error}</p>}{needsLogin?<Link className="button" href="/login">Log in to view saved components</Link>:error&&<button className="button" disabled={loading||busy!==null} onClick={()=>void load()}>Reload saved components</button>}{loading?<p role="status">Loading saved components…</p>:!error&&!items.length?<section className="kit-empty"><h2 ref={empty} tabIndex={-1}>Your next building block is here.</h2><p>Save a component while exploring to return to it later.</p><Link className="button" href="/components">Explore components</Link></section>:<div className="kit-admin-list">{ordered.map(item=><article key={item.slug}><div><h2>{item.available?<Link href={'/components/'+item.slug} onClick={navigation.rememberPosition}>{item.title}</Link>:'Component unavailable'}</h2><p>{item.available?item.summary:'This component was withdrawn or is no longer public.'}</p></div><button className="button" ref={button=>{if(button)rows.current.set(item.slug,button);else rows.current.delete(item.slug);}} aria-label={'Remove '+(item.title||'unavailable component')} aria-disabled={busy!==null} onClick={event=>void remove(item,event.currentTarget)}>{busy===item.slug?'Removing…':'Remove'}</button></article>)}</div>}</main>;
}
