'use client';

import {useEffect, useRef, useState, useSyncExternalStore, type FormEvent} from 'react';
import Link from 'next/link';
import {ArrowLeft, ArrowRight, CheckCircle2, Copy} from 'lucide-react';
import FormErrors from './form-errors';
import {Picker} from './ui';
import {api, ApiError} from '@/lib/api';
import {track, attribution} from '@/lib/analytics';
import type {Product} from '@/lib/catalog';
import {demoProjectPath} from '@/lib/demo-links';
import {takeInquiryDraft} from '@/lib/inquiry-draft';
import './customer-forms.css';

const requestTypes = {
  SIMILAR_BUILD: 'Build something similar',
  CUSTOMIZE: 'Customize this project',
  NEW_BUILD: 'Build something new',
  CONSULTATION: 'Talk through an idea',
};

const budgetBands = {
  UNDER_1K: 'Under $1,000 USD',
  USD_1K_3K: '$1,000–$3,000 USD',
  USD_3K_10K: '$3,000–$10,000 USD',
  USD_10K_25K: '$10,000–$25,000 USD',
  USD_25K_PLUS: '$25,000 or more USD',
  NEED_ESTIMATE: 'I need an estimate',
};

const timelineBands = {
  WITHIN_MONTH: 'Within a month',
  ONE_TO_THREE_MONTHS: '1–3 months',
  THREE_TO_SIX_MONTHS: '3–6 months',
  FLEXIBLE: 'Flexible',
};

const reportTypes = {PRODUCT: 'Project', USER: 'Account', REVIEW: 'Review', INQUIRY: 'Inquiry'};
const reportReasons = {
  FAKE_PRODUCT: 'Fake project',
  STOLEN_WORK: 'Stolen work',
  IMPERSONATION: 'Impersonation',
  MALICIOUS_LINK: 'Malicious link',
  PHISHING: 'Phishing',
  SPAM: 'Spam',
  HARASSMENT: 'Harassment',
  COPYRIGHT_IP: 'Copyright or intellectual property',
  CONFIDENTIAL_DATA: 'Confidential information',
  MISLEADING_CLAIM: 'Misleading claim',
  FAKE_REVIEW: 'Fake review',
  CLIENT_SPAM: 'Spam from a client',
  APPEAL: 'Appeal a decision',
  OTHER: 'Other',
};

type FormProject = Pick<Product, 'id' | 'slug' | 'title' | 'builder' | 'illustrative'>;

// These forms submit through the API. Keep their controls inert until the client can handle a submit.
const subscribeToHydration = () => () => {};
const clientHydrated = () => true;
const serverHydrated = () => false;

function useFormReady() {
  return useSyncExternalStore(subscribeToHydration, clientHydrated, serverHydrated);
}

function ProjectContext({project, label}: {project: FormProject; label: string}) {
  return <section className="customer-project-context" aria-label={label}>
    <p>{label}</p>
    <p><strong>{project.title}</strong> <span>by {project.builder}</span></p>
  </section>;
}

export function InquiryForm({
  initialProduct: product, initialRequestType = 'SIMILAR_BUILD', preview = false,
}: {
  initialProduct: Product;
  initialRequestType?: 'NEW_BUILD' | 'SIMILAR_BUILD';
  preview?: boolean;
}) {
  const ready = useFormReady();
  const [formError, setFormError] = useState<ApiError | null>(null);
  const [description, setDescription] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [requestType, setRequest] = useState<string>(initialRequestType);
  const [budget, setBudget] = useState('');
  const [timeline, setTimeline] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const intentKey = useRef('');
  const success = useRef<HTMLDivElement>(null);
  const projectPath = '/products/' + encodeURIComponent(product.slug);

  useEffect(() => {
    if (preview) return;
    const frame = requestAnimationFrame(() => {
      const draft = takeInquiryDraft(product.slug);
      if (draft) {
        setDescription(draft.description);
        setClientEmail(draft.clientEmail);
      }
      track('inquiry_started', product.id);
    });
    return () => cancelAnimationFrame(frame);
  }, [product.slug, product.id, preview]);

  useEffect(() => { if (ok) success.current?.focus(); }, [ok]);

  const fieldError = (field: string) => formError?.fieldErrors[field];
  const inlineError = (field: string) => fieldError(field)
    ? <span className="field-error" id={field + '-error'}>{fieldError(field)}</span>
    : null;

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || preview) return;
    setFormError(null);
    if (!budget || !timeline) {
      setFormError(new ApiError('Choose a budget and timeline to continue.', 'VALIDATION_ERROR', 400, undefined, {
        ...(!budget ? {budgetBand: 'Choose the budget range that fits your project.'} : {}),
        ...(!timeline ? {timelineBand: 'Choose when you would like to begin.'} : {}),
      }));
      return;
    }
    if (!intentKey.current) {
      if (!globalThis.crypto?.randomUUID) {
        setFormError(new ApiError('Open getLancer over a secure connection to save your inquiry.', 'SECURE_CONTEXT_REQUIRED', 0));
        return;
      }
      intentKey.current = crypto.randomUUID();
    }
    const body = {
      ...Object.fromEntries(new FormData(event.currentTarget)),
      referenceProductId: product.id,
      acquisitionSource: attribution(),
      requestType,
      budgetBand: budget,
      timelineBand: timeline,
    };
    inFlight.current = true;
    setBusy(true);
    try {
      await api('/inquiries', {method: 'POST', headers: {'Idempotency-Key': intentKey.current}, body: JSON.stringify(body)});
      setOk(true);
    } catch (problem) {
      setFormError(problem instanceof ApiError ? problem : new ApiError('Your inquiry could not be confirmed. Check your connection before trying again.', 'REQUEST_FAILED', 0));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <main className="wrap structured-form-page customer-form-page" id="main">
    <Link prefetch={false} href={projectPath} className="customer-form-back"><ArrowLeft size={16} aria-hidden="true"/> Back to {product.title}</Link>
    <header className="structured-form-header customer-form-intro">
      <h1>Tell {product.builder} about your project</h1>
      <p>Share what you want to build. You’ll verify your email before the builder receives your inquiry.</p>
    </header>
    <div className="customer-form-grid">
      <div className="customer-form-content">
        <ProjectContext project={product} label="Project reference"/>
        {ok ? <div ref={success} tabIndex={-1} className="success feedback-result" role="status">
          <CheckCircle2 size={28} aria-hidden="true"/>
          <h2>Inquiry saved. Check your inbox.</h2>
          <p>Confirm your email to send this inquiry to the builder.</p>
          <p>This inquiry is for <strong>{product.title}</strong> by {product.builder}.</p>
          <p>After confirming, open <Link prefetch={false} className="link" href="/workspace?tab=requests">My requests</Link> with the same email to track the inquiry.</p>
          <Link prefetch={false} className="button" href={projectPath}>Back to the project <ArrowRight size={16} aria-hidden="true"/></Link>
        </div> : <form method="post" onSubmit={send} className="form panel customer-form" aria-busy={busy}>
          {preview && <div className="samplebar inquiry-demo-start">
            <p>Preview the form below or try a simulated inquiry using a sample account.</p>
            <Link className="button primary" href={demoProjectPath('inquiry', product.slug)}>Try a sample inquiry <ArrowRight size={16} aria-hidden="true"/></Link>
          </div>}
          <FormErrors error={formError}/>
          {formError?.code === 'PRODUCT_NOT_AVAILABLE' && <Link href={'/?' + new URLSearchParams({category: product.category, availability: 'AVAILABLE_NOW'}) + '#project-collection'} className="customer-report-alternative">Find available builders <ArrowRight size={16} aria-hidden="true"/></Link>}
          <fieldset disabled={!ready || busy || preview} className="paper-form-fields customer-form-section">
            <legend>Project details</legend>
            <div className="form-field" data-field="requestType">
              <label htmlFor="requestType">What do you need?</label>
              <Picker id="requestType" invalid={!!fieldError('requestType')} describedBy={fieldError('requestType') ? 'requestType-error' : undefined} label="What do you need?" value={requestType} onChange={setRequest} options={Object.keys(requestTypes)} optionLabels={requestTypes}/>
              {inlineError('requestType')}
            </div>
            <div className="form-field">
              <label htmlFor="description">Describe your project</label>
              <span id="description-hint" className="field-hint">Include the problem, who will use it, and what they need to do. Use at least 20 characters.</span>
              <textarea id="description" aria-invalid={!!fieldError('description')} aria-describedby={'description-hint' + (fieldError('description') ? ' description-error' : '')} name="description" value={description} onChange={event => setDescription(event.target.value)} required minLength={20} maxLength={5000}/>
              {inlineError('description')}
            </div>
            <div className="split">
              <div className="form-field" data-field="budgetBand">
                <label htmlFor="budgetBand">Budget</label>
                <Picker id="budgetBand" invalid={!!fieldError('budgetBand')} describedBy={fieldError('budgetBand') ? 'budgetBand-error' : undefined} label="Choose budget" value={budget} onChange={setBudget} options={Object.keys(budgetBands)} optionLabels={budgetBands}/>
                {inlineError('budgetBand')}
              </div>
              <div className="form-field" data-field="timelineBand">
                <label htmlFor="timelineBand">Timeline</label>
                <Picker id="timelineBand" invalid={!!fieldError('timelineBand')} describedBy={fieldError('timelineBand') ? 'timelineBand-error' : undefined} label="Choose timeline" value={timeline} onChange={setTimeline} options={Object.keys(timelineBands)} optionLabels={timelineBands}/>
                {inlineError('timelineBand')}
              </div>
            </div>
          </fieldset>
          <fieldset disabled={!ready || busy || preview} className="paper-form-fields customer-form-section">
            <legend>Contact details</legend>
            <div className="split">
              <div className="form-field">
                <label htmlFor="clientName">Your name</label>
                <input id="clientName" aria-invalid={!!fieldError('clientName')} aria-describedby={fieldError('clientName') ? 'clientName-error' : undefined} name="clientName" autoComplete="name" required minLength={2} maxLength={100}/>
                {inlineError('clientName')}
              </div>
              <div className="form-field">
                <label htmlFor="clientEmail">Your email</label>
                <input id="clientEmail" name="clientEmail" type="email" autoComplete="email" value={clientEmail} onChange={event => setClientEmail(event.target.value)} aria-invalid={!!fieldError('clientEmail')} aria-describedby={fieldError('clientEmail') ? 'clientEmail-error' : undefined} maxLength={254} required/>
                {inlineError('clientEmail')}
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="companyName">Company <span className="field-optional">Optional</span></label>
              <input id="companyName" name="companyName" autoComplete="organization" maxLength={150} aria-invalid={!!fieldError('companyName')} aria-describedby={fieldError('companyName') ? 'companyName-error' : undefined}/>
              {inlineError('companyName')}
            </div>
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{display: 'none'}}/>
          </fieldset>
          {!preview && <div className="customer-form-actions">
            <button className="button primary" disabled={!ready || busy}>{busy ? 'Saving inquiry…' : <>Save and verify email <ArrowRight size={16} aria-hidden="true"/></>}</button>
            <p>No account required. Your inquiry is private.</p>
          </div>}
        </form>}
      </div>
      <aside className="customer-form-guide" aria-labelledby="inquiry-next-heading">
        <h2 id="inquiry-next-heading">What happens next</h2>
        <ol className="customer-form-steps">
          <li><strong>Verify your email</strong><p>Open the confirmation link in your inbox.</p></li>
          <li><strong>The builder receives your brief</strong><p>Your inquiry is shared with {product.builder} after confirmation.</p></li>
        </ol>
        <p className="customer-form-guide-note">Mention any tools you already use and which features matter on day one.</p>
      </aside>
    </div>
  </main>;
}

type ReportContext =
  | {kind: 'project'; project: FormProject}
  | {kind: 'education'; targetId: string; educationReleaseId: string}
  | {kind: 'generic'; initialTargetId: string};

const recordIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function projectSlugFromLink(value: string, origin: string) {
  if (!value.startsWith('/products/') && !/^https?:\/\//i.test(value)) return;
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || url.username || url.password) return;
    return /^\/products\/([a-z0-9-]{1,180})\/?$/.exec(url.pathname)?.[1];
  } catch {
    return;
  }
}

export function ReportForm({context}: {context: ReportContext}) {
  const ready = useFormReady();
  const project = context.kind === 'project' ? context.project : undefined;
  const educationReleaseId = context.kind === 'education' ? context.educationReleaseId : undefined;
  const initialTargetId = context.kind === 'generic' ? context.initialTargetId : '';
  const [targetType, setTargetType] = useState('PRODUCT');
  const [useProjectId, setUseProjectId] = useState(Boolean(initialTargetId));
  const [targetId, setTargetId] = useState(initialTargetId);
  const [projectLink, setProjectLink] = useState('');
  const [reason, setReason] = useState(context.kind === 'education' ? 'OTHER' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [receipt, setReceipt] = useState<{reference?: string} | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const inFlight = useRef(false);
  const success = useRef<HTMLDivElement>(null);
  const fromPublicLink = context.kind === 'generic' && targetType === 'PRODUCT' && !useProjectId;

  useEffect(() => { if (receipt) success.current?.focus(); }, [receipt]);

  function inlineError(field: string) {
    return error?.fieldErrors[field] ? <span className="field-error" id={field + '-error'}>{error.fieldErrors[field]}</span> : null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || project?.illustrative) return;

    const data = new FormData(event.currentTarget);
    const suppliedTargetId = context.kind === 'education' ? context.targetId : project?.id ?? targetId.trim();
    const slug = fromPublicLink ? projectSlugFromLink(projectLink.trim(), window.location.origin) : undefined;
    const fieldErrors: Record<string, string> = {};
    if (!reason) fieldErrors.reason = 'Choose the reason that best describes the concern.';
    if (fromPublicLink && !slug) fieldErrors.projectLink = 'Paste a public project link from getLancer.';
    if (!fromPublicLink && !recordIdPattern.test(suppliedTargetId)) fieldErrors.targetId = 'Enter a valid record ID.';
    if (Object.keys(fieldErrors).length) {
      setError(new ApiError('Check the details below before submitting your report.', 'VALIDATION_ERROR', 400, undefined, fieldErrors));
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      let resolvedId = suppliedTargetId;
      if (slug) {
        let item: Partial<Product>;
        try {
          item = await api('/products/' + encodeURIComponent(slug), {cache: 'no-store'});
        } catch (problem) {
          if (problem instanceof ApiError && problem.status === 404) {
            throw new ApiError('This project is not publicly listed.', 'NOT_FOUND', 404, problem.requestId, {projectLink: 'Check the public project link and try again.'});
          }
          throw problem;
        }
        if (item.slug !== slug || item.visibility !== 'PUBLIC' || item.approvalStatus !== 'APPROVED' || item.lifecycleStatus !== 'ACTIVE' || !item.id || !recordIdPattern.test(item.id)) {
          throw new ApiError('This project is not publicly listed.', 'NOT_FOUND', 404, undefined, {projectLink: 'Check the public project link and try again.'});
        }
        resolvedId = item.id;
      }
      const result = await api('/reports', {
        method: 'POST',
        body: JSON.stringify({targetId: resolvedId, targetType: context.kind === 'generic' ? targetType : 'PRODUCT', reason, detail: data.get('detail'), ...(educationReleaseId ? {educationReleaseId} : {})}),
      });
      const reference = typeof result.reference === 'string' && recordIdPattern.test(result.reference) ? result.reference : undefined;
      setReceipt({reference});
    } catch (problem) {
      setError(problem instanceof ApiError ? problem : new ApiError('Your report could not be confirmed. Check its status before retrying.', 'REQUEST_FAILED', 0));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function copyReference(reference: string) {
    try {
      await navigator.clipboard.writeText(reference);
      setCopyStatus('Reference copied.');
    } catch {
      setCopyStatus('Copy was unavailable. Select and copy the reference above.');
    }
  }

  return <main id="main" className="wrap structured-form-page customer-form-page customer-report-page">
    {project && <Link prefetch={false} href={'/products/' + encodeURIComponent(project.slug)} className="customer-form-back"><ArrowLeft size={16} aria-hidden="true"/> Back to {project.title}</Link>}
    <header className="structured-form-header customer-form-intro">
      <h1>Report a concern</h1>
      <p>{project ? 'Tell getLancer’s review team what happened.' : 'Report content or ask us to review a moderation decision.'}</p>
    </header>
    <div className="customer-form-grid">
      <div className="customer-form-content">
        {project && <ProjectContext project={project} label="Reporting this project"/>}
        {receipt ? <>
          <div className="success feedback-result" ref={success} role="status" tabIndex={-1}>
            <CheckCircle2 size={28} aria-hidden="true"/>
            <h2>Thank you for speaking up.</h2>
            <p>Your report has been saved for review.</p>
            {project&&<p>You reported <strong>{project.title}</strong>.</p>}
            {receipt.reference ? <p>Report reference <code>{receipt.reference}</code></p> : <p>The receipt reference is unavailable.</p>}
            <Link prefetch={false} href="/" className="button">Explore projects <ArrowRight size={16} aria-hidden="true"/></Link>
          </div>
          {receipt.reference && <div className="customer-form-actions customer-report-receipt">
            <button className="button" type="button" onClick={() => void copyReference(receipt.reference!)}><Copy size={16} aria-hidden="true"/> Copy reference</button>
            <p role="status">{copyStatus}</p>
          </div>}
        </> : project?.illustrative ? <div className="panel customer-form">
          <p>This is a sample project. You can try reporting it in the demo.</p>
          <Link className="button primary" href={demoProjectPath('report', project.slug)}>Try a sample report <ArrowRight size={16} aria-hidden="true"/></Link>
        </div> : <form method="post" className="form panel customer-form" onSubmit={submit} aria-busy={busy}>
          <FormErrors error={error}/>
          <fieldset disabled={!ready || busy} className="paper-form-fields customer-form-section">
            {context.kind === 'education' && <div className="form-field">
              <p className="kit-notice">Exact education artifact <code>{context.educationReleaseId}</code>. Its frozen source hash and disclosures will be stored privately for review.</p>
              <label htmlFor="targetId">Record ID</label>
              <input id="targetId" name="targetId" readOnly required value={context.targetId} aria-invalid={!!error?.fieldErrors.targetId} aria-describedby={error?.fieldErrors.targetId ? 'targetId-error' : undefined}/>
              {inlineError('targetId')}
            </div>}
            {context.kind === 'generic' && <>
              <div className="form-field" data-field="targetType">
                <label htmlFor="targetType">Report type</label>
                <select id="targetType" value={targetType} aria-invalid={!!error?.fieldErrors.targetType} aria-describedby={error?.fieldErrors.targetType ? 'targetType-error' : undefined} onChange={event => {setTargetType(event.target.value); setTargetId(''); setError(null);}}>
                  {Object.entries(reportTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
                {inlineError('targetType')}
              </div>
              {fromPublicLink ? <div className="form-field">
                <label htmlFor="projectLink">Link to the project</label>
                <input id="projectLink" name="projectLink" inputMode="url" autoComplete="off" required maxLength={2048} value={projectLink} onChange={event => setProjectLink(event.target.value)} aria-invalid={!!error?.fieldErrors.projectLink} aria-describedby={'projectLink-hint' + (error?.fieldErrors.projectLink ? ' projectLink-error' : '')}/>
                <span className="field-hint" id="projectLink-hint">Paste the public getLancer project page you want reviewed.</span>
                {inlineError('projectLink')}
              </div> : <div className="form-field">
                <label htmlFor="targetId">Record ID</label>
                <input id="targetId" name="targetId" required maxLength={80} value={targetId} onChange={event => setTargetId(event.target.value)} aria-invalid={!!error?.fieldErrors.targetId} aria-describedby={'targetId-hint' + (error?.fieldErrors.targetId ? ' targetId-error' : '')}/>
                <span className="field-hint" id="targetId-hint">Use the ID of the content or decision you want reviewed.</span>
                {inlineError('targetId')}
              </div>}
              {targetType === 'PRODUCT' && <button type="button" className="customer-report-alternative" onClick={() => {setUseProjectId(!useProjectId); setError(null);}}>
                {useProjectId ? 'Use a public project link' : 'Use a project record ID'}
              </button>}
            </>}
            <div className="form-field" data-field="reason">
              <label htmlFor="reason">Reason</label>
              <select id="reason" value={reason} required aria-invalid={!!error?.fieldErrors.reason} aria-describedby={error?.fieldErrors.reason ? 'reason-error' : undefined} onChange={event => setReason(event.target.value)}>
                <option value="">Choose a reason</option>
                {Object.entries(reportReasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              {inlineError('reason')}
            </div>
            <div className="form-field">
              <label htmlFor="detail">What happened?</label>
              <span className="field-hint" id="detail-hint">Share enough context to help us review your concern. Leave out passwords and payment details.</span>
              <textarea id="detail" name="detail" minLength={10} maxLength={3000} required aria-invalid={!!error?.fieldErrors.detail} aria-describedby={'detail-hint' + (error?.fieldErrors.detail ? ' detail-error' : '')}/>
              {inlineError('detail')}
            </div>
            <button className="button primary" disabled={busy}>{busy ? 'Submitting…' : <>Submit report <ArrowRight size={16} aria-hidden="true"/></>}</button>
          </fieldset>
        </form>}
        {project && !receipt && <Link href="/report" className="customer-report-alternative">Report different content</Link>}
      </div>
      <aside className="customer-form-guide" aria-labelledby="report-next-heading">
        <h2 id="report-next-heading">After you submit</h2>
        <p>Keep the reference number from your receipt in case you need to follow up.</p>
      </aside>
    </div>
  </main>;
}
