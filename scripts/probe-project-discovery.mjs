import {pathToFileURL} from 'node:url';

export async function probeProjectDiscovery(origin, query=''){
  const target=new URL(origin);
  const localHttp=target.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(target.hostname);
  if((target.protocol!=='https:'&&!localHttp)||target.username||target.password||target.pathname!=='/'||target.search||target.hash)
    throw new Error('Supply the getLancer origin, using HTTPS or local HTTP.');
  if(query)target.searchParams.set('q',query.slice(0,200));

  const response=await fetch(target,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error('Project discovery returned HTTP '+response.status+'.');
  const html=await response.text();
  const collection=/<section\b[^>]*\bid="project-collection"[^>]*>/i.exec(html)?.[0];
  const state=collection&&/\bdata-catalog-state="(ready|empty|unavailable)"/.exec(collection)?.[1];
  if(state!=='ready'&&state!=='empty')throw new Error('Project discovery did not render an available collection.');
  return state;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const state=await probeProjectDiscovery(process.argv[2],process.argv[3]);
    console.log('Project discovery rendered: '+state);
  }catch(error){
    console.error(error instanceof TypeError?'Project discovery could not be reached.':error.message);
    process.exitCode=1;
  }
}
