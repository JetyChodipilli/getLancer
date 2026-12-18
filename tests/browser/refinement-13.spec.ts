import {expect,test} from '@playwright/test';
import {publishingSlotsHref,samplePublishing} from '../../lib/publishing';

test('capacity uses the same units and returns to the draft for each publishing category',async({page})=>{
 const destinations=[
  ['regular','PROJECT','/preview/workspace?view=publishing#showcase-draft-example'],
  ['college','PROJECT','/preview/college-projects#college-context-draft-example'],
  ['template','TEMPLATE','/preview/templates?tab=releases&templateId=draft-example'],
  ['component','COMPONENT','/preview/components#component-draft-draft-example'],
 ] as const;
 for(const [kind,pool,href] of destinations){
  await page.goto(publishingSlotsHref(kind,'draft-example',true),{waitUntil:'domcontentloaded'});
  await expect(page.getByLabel('Slot category',{exact:true})).toHaveValue(pool,{timeout:15000});
  await expect(page.getByRole('link',{name:'Return to draft',exact:true})).toHaveAttribute('href',href);
 }
 const capacity=page.getByRole('region',{name:'Publishing capacity',exact:true});
 await expect(capacity.locator('.publishing-slot-count .sr-only')).toHaveText([
  'Used 2. Total 3. Available 1.',
  'Used 2. Total 3. Available 1.',
  'Used 1. Total 3. Available 2.',
  'Used 3. Total 3. Available 0.',
 ]);
 await expect(capacity.getByText('Archive an active item to reuse its slot.',{exact:false})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width+1);
});

test('shared slots reflect reservations and do not raise totals to match over-capacity usage',async({page})=>{
 const overview=samplePublishing();
 Object.assign(overview.capacities.PROJECT,{
  used:9,limit:8,purchased:2,extraUsed:3,extraLimit:2,
  regular:{free:3,used:5},college:{free:3,used:4},availableRegular:0,availableCollege:0,
 });
 await page.route('**/api/v1/me',route=>route.fulfill({json:{id:'capacity-fixture',roles:['DEVELOPER']}}));
 await page.route('**/api/v1/me/publishing-slots',route=>route.fulfill({json:overview}));
 await page.route('**/api/v1/me/publishing-slot-purchases?*',route=>route.fulfill({json:{items:[],page:0,hasMore:false}}));
 await page.goto('/workspace/slots',{waitUntil:'domcontentloaded'});
 const capacity=page.getByRole('region',{name:'Publishing capacity',exact:true});
 await expect(capacity.locator('.publishing-slot-count .sr-only')).toHaveText([
  'Used 5. Total 4. Available 0.',
  'Used 4. Total 3. Available 0.',
  'Used 1. Total 3. Available 2.',
  'Used 3. Total 3. Available 0.',
 ]);
 await expect(capacity.getByText('A shared extra can serve only one active project.',{exact:false})).toBeVisible();
});
test('a college project returns from capacity to its original record',async({page})=>{
 const draft='00000000-0000-4000-8000-000000000051';
 await page.route('**/api/v1/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/v1/me')return route.fulfill({json:{id:'college-capacity-test',email:'builder@example.test',roles:['DEVELOPER'],emailVerified:true,profile:{approval_status:'APPROVED'}}});
  if(path==='/api/v1/me/publishing-slots')return route.fulfill({json:samplePublishing()});
  if(path==='/api/v1/developer/products')return route.fulfill({json:{items:[{id:draft,title:'Retained college project'}],page:0,hasMore:false}});
  if(path==='/api/v1/me/college-projects')return route.fulfill({json:{items:[{
   productId:draft,title:'Retained college project',category:'FULL_STACK',language:'Java',problem:'Original project with documented evidence.',
   outcome:'A reproducible implementation.',prerequisites:'Java',contribution:'Application and documentation.',shareAcademicDetails:false,status:'PENDING',
  }],page:0,hasMore:false}});
  return route.fulfill({json:{items:[],page:0,hasMore:false}});
 });
 await page.goto('/workspace/college-projects',{waitUntil:'domcontentloaded'});
 const capacity=page.getByRole('link',{name:'Manage capacity for this project',exact:true}).first();
 const id=await capacity.evaluate(node=>node.closest('article')?.id);
 expect(id).toMatch(/^college-context-/);
 await capacity.click();
 await expect(page).toHaveURL(/\/workspace\/slots\?/);
 await page.getByRole('link',{name:'Return to draft',exact:true}).click();
 await expect(page).toHaveURL(new RegExp('#'+id+'$'));
 const record=page.locator('#'+id);
 await expect(record).toBeInViewport();
});
