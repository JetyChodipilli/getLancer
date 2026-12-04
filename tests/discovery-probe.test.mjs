import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import test from 'node:test';
import {probeProjectDiscovery} from '../scripts/probe-project-discovery.mjs';

test('the rendered discovery probe distinguishes empty results from streamed failures',async()=>{
 let state='ready',status=200,requestedQuery='';
 const server=createServer((request,response)=>{
  requestedQuery=new URL(request.url,'http://localhost').searchParams.get('q')||'';
  response.writeHead(status,{'Content-Type':'text/html'});
  response.end(state==='missing'?'<main>Loading projects</main>'
   :'<section id="project-collection" data-catalog-state="'+state+'"></section>');
 });
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 try{
  assert.equal(await probeProjectDiscovery(origin,'synthetic inventory'),'ready');
  assert.equal(requestedQuery,'synthetic inventory');
  state='empty';
  assert.equal(await probeProjectDiscovery(origin),'empty');
  state='unavailable';
  await assert.rejects(probeProjectDiscovery(origin),/available collection/);
  state='missing';
  await assert.rejects(probeProjectDiscovery(origin),/available collection/);
  status=503;
  await assert.rejects(probeProjectDiscovery(origin),/HTTP 503/);
  await assert.rejects(probeProjectDiscovery('http://remote.invalid'),/HTTPS or local HTTP/);
  await assert.rejects(probeProjectDiscovery(origin+'/account'),/Supply the getLancer origin/);
 }finally{
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
 }
});
