'use client';

import {useEffect,useId,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@/components/ui/alert-dialog';
import {Checkbox} from '@/components/ui/checkbox';
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from '@/components/ui/dialog';
import {ApiError} from '@/lib/api';
import {label,type Product} from '@/lib/catalog';
import CoverImageField from './cover-image-field';
import FormErrors from './form-errors';
import ShowcasePricingFields from './showcase-pricing-fields';
import {Picker} from './ui';

export const showcaseDefaults={title:'',summary:'',description:'',projectType:'SAAS',category:'',technology:'React',visibility:'PUBLIC',contribution:'',liveUrl:'',videoUrl:'',availableForSimilarWork:true,rightsConfirmed:false};
export type ShowcaseEdit=Partial<Product>&typeof showcaseDefaults&{rightsConfirmed:boolean};
export const showcaseFields=['title','summary','description','projectType','category','technology','visibility','contribution','liveUrl','videoUrl','repositoryUrl','pricingNote','availableForSimilarWork','rightsConfirmed','pricingMode','priceMinMinor','priceMaxMinor','currency'] as const;

const sectionNames={details:'Details',proof:'Proof',publishing:'Publishing'};
type EditorSection=keyof typeof sectionNames;
const projectTypes=['SAAS','CLIENT','COMMERCIAL','PERSONAL','OPEN_SOURCE','PROTOTYPE','HACKATHON','LEARNING','PRIVATE_CASE_STUDY','NDA_CONFIDENTIAL'];
const textFields=[['title','Title'],['summary','Summary'],['description','Description'],['contribution','Contribution']] as const;
const links=[['liveUrl','Live demo URL'],['repositoryUrl','Repository URL']] as const;

type Props={
  edit:ShowcaseEdit;
  onEdit:(edit:ShowcaseEdit)=>void;
  onSave:(event:FormEvent<HTMLFormElement>)=>void;
  onClose:()=>void;
  onProfile:()=>void;
  onRestoreFocus:()=>void;
  busy:boolean;
  blocked:boolean;
  categories:string[];
  technologies:string[];
  formError:ApiError|null;
  error:string;
  coverNeedsRetry?:boolean;
  publication?:{live:boolean;revision?:string;visibility:string};
  privateAccess?:ReactNode;
  proofImages?:ReactNode;
  galleryDirty:boolean;
};

export default function ShowcaseEditor({edit,onEdit,onSave,onClose,onProfile,onRestoreFocus,busy,blocked,categories,technologies,formError,error,coverNeedsRetry,publication,privateAccess,proofImages,galleryDirty}:Props){
  const id=useId();
  const sectionIds={details:id+'-details',proof:id+'-proof',publishing:id+'-publishing'};
  const [section,setSection]=useState<EditorSection>('details');
  const [coverSelected,setCoverSelected]=useState(false);
  const [confirmation,setConfirmation]=useState(false);
  const [nativeError,setNativeError]=useState<{id:string;message:string}|null>(null);
  const [initial]=useState(edit);
  const form=useRef<HTMLFormElement>(null);
  const scroll=useRef<HTMLDivElement>(null);
  const focusBeforeConfirm=useRef<HTMLElement|null>(null);
  const discardAction=useRef<()=>void>(onClose);
  const discarding=useRef(false);
  const dirty=coverSelected||galleryDirty||showcaseFields.some(field=>(edit[field]??'')!==(initial[field]??''));

  useEffect(()=>{
    if(!nativeError)return;
    const control=document.getElementById(nativeError.id);
    if(!(control instanceof HTMLElement))return;
    const details=control.closest('details');
    if(details)details.open=true;
    control.focus();
  },[nativeError]);

  function changeSection(value:EditorSection){
    setSection(value);
    scroll.current?.scrollTo({top:0});
  }

  function requestClose(action=onClose){
    if(busy)return;
    if(!dirty){action();return;}
    focusBeforeConfirm.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    discardAction.current=action;
    setConfirmation(true);
  }

  function changeField<K extends keyof ShowcaseEdit>(field:K,value:ShowcaseEdit[K]){
    onEdit({...edit,[field]:value});
  }

  function targetSection(control:HTMLElement):EditorSection{
    return control.closest<HTMLElement>('[data-showcase-section]')?.dataset.showcaseSection as EditorSection || 'details';
  }

  function focusError(field:string){
    const pricingId=({pricingMode:'showcase-pricing-mode',priceMinMinor:'showcase-price-min',priceMaxMinor:'showcase-price-max',currency:'showcase-price-currency',pricingNote:'pricing-note'} as Record<string,string>)[field];
    const control=document.getElementById(pricingId||'edit-'+field);
    if(!control || !form.current?.contains(control))return;
    changeSection(targetSection(control));
    requestAnimationFrame(()=>{
      const details=control.closest('details');
      if(details)details.open=true;
      control.focus();
    });
  }

  function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(blocked||galleryDirty)return;
    for(const control of Array.from(event.currentTarget.elements)){
      if((control instanceof HTMLInputElement||control instanceof HTMLTextAreaElement||control instanceof HTMLSelectElement)&&control.willValidate&&!control.validity.valid){
        changeSection(targetSection(control));
        setNativeError({id:control.id,message:control.validationMessage});
        return;
      }
    }
    onSave(event);
  }

  const fieldError=(field:string)=>formError?.fieldErrors[field];
  const fieldMessage=(field:string)=>fieldError(field)&&<p className="error" id={'field-'+field}>{fieldError(field)}</p>;
  function picker(field:'category'|'technology'|'projectType'|'visibility',title:string,options:string[]){
    return <div className="showcase-field" data-field={field}>
      <label htmlFor={'edit-'+field}>{title}</label>
      <Picker id={'edit-'+field} label={title} value={edit[field]} invalid={!!fieldError(field)} describedBy={fieldError(field)?'field-'+field:undefined} onChange={value=>changeField(field,value)} options={options}/>
      {fieldMessage(field)}
    </div>;
  }

  return <Dialog open onOpenChange={open=>{if(!open)requestClose();}}>
    <DialogContent className="workspace-dialog showcase-draft-dialog" onCloseAutoFocus={event=>{event.preventDefault();onRestoreFocus();}}>
      <DialogHeader className="showcase-draft-heading">
        <DialogTitle>{edit.id?'Edit showcase':'Create a showcase'}</DialogTitle>
        <DialogDescription>{publication?.live?'Visitors see the approved version while you prepare this update.':'Save a draft now. Submit it for review when it’s ready.'}</DialogDescription>
      </DialogHeader>
      <div className="showcase-draft-body">
        <nav className="showcase-draft-nav" aria-label="Showcase sections">
          {Object.entries(sectionNames).map(([key,title])=><button key={key} type="button" aria-current={section===key?'step':undefined} aria-controls={sectionIds[key as EditorSection]} onClick={()=>changeSection(key as EditorSection)}>{title}</button>)}
          <div className="showcase-publish-guide"><strong>How it goes live</strong><p>Save your draft, submit it for review, then activate the approved showcase.</p></div>
        </nav>
        <div className="showcase-draft-scroll" ref={scroll}>
          {publication&&<dl className="showcase-editor-state" aria-label="Showcase versions">
            <div><dt>{publication.live?'Published version':'Visibility'}</dt><dd>{publication.live?'Visible in Explore':publication.visibility!=='PUBLIC'?'Private showcase':'Visible in your workspace'}</dd></div>
            <div><dt>{publication.live?'Update':'Review status'}</dt><dd>{publication.revision==='PENDING_REVIEW'?'In review':label(publication.revision??'DRAFT')}</dd></div>
          </dl>}
          {formError&&<FormErrors error={formError} prefix="edit-" onField={focusError}/>}
          {formError?.code==='BUILDER_APPROVAL_REQUIRED'&&<button type="button" className="button" onClick={()=>requestClose(onProfile)}>Open builder profile</button>}
          {error&&!formError&&<div className="error">
            <p role="alert">{error}</p>
            {coverNeedsRetry&&<button type="button" className="button" onClick={()=>{
              changeSection('proof');
              requestAnimationFrame(()=>form.current?.querySelector<HTMLInputElement>('input[name="cover"]')?.focus());
            }}>Check preview upload</button>}
          </div>}
          {nativeError&&<p className="error" role="alert" id={id+'-invalid'}>{nativeError.message}</p>}
          <form className="form" id={id+'-form'} ref={form} noValidate onSubmit={submit} onChange={event=>{
            const control=event.target;
            if(control instanceof HTMLInputElement&&control.name==='cover')setCoverSelected(!!control.files?.length);
            if(nativeError)setNativeError(null);
          }}>
            <section className="showcase-draft-section" id={sectionIds.details} data-showcase-section="details" hidden={section!=='details'}>
              <h3>Project details</h3>
              <p className="muted">Describe the problem you solved and your part in the work.</p>
              {textFields.map(([field,title])=>{
                const fieldId='edit-'+field;
                const invalid=!!fieldError(field)||nativeError?.id===fieldId;
                const describedBy=[fieldError(field)&&'field-'+field,nativeError?.id===fieldId&&id+'-invalid',field==='contribution'&&id+'-contribution-help'].filter(Boolean).join(' ')||undefined;
                const props={id:fieldId,value:edit[field],required:true,'aria-invalid':invalid||undefined,'aria-describedby':describedBy};
                return <div className="showcase-field" data-field={field} key={field}>
                  <label htmlFor={fieldId}>{title}</label>
                  {field==='description'||field==='contribution'?<textarea {...props} onChange={event=>changeField(field,event.target.value)}/>:<input {...props} onChange={event=>changeField(field,event.target.value)}/>}
                  {field==='contribution'&&<p className="muted" id={id+'-contribution-help'}>Describe the parts you built or led.</p>}
                  {fieldMessage(field)}
                </div>;
              })}
            </section>
            <section className="showcase-draft-section" id={sectionIds.proof} data-showcase-section="proof" hidden={section!=='proof'}>
              <h3>Project proof</h3>
              <p className="muted">Upload an image or video to show on your showcase card.</p>
              <CoverImageField imageUrl={edit.imageUrl} videoUrl={edit.previewVideoUrl} disabled={busy}/>
              <details className="showcase-optional-links">
                <summary>What visitors can open</summary>
                <dl className="showcase-proof-options">
                  <div><dt>Preview image or video</dt><dd>Appears on the showcase card.</dd></div>
                  <div><dt>Downloadable source</dt><dd>Link to a repository below or submit a component ZIP in Components &amp; slots.</dd></div>
                  <div><dt>Hosted demo</dt><dd>Add a live link below or submit a built static frontend in Hosted frontend demos.</dd></div>
                </dl>
              </details>
              <details className="showcase-optional-links">
                <summary>Optional links</summary>
                <div className="showcase-link-fields">{links.map(([field,title])=><div className="showcase-field" key={field}>
                  <label htmlFor={'edit-'+field}>{title}</label>
                  <input id={'edit-'+field} type="url" value={edit[field]||''} aria-invalid={!!fieldError(field)||nativeError?.id==='edit-'+field||undefined} aria-describedby={fieldError(field)?'field-'+field:undefined} onChange={event=>changeField(field,event.target.value)}/>
                  {fieldMessage(field)}
                </div>)}</div>
              </details>
            </section>
            <section className="showcase-draft-section" id={sectionIds.publishing} data-showcase-section="publishing" hidden={section!=='publishing'}>
              <h3>Publishing settings</h3>
              <p className="muted">Choose how visitors will find the showcase and who can see it.</p>
              <div className="showcase-draft-settings">
                {picker('category','Business category',categories)}
                {picker('technology','Technology',technologies)}
                {picker('projectType','Project type',projectTypes)}
                {picker('visibility','Visibility',['PUBLIC','NDA_SAFE','PRIVATE_CASE_STUDY'])}
              </div>
              <label className="filterlabel" htmlFor="edit-availableForSimilarWork"><Checkbox id="edit-availableForSimilarWork" checked={edit.availableForSimilarWork} aria-invalid={!!fieldError('availableForSimilarWork')||undefined} aria-describedby={fieldError('availableForSimilarWork')?'field-availableForSimilarWork':undefined} onCheckedChange={value=>changeField('availableForSimilarWork',value===true)}/>Available for similar work</label>
              {fieldMessage('availableForSimilarWork')}
              <label className="filterlabel" htmlFor="edit-rightsConfirmed"><Checkbox id="edit-rightsConfirmed" checked={edit.rightsConfirmed} aria-invalid={!!fieldError('rightsConfirmed')||undefined} aria-describedby={fieldError('rightsConfirmed')?'field-rightsConfirmed':undefined} onCheckedChange={value=>changeField('rightsConfirmed',value===true)}/>I have permission to showcase this work.</label>
              {fieldMessage('rightsConfirmed')}
              <ShowcasePricingFields value={edit} onChange={next=>onEdit({...edit,...next})}/>
              <div className="showcase-field">
                <label htmlFor="pricing-note">Pricing context (optional; no checkout)</label>
                <input id="pricing-note" value={edit.pricingNote||''} maxLength={300} onChange={event=>changeField('pricingNote',event.target.value)}/>
              </div>
            </section>
          </form>
          {proofImages&&<section className="showcase-draft-extra" aria-label="Additional proof images" hidden={section!=='proof'}>{proofImages}</section>}
          {privateAccess&&<section className="showcase-draft-extra" aria-label="Private access grants" hidden={section!=='publishing'}>{privateAccess}</section>}
        </div>
      </div>
      <footer className="showcase-draft-footer">
        <p className="muted">{galleryDirty?'Save pending image changes in Proof first.':dirty?'Unsaved changes':'Save a draft to keep your edits.'}</p>
        <button className="button" type="button" disabled={busy} onClick={()=>requestClose()}>Cancel</button>
        <button className="button primary" type="submit" form={id+'-form'} disabled={blocked||galleryDirty}>{busy?'Saving…':'Save draft'}</button>
      </footer>
      <AlertDialog open={confirmation} onOpenChange={setConfirmation}>
        <AlertDialogContent className="workspace-dialog showcase-discard-dialog" onCloseAutoFocus={event=>{
          event.preventDefault();
          if(!discarding.current)focusBeforeConfirm.current?.focus();
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>Changes since your last save will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={()=>{discarding.current=true;discardAction.current();}}>Discard changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </DialogContent>
  </Dialog>;
}
