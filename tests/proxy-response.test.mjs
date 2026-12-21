import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import test from 'node:test';

// Load the actual handler with only its environment-origin lookup substituted.
const source=stripTypeScriptTypes(readFileSync(new URL('../app/api/v1/[...path]/route.ts',import.meta.url),'utf8').replace("import { backendOrigin } from '@/lib/server';","const backendOrigin = async () => 'http://backend.test';"),{mode:'transform'});
const {GET,POST}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

test('catalogue proxy preserves server timing while retaining its response header boundary',async t=>{
 const original=globalThis.fetch;
 t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async(url,init)=>{
  assert.equal(url,'http://backend.test/api/v1/components?page=0&size=20');
  assert.equal(init.redirect,'manual');
  return Response.json({items:[],totalItems:10000},{headers:{'Server-Timing':'app;dur=12.345','X-Request-ID':'support-id','Retry-After':'2','X-Internal-Host':'private-host','Access-Control-Allow-Origin':'*','Cache-Control':'public,max-age=3600'}});
 };
 const response=await GET(new Request('https://app.test/api/v1/components?page=0&size=20'),{params:Promise.resolve({path:['components']})});
 assert.equal(response.status,200);
 assert.equal(response.headers.get('server-timing'),'app;dur=12.345');
 assert.equal(response.headers.get('x-request-id'),'support-id');
 assert.equal(response.headers.get('retry-after'),'2');
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal(response.headers.get('x-content-type-options'),'nosniff');
 assert.equal(response.headers.has('x-internal-host'),false);
 assert.equal(response.headers.has('access-control-allow-origin'),false);
 assert.deepEqual(await response.json(),{items:[],totalItems:10000});
});

test('proxy forwards the expected-account assertion without forwarding arbitrary client authority headers',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async(_url,init)=>{assert.equal(init.headers.get('X-GetLancer-Account'),'00000000-0000-4000-8000-000000000001');assert.equal(init.headers.get('Cookie'),'gl_session=dummy');assert.equal(init.headers.has('X-User-ID'),false);assert.equal(init.headers.has('Authorization'),false);return Response.json({items:[]});};
 const response=await GET(new Request('https://app.test/api/v1/me/saved-products',{headers:{Cookie:'gl_session=dummy','X-GetLancer-Account':'00000000-0000-4000-8000-000000000001','X-User-ID':'forged','Authorization':'forged'}}),{params:Promise.resolve({path:['me','saved-products']})});
 assert.equal(response.status,200);
});

test('proxy preserves a present empty account assertion for backend rejection',async t=>{
 const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
 globalThis.fetch=async(_url,init)=>{
  assert.equal(init.headers.has('X-GetLancer-Account'),true);
  assert.equal(init.headers.get('X-GetLancer-Account'),'');
  return Response.json({error:{code:'UNAUTHENTICATED',message:'Account assertion rejected.'}},{status:401});
 };
 for(const value of ['', '   ']){
  const response=await GET(new Request('https://app.test/api/v1/me/saved-products',{headers:{Cookie:'gl_session=dummy','X-GetLancer-Account':value}}),{params:Promise.resolve({path:['me','saved-products']})});
  assert.equal(response.status,401);
 }
});

const firstTab='a'.repeat(32), secondTab='b'.repeat(32);
const flags='Path=/; Secure; HttpOnly; SameSite=Lax';

// Both tabs send the same browser cookies. Only the proxy may choose which
// credentials reach the backend, including when a login rotates a session.
function proxyClient(t){
 const upstream=t.mock.method(globalThis,'fetch');
 return async (path,{tab,cookie,dest,site,reply=Response.json({}),method=path.startsWith('auth/')&&!path.includes('/callback')?'POST':'GET'}={})=>{
  upstream.mock.resetCalls();
  upstream.mock.mockImplementation(()=>Promise.resolve(reply));
  const headers=new Headers({Origin:'https://app.test','X-Requested-With':'getlancer'});
  if(tab!==undefined)headers.set('X-GetLancer-Tab',tab);
  if(dest)headers.set('Sec-Fetch-Dest',dest);
  if(site)headers.set('Sec-Fetch-Site',site);
  if(cookie)headers.set('Cookie',cookie);
  const request=new Request('https://app.test/api/v1/'+path,{method,headers});
  const response=await (method==='GET'?GET:POST)(request,{params:Promise.resolve({path:path.split('?')[0].split('/')})});
  const forwarded=upstream.mock.calls[0]?.arguments[1].headers;
  if(forwarded)assert.equal(forwarded.has('X-GetLancer-Tab'),false);
  return {response,cookie:forwarded?.get('Cookie')??'',set:response.headers.getSetCookie(),calls:upstream.mock.callCount(),url:upstream.mock.calls[0]?.arguments[0]};
 };
}

test('login, admin MFA and logout can only rotate the initiating tab',async t=>{
 const send=proxyClient(t);
 const reply=(...cookies)=>Response.json({},{headers:cookies.map(cookie=>['Set-Cookie',cookie+'; '+flags])});
 const login=await send('auth/login',{tab:firstTab,reply:reply('__Host-gl_session=member')});
 assert.deepEqual(login.set,[`__Host-gl_session_${firstTab}=member; ${flags}`]);
 const member=login.set[0].split(';')[0];
 const challenge=await send('auth/login',{tab:secondTab,cookie:member,
  reply:reply('__Host-gl_session=; Max-Age=0','__Host-gl_mfa=challenge; Max-Age=300')});
 assert.equal(challenge.cookie,'');
 assert.deepEqual(challenge.set,[`__Host-gl_session_${secondTab}=; Max-Age=0; ${flags}`,`__Host-gl_mfa_${secondTab}=challenge; Max-Age=300; ${flags}`]);
 const shared=member+'; '+challenge.set[1].split(';')[0];
 assert.equal((await send('me',{tab:firstTab,cookie:shared})).cookie,'__Host-gl_session=member');
 const mfa=await send('auth/login/mfa',{tab:secondTab,cookie:shared,
  reply:reply('__Host-gl_session=admin; Max-Age=3600','__Host-gl_mfa=; Max-Age=0')});
 assert.equal(mfa.cookie,'__Host-gl_mfa=challenge');
 assert.deepEqual(mfa.set,[`__Host-gl_session_${secondTab}=admin; Max-Age=3600; ${flags}`,`__Host-gl_mfa_${secondTab}=; Max-Age=0; ${flags}`]);
 const cookie=member+'; '+mfa.set[0].split(';')[0];
 assert.equal((await send('me',{tab:firstTab,cookie})).cookie,'__Host-gl_session=member');
 assert.equal((await send('me',{tab:secondTab,cookie})).cookie,'__Host-gl_session=admin');
 const exit=await send('auth/logout',{tab:secondTab,cookie,reply:reply('__Host-gl_mfa=; Max-Age=0','__Host-gl_session=; Max-Age=0')});
 assert.equal(exit.cookie,'__Host-gl_session=admin');
 assert.deepEqual(exit.set,[`__Host-gl_mfa_${secondTab}=; Max-Age=0; ${flags}`,`__Host-gl_session_${secondTab}=; Max-Age=0; ${flags}`]);
 assert.equal((await send('me',{tab:firstTab,cookie:member})).cookie,'__Host-gl_session=member');
 assert.equal((await send('me',{tab:secondTab,cookie:member})).cookie,'');
});

test('an invalid, duplicate or unknown tab cannot fall back to another session',async t=>{
 const send=proxyClient(t);
 const cookie=`gl_session=legacy; gl_session_${firstTab}=member; gl_mfa_${firstTab}=pending`;
 for(const tab of ['',firstTab.slice(1),firstTab.toUpperCase(),'x'.repeat(32),firstTab+', '+secondTab]){
  const result=await send('me',{tab,cookie});
  assert.equal(result.response.status,400);
  assert.equal(result.calls,0);
 }
 const unknown=await send('me',{tab:secondTab,cookie});
 assert.equal(unknown.calls,1);
 assert.equal(unknown.cookie,'');
 assert.equal((await send('me',{cookie})).cookie,'gl_session=legacy');
 assert.equal((await send('me',{cookie,dest:'document'})).cookie,'');
 assert.equal((await send('me',{cookie,dest:'empty'})).cookie,'');
 const local=await send('me',{tab:firstTab,cookie:`gl_session=legacy; gl_session_${firstTab}=member; gl_session_${secondTab}=admin`});
 assert.equal(local.cookie,'gl_session=member');
});

test('only media and profile avatar reads can route by query, and the tab never reaches the backend URL',async t=>{
 const send=proxyClient(t);
 const cookie=`gl_session_${firstTab}=member; gl_session_${secondTab}=admin`;
 for(const resource of ['media','profile-avatars']){
  const path=`${resource}/file?gl_tab=${firstTab}`;
  const result=await send(path+'&v=2',{cookie,dest:'image',site:'same-origin'});
  assert.equal(result.cookie,'gl_session=member');
  assert.equal((await send(path,{cookie,dest:'video',site:'same-origin'})).cookie,'gl_session=member');
  assert.equal((await send(resource+'/file',{cookie:'gl_session=old; '+cookie,dest:'image'})).cookie,'');
  assert.equal(result.url,`http://backend.test/api/v1/${resource}/file?v=2`);
  for(const invalid of [
   await send(path,{cookie,dest:'document',site:'same-origin'}),
   await send(path,{cookie,dest:'iframe'}),
   await send(path,{cookie,dest:'image',site:'cross-site'}),
   await send(path,{cookie,method:'POST'}),
   await send(path,{cookie,tab:secondTab}),
   await send(path+'&gl_tab='+firstTab,{cookie}),
   await send(`${resource}/file?gl_tab=bad`,{cookie}),
   await send(`${resource}/file/details?gl_tab=${firstTab}`,{cookie}),
  ]){
   assert.equal(invalid.response.status,400);
   assert.equal(invalid.calls,0);
  }
 }
 for(const route of ['me','me/export','auth/logout']){
  const invalid=await send(route+'?gl_tab='+firstTab,{cookie});
  assert.equal(invalid.response.status,400);
  assert.equal(invalid.calls,0);
 }
});

for(const [provider,name,endpoint] of [
 ['google','__Host-gl_oauth','https://accounts.google.com/o/oauth2/v2/auth'],
 ['github','__Host-gl_github_oauth','https://github.com/login/oauth/authorize'],
]){
 test(`${provider} callback binds a headerless redirect to the unique initiating state`,async t=>{
  const send=proxyClient(t);
  const state='A'.repeat(43),other='B'.repeat(43),token='_'.repeat(43);
  const authorizationUrl=endpoint+'?state='+state;
  const start=await send(`auth/${provider}/start`,{tab:secondTab,reply:Response.json({authorizationUrl},{
   headers:{'Set-Cookie':`${name}=${token}; Max-Age=600; ${flags}`},
  })});
  assert.deepEqual(start.set,[`${name}_${secondTab}=${state}.${token}; Max-Age=600; ${flags}`]);
  assert.deepEqual(await start.response.json(),{authorizationUrl});
  const pending=start.set[0].split(';')[0];
  const cookie=`__Host-gl_session_${firstTab}=member; ${name}_${firstTab}=${other}.${token}; ${pending}`;
  const path=`auth/${provider}/callback?state=${state}&code=code`;
  const reply=new Response(null,{status:303,headers:[
   ['Location','/workspace'],['Set-Cookie',`${name}=; Max-Age=0; ${flags}`],['Set-Cookie',`__Host-gl_session=new; ${flags}`],
  ]});
  const callback=await send(path,{cookie,reply});
  assert.equal(callback.cookie,`${name}=${token}`);
  assert.equal(callback.response.status,303);
  assert.equal(callback.response.headers.get('Location'),'/workspace');
  assert.deepEqual(callback.set,[`${name}_${secondTab}=; Max-Age=0; ${flags}`,`__Host-gl_session_${secondTab}=new; ${flags}`]);
  assert.equal((await send(path,{cookie:cookie.replace(other,state)})).cookie,'');
  assert.equal((await send(path+'&state='+other,{cookie})).cookie,'');
  assert.equal((await send(path.replace(state,'C'.repeat(43)),{cookie})).cookie,'');
  assert.equal((await send(path.replace(provider,provider==='google'?'github':'google'),{cookie})).cookie,'');
 });
}
