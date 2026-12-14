import {expect,test} from '@playwright/test';
import {createHostingPreview,hostingLimits,hostingPage,type HostedDemo} from '../../lib/hosting';

test('hosting progress and links follow the selected package version',async({page})=>{
 const sample=createHostingPreview();
 const original=sample.list()[0];
 const live:HostedDemo={
  ...original,id:'current-version',title:'Current frontend',version:'2.0.0',status:'APPROVED',
  deploymentState:'READY',url:'https://isolated-demo.example.test/',expiresAt:new Date(Date.now()+86_400_000).toISOString(),
 };
 const expired:HostedDemo={
  ...live,id:'earlier-version',title:'Earlier frontend',version:'1.0.0',expiresAt:new Date(0).toISOString(),
 };
 await page.route('**/api/v1/**',route=>{
  const path=new URL(route.request().url()).pathname.replace('/api/v1','');
  if(path==='/hosting/config')return route.fulfill({json:{enabled:true,reason:'',...hostingLimits}});
  if(path==='/me/hosting/sources')return route.fulfill({json:hostingPage(sample.sources())});
  if(path==='/me/hosting')return route.fulfill({json:hostingPage([live,expired])});
  if(path==='/me/hosting/'+live.id)return route.fulfill({json:live});
  if(path==='/me/hosting/'+expired.id)return route.fulfill({json:expired});
  return route.fulfill({json:hostingPage([])});
 });
 if(page.viewportSize()!.width<640)await page.setViewportSize({width:390,height:844});
 await page.goto('/workspace/hosting?demoId='+live.id,{waitUntil:'domcontentloaded'});
 const stages=page.getByRole('list',{name:'Package review and publication progress'});
 const publicDemo=page.getByRole('link',{name:'Open hosted demo',exact:true});
 await expect(stages).toContainText('Uploaded version 2.0.0');
 await expect(stages.locator('[aria-current="step"]')).toContainText('Public demo available');
 await expect(publicDemo).toHaveAttribute('href',live.url!);
 await expect(publicDemo).toHaveAttribute('referrerpolicy','no-referrer');
 await expect(page.getByText('Root index.html found in manifest.',{exact:true})).toBeVisible();
 const picker=page.getByRole('combobox',{name:'Frontend package version'});
 if(page.viewportSize()!.width<=640)await picker.selectOption(expired.id);
 else await page.getByRole('navigation',{name:'Frontend packages',exact:true}).getByRole('button',{name:/Earlier frontend/}).click();
 await expect(stages).toContainText('Uploaded version 1.0.0');
 await expect(stages.locator('[aria-current="step"]')).toContainText('Expired');
 await expect(publicDemo).toHaveCount(0);
 await page.getByRole('button',{name:'Upload frontend ZIP',exact:true}).click();
 await expect(page.getByRole('dialog').getByLabel('Built frontend ZIP',{exact:true}))
  .toHaveAccessibleDescription(/static build locally.*index.html is at the ZIP root/);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width+1);
});

test('authorized private review identifies the external demo and hides it on denial',async({page})=>{
 const id='12121212-1212-4212-8212-121212121212';
 let authorized=true;
 await page.route('**/api/v1/private/products/'+id,route=>authorized?
  route.fulfill({json:{title:'Private review sample',summary:'An authorized preview.',description:null,contribution:null,media:[],liveUrl:'https://demo.example.test/'}}):
  route.fulfill({status:403,json:{error:{code:'FORBIDDEN',message:'Private preview unavailable or access expired.'}}}));
 await page.goto('/private/projects/'+id,{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('heading',{name:'Private review sample',exact:true})).toBeVisible();
 await expect(page.getByText(/GetLancer checks your account’s access/)).toBeVisible();
 const external=page.getByRole('region',{name:'External demo'});
 await expect(external).toContainText('separate site with its own access controls');
 await expect(external.getByRole('link',{name:/Open external demo/})).toHaveAttribute('referrerpolicy','no-referrer');
 authorized=false;
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(page.getByRole('alert')).toContainText('Private preview unavailable or access expired.');
 await expect(external).toHaveCount(0);
 await expect(page.getByRole('heading',{name:'Private review sample',exact:true})).toHaveCount(0);
});
