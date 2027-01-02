'use client';

import {useEffect, useRef, useState} from 'react';
import {SendHorizontal} from 'lucide-react';
import type {DemoRequest} from '@/lib/demo-state';
import ChatBrief from '@/app/components/chat-brief';
import './sample-conversation.css';

export default function SampleConversation({request, actor, peer, send}: {
  request: DemoRequest;
  actor: string;
  peer: string;
  send: (text: string) => boolean;
}) {
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const messages = request.messages ?? [];
  useEffect(() => {
    if (log.current && messages.length) log.current.scrollTop = log.current.scrollHeight;
  }, [messages.length]);

  return <section className="sample-conversation" aria-label={'Demo chat with ' + peer}>
    <div ref={log} className="gl-feed">
      <ChatBrief brief={{...request, mine: actor === request.clientId}} expanded={!messages.length}/>
      <div role="log" aria-label="Demo messages">
        {messages.map((message, index) => <div key={index}
          className={message.sender === actor ? 'gl-msg gl-mine' : 'gl-msg'}>
          <small>{message.sender === actor ? 'You' : peer} · {new Date(message.at).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'})}</small>
          <div className="gl-body">{message.body}</div>
        </div>)}
      </div>
    </div>
    <form className="gl-input" onSubmit={event => {
      event.preventDefault();
      if (draft.trim() && send(draft)) setDraft('');
    }}>
      <textarea rows={2} maxLength={2000} value={draft} onChange={e => setDraft(e.target.value)}
        aria-label="Message" placeholder={'Message ' + peer + '…'} onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}/>
      <button className="button primary" aria-label="Send message" disabled={!draft.trim()}>
        <SendHorizontal size={18} aria-hidden="true"/>
      </button>
    </form>
  </section>;
}
