
'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';

import Link from 'next/link';
import ReviewFields from './review-fields';
import { api, ApiError } from '@/lib/api';

export default function Confirmation() {
  const linkRevision = useRef(0);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const successNotice = useRef<HTMLDivElement>(null);

  const [token, setToken] = useState('');

  const [context, setContext] = useState<{
    kind: string;
    used: boolean;
    inquiry?: {
      projectTitle: string;
      builder: string;
      description: string;
    };
  } | null>(null);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [canRetry, setCanRetry] = useState(false);
  const [needsNewLink, setNeedsNewLink] = useState(false);
  const accountLogin = '/login?next=%2Fworkspace%3Ftab%3Daccount';

  useEffect(()=>{
    if(busy)return;
    if(error)errorNotice.current?.focus();
    else if(message)successNotice.current?.focus();
  },[busy,error,message]);

  const invalidateLink = useCallback(() => {
    linkRevision.current++;
  }, []);

  async function checkLink(value: string) {
    const current = ++linkRevision.current;

    setContext(null);
    setMessage('');
    setError('');
    setCanRetry(false);
    setNeedsNewLink(false);
    setBusy(false);

    try {
      const data = await api('/auth/confirmation', {
        method: 'POST',
        body: JSON.stringify({
          token: value,
        }),
      });

      if (current !== linkRevision.current) {
        return;
      }

      setContext(data);

      if (data.used) {
        setMessage(
          data.kind==='EMAIL_VERIFICATION'?'Your email has already been verified.'
            :data.kind==='PASSWORD_RESET'?'This password reset link has already been used.'
              :'This response has already been recorded.'
        );
      }
    } catch (e) {
      if (current !== linkRevision.current) {
        return;
      }

      setError((e as Error).message);
      setNeedsNewLink(e instanceof ApiError && [400,404,410].includes(e.status));

      setCanRetry(
        !(e instanceof ApiError) ||
        e.status >= 500 ||
        e.status === 429
      );
    }
  }

  useEffect(() => {
    function readLink(event?: Event) {
      const value =
        new URLSearchParams(
          location.hash.slice(1)
        ).get('token') ||
        new URLSearchParams(
          location.search
        ).get('token') ||
        '';

      // A fragment navigation emits both popstate
      // and hashchange. The first handler removes
      // the bearer token; the second must preserve
      // that result.

      if (event && !value) return;

      history.replaceState(null, '', '/confirm');

      setToken(value);

      if (!value) {
        linkRevision.current++;

        setContext(null);
        setMessage('');
        setBusy(false);
        setCanRetry(false);
        setNeedsNewLink(false);

        setError(
          'Open the confirmation link from your email.'
        );

        return;
      }

      void checkLink(value);
    }

    readLink();

    window.addEventListener(
      'hashchange',
      readLink
    );

    window.addEventListener(
      'popstate',
      readLink
    );

    return () => {
      invalidateLink();

      window.removeEventListener(
        'hashchange',
        readLink
      );

      window.removeEventListener(
        'popstate',
        readLink
      );
    };
  }, [invalidateLink]);

  async function submit(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (busy) return;

    const current = linkRevision.current;

    setBusy(true);
    setError('');

    const form = new FormData(e.currentTarget);

    const submitter = (
      e.nativeEvent as SubmitEvent
    ).submitter as HTMLButtonElement | null;

    try {
      await api('/auth/confirm', {
        method: 'POST',

        body: JSON.stringify({
          token,
          ...Object.fromEntries(form),
          decision:
            submitter?.value || 'ACCEPT',
        }),
      });

      if (current !== linkRevision.current) {
        return;
      }

      setMessage(
        context?.kind === 'ACCOUNT_DELETION'
          ? 'Your account is closed. Public content is hidden and retained records are pending a privacy review.'
          : context?.kind === 'PASSWORD_RESET'
            ? 'Your password has been changed. You can log in now.'
            : context?.kind === 'EMAIL_VERIFICATION'
              ? 'Your email is verified. You can now continue to your workspace.'
              : context?.kind === 'REVIEW'
              ? 'Your review has been saved for moderation.'
              : 'Your response has been recorded.'
      );
    } catch (e) {
      if (current === linkRevision.current) {
        setError((e as Error).message);
        if(e instanceof ApiError&&e.status===410)setNeedsNewLink(true);
      }
    } finally {
      if (current === linkRevision.current) {
        setBusy(false);
      }
    }
  }

  const kind = context?.kind;

  const outcome =
    kind === 'HIRE_CONFIRMATION' ||
    kind === 'COMPLETION_CONFIRMATION';

  const titles: Record<string, string> = {
    ACCOUNT_DELETION:
      'Confirm account closure',

    EMAIL_VERIFICATION:
      'Confirm your email',

    CLIENT_INQUIRY_CONFIRMATION:
      'Send your inquiry to the builder',

    PASSWORD_RESET:
      'Choose a new password',

    HIRE_CONFIRMATION:
      'Confirm your hire',

    COMPLETION_CONFIRMATION:
      'Confirm project completion',

    REVIEW:
      'Review your experience',
  };

  return (
    <main
      className="wrap confirmation-page"
      id="main"
    >
      <div
        className="panel form"
        style={{ margin: '20px auto' }}
      >
        <h1 style={{ fontSize: 32 }}>
          {titles[kind || ''] ||
            'Your confirmation'}
        </h1>

        {context?.inquiry && (
          <div className="samplebar">
            <strong>
              {context.inquiry.projectTitle} ·{' '}
              {context.inquiry.builder}
            </strong>

            <p>
              {context.inquiry.description}
            </p>
          </div>
        )}

        {message ? (
          <div
            role="status"
            className="success"
            tabIndex={-1}
            ref={successNotice}
          >
            {message}
          </div>
        ) : (
          context && !needsNewLink && (
            <form
              className="form"
              onSubmit={submit}
              aria-busy={busy}
            >
              <fieldset
                disabled={busy}
                style={{
                  margin: 0,
                  padding: 0,
                  border: 0,
                }}
              >
                {kind === 'PASSWORD_RESET' && (
                  <>
                    <label htmlFor="new-password">
                      New password
                    </label>

                    <input
                      name="password"
                      id="new-password"
                      type="password"
                      autoComplete="new-password"
                      aria-describedby="confirmation-password-hint"
                      minLength={12}
                      maxLength={72}
                      required
                    />
                    <p id="confirmation-password-hint" className="muted">Use at least 12 characters. You can paste a password or use a password manager.</p>
                  </>
                )}

                {kind === 'REVIEW' && (
                  <ReviewFields
                    prefix="confirmation"
                  />
                )}

                {outcome && (
                  <p>
                    {kind === 'HIRE_CONFIRMATION'
                      ? 'Have you agreed to hire this builder for this request?'
                      : 'Has this engagement been completed as agreed?'}
                  </p>
                )}

                {kind === 'ACCOUNT_DELETION' && (
                  <p>
                    Closing your account signs you
                    out of every device and hides
                    your profile and showcases.
                    Engagement and moderation
                    records enter a retention
                    review. Ignore this email if
                    you did not request closure.
                  </p>
                )}

                <button
                  className={
                    kind === 'ACCOUNT_DELETION'
                      ? 'button danger'
                      : 'button primary'
                  }
                  value={
                    kind === 'ACCOUNT_DELETION'
                      ? 'DELETE'
                      : 'ACCEPT'
                  }
                  disabled={busy}
                >
                  {busy
                    ? 'Saving…'
                    : kind === 'ACCOUNT_DELETION'
                      ? 'Close my account'
                      : kind === 'REVIEW'
                        ? 'Submit review'
                        : 'Confirm'}
                </button>

                {outcome && (
                  <button
                    className="button"
                    value="REJECT"
                    disabled={busy}
                  >
                    Not yet —{' '}
                    {kind === 'HIRE_CONFIRMATION'
                      ? 'continue discussion'
                      : 'work is still in progress'}
                  </button>
                )}
              </fieldset>
            </form>
          )
        )}

        {!context && !error && (
          <p role="status">
            Checking your link…
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="error"
            tabIndex={-1}
            ref={errorNotice}
          >
            {error}
          </p>
        )}

        {canRetry && (
          <button
            type="button"
            className="button"
            onClick={() => void checkLink(token)}
          >
            Retry checking link
          </button>
        )}

        {needsNewLink && <section className="confirmation-recovery" aria-labelledby="confirmation-recovery">
          <h2 id="confirmation-recovery">Get a fresh link</h2>
          {kind==='ACCOUNT_DELETION'?<>
            <p>Sign in if needed, then open your account settings to request a fresh account closure link.</p>
            <Link href={accountLogin} className="button primary">Log in to account settings</Link>
          </>:kind==='PASSWORD_RESET'?<>
            <p>Request a new reset link for the email address you use to sign in.</p>
            <Link href="/login?reset=1" className="button primary">Request a new password reset</Link>
          </>:kind==='EMAIL_VERIFICATION'?<>
            <p>Sign in and resend the verification email from your workspace.</p>
            <Link href={accountLogin} className="button primary">Log in to resend verification</Link>
          </>:<>
            <p>For account verification, log in and choose Resend email in your workspace. For a password reset, request a new link.</p>
            <div className="policy-links">
              <Link href="/login" className="button primary">Log in to resend verification</Link>
              <Link href="/login?reset=1" className="button">Request a new password reset</Link>
            </div>
            <p>For an inquiry, reopen the original project and send a new brief if the confirmation window has expired.</p>
          </>}
        </section>}

        {message && kind === 'CLIENT_INQUIRY_CONFIRMATION' && <>
          <p>Sign in with the same verified email to chat with the builder once your request clears review.</p>
          <Link href="/workspace?tab=requests" className="button primary">View my requests</Link>
        </>}
        {message&&kind==='PASSWORD_RESET'&&context?.used&&<Link href="/login?reset=1" className="button">Request a new password reset</Link>}
        {message&&kind==='PASSWORD_RESET'&&!context?.used&&<Link href="/login" className="button primary">Log in with your new password</Link>}
        {message&&kind==='EMAIL_VERIFICATION'&&<Link href="/workspace" className="button primary">Continue to your workspace</Link>}

        <div
          className="policy-links"
          style={{ marginTop: 24 }}
        >
          <Link
            href="/workspace"
            className="link"
          >
            My workspace
          </Link>

          <Link
            href="/login"
            className="link"
          >
            Log in
          </Link>

          <Link
            href="/"
            className="link"
          >
            Explore projects
          </Link>
        </div>
      </div>
    </main>
  );
}
