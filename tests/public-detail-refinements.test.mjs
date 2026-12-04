import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import test, {after, before} from 'node:test';
import worker from './helpers/built-worker.mjs';

const origin = 'https://marketplace.example.test';
const demoUrl = 'https://demo.example.test/inventory';
const project = {
  id:'published-id', slug:'published-project', title:'Stock review', summary:'Inventory software', description:'Proof for a published project',
  category:'Inventory', technology:'React', projectType:'SAAS', builder:'Jordan Builder', builderSlug:'jordan-builder',
  availability:'AVAILABLE_NOW', contribution:'Built the reorder workflow', approvalStatus:'APPROVED', lifecycleStatus:'ACTIVE',
  visibility:'PUBLIC', availableForSimilarWork:true, updatedAt:'2026-11-27T12:00:00Z',
  imageUrl:'/api/v1/media/proof', liveUrl:demoUrl, demoCheckedAt:'2026-11-27T14:00:00Z',
};
const requests = [];
let demoHealth = 'REACHABLE';
let portfolioTitle = project.title;
let unavailableComponents = true;
const previous = {APP_ENV:process.env.APP_ENV, BACKEND_URL:process.env.BACKEND_URL, DEMO_MODE:process.env.DEMO_MODE};
const server = createServer((req, res) => {
  const url = new URL(req.url, origin);
  requests.push(url);
  function json(body, status=200) {res.writeHead(status, {'Content-Type':'application/json'});res.end(JSON.stringify(body));}
  if (url.pathname === '/api/v1/products/' + project.slug) {
    const item = {...project, title:portfolioTitle, demoHealth};
    if (demoHealth === 'NO_LINK') delete item.liveUrl;
    return json(item);
  }
  if (url.pathname === '/api/v1/products/' + project.slug + '/similar-builders') return json({items:[]});
  if (url.pathname === '/api/v1/products') {
    assert.equal(url.searchParams.get('builder'), project.builderSlug);
    const page = Number(url.searchParams.get('page') || 0);
    return json({items:page ? [{...project, id:'previous', slug:'previous', title:'Earlier public work'}] : [project], totalItems:13, totalPages:2});
  }
  if (url.pathname === '/api/v1/builders/' + project.builderSlug) {
    return json({id:'builder-id',displayName:project.builder,headline:'Independent software builder',bio:'Designs tools for retail teams',availabilityStatus:'AVAILABLE_NOW'});
  }
  if (url.pathname === '/api/v1/builders/' + project.builderSlug + '/reviews') {
    return json({items:[],page:0,size:20,hasMore:false});
  }
  if (url.pathname === '/api/v1/components') {
    return unavailableComponents ? json({},503) : json({items:[],totalItems:0,page:0,size:12,totalPages:0,hasMore:false});
  }
  if (url.pathname === '/api/v1/college-projects') {
    return json({items:[{...project,id:'college-id',slug:'study-work',title:'Student portfolio',education:{language:'React'}}],totalItems:2,hasMore:true});
  }
  return json({},404);
});

before(async () => {
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  process.env.APP_ENV = 'test';
  process.env.BACKEND_URL = `http://127.0.0.1:${server.address().port}`;
  process.env.DEMO_MODE = 'false';
});
after(async () => {
  for (const [key,value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
});

async function page(path) {
  const response = await worker.fetch(new Request(origin + path,{headers:{accept:'text/html'}}));
  const html = (await response.text()).replaceAll('<!-- -->','');
  return {status:response.status,html};
}
function callCount(since,path) {
  return requests.slice(since).filter(url=>url.pathname===path).length;
}

test('product detail shares one read with metadata and clears it at the next request', async () => {
  const path = '/products/' + project.slug;
  const start = requests.length;
  const first = await page(path);
  assert.equal(first.status,200);
  assert.equal(callCount(start,'/api/v1'+path),1);
  assert.match(first.html,/<title>Stock review/);
  try {
    portfolioTitle = 'Updated project title';
    const next = await page(path);
    assert.match(next.html,/<title>Updated project title/);
    assert.equal(callCount(start,'/api/v1'+path),2);
  } finally {portfolioTitle = project.title;}
});

test('project proof precedes contact and a blocked demo has no outbound action', async () => {
  try {
    for (const [health,label] of [
      ['REACHABLE','Demo reachable'], ['UNREACHABLE','Demo did not respond'], ['UNKNOWN','Demo not recently checked'],
      ['BLOCKED','Live demo unavailable'], ['NO_LINK','No external demo linked'],
    ]) {
      demoHealth = health;
      const {html} = await page('/products/' + project.slug);
      assert.ok(html.indexOf('id="project-proof-title"') >= 0);
      assert.ok(html.indexOf('id="project-proof-title"') < html.indexOf('id="project-builder-name"'));
      assert.match(html,new RegExp(label));
      const outbound = /<a\b[^>]*href="https:\/\/demo\.example\.test\/inventory"/;
      if (health === 'BLOCKED' || health === 'NO_LINK') assert.doesNotMatch(html,outbound);
      else assert.match(html,outbound);
      if (health === 'BLOCKED') assert.match(html,/href="\/report\?productSlug=published-project"/);
    }
  } finally {demoHealth = 'REACHABLE';}
});

test('the project return link only preserves normalized marketplace filters', async () => {
  const path = '/products/' + project.slug;
  const from = new URLSearchParams({from:'q=inventory&technology=React&page=2&sort=updated&extra=ignored'});
  const filtered = await page(path+'?'+from);
  assert.match(filtered.html,/href="\/\?q=inventory&amp;technology=React&amp;sort=updated&amp;page=2#project-collection"/);
  assert.match(filtered.html,/Back to results/);
  for (const suffix of ['', '?from=extra%3Dignored', '?from=q%3Dfirst&from=q%3Dsecond']) {
    const direct = await page(path+suffix);
    assert.doesNotMatch(direct.html,/Back to results/);
  }
});

test('the builder retains public work and healthy sections when one contribution feed is down', async () => {
  const path = '/builders/' + project.builderSlug;
  const start = requests.length;
  const {status,html} = await page(path);
  assert.equal(status,200);
  assert.equal(callCount(start,'/api/v1'+path),1);
  assert.match(html,/<h1>Jordan Builder<\/h1>/);
  assert.match(html,/Stock review/);
  assert.match(html,/Retry component contributions/);
  assert.match(html,/Student portfolio/);
  assert.match(html,/href="\/college-projects\?builder=jordan-builder"/);
  assert.match(html,/href="\/builders\/jordan-builder\?page=1#selected-work"/);
  try {
    unavailableComponents = false;
    const next = await page(path+'?page=1');
    assert.match(next.html,/Earlier public work/);
    assert.doesNotMatch(next.html,/Retry component contributions/);
    assert.match(next.html,/Page 2 of 2/);
    assert.equal(callCount(start,'/api/v1'+path),2);
  } finally {unavailableComponents = true;}
});
