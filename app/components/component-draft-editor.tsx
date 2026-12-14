'use client';
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { componentSeeds, type ComponentEntry } from '@/lib/components';
import { ApiError } from '@/lib/api';
import FormErrors from './form-errors';
import CoverImageField from './cover-image-field';
import FormScrollButtons from './form-scroll-buttons';

export default function ComponentDraftEditor({ entry, busy, error, onSave, demo = false }: { entry: ComponentEntry | null; busy: boolean; error: ApiError | null; onSave: (event: FormEvent<HTMLFormElement>) => void; demo?: boolean }) {
  const [step, setStep] = useState(0);
  const contribution = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const fields = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => { if (!moved.current) { moved.current = true; return; } if (step === 1) contribution.current?.focus(); else title.current?.focus(); }, [step]);
  const [recipe, setRecipe] = useState(entry?.recipeSlug || entry?.slug || componentSeeds[0].slug);
  const base = componentSeeds.find(item => item.slug === recipe);
  const [upload,setUpload]=useState(false);
  const errors=error?.fieldErrors || {};
  const invalid=(field:string)=>({'aria-invalid':Boolean(errors[field])||undefined,'aria-describedby':errors[field]?field+'-error':undefined});
  const fieldError=(field:string)=>errors[field]?<p className="error" id={field+'-error'}>{errors[field]}</p>:null;
  function reveal(field:string){setStep(['recipeSlug','title','summary'].includes(field)?0:1);if(['file','version','scenario'].includes(field))setUpload(true);requestAnimationFrame(()=>document.getElementById(field)?.focus());}

  function next(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 0) { setStep(1); return; }
    onSave(event);
  }

  function dropSource(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (busy || !fileInput.current || event.dataTransfer.files.length !== 1) return;
    fileInput.current.files = event.dataTransfer.files;
    fileInput.current.focus();
  }

  return <form className="form" onSubmit={next} aria-busy={busy}>
    <div className="draft-dialog-fields" ref={fields}>
      {demo && <p className="kit-notice">This preview saves sample recipe drafts only. Uploading your own ZIP requires a connected builder account.</p>}
      {entry&&<p className="kit-notice">
        <strong>{entry.published?'Published version':entry.status==='PENDING'?'In review':'Draft'}</strong>
        {' · '}{entry.published?'An approved version is visible to visitors. Save edits as a new draft.':entry.status==='PENDING'?'The submitted version is awaiting review.':'Visitors see this version after review and publication.'}
      </p>}
      <ol className="draft-steps" aria-label="Draft steps"><li aria-current={step === 0 ? 'step' : undefined}>1 · Component details</li><li aria-current={step === 1 ? 'step' : undefined}>2 · Contribution & rights</li></ol>
      <fieldset hidden={step !== 0} disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        {!demo&&<CoverImageField imageUrl={entry?.coverUrl} videoUrl={entry?.previewVideoUrl} disabled={busy}/>}
        <p className="muted">A cover appears on the component card. To provide downloadable source, choose a source ZIP in the next step.</p>
        <label htmlFor="recipeSlug">Base component</label><select id="recipeSlug" {...invalid("recipeSlug")} name="recipeSlug" value={recipe} onChange={e => setRecipe(e.target.value)} disabled={!!(entry?.published || entry?.uploaded)}>{componentSeeds.map(c => <option key={c.slug} value={c.slug}>{c.title}</option>)}</select>{fieldError("recipeSlug")}{(entry?.published || entry?.uploaded)&&<input type="hidden" name="recipeSlug" value={recipe}/>}
        {base && <p className="draft-summary"><strong>{base.title}</strong><span>{base.summary}</span><small>Free source · MIT · {base.framework}</small></p>}
        <label htmlFor="title">Component title</label><input id="title" {...invalid("title")} ref={title} name="title" defaultValue={entry?.title} required={step === 0} minLength={3} maxLength={100} />{fieldError("title")}
        <label htmlFor="summary">Summary</label><input id="summary" {...invalid("summary")} name="summary" defaultValue={entry?.summary} required={step === 0} minLength={10} maxLength={240} />{fieldError("summary")}
      </fieldset>
      <fieldset hidden={step !== 1} disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <label htmlFor="contribution">Your contribution & intended use</label><textarea id="contribution" {...invalid("contribution")} ref={contribution} name="contribution" defaultValue={entry?.contribution} required={step === 1} minLength={step === 1 ? 20 : undefined} maxLength={2000} />{fieldError("contribution")}
        <p className="muted">Describe your actual contribution. A recipe selection alone does not imply authorship of the original source.</p>
        {entry?.uploaded&&<p className="kit-source-hash">Saved source v{entry.version} · SHA-256 <code>{entry.sha256}</code>. Upload a new version to replace it.</p>}
        <label className="kit-consent"><input type="checkbox" checked={upload} onChange={e=>setUpload(e.target.checked)}/>Upload my self-contained frontend source</label>
        {upload && <div className="draft-source-fields">
          <div className="draft-source-picker" onDragOver={event => event.preventDefault()} onDrop={dropSource}>
            <label htmlFor="file">Source ZIP</label>
            <p id="source-zip-hint" className="muted">Choose or drop one component ZIP up to 5 MiB. Uploading saves source for review. Approved source can be published as a hosted preview when hosting is enabled.</p>
            <input id="file" ref={fileInput} {...invalid('file')} aria-describedby={errors.file ? 'source-zip-hint file-error' : 'source-zip-hint'} name="file" type="file" accept=".zip,application/zip" required={step === 1} />
            {fieldError('file')}
          </div>
          <details className="draft-zip-requirements">
            <summary>ZIP requirements</summary>
            <p>Include only index.html, README.md and LICENSE at the root. Each file can be up to 100 kB. Inline CSS and JavaScript, include setup instructions, and preserve the full MIT licence and original attribution. Use only the individual component source and keep it free of secrets and external dependencies.</p>
          </details>
          <label htmlFor="version">Release version</label>
          <input id="version" {...invalid('version')} name="version" defaultValue={entry?.published ? '' : entry?.version || '1.0.0'} pattern={step === 1 ? '[A-Za-z0-9][A-Za-z0-9._+\\-]{0,39}' : undefined} required={step === 1} maxLength={40} />
          {fieldError('version')}
          <label htmlFor="scenario">Synthetic preview interaction</label>
          <textarea id="scenario" {...invalid('scenario')} name="scenario" defaultValue={entry?.uploaded ? entry.scenario : undefined} required={step === 1} maxLength={500} />
          {fieldError('scenario')}
        </div>}
        <label className="kit-consent"><input type="checkbox" id="rightsConsent" name="rightsConsent" {...invalid("rightsConsent")} required={step === 1} />I preserve the original MIT attribution and accurately describe my contribution.</label>{fieldError("rightsConsent")}
      </fieldset>
      <FormErrors error={error} onField={reveal} />
    </div>
    <div className="draft-actions"><FormScrollButtons fields={fields}/>{step === 1 && <button type="button" className="button" disabled={busy} onClick={() => setStep(0)}>Back</button>}<button className="button primary" disabled={busy}>{busy ? 'Saving draft…' : step === 0 ? 'Continue to contribution' : 'Save component draft'}</button></div>
  </form>;
}
