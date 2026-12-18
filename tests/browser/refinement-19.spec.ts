import {expect,test} from '@playwright/test';

test('release evidence links move to the corresponding section',async({page})=>{
 await page.goto('/preview/operations',{waitUntil:'domcontentloaded'});
 const navigation=page.getByRole('navigation',{name:'Operations evidence',exact:true});
 await navigation.getByRole('link',{name:'Release handover',exact:true}).click();
 await expect(page).toHaveURL(/#operations-handover-title$/);
 await expect(page.getByRole('heading',{name:'Release decision & handover'})).toBeInViewport();
 await navigation.getByRole('link',{name:'Activation gates',exact:true}).click();
 await expect(page.getByText('Owner · Lab operations',{exact:true})).toBeVisible();
 await expect(page.getByText('Owner · Payments operations',{exact:true})).toBeVisible();
});

test('release readiness distinguishes authority from an unavailable snapshot',async({page})=>{
 let status=403;
 await page.route('**/api/v1/admin/operations',route=>route.fulfill({status,json:{error:{
  code:status===403?'FORBIDDEN':'UNAVAILABLE',
  message:status===403?'Recent operator verification is required.':'The evidence service is unavailable.',
 }}}));
 await page.goto('/workspace/operations',{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('heading',{name:'Administrator verification required',exact:true})).toBeVisible();
 const alert=page.getByRole('alert');
 await expect(alert).toContainText('Administrator verification required');
 status=503;
 await page.getByRole('button',{name:'Retry operator connection',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Refresh release evidence',exact:true})).toBeVisible();
 await expect(alert).toContainText('The evidence service is unavailable.');
 await expect(alert).toBeFocused();
 await expect(page.locator('.operations-funnels')).toHaveCount(0);
});
