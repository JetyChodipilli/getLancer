import {expect,test} from '@playwright/test';

test('education workspaces link to distinct project and release views',async({page})=>{
 await page.goto('/preview/college-projects',{waitUntil:'domcontentloaded'});
 const navigation=page.getByRole('navigation',{name:'College workspace views'});
 await navigation.getByRole('link',{name:'Reviewed releases',exact:true}).click();
 await expect(page).toHaveURL(/#college-releases-reviewed$/);
 const release=page.getByRole('region',{name:'Education releases'});
 await expect(release.getByRole('heading',{name:'Reviewed education releases',exact:true})).toBeInViewport();
 await expect(release.getByRole('button',{name:'New education release',exact:true})).toBeEnabled();
});

test('public college evidence follows prerequisites and precedes source and attribution',async({page})=>{
 await page.goto('/college-projects/study-planner',{waitUntil:'domcontentloaded'});
 const navigation=page.getByRole('navigation',{name:'Project sections'});
 await expect(navigation.getByRole('link')).toHaveText(['Before you start','Overview','Build & evidence','Source & license','Contribution']);
 await navigation.getByRole('link',{name:'Before you start',exact:true}).click();
 await expect(page).toHaveURL(/#education-prerequisites$/);
 await expect(page.getByRole('heading',{name:'Before you start',exact:true})).toBeVisible();
 const order=await page.locator('[id^="education-"]').evaluateAll(nodes=>nodes.map(node=>node.id));
 expect(order.filter(id=>['education-prerequisites','education-overview','education-evidence','education-source','education-contribution'].includes(id))).toEqual(['education-prerequisites','education-overview','education-evidence','education-source','education-contribution']);
});
