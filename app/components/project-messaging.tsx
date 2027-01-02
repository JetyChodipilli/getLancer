'use client';

import {createContext, useContext, useState, type ReactNode, type Dispatch, type SetStateAction} from 'react';
import {MessageCircle} from 'lucide-react';

type Messaging = {
  email: string;
  displayName?: string;
  projects: {room: string; productId?: string}[];
  open: (room: string) => void;
};

// The authenticated dock owns all messages, attachments and drafts. Pages only
// get a way to focus an eligible conversation in that same dock.
const MessagingContext = createContext<Messaging | null>(null);
const RegisterContext = createContext<Dispatch<SetStateAction<Messaging | null>> | null>(null);
export const useMessaging = () => useContext(MessagingContext);
export const useRegisterMessaging = () => useContext(RegisterContext);

export function MessagingProvider({children}: {children: ReactNode}) {
  const [dock, register] = useState<Messaging | null>(null);
  return <RegisterContext.Provider value={register}>
    <MessagingContext.Provider value={dock}>{children}</MessagingContext.Provider>
  </RegisterContext.Provider>;
}

export function OpenChat({room, label = 'Open chat'}: {room: string; label?: string}) {
  const dock = useMessaging();
  if (!dock) return null;
  return <button type="button" className="button" onClick={() => dock.open(room)}>
    <MessageCircle size={16} aria-hidden="true"/>{label}
  </button>;
}
