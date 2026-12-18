import {expect,test} from '@playwright/test';
import {componentSaveKey} from '../../lib/component-saves';

test('saved project and component views share sorting and restore it after Back',async({page})=>{
 await page.addInitScript(key=>sessionStorage.setItem(key,JSON.stringify(['quiet-sign-in','feedback-form'])),componentSaveKey('visitor'));
 await page.route('**/api/v1/me',route=>route.fulfill({json:{id:'saved-work-test-owner',email:'saved-work@example.test',roles:['CLIENT']}}));
 await page.route('**/api/v1/me/saved-products*',route=>route.fulfill({json:{items:[
  {id:'saved-z',slug:'booklane',title:'Zulu project',summary:'Booklane reference',available:true},
  {id:'saved-a',slug:'stockroom',title:'Alpha project',summary:'Stockroom reference',available:true},
 ],page:0,size:12,totalItems:2,totalPages:1,hasMore:false}}));
 await page.goto('/saved',{waitUntil:'domcontentloaded'});
 const work=page.getByRole('navigation',{name:'Saved work'});
 const order=page.getByLabel('Sort saved work',{exact:true});
 await order.selectOption('name');
 await expect(page.locator('main .row h3')).toHaveText(['Alpha project','Zulu project']);
 await page.getByRole('link',{name:'Alpha project',exact:true}).click();
 await expect(page).toHaveURL(/\/products\/stockroom$/);
 await page.goBack();
 await expect(order).toHaveValue('name');
 await expect(page.locator('main .row h3')).toHaveText(['Alpha project','Zulu project']);
 await work.getByRole('link',{name:'Saved components',exact:true}).click();
 await expect(work.getByRole('link',{name:'Saved components',exact:true})).toHaveAttribute('aria-current','page');
 await expect(order).toHaveValue('name');
 await expect(page.locator('main .kit-admin-list h2')).toHaveText(['Feedback form','Quiet sign-in']);
});
