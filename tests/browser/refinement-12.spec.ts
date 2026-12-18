import {test,expect} from '@playwright/test';

test('labs preserve read-only alternatives when live execution is unavailable',async({page})=>{
 await page.route('**/api/v1/lab-manifests',route=>route.fulfill({json:{items:[],runtime:{enabled:false,reason:'Hosted admission checks are incomplete.'}}}));
 await page.goto('/labs',{waitUntil:'domcontentloaded'});
 const availability=page.locator('.lab-notice').filter({hasText:'Live execution is unavailable'});
 await expect(availability).toHaveCount(1,{timeout:15000});
 await expect(availability.getByRole('link',{name:/recorded replay evidence/i})).toHaveAttribute('href','/labs/scenarios');
 await expect(availability.getByRole('link',{name:/free source and setup/i})).toHaveAttribute('href','/components');
 await page.goto('/labs/scenarios',{waitUntil:'domcontentloaded'});
 await expect(page.getByText('Hosted runtime unavailable',{exact:true})).toHaveCount(1);
 const controls=page.getByRole('button',{name:'Recorded evidence',exact:true});
 await expect(controls).toBeVisible();
 await expect(page.getByRole('link',{name:'Download free source & setup',exact:true})).toHaveAttribute('download','');
});

test('data and device lab actions link to existing evidence and source',async({page})=>{
 await page.goto('/labs/data-ai',{waitUntil:'domcontentloaded'});
 await expect(page.getByRole('link',{name:'Check hosted admission',exact:true})).toHaveAttribute('href','/labs');
 await expect(page.getByRole('link',{name:'Download free source & setup',exact:true})).toHaveAttribute('href','/data-ai/source.tar.gz');
 await expect(page.getByRole('button',{name:'Recorded execution',exact:true})).toBeVisible();
 await page.goto('/labs/iot',{waitUntil:'domcontentloaded'});
 const steps=page.getByRole('navigation',{name:'IoT lab steps'});
 await expect(steps.getByRole('link',{name:'Download IoT source',exact:true})).toHaveAttribute('href','/iot/source.tar.gz');
 await steps.getByRole('link',{name:'View device state',exact:true}).click();
 await expect(page).toHaveURL(/#iot-device-heading$/);
 await expect(page.getByTestId('iot-sequence')).toHaveText('0');
});
