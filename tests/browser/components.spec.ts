import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const recipes=JSON.parse(readFileSync('backend/src/main/resources/catalog/components.json','utf8'));
async function reflow(page:import('@playwright/test').Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width+1);}
test('compact component discovery has real search, empty and honest backend states',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/components');await expect(page.getByRole('heading',{name:/Build your next/})).toBeVisible();await expect(page.locator('.kit-grid>.kit-card')).toHaveCount(12);await reflow(page);
 await expect(page.getByLabel('Component category',{exact:true})).toBeHidden();await page.getByText('Filter options',{exact:true}).click();
 await page.getByLabel('Component category',{exact:true}).selectOption('AUTH');await page.getByRole('button',{name:'Search',exact:true}).click();await expect(page.locator('.kit-grid>.kit-card')).toHaveCount(4);await expect(page.getByRole('heading',{name:'Quiet sign-in',exact:true})).toBeVisible();await reflow(page);
 await page.getByLabel('Search components',{exact:true}).fill('none-that-exists');await page.getByRole('button',{name:'Search',exact:true}).click();await expect(page.getByRole('heading',{name:'No components found.',exact:true})).toBeVisible();
 await page.goto('/components?kind=BACKEND');await expect(page.getByText(/Hosted execution opens only with current isolation and operator certification; browser previews and replays are labelled separately\./)).toBeVisible();await expect(page.getByRole('link',{name:'Explore certified labs ↗',exact:true})).toHaveAttribute('href','/labs');expect(errors).toEqual([]);
});
test('mobile catalogues show results before creator tools and give each card one link',async({page})=>{
 await page.setViewportSize({width:390,height:850});
 for(const [path,publishName] of [['/components','Open creator workspace'],['/college-projects','Publish a learning release']]){
  await page.goto(path);
  const card=page.locator('.kit-grid>.kit-card').first();
  const link=card.getByRole('link');
  await expect(link).toHaveCount(1);
  await expect(card.getByRole('heading',{level:2})).toBeInViewport();
  await expect(page.getByRole('link',{name:publishName,exact:true})).not.toBeInViewport();
  await expect(link).toHaveAttribute('href',new RegExp('^'+path+'/'));
  await reflow(page);
 }
});
test('all six curated previews run their actual controls inside an opaque sandbox',async({page})=>{
 const errors:string[]=[],upstream:string[]=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:3000')&&!r.url().startsWith('about:'))upstream.push(r.url());});
 for(const c of recipes.slice(0,6)){await page.goto('/components/'+c.slug);await expect(page.getByRole('heading',{name:c.title,exact:true})).toBeVisible();const iframe=page.locator('.kit-preview-stage iframe'),frame=page.frameLocator('.kit-preview-stage iframe');await expect(iframe).toHaveAttribute('sandbox','allow-scripts allow-forms');
  if(c.category==='NAVBAR'){await frame.getByRole('button',{name:'Menu +',exact:true}).click();await frame.getByRole('link',{name:'About',exact:true}).click();await expect(frame.locator('output')).toContainText('About selected');}
  if(c.category==='SIDEBAR'){await frame.getByRole('button',{name:'Projects',exact:true}).click();await expect(frame.getByRole('heading',{name:'Projects',exact:true})).toBeVisible();await frame.getByRole('button',{name:'Hide sidebar',exact:true}).click();await expect(frame.getByRole('button',{name:'Show sidebar',exact:true})).toHaveAttribute('aria-expanded','false');}
  if(c.category==='FORM'){await frame.getByLabel('Project name',{exact:true}).fill('Sample garden');await frame.getByLabel('What should it solve?',{exact:true}).fill('Coordinate the neighbourhood garden.');await frame.getByRole('button',{name:'Save brief',exact:true}).click();await expect(frame.locator('output')).toContainText('Brief saved');}
  if(c.category==='CARD'){await frame.getByRole('button',{name:'Save project',exact:true}).click();await expect(frame.getByRole('button',{name:'Saved ✓',exact:true})).toHaveAttribute('aria-pressed','true');}
  if(c.category==='AUTH'){await frame.getByRole('button',{name:'Show password',exact:true}).click();await expect(frame.getByLabel('Demo password',{exact:true})).toHaveAttribute('type','text');await frame.getByRole('button',{name:'Try sign-in',exact:true}).click();await expect(frame.locator('output')).toContainText('Demo signed in');}
  if(c.category==='DASHBOARD'){await frame.getByLabel('Filter projects',{exact:true}).selectOption('Active');await expect(frame.locator('tbody tr')).toHaveCount(2);await frame.getByRole('button',{name:'Sort by task count',exact:true}).click();await expect(frame.locator('tbody tr').first()).toContainText('Research portal');}
  const isolated=await iframe.evaluate((element:HTMLIFrameElement)=>{try{return element.contentWindow!.document.body.textContent}catch{return 'opaque';}});expect(isolated).toBe('opaque');await reflow(page);
 }
 expect(errors).toEqual([]);expect(upstream).toEqual([]);
});
test('preview viewport, keyboard tabs and anonymous free download preserve working source integrity',async({page},info)=>{
 await page.goto('/components/quiet-sign-in');await page.getByRole('button',{name:'Phone',exact:true}).click();expect((await page.locator('.kit-preview-stage iframe').boundingBox())!.width).toBeLessThanOrEqual(377);await reflow(page);
 await page.getByRole('tab',{name:'Source',exact:true}).click();await expect(page.getByRole('button',{name:'README.md',exact:true})).toBeVisible();await page.getByRole('button',{name:'README.md',exact:true}).click();await expect(page.getByRole('region',{name:'README.md source'}).or(page.locator('pre[aria-label="README.md source"]'))).toContainText('No packages');
 await page.getByRole('tab',{name:'Source',exact:true}).focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');await expect(page.getByRole('tab',{name:'Setup & licence',exact:true})).toHaveAttribute('aria-selected','true');await reflow(page);
 const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download source',exact:true}).click();const download=await downloadEvent,bytes=readFileSync((await download.path())!);expect(download.suggestedFilename()).toBe('quiet-sign-in-1.0.1.zip');const files=JSON.parse(execFileSync('python3',['-c',"import sys,io,zipfile,json; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); assert z.testzip() is None; print(json.dumps({n:z.read(n).decode() for n in z.namelist()}))"],{input:bytes,encoding:'utf8'}));expect(Object.keys(files).sort()).toEqual(['LICENSE','README.md','index.html']);expect(createHash('sha256').update(files['index.html']).digest('hex')).toBe(recipes.find((c:{slug:string})=>c.slug==='quiet-sign-in').sha256);
 await page.goto('/components');await page.screenshot({path:info.outputPath('component-catalogue.png'),fullPage:true});
});
test('sample creator and college forms stay compact and never manufacture a purchase',async({page})=>{
 const gateway:string[]=[];page.on('request',r=>{if((new URL(r.url()).hostname==='razorpay.com'||new URL(r.url()).hostname.endsWith('.razorpay.com')))gateway.push(r.url());});await page.goto('/preview/components');await expect(page.getByText('3 / 3',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Review price & buy one slot',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'New component',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Component title',{exact:true}).fill('Sample navigation remix');await dialog.getByLabel('Summary',{exact:true}).fill('A curated navigation for a small studio.');await dialog.getByRole('button',{name:'Continue to contribution',exact:true}).click();await dialog.getByLabel('Your contribution & intended use',{exact:true}).fill('I selected this original recipe to explain a studio navigation use case.');await dialog.getByRole('checkbox',{name:/I preserve/}).check();await dialog.getByRole('button',{name:'Save component draft',exact:true}).click();await expect(dialog).not.toBeVisible();await expect(page.getByRole('heading',{name:'Sample navigation remix',exact:true})).toBeVisible();await reflow(page);
 await page.goto('/preview/college-projects');await page.getByRole('button',{name:'Add college context',exact:true}).click();await page.getByLabel('Coding language / framework',{exact:true}).fill('Python / FastAPI');await page.getByLabel('Problem you solved',{exact:true}).fill('Make a synthetic dataset easier to understand.');await page.getByLabel('Outcome & supporting evidence',{exact:true}).fill('A reproducible example explaining how the data changes.');await page.getByLabel('Prerequisites / local setup',{exact:true}).fill('Python fundamentals and local setup.');await page.getByLabel('Your individual contribution',{exact:true}).fill('I implemented the data cleaning and presentation modules.');await page.getByRole('checkbox',{name:/I have permission/}).check();await page.getByRole('button',{name:'Save context for review',exact:true}).click();await expect(page.getByText('Python / FastAPI · Academic details private')).toBeVisible();await reflow(page);expect(gateway).toEqual([]);
 await page.goto('/college-projects');await expect(page.getByLabel('Project category',{exact:true})).toBeHidden();await page.getByText('Filter options',{exact:true}).click();await page.getByLabel('Project category',{exact:true}).selectOption('AI_ML');await page.getByRole('button',{name:'Search',exact:true}).click();await expect(page.locator('.kit-grid>.kit-card')).toHaveCount(3);for(const slug of ['tableflow','nearest-intent','energy-forecast'])await expect(page.locator('.kit-card h2 a[href="/college-projects/'+slug+'"]')).toBeVisible();await reflow(page);
});

test('combined component metadata filters retain their URL state through pages, empty results and reset',async({page})=>{
 const query=new URLSearchParams({language:'JavaScript',framework:'VANILLA',license:'MIT',mode:'Browser local'});
 await page.goto('/components?'+query);
 const labels=['Component category','Component language','Component framework','Component licence','Execution mode'];
 for(const label of labels){const control=page.getByLabel(label,{exact:true});await expect(control).toBeVisible();const box=await control.boundingBox();expect(box!.height).toBeGreaterThanOrEqual(44);}
 await expect(page.locator('.kit-grid>.kit-card')).toHaveCount(12);await reflow(page);
 const first=await page.locator('.kit-card h2 a').evaluateAll(links=>links.map(link=>link.getAttribute('href')));
 await page.getByRole('link',{name:'Next page →',exact:true}).click();
 await expect(page.locator('.kit-grid>.kit-card')).toHaveCount(12);await expect(page.getByText('Page 2 of 2',{exact:true})).toBeVisible();
 for(const [key,value] of query)expect(new URL(page.url()).searchParams.get(key)).toBe(value);
 expect(new URL(page.url()).searchParams.get('page')).toBe('1');
 const second=await page.locator('.kit-card h2 a').evaluateAll(links=>links.map(link=>link.getAttribute('href')));expect(new Set([...first,...second]).size).toBe(24);
 await page.getByLabel('Component category',{exact:true}).selectOption('AUTH');await page.getByRole('button',{name:'Search',exact:true}).click();
 await expect(page.locator('.kit-grid>.kit-card')).toHaveCount(4);expect(new URL(page.url()).searchParams.has('page')).toBe(false);
 await expect(page.getByLabel('Component language',{exact:true})).toHaveValue('JavaScript');await expect(page.getByLabel('Component framework',{exact:true})).toHaveValue('VANILLA');await expect(page.getByLabel('Component licence',{exact:true})).toHaveValue('MIT');
 await page.getByLabel('Execution mode',{exact:true}).selectOption('Source only');await page.getByRole('button',{name:'Search',exact:true}).click();
 await expect(page.getByRole('heading',{name:'No components found.',exact:true})).toBeVisible();await expect(page.getByLabel('Execution mode',{exact:true})).toHaveValue('Source only');await reflow(page);
 const resetDocument=page.waitForRequest(request=>request.isNavigationRequest()&&request.resourceType()==='document'&&new URL(request.url()).pathname==='/components');
 await Promise.all([resetDocument,page.getByRole('link',{name:'Reset',exact:true}).click()]);
 await expect(page).toHaveURL(/\/components$/);await expect(page.locator('.kit-grid>.kit-card')).toHaveCount(12);
 for(const label of labels)await expect(page.getByLabel(label,{exact:true})).toHaveValue('');
});

test('component lane, builder and out-of-range page recovery preserve scoped filters',async({page})=>{
 const query=new URLSearchParams({builder:'connected-builder',q:'card',language:'HTML',framework:'VANILLA',license:'MIT',mode:'Browser local',page:'2'});
 await page.goto('/components?'+query);await expect(page.getByRole('heading',{name:'No components found.',exact:true})).toBeVisible();
 const firstHref=await page.getByRole('link',{name:'First page',exact:true}).getAttribute('href');expect(firstHref).not.toBeNull();
 const firstPage=new URL(firstHref!,page.url());
 expect(firstPage.searchParams.has('page')).toBe(false);for(const key of ['builder','q','language','framework','license','mode'])expect(firstPage.searchParams.get(key)).toBe(query.get(key));
 const backendLane=page.getByRole('navigation',{name:'Component type',exact:true}).getByRole('link',{name:'Backend',exact:true});await backendLane.click();await expect(backendLane).toHaveAttribute('aria-current','page');expect(new URL(page.url()).searchParams.get('kind')).toBe('BACKEND');expect(new URL(page.url()).searchParams.get('builder')).toBe('connected-builder');expect(new URL(page.url()).searchParams.has('page')).toBe(false);
 await page.getByLabel('Search components',{exact:true}).fill('navigation');await page.getByRole('button',{name:'Search',exact:true}).click();
 await expect.poll(()=>new URL(page.url()).searchParams.get('q')).toBe('navigation');expect(new URL(page.url()).searchParams.get('builder')).toBe('connected-builder');await expect(page.getByLabel('Component language',{exact:true})).toHaveValue('HTML');
 const resetNavigation=page.waitForURL(url=>url.pathname==='/components'&&url.searchParams.size===2&&url.searchParams.get('kind')==='BACKEND'&&url.searchParams.get('builder')==='connected-builder',{waitUntil:'domcontentloaded'});
 await Promise.all([resetNavigation,page.getByRole('link',{name:'Reset',exact:true}).click()]);await expect.poll(()=>Object.fromEntries(new URL(page.url()).searchParams)).toEqual({kind:'BACKEND',builder:'connected-builder'});const reset=new URL(page.url()).searchParams;for(const key of ['q','category','language','framework','license','mode','page'])expect(reset.has(key)).toBe(false);await reflow(page);
 await page.goto('/components?kind=HOSTED');await expect(page.getByRole('heading',{name:'Choose valid component filters.',exact:true})).toBeVisible();await expect(page.getByRole('alert')).toContainText('supported component type');await page.getByRole('button',{name:'Clear filters',exact:true}).click();await expect(page).toHaveURL(/\/components(?:\?)?$/);await expect(page.locator('main h1')).toHaveText(/Build your next\s*good idea\./);
});
