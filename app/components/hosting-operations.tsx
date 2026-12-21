
'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';

import {
  Card,
  CardContent,
  CardHeader,
} from '@/components/ui/card';

import {Badge} from '@/components/ui/badge';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import {api,ApiError,tabHeaders} from '@/lib/api';

import {
  hostingAttention,
  hostingBytes,
  hostingDate,
  hostingLabel,
  type HostedDemo,
  type HostingPage,
} from '@/lib/hosting';

import {Field,TeamForm} from './workspace-form';

import '@/app/hosting.css';

export default function HostingOperations({
  request=api,
  onDenied,
  reload,
  fallbackFocus,
}:{
  request?:typeof api;
  onDenied?:(problem:unknown)=>void;
  reload?:()=>Promise<boolean>;
  fallbackFocus:RefObject<HTMLHeadingElement|null>;
}){

  const [page,setPage]=useState<HostingPage<HostedDemo>|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [note,setNote]=useState('');

  const [dialog,setDialog]=useState<{
    record:HostedDemo;
    action:string;
  }|null>(null);

  const [downloads,setDownloads]=useState<Record<string,string>>({});
  const [epoch,setEpoch]=useState(0);

  const generation=useRef(0);
  const operation=useRef(0);
  const mounted=useRef(true);
  const opened=useRef(false);

  const opener=useRef<HTMLButtonElement>(null);
  const summary=useRef<HTMLParagraphElement>(null);

  const objectUrls=useRef(new Set<string>());

  const invalidateOperations=useCallback(()=>{
    generation.current++;
    operation.current++;

    for(const url of objectUrls.current){
      URL.revokeObjectURL(url);
    }

    objectUrls.current.clear();
  },[]);

  useEffect(()=>{
    mounted.current=true;

    return()=>{
      mounted.current=false;
      invalidateOperations();
    };
  },[invalidateOperations]);

  useEffect(()=>{
    if(error){
      summary.current?.focus();
    }
  },[error]);

  function clear(){
    for(const url of objectUrls.current){
      URL.revokeObjectURL(url);
    }

    objectUrls.current.clear();

    generation.current++;
    operation.current++;

    setPage(null);
    setDownloads({});
    setDialog(null);
    setNote('');
    setEpoch(value=>value+1);
    setBusy(false);

    opener.current=null;
  }

  async function load(
    number=page?.page||0,
    failureContext=''
  ){
    const run=++generation.current;

    setBusy(true);
    setError('');
    setNote('');

    try{
      const next:HostingPage<HostedDemo>=await request(
        '/admin/hosting?page='+number+'&size=12'
      );

      if(
        !mounted.current||
        run!==generation.current
      ){
        return false;
      }

      setPage(next);

      return true;

    }catch(problem){
      if(
        mounted.current&&
        run===generation.current
      ){
        clear();

        setError(
          (failureContext?failureContext+' ':'')+
          (problem as Error).message
        );
      }

      return false;

    }finally{
      if(
        mounted.current&&
        run===generation.current
      ){
        setBusy(false);
      }
    }
  }

  async function download(record:HostedDemo){
    const run=++generation.current;
    const op=++operation.current;

    setBusy(true);
    setError('');
    setNote('');

    try{
      const actor:{id:string}=await request('/me');

      if(
        !mounted.current||
        run!==generation.current||
        op!==operation.current||
        !opened.current
      ){
        return;
      }

      const response=await fetch(
        '/api/v1/admin/hosting/'+record.id+'/package',
        {
          credentials:'same-origin',
          headers:await tabHeaders({
            'X-Requested-With':'getlancer',
            'X-GetLancer-Account':actor.id
          })
        }
      );

      if(!response.ok){
        const body=await response.json().catch(()=>({}));

        throw new ApiError(
          body.error?.message||'Archive download failed.',
          body.error?.code||'DOWNLOAD_FAILED',
          response.status,
          body.error?.requestId
        );
      }

      if(
        !response.headers
          .get('Content-Type')
          ?.includes('application/zip')
      ){
        throw Error(
          'The archive response could not be verified. No file was saved.'
        );
      }

      const blob=await response.blob();

      if(blob.size>5*1024*1024){
        throw Error(
          'The archive exceeds the approved package limit. No file was saved.'
        );
      }

      const currentActor:{id:string}=await request('/me');

      if(currentActor.id!==actor.id){
        throw new ApiError(
          'Reload your account before downloading.',
          'ACCOUNT_CHANGED',
          401
        );
      }

      if(
        !mounted.current||
        run!==generation.current||
        op!==operation.current||
        !opened.current
      ){
        return;
      }

      const url=URL.createObjectURL(blob);
      const link=document.createElement('a');

      link.href=url;
      link.download='review-frontend-'+record.id+'.zip';

      objectUrls.current.add(url);

      link.click();

      setTimeout(()=>{
        URL.revokeObjectURL(url);
        objectUrls.current.delete(url);
      },1000);

      setDownloads(previous=>({
        ...previous,
        [record.id]:record.archiveSha256
      }));

      setNote(
        'ZIP downloaded for '+record.title+
        '. Inspect the actual archive and rights before recording review checks.'
      );

    }catch(problem){
      if(
        problem instanceof ApiError&&
        [401,403].includes(problem.status)
      ){
        onDenied?.(problem);
      }

      if(
        mounted.current&&
        run===generation.current
      ){
        if(
          problem instanceof ApiError&&
          [401,403].includes(problem.status)
        ){
          clear();
        }

        setError((problem as Error).message);
      }

    }finally{
      if(
        mounted.current&&
        op===operation.current
      ){
        setBusy(false);
      }
    }
  }

  function show(
    record:HostedDemo,
    action:string,
    button:HTMLButtonElement
  ){
    opener.current=button;

    setDialog({
      record,
      action
    });

    setError('');
  }

  function restoreFocus(event:Event){
    event.preventDefault();
    const button=opener.current;
    const target=button?.isConnected&&!button.disabled?button:summary.current??fallbackFocus.current;
    target?.focus();
  }

  async function save(data:Record<string,string>){
    if(
      !dialog||
      !page?.items.some(
        record=>record.id===dialog.record.id
      )
    ){
      return false;
    }

    const {record,action}=dialog;

    const run=++generation.current;
    const op=++operation.current;

    setBusy(true);
    setError('');
    setNote('');

    try{
      const body=action==='review'
        ?{
          action:data.action,
          reason:data.reason,
          rightsReviewed:data.rightsReviewed==='on',
          packageReviewed:data.packageReviewed==='on'
        }
        :{
          reason:data.reason
        };

      if(
        action==='review'&&
        downloads[record.id]!==record.archiveSha256
      ){
        throw Error(
          'Download and inspect this exact immutable archive before reviewing it.'
        );
      }

      await request(
        '/admin/hosting/'+record.id+'/'+action,
        {
          method:'POST',
          body:JSON.stringify(body)
        }
      );

      if(
        !mounted.current||
        run!==generation.current||
        op!==operation.current||
        !opened.current
      ){
        return false;
      }

      const refreshed=await load(
        page?.page||0,
        'The operator action may have been saved, but its refreshed status is unavailable. Retry to verify it.'
      );

      if(
        !mounted.current||
        op!==operation.current||
        !opened.current
      ){
        return false;
      }

      if(!refreshed){
        throw Error(
          'The operator action may have been saved, but its refreshed status is unavailable. Retry to verify the record.'
        );
      }

      setBusy(true);

      if(
        reload&&
        !await reload().catch(()=>false)
      ){
        if(
          mounted.current&&
          op===operation.current
        ){
          clear();

          setError(
            'The operator action was recorded, but your workspace could not be verified. Refresh your workspace before another decision.'
          );
        }

        return false;
      }

      if(
        !mounted.current||
        op!==operation.current
      ){
        return false;
      }

      setDialog(null);

      setNote(
        'Operator '+action+
        ' recorded and current hosting state refreshed.'
      );

      return true;

    }catch(problem){
      if(
        !mounted.current||
        op!==operation.current||
        !opened.current
      ){
        return false;
      }

      if(
        mounted.current&&
        op===operation.current
      ){
        if(
          problem instanceof ApiError&&
          [401,403].includes(problem.status)
        ){
          clear();

          setError(problem.message);

        }else{
          if(run===generation.current){
            setDialog(null);

            await load(
              page?.page||0,
              (problem as Error).message+
              ' Current status could not be confirmed after this response.'
            );
          }

          if(
            mounted.current&&
            op===operation.current
          ){
            setError((problem as Error).message);
          }
        }
      }

      throw problem;

    }finally{
      if(
        mounted.current&&
        op===operation.current
      ){
        setBusy(false);
      }
    }
  }

  return (
    <details
      className="panel hosting-operations"
      onToggle={event=>{
        opened.current=event.currentTarget.open;

        if(
          opened.current&&
          !page&&
          !busy
        ){
          void load(0);
        }

        if(!opened.current){
          clear();
        }
      }}
    >
      <summary>
        Hosted frontend review & recovery
      </summary>

      <p>
        Administrator MFA is required for every request.
        Download the actual immutable ZIP, inspect its
        static files and review the builder’s rights
        consent before approving. Publishing remains
        the builder’s separate action.
      </p>

      <button
        className="button"
        disabled={busy}
        onClick={()=>void load()}
      >
        Refresh hosting operations
      </button>

      {error&&(
        <p
          className="hosting-notice error"
          role="alert"
          tabIndex={-1}
          ref={summary}
        >
          {error}
        </p>
      )}

      {note&&(
        <p
          className="hosting-notice"
          role="status"
        >
          {note}
        </p>
      )}

      {page&&!page.items.length&&(
        <p>
          No hosted frontend records on this page.
        </p>
      )}

      <div className="hosting-operator-list">
        {page?.items.map(record=>(
          <Card key={record.id}>
            <CardHeader>
              <div>
                <h3>{record.title}</h3>

                <p>
                  {record.productTitle} · {record.version}
                </p>
              </div>

              <Badge variant="outline">
                {hostingLabel(record.status)}
                {' · '}
                {hostingLabel(record.deploymentState)}
              </Badge>
            </CardHeader>

            <CardContent>
              <p>
                {hostingBytes(record.sizeBytes)} compressed
                {' · '}
                {record.fileCount} files
                {' · '}
                {hostingLabel(record.desiredState)} intent
              </p>

              <dl className="hosting-details">
                <div>
                  <dt>Package ID</dt>
                  <dd>{record.id}</dd>
                </div>

                <div>
                  <dt>Archive SHA-256</dt>

                  <dd className="hosting-hash">
                    {record.archiveSha256}
                  </dd>
                </div>

                <div>
                  <dt>Deployment ID</dt>

                  <dd>
                    {record.deploymentId||'Not reserved'}
                  </dd>
                </div>

                <div>
                  <dt>Fixed expiry</dt>

                  <dd>
                    {hostingDate(record.expiresAt)}
                  </dd>
                </div>

                <div>
                  <dt>Rights consent</dt>

                  <dd>
                    {record.rightsConsentAt
                      ?hostingDate(record.rightsConsentAt)
                      :'Not recorded'}
                  </dd>
                </div>
              </dl>

              {record.reviewReason&&(
                <p>
                  Review reason: {record.reviewReason}
                </p>
              )}

              {hostingAttention(record)&&(
                <p className="hosting-notice">
                  Recovery needs attention. Reconcile the
                  existing deployment ID and frozen hashes.
                  Withdrawal denies access before deletion
                  is confirmed.
                </p>
              )}

              <div className="hosting-actions">
                <button
                  className="button"
                  disabled={busy}
                  onClick={()=>void download(record)}
                >
                  Download actual ZIP
                </button>

                {[
                  'PENDING',
                  'APPROVED',
                  'SUSPENDED'
                ].includes(record.status)&&(
                  <button
                    className="button primary"
                    disabled={
                      busy||
                      downloads[record.id]!==record.archiveSha256
                    }
                    onClick={event=>
                      show(
                        record,
                        'review',
                        event.currentTarget
                      )
                    }
                  >
                    Review package & rights
                  </button>
                )}

                {hostingAttention(record)&&(
                  <button
                    className="button"
                    disabled={busy}
                    onClick={event=>
                      show(
                        record,
                        'reconcile',
                        event.currentTarget
                      )
                    }
                  >
                    Reconcile same deployment
                  </button>
                )}

                {record.deploymentState!=='DELETED'&&(
                  <button
                    className="button"
                    disabled={busy}
                    onClick={event=>
                      show(
                        record,
                        'withdraw',
                        event.currentTarget
                      )
                    }
                  >
                    Withdraw hosted frontend
                  </button>
                )}
              </div>

              {[
                'PENDING',
                'APPROVED',
                'SUSPENDED'
              ].includes(record.status)&&
              downloads[record.id]!==record.archiveSha256&&(
                <p className="hosting-muted">
                  Download this exact archive to enable
                  the review form. Both review checkboxes
                  begin unchecked.
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {page&&(page.page>0||page.hasMore)&&(
        <nav
          className="hosting-pagination"
          aria-label="Hosting operation pages"
        >
          <button
            className="button"
            disabled={busy||page.page===0}
            onClick={()=>void load(page.page-1)}
          >
            Previous hosting records
          </button>

          <span>
            Page {page.page+1} of {page.totalPages}
          </span>

          <button
            className="button"
            disabled={busy||!page.hasMore}
            onClick={()=>void load(page.page+1)}
          >
            Next hosting records
          </button>
        </nav>
      )}

      <Dialog
        open={!!dialog}
        onOpenChange={open=>{
          if(!open&&!busy){
            setDialog(null);
          }
        }}
      >
        <DialogContent
          className="hosting-dialog"
          onEscapeKeyDown={event=>{
            if(busy){
              event.preventDefault();
            }
          }}
          onPointerDownOutside={event=>{
            if(busy){
              event.preventDefault();
            }
          }}
          onCloseAutoFocus={restoreFocus}
        >
          <DialogHeader>
            <DialogTitle>
              {dialog?.action==='review'
                ?'Review actual package & rights'
                :dialog?.action==='reconcile'
                  ?'Reconcile existing deployment'
                  :'Withdraw hosted frontend'}
            </DialogTitle>

            <DialogDescription>
              {dialog?.action==='review'
                ?'Record checks only after inspecting the downloaded ZIP. Approval is separate from publication and does not guarantee safety or ownership.'
                :'Use the fixed deployment ID. Record the evidence for this recovery or withdrawal; no new deployment is created.'}
            </DialogDescription>
          </DialogHeader>

          {dialog&&(
            <TeamForm
              key={
                dialog.record.id+
                '-'+
                dialog.action+
                '-'+
                epoch
              }
              busy={busy}
              pendingLabel="Recording operator action…"
              pendingMessage="Waiting for the operator action and refreshed hosting state…"
              successMessage="Operator action recorded. Review the current hosting and deployment state."
              label="Record operator decision"
              onSave={save}
            >
              <p>
                {dialog.record.title}
                {' · '}
                {dialog.record.version}
              </p>

              {dialog.action==='review'&&(
                <>
                  <Field
                    name="action"
                    label="Hosting review decision"
                    options={
                      dialog.record.status==='APPROVED'
                        ?[
                          {
                            value:'SUSPEND',
                            label:'Suspend approval and public access'
                          }
                        ]
                        :[
                          {
                            value:'APPROVE',
                            label:'Approve for separate builder publication'
                          },
                          {
                            value:'CHANGES_REQUESTED',
                            label:'Request package changes'
                          },
                          {
                            value:'REJECT',
                            label:'Reject package'
                          }
                        ]
                    }
                  />

                  <label className="hosting-consent">
                    <input
                      name="packageReviewed"
                      type="checkbox"
                      required
                    />

                    I downloaded and inspected this
                    exact immutable ZIP and its static files.
                  </label>

                  <label className="hosting-consent">
                    <input
                      name="rightsReviewed"
                      type="checkbox"
                      required
                    />

                    I reviewed the recorded rights
                    consent and supporting package evidence.
                  </label>
                </>
              )}

              <Field
                name="reason"
                label="Hosting evidence & decision reason"
                type="textarea"
                minLength={10}
                maxLength={2000}
              />
            </TeamForm>
          )}
        </DialogContent>
      </Dialog>
    </details>
  );
}
