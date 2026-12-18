
'use client';

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type FormEvent,
} from 'react';

import Link from 'next/link';
import { WorkspaceFrame, PreviewControls } from './workspace-frame';
import { api, accountApi, ApiError } from '@/lib/api';
import { collegeCategories, componentLabel } from '@/lib/components';
import { examples } from '@/lib/catalog';
import { focusPublishingDraftAnchor, publishingSlotsHref } from '@/lib/publishing';
import FormErrors from './form-errors';
import EducationWorkspace from './education-workspace';

type Academic = {
  productId: string;
  title: string;
  category: string;
  language: string;
  problem: string;
  outcome: string;
  prerequisites: string;
  contribution: string;
  institution?: string;
  academicYear?: string;
  branch?: string;
  shareAcademicDetails: boolean;
  status: string;
  reviewReason?: string;
};

export default function CollegeWorkspace({
  demo = false,
}: {
  demo?: boolean;
}) {
  const [records, setRecords] = useState<Academic[]>([]);

  const [products, setProducts] = useState<
    { id: string; title: string }[]
  >([]);

  const [editing, setEditing] =
    useState<Academic | null>(null);

  const [error, setError] =
    useState<ApiError | null>(null);

  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const resumeDraft = useRef(false);
  useEffect(()=>{
    if(!loading&&signedIn&&!resumeDraft.current&&records.length)resumeDraft.current=focusPublishingDraftAnchor('college-context');
  },[loading,records,signedIn]);

  const [productPage, setProductPage] = useState(0);

  const [hasMoreProducts, setHasMoreProducts] =
    useState(false);

  const [contextPage, setContextPage] = useState(0);

  const [hasMoreContexts, setHasMoreContexts] =
    useState(false);

  const generation = useRef(0);
  const authority = useRef(0);
  const mounted = useRef(true);
  const account = useRef<string | null>(null);

  const editorProject = useRef<HTMLSelectElement>(null);
  const addContext = useRef<HTMLButtonElement>(null);

  const [identity, setIdentity] = useState<{
    accountId: string | null;
    authority: number;
  }>({
    accountId: null,
    authority: 0,
  });

  const invalidateWorkspace = useCallback(() => {
    generation.current++;
    authority.current++;
  }, []);

  function failed(value: ApiError) {
    if (!mounted.current) return;

    setError(value);

    if ([401, 403].includes(value.status)) {
      generation.current++;
      authority.current++;
      account.current = null;

      setIdentity({
        accountId: null,
        authority: authority.current,
      });

      setSignedIn(false);
      setRecords([]);
      setProducts([]);
      setEditing(null);
      setMessage('');
      setHasMoreProducts(false);
      setHasMoreContexts(false);
      setBusy(false);
      setLoading(false);
    }
  }

  async function request(
    path: string,
    init?: RequestInit
  ) {
    return accountApi(account.current, path, init);
  }

  async function load() {
    let current = ++generation.current;

    setLoading(true);

    try {
      if (demo) {
        setIdentity({
          accountId: account.current,
          authority: authority.current,
        });

        setSignedIn(true);

        setProducts(
          examples.slice(0, 3).map(p => ({
            id: p.id,
            title: p.title,
          }))
        );

        setRecords([]);
        setHasMoreContexts(false);
        setContextPage(0);

        return true;
      }

      const user = await api('/me');

      if (
        !mounted.current ||
        current !== generation.current
      ) {
        return false;
      }

      if (
        account.current &&
        account.current !== user.id
      ) {
        failed(
          new ApiError(
            'Your account changed.',
            'ACCOUNT_CHANGED',
            401
          )
        );

        current = ++generation.current;
        setLoading(true);
      }

      const [metadata, owned] = await Promise.all([
        accountApi(
          user.id,
          '/me/college-projects'
        ),
        accountApi(
          user.id,
          '/developer/products'
        ),
      ]);

      if (
        !mounted.current ||
        current !== generation.current
      ) {
        return false;
      }

      account.current = user.id;

      setIdentity({
        accountId: user.id,
        authority: authority.current,
      });

      setRecords(metadata.items);

      setHasMoreContexts(
        Boolean(metadata.hasMore)
      );

      setContextPage(0);
      setProducts(owned.items);
      setHasMoreProducts(owned.hasMore);
      setProductPage(0);
      setSignedIn(true);
      setError(null);

      return true;
    } catch (problem) {
      if (
        mounted.current &&
        current === generation.current
      ) {
        failed(problem as ApiError);
      }

      return false;
    } finally {
      if (
        mounted.current &&
        current === generation.current
      ) {
        setLoading(false);
      }
    }
  }

  const loadCollegeWorkspace = useEffectEvent(() => {
    void load();
  });

  useEffect(() => {
    let active = true;

    mounted.current = true;

    queueMicrotask(() => {
      if (active) {
        loadCollegeWorkspace();
      }
    });

    return () => {
      active = false;
      mounted.current = false;

      invalidateWorkspace();
    };
  }, [demo, invalidateWorkspace]);

  useEffect(() => {
    if (editing && !loading) {
      editorProject.current?.focus();
    }
  }, [editing, loading]);

  async function moreProducts() {
    const current = generation.current;

    setBusy(true);

    try {
      const own = await request(
        '/developer/products?page=' +
          (productPage + 1)
      );

      if (
        !mounted.current ||
        current !== generation.current
      ) {
        return;
      }

      setProducts(old => [
        ...old,
        ...own.items,
      ]);

      setHasMoreProducts(own.hasMore);

      setProductPage(old => old + 1);
    } catch (problem) {
      if (
        mounted.current &&
        current === generation.current
      ) {
        failed(problem as ApiError);
      }
    } finally {
      if (
        mounted.current &&
        current === generation.current
      ) {
        setBusy(false);
      }
    }
  }

  async function moreContexts() {
    if (busy) return;

    const current = generation.current;

    setBusy(true);
    setError(null);

    try {
      const data = await request(
        '/me/college-projects?page=' +
          (contextPage + 1)
      );

      if (
        !mounted.current ||
        current !== generation.current
      ) {
        return;
      }

      setRecords(old => [
        ...old,
        ...data.items.filter(
          (row: Academic) =>
            !old.some(
              item =>
                item.productId === row.productId
            )
        ),
      ]);

      setContextPage(value => value + 1);

      setHasMoreContexts(
        Boolean(data.hasMore)
      );
    } catch (problem) {
      if (
        mounted.current &&
        current === generation.current
      ) {
        failed(problem as ApiError);
      }
    } finally {
      if (
        mounted.current &&
        current === generation.current
      ) {
        setBusy(false);
      }
    }
  }

  async function save(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (busy) return;

    const epoch = authority.current;

    const active = () =>
      mounted.current &&
      epoch === authority.current;

    const data = new FormData(e.currentTarget);

    const productId = String(
      data.get('productId')
    );

    const body = {
      ...Object.fromEntries(data),

      shareAcademicDetails:
        data.get('shareAcademicDetails') === 'on',

      rightsConsent:
        data.get('rightsConsent') === 'on',
    };

    setBusy(true);
    setError(null);

    try {
      if (demo) {
        const record = {
          ...body,
          productId,

          title:
            products.find(
              p => p.id === productId
            )?.title || '',

          status: 'PENDING',
        } as unknown as Academic;

        setRecords(old => [
          record,
          ...old.filter(
            x => x.productId !== productId
          ),
        ]);
      } else {
        await request(
          '/me/college-projects/' + productId,
          {
            method: 'PUT',
            body: JSON.stringify(body),
          }
        );

        if (
          !active() ||
          !(await load()) ||
          !active()
        ) {
          return;
        }
      }

      setEditing(null);

      setMessage(
        'College context saved for review. This showcase now uses your college-project allowance when active.'
      );
    } catch (problem) {
      if (active()) {
        failed(problem as ApiError);
      }
    } finally {
      if (active()) {
        setBusy(false);
      }
    }
  }

  function newRecord() {
    setEditing({
      productId: products[0]?.id || '',
      title: '',
      category: 'FULL_STACK',
      language: '',
      problem: '',
      outcome: '',
      prerequisites: '',
      contribution: '',
      institution: '',
      academicYear: '',
      branch: '',
      shareAcademicDetails: false,
      status: 'PENDING',
    });
  }

  return (
    <WorkspaceFrame
      section="college"
      preview={demo}
      title="Give your project its context."
      description="Explain what you learned, what you built and the part you contributed."
      actions={
        signedIn ? (
          <button
            className="button primary"
            disabled={!products.length}
            ref={addContext}
            onClick={newRecord}
          >
            Add college context
          </button>
        ) : undefined
      }
    >
      {demo && (
        <PreviewControls title="College context preview">
          <button
            className="button"
            onClick={() => void load()}
          >
            Reset sample context
          </button>
        </PreviewControls>
      )}

      <FormErrors
        error={error}
        prefix="college-"
      />

      {message && (
        <p
          className="kit-notice"
          role="status"
        >
          {message}
        </p>
      )}

      {signedIn && !editing && (
        <nav className="kit-actions" aria-label="College workspace views">
          <a className="button" href="#college-projects-owned">Your educational projects</a>
          <a className="button" href="#college-releases-reviewed">Reviewed releases</a>
        </nav>
      )}

      {loading ? (
        <p role="status">
          Loading college projects…
        </p>
      ) : !signedIn ? (
        <section className="kit-record">
          <h2>Your project, your contribution.</h2>

          <p>
            Log in with an approved builder profile to
            attach college context to one of your
            existing showcases.
          </p>

          <Link
            href="/login"
            className="button primary"
          >
            Log in
          </Link>

          <Link
            href="/preview/college-projects"
            className="button"
          >
            Explore the workspace preview
          </Link>
        </section>
      ) : (
        <div
          className={
            editing
              ? 'kit-workspace-grid college-context-editing'
              : 'kit-workspace-grid'
          }
        >
          {!editing && (
            <section className="kit-record" id="college-projects-owned" tabIndex={-1} style={{scrollMarginTop:'var(--nav-height, 80px)'}}>
              <h2>Your educational projects</h2>

              <p>
                You have three free active
                college-project slots, separate from
                three regular-project slots.
                Purchased project extras serve
                either category. College context
                has its own review and cannot
                bypass showcase approval.
              </p>

              <Link
                className="button"
                href={
                  (demo ? '/preview' : '/workspace') +
                  '/slots?pool=PROJECT'
                }
              >
                View college capacity & buy a project slot
              </Link>

              {records.map(r => (
                <article
                  className="kit-record"
                  key={r.productId}
                  id={'college-context-'+r.productId}
                  tabIndex={-1}
                  style={{scrollMarginTop:'var(--nav-height, 80px)'}}
                >
                  <div className="kit-badges">
                    <span>
                      {componentLabel(r.category)}
                    </span>

                    <span>
                      {componentLabel(r.status)}
                    </span>
                  </div>

                  <h3 style={{ marginTop: 12 }}>
                    {r.title}
                  </h3>

                  <p>{r.problem}</p>

                  <p>
                    {r.language} · Academic details{' '}
                    {r.shareAcademicDetails
                      ? 'shared with consent'
                      : 'private'}
                  </p>

                  {r.reviewReason && (
                    <p>
                      Review: {r.reviewReason}
                    </p>
                  )}

                  {['DRAFT','CHANGES_REQUESTED','REJECTED'].includes(r.status) && (
                    <p className="muted">Before review, describe the problem, your contribution, the outcome and any prerequisites.</p>
                  )}
                  {r.status === 'PENDING' && <p className="muted">Review in progress.</p>}
                  {r.status === 'APPROVED' && <a className="link" href="#college-releases-reviewed">Prepare a reviewed release</a>}
                  <Link className="button" href={publishingSlotsHref('college',r.productId,demo)}>Manage capacity for this project</Link>

                  <button
                    className="button"
                    onClick={() => setEditing(r)}
                  >
                    Edit college context
                  </button>
                </article>
              ))}

              {!records.length && (
                <p>
                  No college context added yet.
                  Choose an existing showcase and
                  describe your contribution.
                </p>
              )}

              {!products.length && (
                <Link
                  className="button"
                  href="/workspace"
                >
                  Create a project showcase first ↗
                </Link>
              )}

              {hasMoreContexts && (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => void moreContexts()}
                >
                  Load more college contexts
                </button>
              )}

              {hasMoreProducts && (
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => void moreProducts()}
                >
                  Load more owned showcases
                </button>
              )}
            </section>
          )}

          <section className="kit-record">
            <h2>
              {editing
                ? 'Explain the work.'
                : 'What a good showcase includes.'}
            </h2>

            {editing ? (
              <form
                className="form"
                onSubmit={e => void save(e)}
                key={editing.productId}
              >
                <label htmlFor="college-productId">
                  Existing project showcase
                </label>

                <select
                  ref={editorProject}
                  id="college-productId"
                  name="productId"
                  defaultValue={editing.productId}
                  required
                >
                  {editing.productId &&
                    !products.some(
                      p => p.id === editing.productId
                    ) && (
                      <option value={editing.productId}>
                        {editing.title}
                      </option>
                    )}

                  {products.map(p => (
                    <option
                      key={p.id}
                      value={p.id}
                    >
                      {p.title}
                    </option>
                  ))}
                </select>

                <label htmlFor="college-category">
                  Project category
                </label>

                <select
                  id="college-category"
                  name="category"
                  defaultValue={editing.category}
                >
                  {collegeCategories.map(
                    ([key, title]) => (
                      <option
                        key={key}
                        value={key}
                      >
                        {title}
                      </option>
                    )
                  )}
                </select>

                {([
                  [
                    'language',
                    'Coding language / framework',
                    1,
                    100,
                  ],
                  [
                    'problem',
                    'Problem you solved',
                    20,
                    2000,
                  ],
                  [
                    'outcome',
                    'Outcome & supporting evidence',
                    20,
                    2000,
                  ],
                  [
                    'prerequisites',
                    'Prerequisites / local setup',
                    10,
                    2000,
                  ],
                  [
                    'contribution',
                    'Your individual contribution',
                    20,
                    2000,
                  ],
                ] as const).map(
                  ([key, label, min, max]) => (
                    <div
                      key={key}
                      className="form-field"
                    >
                      <label
                        htmlFor={'college-' + key}
                      >
                        {label}
                      </label>

                      {key === 'language' ? (
                        <input
                          id={'college-' + key}
                          name={key}
                          required
                          minLength={min}
                          maxLength={max}
                          defaultValue={editing[key]}
                        />
                      ) : (
                        <textarea
                          id={'college-' + key}
                          name={key}
                          required
                          minLength={min}
                          maxLength={max}
                          defaultValue={editing[key]}
                        />
                      )}
                    </div>
                  )
                )}

                <details>
                  <summary
                    style={{
                      minHeight: 44,
                      cursor: 'pointer',
                    }}
                  >
                    Optional academic details
                  </summary>

                  <p>
                    Private by default. Share only
                    if you want them visible on
                    the public project.
                  </p>

                  {([
                    ['institution', 'Institution', 160],
                    ['academicYear', 'Academic year', 40],
                    ['branch', 'Branch / department', 100],
                  ] as const).map(
                    ([key, label, max]) => (
                      <div
                        key={key}
                        className="form-field"
                      >
                        <label
                          htmlFor={'college-' + key}
                        >
                          {label}
                        </label>

                        <input
                          id={'college-' + key}
                          name={key}
                          maxLength={max}
                          defaultValue={editing[key]}
                        />
                      </div>
                    )
                  )}

                  <label
                    className="kit-consent"
                    style={{
                      minHeight: 44,
                      alignItems: 'center',
                    }}
                  >
                    <input
                      type="checkbox"
                      name="shareAcademicDetails"
                      defaultChecked={
                        editing.shareAcademicDetails
                      }
                    />

                    Show my institution, year and
                    branch publicly after review
                  </label>
                </details>

                <label
                  className="kit-consent"
                  style={{
                    minHeight: 44,
                    alignItems: 'center',
                  }}
                >
                  <input
                    type="checkbox"
                    name="rightsConsent"
                    required
                  />

                  I have permission to showcase
                  this work and have accurately
                  described my own contribution.
                </label>

                <FormErrors
                  error={error}
                  prefix="college-"
                />

                <div className="kit-actions">
                  <button
                    className="button primary"
                    disabled={busy}
                  >
                    {busy
                      ? 'Saving…'
                      : 'Save context for review'}
                  </button>

                  <button
                    className="button"
                    type="button"
                    onClick={() => {
                      setEditing(null);
                      addContext.current?.focus();
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p>
                  Start with the problem, then explain
                  your approach and measurable outcome.
                  Name the language, prerequisites and
                  contribution so people can assess
                  your work.
                </p>

                <p>
                  Reviewed education releases add
                  exact source, category evidence
                  and license disclosures. Prepare
                  a release below after your
                  college context is approved.
                </p>

                <Link
                  href="/college-projects"
                  className="button"
                >
                  Explore college projects ↗
                </Link>
              </>
            )}
          </section>
        </div>
      )}

      {signedIn && (
        <EducationWorkspace
          key={
            (identity.accountId || 'sample') +
            ':' +
            identity.authority
          }
          products={products}
          demo={demo}
          accountId={identity.accountId}
          onAuthenticationLost={failed}
        />
      )}
    </WorkspaceFrame>
  );
}
