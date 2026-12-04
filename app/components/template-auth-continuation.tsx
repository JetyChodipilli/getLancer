'use client';

import {useEffect} from 'react';
import {api} from '@/lib/api';
import {takeTemplateAuthReturn} from '@/lib/template-auth-return';

export default function TemplateAuthContinuation(){
 useEffect(()=>{
  const controller=new AbortController();
  queueMicrotask(()=>{
   if(controller.signal.aborted||location.pathname!=='/workspace'||location.search)return;
   const path=takeTemplateAuthReturn();
   if(!path)return;
   void api('/me',{signal:controller.signal}).then(user=>{
    if(!controller.signal.aborted&&typeof user.id==='string'&&user.id)location.replace(path);
   }).catch(()=>{});
  });
  return()=>controller.abort();
 },[]);
 return null;
}
