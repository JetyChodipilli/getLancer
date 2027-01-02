'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  FolderOpen,
  LockKeyhole,
  Maximize2,
  MessageCircle,
  Minimize2,
  Minus,
  Paperclip,
  Search,
  SendHorizontal,
  X,
} from 'lucide-react';
import { accountApi, ApiError, tabHeaders } from '@/lib/api';

import ChatBrief, {type Brief} from './chat-brief';
import {useRegisterMessaging} from './project-messaging';

type Room = { productId?: string; room: string; project: string; peer: string; unread: number };
type Message = {
  seq: number;
  mine: boolean;
  body: string;
  sender: string;
  sent: string;
  reference?: number;
  filename?: string;
  bytes?: number;
};
type History = { brief?: Brief; messages: Message[]; typing: boolean };
type Draft = {
  text: string;
  file?: File | { name: string; size: number; seq: number };
  nonce?: string;
  pending?: boolean;
  error?: string;
};
const base = '/chat/rooms';
const privateRoom = (r: Room) => r.room.startsWith('internal-');
const refCode = (r: Room) => '#' + r.room.split('-')[1].toUpperCase();
const size = (n: number) =>
  n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.ceil(n / 1024)) + ' KB';
const denied = (e: unknown) => e instanceof ApiError && [401, 403, 404].includes(e.status);
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Please retry.');
const blank: Draft = { text: '' };

export default function ChatDock({ account, email = '', displayName }: { account: string; email?: string; displayName?: string }) {
  const register = useRegisterMessaging();
  const [requested, setRequested] = useState('');
  const recipient = useRef<HTMLButtonElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [rooms, setRooms] = useState<Room[]>([]),
    [opened, setOpened] = useState<string[]>([]),
    [panel, setPanel] = useState(''),
    [wide, setWide] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}),
    [warning, setWarning] = useState(''),
    [query, setQuery] = useState(''),
    [ready, setReady] = useState(false);
  const [pages, setPages] = useState(1),
    [more, setMore] = useState(false),
    [revision, setRevision] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const active = rooms.find((r) => r.room === panel);
  const activeKey = active?.room;
  const total = rooms.reduce((sum, r) => sum + Number(r.unread), 0);
  const refresh = useCallback(() => setRevision((v) => v + 1), []);
  const close = useCallback((room: string) => {
    setOpened((old) => old.filter((x) => x !== room));
    setPanel((old) => (old === room ? 'inbox' : old));
  }, []);
  const forget = useCallback(
    (room: string) => {
      close(room);
      setDrafts((d) => {
        const copy = { ...d };
        delete copy[room];
        return copy;
      });
      setRooms((old) => old.filter((r) => r.room !== room));
      refresh();
    },
    [close, refresh],
  );
  const open = useCallback((key: string) => {
    setUnavailable(false);
    setPanel(key);
    setOpened((prev) => [key, ...prev.filter((x) => x !== key)].slice(0, 3));
  }, []);
  const openProject = useCallback((key: string) => {
    setRequested(key);
    open(key);
    refresh();
  }, [open, refresh]);
  useEffect(() => {
    register?.({email, displayName, projects: rooms.filter(r => !!r.productId), open: openProject});
    return () => register?.(null);
  }, [register, email, displayName, rooms, openProject]);
  useEffect(() => {
    if (requested && panel === requested && activeKey) recipient.current?.focus();
  }, [requested, panel, activeKey]);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function sync() {
      try {
        if (document.hidden) return;
        const result: Room[] = [];
        for (let page = 0; page < pages; page++) {
          const list = await accountApi<Room[]>(account, base + '?offset=' + page * 50 +
            (requested ? '&inquiryId=' + encodeURIComponent(requested.slice(8)) : ''), {
            signal: controller.signal,
          });
          result.push(...list.slice(0, 50));
          if (list.length <= 50 || page === pages - 1) {
            if (!controller.signal.aborted) setMore(list.length > 50);
            break;
          }
        }
        if (controller.signal.aborted) return;
        const available = new Map(result.map((r) => [r.room, r]));
        setRooms([...available.values()]);
        if (requested && panel === requested && !available.has(requested)) {
          setUnavailable(true);
          setRequested('');
        }
        setWarning('');
        setReady(true);
        setOpened((old) => old.filter((key) => available.has(key)));
        setPanel((old) => (old && old !== 'inbox' && !available.has(old) ? 'inbox' : old));
        setDrafts((old) =>
          Object.fromEntries(Object.entries(old).filter(([key]) => available.has(key))),
        );
      } catch (e) {
        if (controller.signal.aborted) return;
        if (denied(e)) {
          setRooms([]);
          setOpened([]);
          setDrafts({});
          setPanel('');
        }
        setWarning(errorText(e));
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(sync, panel ? 12000 : 45000);
      }
    }
    void sync();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [account, pages, panel, revision, requested]);
  useEffect(() => {
    function resume() {
      if (!document.hidden) refresh();
    }
    document.addEventListener('visibilitychange', resume);
    return () => document.removeEventListener('visibilitychange', resume);
  }, [refresh]);
  function minimize() {
    setUnavailable(false);
    setPanel('');
    trigger.current?.focus();
  }
  function update(key: string, d: Draft) {
    setDrafts((prev) => ({ ...prev, [key]: d }));
  }
  async function send(key: string) {
    const d = drafts[key];
    if (!d || d.pending || (!d.text.trim() && !d.file)) return;
    if (!globalThis.crypto?.randomUUID) {
      update(key, {...d, error: 'Open getLancer over a secure connection to send messages.'});
      return;
    }
    const nonce = d.nonce || crypto.randomUUID();
    update(key, { ...d, nonce, pending: true, error: '' });
    try {
      let body: FormData | string;
      if (d.file instanceof File) {
        body = new FormData();
        body.append('file', d.file);
        body.append('nonce', nonce);
        body.append('caption', d.text);
      } else
        body = JSON.stringify({ nonce, body: d.text.trim() || d.file?.name, reference: d.file?.seq });
      await accountApi(account, base + '/' + key + (d.file instanceof File ? '/files' : '/messages'), {
        method: 'POST',
        body,
      });
      update(key, blank);
      refresh();
    } catch (e) {
      if (denied(e)) forget(key);
      else update(key, { ...d, nonce, pending: false, error: errorText(e) });
    }
  }
  const filtered = rooms.filter((r) =>
    [r.peer, r.project, refCode(r), privateRoom(r) ? 'team' : '']
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <aside
      className={'gl-chat' + (wide ? ' gl-wide' : '')}
      aria-label="Project messaging"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && panel) {
          e.preventDefault();
          minimize();
        }
      }}
    >
      {panel && (
        <section className="gl-window" aria-label={active?.peer || 'Conversations'}>
          <div className="gl-head">
            {active && (
              <button ref={recipient} aria-label="All conversations" onClick={() => setPanel('inbox')}>
                <ArrowLeft />
              </button>
            )}
            {active && <span className={'gl-avatar' + (privateRoom(active) ? ' gl-lock' : '')} aria-hidden="true">
              {privateRoom(active) ? <LockKeyhole/> : active.peer.slice(0, 1).toUpperCase()}
            </span>}
            <div className="gl-grow">
              <strong>{active?.peer || 'Messages'}</strong>
              <small>{active ? active.project + ' · ' + refCode(active) : 'Projects and teams'}</small>
            </div>
            <button
              className="gl-resize"
              aria-label={wide ? 'Restore chat' : 'Maximize chat'}
              onClick={() => setWide(!wide)}
            >
              {wide ? <Minimize2 /> : <Maximize2 />}
            </button>
            <button aria-label="Minimize chat" onClick={minimize}>
              <Minus />
            </button>
            <button
              aria-label="Close chat"
              onClick={() => {
                if (active) close(active.room);
                minimize();
              }}
            >
              <X />
            </button>
          </div>
          {unavailable && <div className="gl-fail" role="status">This chat is no longer available.</div>}
          {warning && (
            <button className="gl-fail" onClick={refresh}>
              {warning} Retry
            </button>
          )}
          {requested && panel === requested && !active ? (
            <div role="status" className="gl-empty">{warning ? 'Could not open the conversation.' : 'Opening conversation…'}</div>
          ) : active ? (
            <Thread
              key={active.room}
              account={account}
              room={active}
              draft={drafts[panel] || blank}
              change={(d) => update(panel, d)}
              submit={() => void send(panel)}
              forget={forget}
              revision={revision}
              refresh={refresh}
            />
          ) : (
            <>
              <label className="gl-search">
                <Search />
                <input
                  aria-label="Search conversations"
                  placeholder="Find a person, project or request"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <div className="gl-list">
                {filtered.map((r) => (
                  <button className="gl-room" key={r.room} onClick={() => open(r.room)}>
                    <span className={'gl-avatar' + (privateRoom(r) ? ' gl-lock' : '')}>
                      {privateRoom(r) ? <LockKeyhole /> : r.peer.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="gl-grow">
                      <strong>{r.peer}</strong>
                      <small>
                        {privateRoom(r) ? 'Team only · ' : ''}
                        {r.project} · {refCode(r)}
                      </small>
                      {drafts[r.room]?.nonce || drafts[r.room]?.text || drafts[r.room]?.file ? (
                        <small>Draft</small>
                      ) : null}
                    </span>
                    {r.unread > 0 && <b>{r.unread}</b>}
                  </button>
                ))}
                {!filtered.length && !warning && (
                  <div className="gl-empty">
                    {!ready
                      ? 'Loading conversations…'
                      : query
                        ? 'No matching conversations.'
                        : 'Confirmed project inquiries with a verified account and team leads will appear here.'}
                  </div>
                )}
                {more && <button onClick={() => setPages((p) => p + 1)}>Load more conversations</button>}
              </div>
            </>
          )}
        </section>
      )}
      <div className="gl-tray">
        {opened.map((key) => {
          const r = rooms.find((x) => x.room === key);
          return r ? (
            <button
              className="gl-chip"
              key={key}
              aria-pressed={panel === key}
              onClick={() => (panel === key ? minimize() : open(key))}
            >
              {privateRoom(r) && <LockKeyhole />}
              <span className="gl-grow">
                <strong>{r.peer}</strong>
                <small>{refCode(r)}</small>
              </span>
              {r.unread > 0 && <b>{r.unread}</b>}
            </button>
          ) : null;
        })}
        <button
          className="gl-launch"
          ref={trigger}
          aria-label={'Messages, ' + total + ' unread'}
          aria-expanded={!!panel}
          onClick={() => (panel === 'inbox' ? minimize() : setPanel('inbox'))}
        >
          <MessageCircle />
          <span>Messages</span>
          {total > 0 && <b>{total}</b>}
        </button>
      </div>
    </aside>
  );
}

type ThreadProps = {
  room: Room;
  account: string;
  draft: Draft;
  change: (d: Draft) => void;
  submit: () => void;
  forget: (key: string) => void;
  revision: number;
  refresh: () => void;
};
function Thread({ room, account, draft, change, submit, forget, revision, refresh }: ThreadProps) {
  const [files, setFiles] = useState(false),
    [q, setQ] = useState(''),
    [items, setItems] = useState<Message[]>([]),
    [brief, setBrief] = useState<Brief>(),
    [typing, setTyping] = useState(false),
    [error, setError] = useState(''),
    [more, setMore] = useState(false),
    [loading, setLoading] = useState(true);
  const list = useRef<HTMLDivElement>(null),
    picker = useRef<HTMLInputElement>(null),
    lastTyped = useRef(0),
    seen = useRef(0),
    bottom = useRef(true);
  const path = base + '/' + room.room;
  const internal = privateRoom(room);
  const source = path + (files ? '/files?q=' + encodeURIComponent(q) : '');
  const generation = useRef(0);
  function resetView(archive: boolean, search: string) {
    if (archive === files && search === q) return;
    setItems([]);
    setLoading(true);
    setMore(false);
    setTyping(false);
    bottom.current = true;
    setFiles(archive);
    setQ(search);
    setError('');
  }
  useEffect(() => {
    const run = ++generation.current;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function load() {
      try {
        if (document.hidden) return;
        const data = await accountApi<History | Message[]>(account, source, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const page = Array.isArray(data) ? data : data.messages;
        if (!Array.isArray(data)) setBrief(data.brief);
        setTyping(!Array.isArray(data) && data.typing);
        setItems((old) => {
          const first = page[49]?.seq;
          const prior = first ? old.filter((m) => m.seq < first) : [];
          return [...page.slice(0, 50), ...prior];
        });
        if (page.length < 51 || loading) setMore(page.length > 50);
        setLoading(false);
        setError('');
        if (!files && bottom.current && page[0] && page[0].seq > seen.current && document.hasFocus()) {
          await accountApi(account, path + '/seen', {
            method: 'POST',
            body: JSON.stringify({ seq: page[0].seq }),
            signal: controller.signal,
          });
          seen.current = page[0].seq;
          if (room.unread) refresh();
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          if (denied(e)) forget(room.room);
          else setError(errorText(e));
        }
      } finally {
        if (run === generation.current && !controller.signal.aborted && !files)
          timer = setTimeout(load, 3500);
      }
    }
    timer = setTimeout(load, files ? 250 : 0);
    return () => {
      generation.current = run + 1;
      controller.abort();
      clearTimeout(timer);
    };
  }, [source, files, path, account, room.room, room.unread, revision, forget, refresh, loading]);
  useEffect(() => {
    if (!files && bottom.current && list.current) {
      list.current.scrollTop = items.length ? list.current.scrollHeight : 0;
    }
  }, [items, files]);
  async function older() {
    const run = generation.current,
      el = list.current,
      oldHeight = el?.scrollHeight || 0;
    try {
      const data = await accountApi<History | Message[]>(
        account,
        source + (files ? '&' : '?') + 'before=' + items.at(-1)?.seq,
      );
      if (run !== generation.current) return;
      const page = Array.isArray(data) ? data : data.messages;
      bottom.current = false;
      setItems((prev) => [...new Map([...prev, ...page.slice(0, 50)].map((m) => [m.seq, m])).values()]);
      setMore(page.length > 50);
      if (!files && el)
        requestAnimationFrame(() => {
          el.scrollTop += el.scrollHeight - oldHeight;
        });
    } catch (e) {
      if (denied(e)) forget(room.room);
      else setError(errorText(e));
    }
  }
  async function download(m: Message) {
    try {
      const headers = await tabHeaders({
        'X-GetLancer-Account': account,
        'X-Requested-With': 'getlancer',
      });
      const response = await fetch('/api/v1' + path + '/files/' + m.seq, { headers, cache: 'no-store' });
      if ([401, 403, 404].includes(response.status)) {
        forget(room.room);
        return;
      }
      if (!response.ok || !response.headers.get('content-type')?.startsWith('application/octet-stream'))
        throw Error();
      const url = URL.createObjectURL(await response.blob()),
        a = document.createElement('a');
      a.href = url;
      a.download = m.filename!;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      setError('File unavailable. Try downloading again.');
    }
  }
  function edit(text: string) {
    change({ text, file: draft.file });
    if (text.trim() && Date.now() - lastTyped.current > 4000) {
      lastTyped.current = Date.now();
      void accountApi(account, path + '/typing', { method: 'POST' }).catch((e) => {
        if (denied(e)) forget(room.room);
      });
    }
  }
  const earlier = more && items.length > 0 && (
    <button className="gl-earlier" onClick={older}>
      Load older {files ? 'files' : 'messages'}
    </button>
  );
  return (
    <>
      <div className="gl-tabs">
        <button aria-pressed={!files} onClick={() => resetView(false, '')}>
          <MessageCircle />
          Chat
        </button>
        <button aria-pressed={files} onClick={() => resetView(true, q)}>
          <FolderOpen />
          Files
        </button>
        <span className={internal ? 'gl-private' : ''}>{internal ? 'Team only' : room.room.startsWith('project-') ? 'Project chat' : 'Customer chat'}</span>
      </div>
      {files && (
        <label className="gl-search">
          <Search />
          <input
            maxLength={160}
            aria-label="Search files"
            placeholder="Filename or caption"
            value={q}
            onChange={(e) => resetView(true, e.target.value)}
          />
        </label>
      )}
      {error && (
        <button className="gl-fail" onClick={refresh}>
          {error} Retry
        </button>
      )}
      <div
        className="gl-feed"
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          bottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 42;
        }}
      >
        {!files && brief && <ChatBrief brief={brief} expanded={!items.length}/>}
        {!files && earlier}
        {!items.length && !error && (files || !brief) && (
          <div className="gl-empty">
            {loading
              ? 'Loading…'
              : files
                ? q
                  ? 'No matching files.'
                  : 'Shared files will appear here.'
                : internal
                  ? 'Start a private team discussion.'
                  : 'Start the conversation about ' + room.project + '.'}
          </div>
        )}
        {(files ? items : [...items].reverse()).map((m) => (
          <div key={m.seq} className={files ? 'gl-record' : m.mine ? 'gl-msg gl-mine' : 'gl-msg'}>
            <small>
              {m.mine ? 'You' : brief ? room.peer : m.sender} ·{' '}
              {new Date(m.sent).toLocaleString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}
            </small>
            {m.filename && (
              <button className="gl-file" onClick={() => void download(m)}>
                <FileText />
                <span className="gl-grow">
                  <strong>{m.filename}</strong>
                  <small>
                    {m.reference ? 'Referenced · ' : ''}
                    {size(m.bytes!)} · Download
                  </small>
                </span>
                <Download />
              </button>
            )}
            {files && m.filename && (
              <button
                className="gl-earlier"
                disabled={draft.pending || !!draft.file}
                onClick={() => {
                  change({ text: draft.text, file: { name: m.filename!, size: m.bytes!, seq: m.seq } });
                  resetView(false, '');
                }}
              >
                Reference in chat
              </button>
            )}
            {m.body !== m.filename && <div className="gl-body">{m.body}</div>}
          </div>
        ))}
        {files && earlier}
      </div>
      {!files && (
        <form
          className="gl-compose"
          onSubmit={(e) => {
            e.preventDefault();
            bottom.current = true;
            submit();
          }}
        >
          <small aria-live="polite">
            {draft.pending ? 'Sending…' : typing ? 'Someone is typing…' : internal ? 'Private to this team' : 'To ' + room.peer}
          </small>
          {draft.error && (
            <div role="alert" className="gl-fail">
              {draft.error}
            </div>
          )}
          {draft.file && (
            <button
              type="button"
              disabled={draft.pending}
              className="gl-file"
              aria-label="Remove attachment"
              onClick={() => change({ text: draft.text })}
            >
              <FileText />
              <span className="gl-grow">
                <strong>{draft.file.name}</strong>
                <small>{size(draft.file.size)}</small>
              </span>
              <X />
            </button>
          )}
          <div className="gl-input">
            <input
              type="file"
              hidden
              ref={picker}
              accept=".png,.jpg,.jpeg,.pdf,.docx,.txt"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (
                  !file.size ||
                  file.size > 5242880 ||
                  !/[.](png|jpe?g|pdf|docx|txt)$/i.test(file.name)
                )
                  change({
                    text: draft.text,
                    error: 'Choose a PNG, JPEG, PDF, DOCX or TXT up to 5 MB.',
                  });
                else change({ text: draft.text, file });
              }}
            />
            <button
              type="button"
              disabled={draft.pending}
              title="PNG, JPEG, PDF, DOCX or TXT · 5 MB"
              aria-label="Attach a file"
              onClick={() => picker.current?.click()}
            >
              <Paperclip />
            </button>
            <textarea
              rows={2}
              maxLength={2000}
              aria-label="Message"
              placeholder={
                draft.file ? 'Add a caption…' : internal ? 'Write a team note…' : 'Write a message…'
              }
              readOnly={draft.pending}
              value={draft.text}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button
              className="gl-send"
              aria-label={draft.pending ? 'Sending' : 'Send message'}
              disabled={draft.pending || (!draft.text.trim() && !draft.file)}
            >
              <SendHorizontal />
            </button>
          </div>
        </form>
      )}
    </>
  );
}
