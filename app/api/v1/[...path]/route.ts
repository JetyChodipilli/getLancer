import { backendOrigin } from '@/lib/server';
const MAX_BODY = 6 * 1024 * 1024;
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
  for (const key of ['cookie', 'idempotency-key', 'x-getlancer-account']) { const value = req.headers.get(key); if (value || (key === 'x-getlancer-account' && value !== null)) headers.set(key, value); }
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
    for (const cookie of response.headers.getSetCookie()) result.append('Set-Cookie', cookie);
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
