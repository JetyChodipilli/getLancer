import {expect,test,type Route} from '@playwright/test';

test('trust overview links each authority to its tools and preserves tab history',async({page})=>{
 await page.goto('/preview/trust?tab=evidence&source=workspace#trust-overview-heading');
 const overview=page.getByRole('region',{name:'Trust overview',exact:true});
 const availability=overview.getByRole('region',{name:'Availability you control',exact:true});
 const proof=overview.getByRole('region',{name:'Platform-reviewed project proof',exact:true});
 const capacity=overview.getByRole('region',{name:'Earned publishing capacity',exact:true});
 const tabs=page.getByRole('tablist',{name:'Trust tools',exact:true});

 await expect(availability).toContainText('Available for work');
 await expect(proof).toContainText('Verified repositories: 0');
 await expect(capacity).toContainText('6 project slots total');
 await expect(capacity).toContainText('Admins can award extra slots for client-confirmed work.');
 await expect(tabs.getByRole('tab',{name:'Project evidence',exact:true})).toHaveAttribute('aria-selected','true');
 await expect(page.getByRole('tabpanel',{name:'Project evidence',exact:true})).toContainText('Repository review checks your demonstrated control');

 await capacity.getByRole('button',{name:'View earned capacity',exact:true}).click();
 await expect(page).toHaveURL(/\?tab=capacity&source=workspace#trust-overview-heading$/);
 await expect(tabs.getByRole('tab',{name:'Earned capacity',exact:true})).toHaveAttribute('aria-selected','true');
 await expect(page.getByRole('link',{name:'View capacity and buy extra slots',exact:true})).toHaveAttribute('href','/preview/slots?pool=PROJECT');
 await page.reload();
 await expect(tabs.getByRole('tab',{name:'Earned capacity',exact:true})).toHaveAttribute('aria-selected','true');
 await page.goBack();
 await expect(tabs.getByRole('tab',{name:'Project evidence',exact:true})).toHaveAttribute('aria-selected','true');

 await availability.getByRole('button',{name:'Update availability',exact:true}).press('Enter');
 await expect(page).toHaveURL(/\?tab=availability&source=workspace#trust-overview-heading$/);
 await expect(tabs.getByRole('tab',{name:'Availability',exact:true})).toBeFocused();
 await page.getByLabel('Current availability',{exact:true}).selectOption('LIMITED');
 await page.getByRole('button',{name:'Confirm availability',exact:true}).click();
 await expect(availability).toContainText('Limited availability');
 await expect(capacity).toContainText('6 project slots total');

 await proof.getByRole('button',{name:'View project evidence',exact:true}).click();
 await page.getByText('Preview controls',{exact:true}).click();
 await page.getByRole('button',{name:'Preview administrator tools',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Review overview',exact:true})).toBeVisible();
 await expect(tabs.getByRole('tab',{name:'Administrator review',exact:true})).toHaveAttribute('aria-selected','true');
 await page.getByRole('button',{name:'View as builder',exact:true}).click();
 await expect(tabs.getByRole('tab',{name:'Project evidence',exact:true})).toHaveAttribute('aria-selected','true');
 await expect(page).toHaveURL(/\?tab=evidence&source=workspace#trust-overview-heading$/);
});

test('trust clears the previous review queue as soon as refreshed authority changes',async({page})=>{
 const accountId='00000000-0000-4000-8000-000000000001';
 const firstPage={page:0,size:100,hasMore:false};
 let isAdministrator=true;
 let memberRequest:Route|undefined;
 await page.route('**/api/v1/me',route=>route.fulfill({json:{id:accountId,roles:isAdministrator?['ADMIN']:['BUILDER']}}));
 await page.route('**/api/v1/admin/trust',route=>route.fulfill({json:{
  verified:[],
  verifications:[{product_id:'pending',title:'Pending review',repository_url:'https://github.com/example/pending',challenge:'Private review challenge'}],
  eligibleOutcomes:[],
  pages:{verified:firstPage,verifications:firstPage,eligibleOutcomes:firstPage},
 }}));
 await page.route('**/api/v1/admin/verifications/pending/approve',route=>{
  isAdministrator=false;
  return route.fulfill({json:{ok:true}});
 });
 await page.route('**/api/v1/developer/trust',route=>{memberRequest=route;});
 await Promise.all([
  page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/admin/trust'&&response.ok()),
  page.goto('/workspace/trust?tab=review',{waitUntil:'domcontentloaded'}),
 ]);
 await expect(page.getByText('Private review challenge',{exact:true})).toBeVisible();
 await page.getByLabel('Review evidence',{exact:true}).fill('The exact ownership proof was reviewed.');
 await page.getByRole('button',{name:'Save decision',exact:true}).click();
 await expect.poll(()=>Boolean(memberRequest)).toBe(true);
 await expect(page.getByText('Private review challenge',{exact:true})).toHaveCount(0);
 await expect(page.getByRole('tab',{name:'Administrator review',exact:true})).toHaveCount(0);
 await memberRequest!.fulfill({json:{
  profile:{availability_status:'AVAILABLE_NOW',booked_until:null,availability_confirmed_at:null},
  activeSlotLimit:3,projects:[],awards:[],pages:{projects:firstPage,awards:firstPage},
 }});
 await expect(page.getByRole('heading',{name:'Trust overview',exact:true})).toBeVisible();
 await expect(page.getByRole('tab',{name:'Availability',exact:true})).toHaveAttribute('aria-selected','true');
});
