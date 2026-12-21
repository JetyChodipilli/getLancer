import { backendOrigin } from '@/lib/server';
const MAX_BODY = 6 * 1024 * 1024;
const tabKey = /^[a-f0-9]{32}$/;
const oauthState = /^[A-Za-z0-9_-]{43}$/;
const authPair = /^((?:__Host-)?(gl_session|gl_mfa|gl_oauth|gl_github_oauth))(?:_([a-f0-9]{32}))?=([^;]*)$/;

// A tab key chooses a cookie namespace, never a user. Java still authenticates
// the opaque credential and checks the expected account on private actions.
function tabCookies(request: Request, path: string[], url: URL) {
  let tab = request.headers.get('X-GetLancer-Tab');
  const asset = request.method === 'GET' && path.length === 2 && ['media','profile-avatars'].includes(path[0]);
  const destination = request.headers.get('sec-fetch-dest');
  if (url.searchParams.has('gl_tab')) {
    const tags = url.searchParams.getAll('gl_tab');
    const site = request.headers.get('sec-fetch-site');
    // A private image/video tag may select the tab. A pasted URL, iframe or
    // cross-site embed must never open the original tab's private attachment.
    if (!asset || (destination !== null && !['image','video'].includes(destination))
        || (site !== null && site !== 'same-origin')
        || tags.length !== 1 || (tab !== null && tab !== tags[0])) return null;
    tab = tags[0];
    url.searchParams.delete('gl_tab');
  }
  if (tab !== null && !tabKey.test(tab)) return null;
  const pairs = (request.headers.get('cookie') ?? '').split(';')
    .map(part => authPair.exec(part.trim())).filter(match => match !== null);
  const provider = path[1] === 'google' ? 'gl_oauth' : 'gl_github_oauth';
  const oauth = path.length === 3 && path[0] === 'auth' && ['google','github'].includes(path[1]);
  const callback = oauth && path[2] === 'callback';
  // Direct API clients retain their original cookie contract. An unscoped
  // browser request must not pick up a login left over from before the update.
  if (!callback && tab === null && (destination !== null || request.headers.has('sec-fetch-mode'))) {
    return {tab: null, cookie: '', start: false};
  }
  const state = url.searchParams.get('state') ?? '';
  if (callback) {
    // Provider navigations cannot set a custom header. Match only the exact
    // state and provider stored in the short-lived HttpOnly start cookie.
    const matching = pairs.filter(([, , name, key, value]) =>
      key && name === provider && value.startsWith(state + '.'));
    if (!oauthState.test(state) || url.searchParams.getAll('state').length !== 1 || matching.length > 1) {
      return {tab: null, cookie: '', start: false};
    }
    tab = matching[0]?.[3] ?? null;
  }
  const selected: string[] = [];
  for (const [, canonical, name, key, value] of pairs) {
    if ((key ?? null) !== tab) continue;
    if (name === 'gl_session' || name === 'gl_mfa') selected.push(canonical + '=' + value);
    else if (callback && name === provider && (!tab || value.startsWith(state + '.'))) {
      selected.push(canonical + '=' + (tab ? value.slice(state.length + 1) : value));
    }
  }
  return {tab, cookie: selected.join('; '), start: oauth && path[2] === 'start'};
}

async function relayCookies(response: Response, result: Headers, tab: string | null, start: boolean) {
  const cookies = response.headers.getSetCookie();
  let state = '';
  if (tab && start && response.ok && cookies.length) {
    const body = await response.clone().json() as {authorizationUrl: string};
    state = new URL(body.authorizationUrl).searchParams.get('state') ?? '';
    if (!oauthState.test(state)) throw new Error('Invalid sign-in state');
  }
  for (const cookie of cookies) {
    if (!tab) { result.append('Set-Cookie', cookie); continue; }
    const end = cookie.indexOf(';');
    const pair = authPair.exec(end < 0 ? cookie : cookie.slice(0, end));
    if (!pair || pair[3]) continue;
    const [, canonical, name, , value] = pair;
    const prefix = value && state && name.endsWith('oauth') ? state + '.' : '';
    // Keep Secure, HttpOnly, SameSite, Path and expiry/deletion unchanged.
    result.append('Set-Cookie', canonical + '_' + tab + '=' + prefix + value + (end < 0 ? '' : cookie.slice(end)));
  }
}

async function readBody(request: Request, cap = MAX_BODY) {
  if (Number(request.headers.get('content-length') || 0) > cap) throw new RangeError('Request too large');
  const reader = request.body?.getReader();
  if (!reader) return undefined;
  let size = 0; const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const {done, value} = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > cap) { await reader.cancel(); throw new RangeError('Request too large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}
async function proxy(req: Request, {params}: {params: Promise<{path: string[]}>}) {
  const requestId=crypto.randomUUID();
  function reject(status:number,code:string,message:string){
    if(status>=500&&code!=='BACKEND_NOT_CONFIGURED')console.error('api_proxy_failed',{status,code,reference:requestId});
    return Response.json({error:{code,message,requestId}},{status,headers:{'X-Request-ID':requestId,'Cache-Control':'no-store'}});
  }
  const origin = await backendOrigin();
  if (!origin) return reject(503,'BACKEND_NOT_CONFIGURED','Account and inquiry services are not available in this design preview.');
  const {path} = await params; const url = new URL(req.url);
  if (!['GET','HEAD'].includes(req.method) && (req.headers.get('origin') !== url.origin || req.headers.get('x-requested-with') !== 'getlancer')) return reject(403,'FORBIDDEN','Invalid request origin.');
  const headers = new Headers({'Content-Type': req.headers.get('content-type') || 'application/json', 'X-Requested-With': 'getlancer', 'Origin': url.origin});
  // Trust only the platform-supplied client address; never relay X-Forwarded-For.
  let proxySecret=process.env.BACKEND_PROXY_SECRET;
  try{const {env}=await import('cloudflare:workers');proxySecret=(env as {BACKEND_PROXY_SECRET?:string}).BACKEND_PROXY_SECRET||proxySecret}catch{}
  const clientIp=req.headers.get('cf-connecting-ip');
  if(proxySecret){headers.set('X-GetLancer-Proxy',proxySecret);headers.set('X-GetLancer-Request-ID',requestId);if(clientIp&&/^[0-9a-fA-F:.]{3,45}$/.test(clientIp))headers.set('X-GetLancer-Client-IP',clientIp)}
  const session = tabCookies(req, path, url);
  if (!session) return reject(400,'VALIDATION_ERROR','Invalid tab. Reload this page to continue.');
  if (session.cookie) headers.set('cookie', session.cookie);
  for (const key of ['idempotency-key', 'x-getlancer-account']) { const value = req.headers.get(key); if (value || (key === 'x-getlancer-account' && value !== null)) headers.set(key, value); }
  const mediaRequest=req.method==='GET'&&path.length===2&&path[0]==='media';
  if(mediaRequest){
    const range=req.headers.get('range');
    if(range&&/^bytes=(?:[0-9]{1,12}-[0-9]{0,12}|-[0-9]{1,12})$/.test(range))headers.set('Range',range);
  }
  if (req.method === 'GET' && path.length === 3 && path[0] === 'lab-runs' && path[2] === 'events') {
    const cursor = req.headers.get('last-event-id');
    if (cursor && !/^[0-9]{1,18}$/.test(cursor)) return reject(400,'VALIDATION_ERROR','Invalid event cursor.');
    if (cursor) headers.set('Last-Event-ID', cursor);
    headers.set('Accept', 'text/event-stream');
  }
  try {
    const response = await fetch(origin + '/api/v1/' + path.map(encodeURIComponent).join('/') + url.search, {
      method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : await readBody(req, path[0] === 'lab-runs' ? 65536 : MAX_BODY),
      redirect: 'manual', signal: AbortSignal.timeout(20000),
    });
    const result = new Headers({'Content-Type': response.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
    await relayCookies(response, result, session.tab, session.start);
    for (const key of ['retry-after','x-request-id','content-disposition','server-timing']) { const value = response.headers.get(key); if (value) result.set(key,value); }
    if(mediaRequest)for(const key of ['accept-ranges','content-range','content-length']){
      const value=response.headers.get(key);
      if(value)result.set(key,value);
    }
    // Only the OAuth callback may redirect, and only to these app-owned destinations.
    const location=response.headers.get('location');
    if(['auth/google/callback','auth/github/callback'].includes(path.join('/'))&&response.status===303&&location&&/^\/(?:workspace|(?:login|signup)\?auth_error=[a-z_]+(?:&provider=github)?)$/.test(location))result.set('Location',location);
    return new Response(response.body, {status: response.status, headers: result});
  } catch (error) {
    if(error instanceof RangeError)return reject(413,'PAYLOAD_TOO_LARGE',path[0]==='lab-runs'?'Lab requests must fit within 64 KiB.':'Choose a file smaller than 5 MB.');
    return reject(503,'SERVICE_UNAVAILABLE','The marketplace is temporarily unavailable. Please try again.');
  }
}
export {proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE};
