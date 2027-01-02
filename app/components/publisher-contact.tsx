'use client';

import {useState} from 'react';
import {Mail} from 'lucide-react';
import {Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger} from '@/components/ui/dialog';
import type {Product} from '@/lib/catalog';
import {profileAvatarUrl} from '@/lib/profile-avatar';
import ProfileAvatar from './profile-avatar';
import {InquiryForm} from './forms';
import {OpenChat, useMessaging} from './project-messaging';
import './publisher-contact.css';

type Listing = Product & {builderAvatarUrl?: string};

export function ContactHeading({product, sample}: {product: Listing; sample?: string}) {
  return <div className="contact-heading">
    <ProfileAvatar name={product.builder} src={profileAvatarUrl(product.builderAvatarUrl)}/>
    <div>
      <DialogTitle>Connect with {product.builder}</DialogTitle>
      <DialogDescription>Inspired by {product.title}{sample && <> · Demo as {sample}</>}</DialogDescription>
    </div>
  </div>;
}

export default function PublisherContact({product, profile = false}: {product: Listing; profile?: boolean}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const dock = useMessaging();
  const existing = dock?.projects.find(item => item.productId === product.id);
  const requestType = profile ? 'NEW_BUILD' : 'SIMILAR_BUILD';
  const href = '/inquiry?' + new URLSearchParams({product: product.slug, requestType});
  return <>
    {existing && <OpenChat room={existing.room} label="Continue chat"/>}
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogTrigger asChild>
        <a className="button primary contact-action" href={href} onClick={event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            event.stopPropagation();
            return;
          }
          event.preventDefault();
          setOpen(true);
        }}>
          <Mail size={17} aria-hidden="true"/>{existing ? 'New request' : 'Get in touch'}
        </a>
      </DialogTrigger>
      <DialogContent className="contact-dialog" showCloseButton={!busy}
        onInteractOutside={event => event.preventDefault()}>
        <ContactHeading product={product}/>
        <InquiryForm initialProduct={product} initialRequestType={requestType} compact onBusy={setBusy}/>
      </DialogContent>
    </Dialog>
  </>;
}
