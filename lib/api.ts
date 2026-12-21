export class ApiError extends Error {
 constructor(message:string,public code:string,public status:number,public requestId?:string,public fieldErrors:Record<string,string>={}){
  super(message+(requestId?' (reference '+requestId+')':''));
  this.name='ApiError';
 }
}

// Only the routing key is visible to JS. Authentication and MFA credentials
// stay in HttpOnly cookies, selected by the same-origin API proxy.
const tabStorageKey = 'getlancer.tab';
let currentTab: Promise<string> | undefined;
let activeKey: string | undefined;
let signedIn = false;

/** For native media elements rendered after a private API response. */
export function currentTabId() { return activeKey; }

function newTabKey() {
 const bytes = crypto.getRandomValues(new Uint8Array(16));
 return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

function holdTab(id: string, release?: () => void) {
 const storage = window.sessionStorage;
 storage.setItem(tabStorageKey, id);
 window.addEventListener('pagehide', event => {
  currentTab = undefined;
  activeKey = undefined;
  release?.();
  // A history snapshot could still contain private data after logout or
  // replacement of the account in this tab. Never resume it as the new user.
  if (event.persisted && signedIn) {
   document.documentElement.style.visibility = 'hidden';
   window.addEventListener('pageshow', () => window.location.reload(), {once: true});
  }
 }, {once: true});
 return id;
}

async function claimTab(): Promise<string> {
 const storage = window.sessionStorage;
 const saved = storage.getItem(tabStorageKey);
 const key = saved && /^[a-f0-9]{32}$/.test(saved) ? saved : newTabKey();
 const locks = window.navigator.locks;
 // A duplicate tab or an opened window can start with a copy of sessionStorage.
 // The active document owns the key until navigation, including across refresh.
 if (!locks) {
  let copy = false;
  try { copy = !!saved && window.opener?.sessionStorage.getItem(tabStorageKey) === saved; } catch { /* cross-origin opener */ }
  return holdTab(copy ? newTabKey() : key);
 }
 return new Promise<string>((resolve, reject) => {
  function claim(id: string) {
   void locks.request('getlancer.tab.' + id, {ifAvailable: true}, lock => {
    if (!lock) { claim(newTabKey()); return; }
    return new Promise<void>(release => resolve(holdTab(id, release)));
   }).catch(reject);
  }
  claim(key);
 });
}

export async function tabHeaders(init?: HeadersInit): Promise<Headers> {
 const headers = new Headers(init);
 if (typeof window !== 'undefined') {
  try {
   currentTab ??= claimTab();
   activeKey = await currentTab;
   headers.set('X-GetLancer-Tab', activeKey);
  } catch {
   currentTab = undefined;
   throw new ApiError('Allow site storage and reload this tab to sign in.','TAB_STORAGE_UNAVAILABLE',0);
  }
 }
 return headers;
}

/** Bind retained private state to its session actor; this header never selects an account. */
export function accountApi(accountId:string|null|undefined,path:string,init?:RequestInit):ReturnType<typeof api>;
export function accountApi<T>(accountId:string|null|undefined,path:string,init?:RequestInit):Promise<T>;
export function accountApi(accountId:string|null|undefined,path:string,init:RequestInit={}):ReturnType<typeof api>{
 if(!accountId)return Promise.reject(new ApiError('Reload your account before continuing.','ACCOUNT_CHANGED',401));
 const headers=new Headers(init.headers);headers.set('X-GetLancer-Account',accountId);
 return api(path,{...init,headers});
}

function fallbackMessage(status:number,mutation:boolean){
 if(status===401)return 'Your session has ended. Sign in to continue.';
 if(status===403)return 'You do not have permission to complete this action.';
 if(status===404)return 'This record is no longer available. Refresh the page to continue.';
 if(status===409)return 'This record has changed. Refresh its current status before trying again.';
 if(status===413)return 'This upload is too large. Choose a smaller file and try again.';
 if(status===429)return 'Too many requests. Please wait a moment before trying again.';
 if(status>=500&&mutation)return 'We could not confirm this change. Check the current record before retrying.';
 if(status>=500)return 'This service is temporarily unavailable. Please try loading it again.';
 return 'We could not complete that request. Check your details and try again.';
}
function record(value:unknown):value is Record<string,unknown>{return Boolean(value)&&typeof value==='object'&&!Array.isArray(value);}
function text(value:unknown,max:number){return typeof value==='string'&&value.trim()?value.trim().slice(0,max):undefined;}

export async function api(path:string,init:RequestInit={}){
 const headers=await tabHeaders(init.headers);
 if(!(init.body instanceof FormData)&&!headers.has('Content-Type'))headers.set('Content-Type','application/json');
 if(!headers.has('Accept'))headers.set('Accept','application/json');
 if(!headers.has('X-Requested-With'))headers.set('X-Requested-With','getlancer');
 const mutation=!['GET','HEAD','OPTIONS'].includes((init.method||'GET').toUpperCase());
 let response:Response;
 try{
  response=await fetch('/api/v1'+path,{...init,credentials:'same-origin',headers});
 }catch(error){
  // Navigation and intentionally cancelled reads must stay silent to callers.
  if(init.signal?.aborted||(error instanceof Error&&error.name==='AbortError'))throw error;
  throw new ApiError(mutation?'We could not confirm this change. Check your connection and the current record before retrying.':'We could not connect. Check your connection and try loading this page again.','NETWORK_ERROR',0);
 }
 if(response.ok&&[204,205].includes(response.status))return {};
 const headerReference=text(response.headers.get('X-Request-ID'),200);
 let body;
 try{body=await response.json();}
 catch(error){
  if(init.signal?.aborted||(error instanceof Error&&error.name==='AbortError'))throw error;
  if(response.ok)throw new ApiError('The server response could not be confirmed. Refresh the saved record before retrying.','INVALID_RESPONSE',502,headerReference);
  throw new ApiError(fallbackMessage(response.status,mutation),'REQUEST_FAILED',response.status,headerReference);
 }
 if(!response.ok){
  const detail=record(body)&&record(body.error)?body.error:{};
  const fields=record(detail.fieldErrors)?Object.fromEntries(Object.entries(detail.fieldErrors).filter(([key,value])=>key.length<=100&&typeof value==='string').slice(0,30).map(([key,value])=>[key,(value as string).slice(0,1000)])):{};
  // Domain failures (for example unconfirmed payments) carry essential recovery steps.
  // Unexpected/internal server failures must never expose diagnostic details.
  const internal=response.status===500||detail.code==='INTERNAL_ERROR'||(response.status>=500&&!text(detail.code,100));
  const message=internal?fallbackMessage(response.status,mutation):text(detail.message,1500)||fallbackMessage(response.status,mutation);
  throw new ApiError(message,text(detail.code,100)||'REQUEST_FAILED',response.status,text(detail.requestId,200)||headerReference,internal?{}:fields as Record<string,string>);
 }
 if(body===null||typeof body!=='object')throw new ApiError('The server response could not be confirmed. Refresh the saved record before retrying.','INVALID_RESPONSE',502,headerReference);
 if(path==='/me' && body.id) signedIn=true;
 return body;
}
