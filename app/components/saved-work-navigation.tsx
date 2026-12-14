'use client';

import Link from 'next/link';
import {useEffect,useId,useRef,useState} from 'react';

type SavedKind='projects'|'components';
type SavedOrder='recent'|'name';
const orderKey='getlancer:saved-work-order';

function read(key:string){
 try{return sessionStorage.getItem(key);}catch{return null;}
}
function write(key:string,value:string|null){
 try{if(value===null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,value);}catch{/* The list also works without browser storage. */}
}

export function useSavedWorkNavigation(kind:SavedKind,ready:boolean){
 const [order,setOrder]=useState<SavedOrder>('recent');
 const restored=useRef(false);
 const positionKey='getlancer:saved-work-position:'+kind;
 useEffect(()=>{
  const frame=requestAnimationFrame(()=>{if(read(orderKey)==='name')setOrder('name');});
  return ()=>cancelAnimationFrame(frame);
 },[]);
 useEffect(()=>{
  if(!ready||restored.current)return;
  restored.current=true;
  const position=read(positionKey);
  if(!position)return;
  write(positionKey,null);
  const value=Number(position);
  if(Number.isFinite(value)&&value>=0)window.scrollTo({top:value,behavior:'instant'});
 },[ready,positionKey]);
 return {
  order,
  changeOrder(value:SavedOrder){
   setOrder(value);
   write(orderKey,value);
  },
  rememberPosition(){
   write(positionKey,String(window.scrollY));
  },
 };
}

export function sortSavedWork<T extends {title?:string}>(items:T[],order:SavedOrder){
 return order==='name'?[...items].sort((left,right)=>(left.title||'').localeCompare(right.title||'',undefined,{sensitivity:'base'})):items;
}

export default function SavedWorkNavigation({kind,order,onOrder,showSort}:{kind:SavedKind;order:SavedOrder;onOrder:(value:SavedOrder)=>void;showSort:boolean}){
 const sortId=useId();
 return <div className="saved-work-controls" style={{display:'flex',flexWrap:'wrap',alignItems:'end',gap:16,marginBlock:'12px 20px'}}>
  <nav aria-label="Saved work" style={{display:'flex',flexWrap:'wrap',gap:8}}>
   <Link className={'button'+(kind==='projects'?' primary':'')} aria-current={kind==='projects'?'page':undefined} href="/saved">Saved projects</Link>
   <Link className={'button'+(kind==='components'?' primary':'')} aria-current={kind==='components'?'page':undefined} href="/saved/components">Saved components</Link>
  </nav>
  {showSort&&<div style={{display:'grid',gap:8}}><label htmlFor={sortId}>Sort saved work</label>
   <select id={sortId} value={order} onChange={event=>onOrder(event.target.value==='name'?'name':'recent')}>
    <option value="recent">Recently saved</option>
    <option value="name">Name A–Z</option>
   </select>
  </div>}
 </div>;
}
