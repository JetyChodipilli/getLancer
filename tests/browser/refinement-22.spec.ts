import {expect,test,type Locator,type Page} from '@playwright/test';
import {createServer} from 'node:http';
import {examples} from '../../lib/catalog';
import {filterExamples,parseFilters} from '../../lib/discovery';
import {createBuiltWorker} from '../../scripts/worker-runtime.mjs';

async function openProject(page:Page,project:Locator) {
 const observedPosition='refinement-22:observed-scroll';
 await page.evaluate(()=>document.fonts.ready);
 await project.evaluate((link,key)=>{
  link.scrollIntoView({block:'center',behavior:'instant'});
  sessionStorage.removeItem(key);
  link.addEventListener('click',()=>sessionStorage.setItem(key,String(window.scrollY)),{capture:true,once:true});
 },observedPosition);
 await project.click();
 const position=await page.evaluate(key=>{
  const observed=sessionStorage.getItem(key);
  sessionStorage.removeItem(key);
  return observed===null?null:Number(observed);
 },observedPosition);
 if(position===null)throw new Error('Project activation did not record its scroll position.');
 return position;
}

async function expectPosition(page:Page,position:number) {
 await expect.poll(()=>page.evaluate(y=>Math.abs(window.scrollY-y),position),{message:'Restore the position at project activation ('+position+' px)'}).toBeLessThan(12);
}

test('discovery restores the filtered results and scroll position after opening a project',async({page})=>{
 const collection='/?q=Stockroom&category=Inventory#project-collection';
 await page.goto(collection);
 await expect(page.locator('.scroll-discovery')).toBeAttached({timeout:15000});
 const results=page.locator('#project-collection');
 const project=results.getByRole('link',{name:'Explore Stockroom',exact:true});
 const origin=await openProject(page,project);
 await expect(page.getByRole('heading',{name:'Stockroom',exact:true,level:1})).toBeVisible();
 const back=page.getByRole('link',{name:'Back to results',exact:true});
 await expect(back).toHaveAttribute('href',collection);
 await back.click();
 await expect(project).toBeVisible();
 await expectPosition(page,origin);
 const browserBackOrigin=await openProject(page,project);
 await expect(back).toBeVisible();
 await page.goBack();
 await expect(project).toBeVisible();
 await expect(results.getByRole('button',{name:'Remove Inventory',exact:true})).toBeVisible();
 await expectPosition(page,browserBackOrigin);

 await results.getByRole('button',{name:'Remove Inventory',exact:true}).click();
 await expect(results.getByRole('button',{name:'Remove Inventory',exact:true})).toHaveCount(0);
 await expect(results.getByRole('button',{name:'Remove Search: Stockroom',exact:true})).toBeVisible();
 await expect(project).toBeVisible();
});

test('connected category and technology filters recover empty results and keep their return link',async({page})=>{
 const stockroom={...examples[0],illustrative:false};
 const catalogueReads:URLSearchParams[]=[];
 const backend=createServer((request,response)=>{
  const {pathname,searchParams}=new URL(request.url??'/','http://127.0.0.1');
  response.setHeader('Content-Type','application/json');
  if(pathname==='/api/v1/categories'){
   response.end(JSON.stringify({items:[{slug:'inventory',name:'Inventory'}]}));
  }else if(pathname==='/api/v1/technologies'){
   response.end(JSON.stringify({items:[{slug:'react',name:'React'},{slug:'rails',name:'Rails'}]}));
  }else if(pathname==='/api/v1/products'){
   catalogueReads.push(searchParams);
   const items=filterExamples([stockroom],parseFilters(searchParams));
   response.end(JSON.stringify({items,totalItems:items.length,totalPages:items.length?1:0}));
  }else if(pathname==='/api/v1/products/stockroom'){
   response.end(JSON.stringify(stockroom));
  }else{
   response.statusCode=404;
   response.end(JSON.stringify({code:'NOT_FOUND'}));
  }
 });
 await new Promise<void>((resolve,reject)=>{
  backend.once('error',reject);
  backend.listen(0,'127.0.0.1',resolve);
 });
 let runtime:ReturnType<typeof createBuiltWorker>|undefined;
 try{
  const address=backend.address();
  if(!address||typeof address==='string')throw new Error('Test catalogue listener did not start.');
  const options={bindings:{APP_ENV:'test',BACKEND_URL:'http://127.0.0.1:'+address.port},port:0};
  runtime=createBuiltWorker(options);
  const frontend=await runtime.ready;
  for(const entry of [
   {path:'/solutions/inventory',key:'category',value:'Inventory',additional:'technology=Rails',chip:'Rails'},
   {path:'/technologies/react',key:'technology',value:'React',additional:'category=Booking',chip:'Booking'},
  ]){
   const taxonomyReady=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/technologies'&&response.ok());
   await page.goto(new URL(entry.path+'?q=Stockroom&'+entry.additional,frontend).href);
   await taxonomyReady;
   const results=page.locator('#project-collection');
   await expect(results.getByRole('heading',{name:'No projects match these filters.',exact:true})).toBeVisible();
   await results.getByRole('button',{name:'Remove '+entry.chip,exact:true}).click();
   const project=results.getByRole('link',{name:'Explore Stockroom',exact:true});
   await expect(project).toBeVisible();
   const origin=await openProject(page,project);
   const back=page.getByRole('link',{name:'Back to results',exact:true});
   await expect(back).toHaveAttribute('href',entry.path+'?q=Stockroom#project-collection');
   await back.click();
   await expect(results.getByRole('button',{name:'Remove Search: Stockroom',exact:true})).toBeVisible();
   await expectPosition(page,origin);
   expect(catalogueReads.some(read=>read.get(entry.key)===entry.value&&read.get('q')==='Stockroom')).toBe(true);
  }
 }finally{
  try{await runtime?.dispose();}finally{await new Promise<void>(resolve=>backend.close(()=>resolve()));}
 }
});
