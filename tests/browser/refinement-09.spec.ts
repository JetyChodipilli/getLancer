import {expect,test} from '@playwright/test';

test('public proof and builder portfolio keep identity, availability and sample contact clear',async({page})=>{
 await page.goto('/products/stockroom',{waitUntil:'domcontentloaded'});
 const card=page.getByRole('complementary',{name:'Leah Morgan',exact:true});
 await expect(page.getByRole('region',{name:'Project proof',exact:true}).locator('.detailpreview')).toBeVisible();
 await expect(card.getByRole('heading',{name:'Leah Morgan',exact:true})).toBeVisible();
 await expect(card.getByText('Available for work',{exact:true})).toBeVisible();
 await expect(page.getByRole('link',{name:'Try a sample inquiry',exact:true})).toHaveCount(1);
 await expect(card.getByRole('link',{name:'Try a sample report',exact:true})).toBeVisible();
 await expect(card.getByRole('link',{name:'View builder profile',exact:true})).toHaveAttribute('href','/builders/leah-morgan');
 await card.getByRole('link',{name:'See selected work',exact:true}).click();

 await expect(page).toHaveURL(/\/builders\/leah-morgan#selected-work$/);
 await expect(page.getByRole('heading',{name:'Leah Morgan',exact:true,level:1})).toBeVisible();
 await expect(page.getByText('Available for work',{exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Selected work',exact:true}).getByRole('link',{name:'Stockroom',exact:true})).toBeVisible();
 const contact=page.getByRole('link',{name:'Try a sample inquiry',exact:true});
 await expect(contact).toHaveCount(1);
 await expect(contact).toHaveAttribute('href',/^\/preview\/workspace\?view=inquiry&project=.+$/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width+1);
 await contact.click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Tell the builder what you need',exact:true})).toBeVisible();
});
