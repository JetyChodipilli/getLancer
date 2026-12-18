'use client';
import {createContext,useContext,useEffect,useId,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {CheckCircle2,CircleAlert} from 'lucide-react';
import FormScrollButtons from './form-scroll-buttons';
const FieldErrors=createContext<Record<string,string>>({});
const limits:Record<string,[number,number]>={name:[2,120],summary:[10,3000],availability:[1,60],projectRange:[0,200],message:[1,3000],title:[2,120],description:[10,5000],skills:[0,500],compensationBand:[0,200],budget:[0,200],timeline:[0,200],projectLabel:[0,200],note:[0,3000],reason:[10,3000]};
type FormControl=HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement;
type FormFailure={message:string;fields:Record<string,string>;issues:{name:string;label:string;message:string;linked:boolean}[]};

function findControl(form:HTMLFormElement|null,name:string){
 return Array.from(form?.querySelectorAll<FormControl>('input,select,textarea')??[]).find(control=>control.name===name);
}

export function Field({name,label,value='',type='text',options,required=true,minLength,maxLength,hint}:{name:string;label:string;value?:string|number|readonly string[]|null;type?:string;options?:{value:string;label:string}[];required?:boolean;minLength?:number;maxLength?:number;hint?:string}){
 const id=useId(),error=useContext(FieldErrors)[name],range=limits[name];
 const describedBy=[hint?id+'-hint':'',error?id+'-error':''].filter(Boolean).join(' ')||undefined;
 const shared={id,name,defaultValue:value??'',required,'aria-label':label,'aria-invalid':error?true:undefined,'aria-describedby':describedBy};
 return <label className="team-field" htmlFor={id} data-field={name}>
  <span className="team-field-label">{label}{!required&&!label.toLowerCase().includes('optional')&&<small>Optional</small>}</span>
  {options?<select {...shared}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:type==='textarea'?<textarea {...shared} minLength={minLength??range?.[0]} maxLength={maxLength??range?.[1]??4000}/>:<input {...shared} type={type} minLength={minLength??range?.[0]} maxLength={maxLength??range?.[1]??(type==='text'?500:undefined)}/>}
  {hint&&<span id={id+'-hint'} className="team-field-hint">{hint}</span>}
  {error&&<span id={id+'-error'} className="team-error">{error}</span>}
 </label>;
}
export function TeamForm({children,onSave,label='Save changes',busy=false,pendingLabel,pendingMessage,successMessage,scrollFields=false}:{children:ReactNode;onSave:(data:Record<string,string>)=>Promise<unknown>;label?:string;busy?:boolean;pendingLabel?:string;pendingMessage?:string;successMessage?:string;scrollFields?:boolean}){
 const isSave=label==='Save changes';
 const waitingLabel=pendingLabel??(isSave?'Saving…':'Please wait…');
 const waitingMessage=pendingMessage??(isSave?'Saving your changes…':'Waiting for confirmation…');
 const confirmedMessage=successMessage??(isSave?'Changes saved.':'Request confirmed.');
 const [failure,setFailure]=useState<FormFailure|null>(null),[pending,setPending]=useState(false),[completed,setCompleted]=useState(false);
 const summary=useRef<HTMLDivElement>(null),formRef=useRef<HTMLFormElement>(null),focusError=useRef(false),inFlight=useRef(false);
 const scrollRegion=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!failure||!focusError.current||pending||busy)return;
  focusError.current=false;summary.current?.focus();
 },[failure,pending,busy]);
 function showFailure(form:HTMLFormElement,message:string,fields:Record<string,string>){
  const issues=Object.entries(fields).map(([name,message])=>{
   const control=findControl(form,name);
   const label=control?.getAttribute('aria-label')||control?.labels?.[0]?.textContent?.trim()||name.replace(/([a-z])([A-Z])/g,'$1 $2');
   return {name,label,message,linked:Boolean(control)};
  });
  focusError.current=true;
  setFailure({message,fields,issues});
 }
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(inFlight.current||busy)return;
  const form=e.currentTarget;
  setCompleted(false);
  if(!form.checkValidity()){
   const invalid=Array.from(form.querySelectorAll<FormControl>('input:invalid,select:invalid,textarea:invalid'));
   const fields=Object.fromEntries(invalid.filter(control=>control.name).map(control=>[control.name,control.validationMessage]));
   showFailure(form,'Correct the marked fields before continuing.',fields);
   return;
  }
  const data=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,String(value)]));
  inFlight.current=true;focusError.current=false;setFailure(null);setPending(true);
  try{const result=await onSave(data);if(result!==false)setCompleted(true);}
  catch(problem){
   const failure:Error&{fieldErrors?:Record<string,string>}=problem instanceof Error?problem:new Error('This action could not be confirmed. Refresh the current record before retrying.');
   showFailure(form,failure.message||'This action could not be confirmed. Refresh the current record before retrying.',failure.fieldErrors||{});
  }finally{inFlight.current=false;setPending(false);}
 }
 const actions=<div className="team-form-actions">{scrollFields&&<FormScrollButtons fields={scrollRegion}/>}<button type="submit" className="button primary" disabled={pending||busy}>{pending?waitingLabel:label}</button><span className="team-form-status" role="status" aria-live="polite" aria-atomic="true">{pending?waitingMessage:completed&&confirmedMessage?<><CheckCircle2 size={16} aria-hidden="true"/>{confirmedMessage}</>:''}</span></div>;
 const fieldsGroup=<fieldset disabled={pending||busy}>{children}{!scrollFields&&actions}</fieldset>;
 return <FieldErrors.Provider value={failure?.fields??{}}><form ref={formRef} className="team-form" aria-busy={pending||busy} noValidate onSubmit={submit} onChange={()=>setCompleted(false)}>
  {failure&&<div ref={summary} tabIndex={-1} role="alert" className="error form-error-summary">
   <div className="feedback-heading"><CircleAlert size={20} aria-hidden="true"/><strong>{failure.issues.length?'Check these details':'This action needs your attention'}</strong></div>
   <p>{failure.message}</p>
   {failure.issues.length>0&&<ul>{failure.issues.map(({name,label,message,linked})=><li key={name}>{linked
    ?<button type="button" className="error-field-link" onClick={()=>findControl(formRef.current,name)?.focus()}>{label}: {message}</button>
    :<>{label}: {message}</>}</li>)}</ul>}
  </div>}
  {scrollFields?<div className="team-form-scroll-fields" ref={scrollRegion}>{fieldsGroup}</div>:fieldsGroup}
  {scrollFields&&actions}
 </form></FieldErrors.Provider>;
}
