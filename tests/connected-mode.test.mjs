import assert from 'node:assert/strict';
import test, {before, after} from 'node:test';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import worker from './helpers/built-worker.mjs';

// An HTTP fixture for the frontend contract only. Java/PostgreSQL and SMTP/S3
// behavior are verified separately by Maven integration tests and Docker CI.
const previous={APP_ENV:process.env.APP_ENV,BACKEND_URL:process.env.BACKEND_URL,DEMO_MODE:process.env.DEMO_MODE};
const env={ASSETS:{fetch:async()=>new Response('Not found',{status:404})}};
const ctx={waitUntil(){},passThroughOnException(){}};
let failure=false;
let catalogueFailure=0;
let items=[];
const requests=[];
const server=createServer((req,res)=>{
  requests.push(req.url);
  res.setHeader('Content-Type','application/json');
  if(failure){res.writeHead(503);res.end(JSON.stringify({error:{code:'SERVICE_UNAVAILABLE',message:'Unavailable'}}));return;}
  if(req.url.startsWith('/api/v1/products?')){
    if(catalogueFailure){
      res.writeHead(catalogueFailure,{'X-Request-ID':'catalogue-fixture-reference'});
      res.end(JSON.stringify(catalogueFailure===200?{items:null,totalItems:0,totalPages:0}:{error:{message:'Private upstream diagnostic'}}));
      return;
    }
    const query=new URL(req.url,'http://127.0.0.1').searchParams.get('q')?.toLowerCase();
    const matches=query?items.filter(item=>item.title.toLowerCase().includes(query)):items;
    res.end(JSON.stringify({items:matches,totalItems:matches.length,totalPages:matches.length?1:0}));
  }
  else if(req.url==='/api/v1/college-projects/bookmark-project')res.end(JSON.stringify({id:'actual-project',education:{}}));
  else if(req.url==='/api/v1/education-releases/10000000-0000-4000-8000-000000000001/source-offer')res.end(JSON.stringify({release:{productId:'a-different-project'}}));
  else if(req.url==='/api/v1/auth/providers')res.end(JSON.stringify({google:false,github:false}));
  else {res.writeHead(req.url==='/api/v1/me'?401:404);res.end(JSON.stringify({error:{code:'NOT_FOUND',message:'Not found'}}));}
});
before(async()=>{
  server.listen(0,'127.0.0.1');await once(server,'listening');
  process.env.BACKEND_URL=`http://127.0.0.1:${server.address().port}`;
  process.env.APP_ENV='test';
  process.env.DEMO_MODE='true'; // A flag retained from the cloud preview must not hide real services.
});
after(async()=>{
  for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
});
async function page(path,method='GET'){const r=await worker.fetch(new Request('https://app.example.test'+path,{method,headers:{accept:'text/html'}}),env,ctx);return {r,html:await r.text()};}
const noDemo=html=>assert.doesNotMatch(html,/Stockroom|Booklane|Leah Morgan|Northstar Studio|Demo workspace|Interactive team preview|Trust &amp; availability preview|href="\/preview\//);
function renderedError({r,html}){
  // A streamed response can commit HTTP 200 before RSC reports its error.
  const chunks=[...html.matchAll(/(?:__VINEXT_RSC_CHUNKS__\.push|\.rsc\.push)\((.*?)\)<\/script>/gs)].map(m=>JSON.parse(m[1])).join('');
  assert.ok(r.status>=500 || /^\w+:E\{.*"digest":/m.test(chunks) || /"error":"\$Z/.test(chunks),'An API failure must reach the error boundary.');
}

test('connected empty catalog stays empty and never substitutes sample products',async()=>{
  const {r,html}=await page('/');assert.equal(r.status,200);noDemo(html);
  assert.ok(html.includes('data-catalog-state="empty"'));
  assert.equal((html.match(/<article[^>]*class="paper-project"/g)||[]).length,0);
  assert.ok(requests.some(path=>path.startsWith('/api/v1/products?')));
  assert.match(html,/href="\/workspace"/);
});

const actualProduct={id:'real-id',slug:'actual-build',title:'Actual Builder Product',summary:'A database-backed listing',description:'Delivered software',category:'Inventory',technology:'React',builder:'Actual Builder',builderSlug:'actual-builder',projectType:'SAAS',availability:'AVAILABLE_NOW',contribution:'Built the product',approvalStatus:'APPROVED',lifecycleStatus:'ACTIVE',visibility:'PUBLIC',availableForSimilarWork:true,updatedAt:'2026-09-30T00:00:00Z'};

test('connected discovery features API products with or without unrelated URL parameters',async()=>{
  items=[actualProduct];
  try{
    for(const path of ['/','/?utm_source=test']){
      const start=requests.length;
      const {r,html}=await page(path);
      assert.equal(r.status,200);
      assert.match(html,/aria-label="Featured project demos"/);
      assert.match(html,/Actual Builder Product/);
      noDemo(html);
      assert.equal(requests.slice(start).filter(url=>url.startsWith('/api/v1/products?')).length,1,path);
    }
  }finally{items=[];}
});

test('connected project search uses one catalogue request and renders only matching products',async()=>{
  items=[actualProduct,{...actualProduct,id:'metrics-id',slug:'metrics-console',title:'Observability Dashboard'}];
  try{
    const start=requests.length;
    const {r,html}=await page('/?q=observability');
    assert.equal(r.status,200);
    const catalogueRequests=requests.slice(start).filter(url=>url.startsWith('/api/v1/products?'));
    assert.deepEqual(catalogueRequests.map(url=>new URL(url,'http://127.0.0.1').searchParams.get('q')),['observability']);
    assert.match(html,/Observability Dashboard/);
    assert.doesNotMatch(html,/Actual Builder Product|aria-label="Featured project demos"/);
    assert.ok(html.includes('data-catalog-state="ready"'));
    assert.ok(html.includes('/products/metrics-console?from=q%3Dobservability%26sort%3Drelevance'));
    noDemo(html);
  }finally{items=[];}
});

test('connected search preserves filters and shows a correlated retry for bad responses',async()=>{
  for(const status of [200,404,429,503]){
    catalogueFailure=status;
    try{
      const {html}=await page('/?q=observability&technology=React');
      assert.ok(html.includes('data-catalog-state="unavailable"'),String(status));
      assert.ok(html.includes('Try loading again'));
      assert.ok(html.includes('catalogue-fixture-reference'));
      assert.ok(html.includes('observability'));
      assert.ok(!html.includes('No projects found.'));
      assert.ok(!html.includes('Private upstream diagnostic'));
      noDemo(html);
    }finally{catalogueFailure=0;}
  }
});

test('configured backend failures produce errors, never demo listings or fake accounts',async()=>{
  failure=true;
  try{
    const home=await page('/');assert.ok(home.html.includes('data-catalog-state="unavailable"'));noDemo(home.html);
    const account=await page('/api/v1/me');assert.equal(account.r.status,503);assert.equal(JSON.parse(account.html).error.code,'SERVICE_UNAVAILABLE');
    const project=await page('/products/stockroom');renderedError(project);assert.doesNotMatch(project.html,/Illustrative project/);
  }finally{failure=false;}
});

test('every declared connected preview redirect preserves its HTTP contract for GET and HEAD',async()=>{
  const routes=[];
  for(const entry of readdirSync('app/preview',{withFileTypes:true})){
    const file='app/preview/'+entry.name+'/page.tsx';if(!entry.isDirectory()||!existsSync(file))continue;
    const source=readFileSync(file,'utf8');if(!/\bredirect\s*\(/.test(source))continue;
    const targets=[...source.matchAll(/\bredirect\(\s*['"]([^'"]+)['"]\s*\)/g)];
    assert.equal(targets.length,1,file+' must declare one fixed connected destination');
    routes.push(['/preview/'+entry.name,targets[0][1]]);
  }
  assert.ok(routes.length>0,'The page inventory must not silently lose every redirect');
  for(const [path,target] of routes)for(const method of ['GET','HEAD']){
    const {r,html}=await page(path,method);assert.equal(r.status,307,method+' '+path);assert.equal(new URL(r.headers.get('location'),'https://app.example.test').pathname,target);noDemo(html);assert.equal(html,'');
  }
});

test('real login and team pages do not offer a sample-mode escape on API errors',async()=>{
  for(const path of ['/login','/signup','/teams','/workspace/teams','/workspace/business','/workspace/delivery']){const {r,html}=await page(path);assert.equal(r.status,200,path);noDemo(html);assert.doesNotMatch(html,/Try the sample workspace|Try the interactive team preview|Interactive business preview|Meridian Labs|Inventory approval delivery|Sample delivery/);}
  const auth=await page('/api/v1/auth/providers');assert.equal(auth.r.status,200);assert.deepEqual(JSON.parse(auth.html),{google:false,github:false});
});

test('connected historical binding rejects another real project and never falls back on API failure',async()=>{
 const path='/college-projects/bookmark-project?release=10000000-0000-4000-8000-000000000001';
 const denied=await page(path);assert.equal(denied.r.status,404);assert.doesNotMatch(denied.html,/Exactly what you receive/);
 failure=true;
 try{const unavailable=await page(path);assert.equal(unavailable.r.status,503);noDemo(unavailable.html);}finally{failure=false;}
});
