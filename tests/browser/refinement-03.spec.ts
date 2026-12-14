import {expect,test} from '@playwright/test';

test('business hiring surfaces the selected brief and its private review',async({page})=>{
 if(page.viewportSize()!.width<640)await page.setViewportSize({width:390,height:844});
 await page.goto('/preview/business',{waitUntil:'domcontentloaded'});
 const title=page.getByRole('heading',{name:'Customer approval portal',exact:true});
 const edit=page.getByRole('button',{name:'Edit brief',exact:true});
 const controls=page.getByRole('region',{name:'Workspace controls',exact:true});
 const requests=page.getByRole('navigation',{name:'Private project requests'});
 await expect(title).toBeVisible();
 await expect(edit).toBeInViewport();
 expect((await edit.boundingBox())!.y).toBeLessThan((await controls.boundingBox())!.y);

 if(page.viewportSize()!.width<=900){
  const picker=requests.getByRole('combobox',{name:'Project request',exact:true});
  await expect(picker).toHaveValue('brief-portal');
  await picker.selectOption('brief-inventory');
 }else{
  const current=requests.getByRole('button',{name:/Customer approval portal/});
  await expect(current).toHaveAttribute('aria-current','true');
  await requests.getByRole('button',{name:/Inventory planning workspace/}).click();
 }
 await expect(page.getByRole('heading',{name:'Inventory planning workspace',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Open for matching',exact:true})).toBeEnabled();
 await edit.click();
 const dialog=page.getByRole('dialog',{name:'Edit private brief'});
 await expect(dialog.getByRole('group',{name:'Project scope'}).getByLabel('Project title',{exact:true})).toHaveValue('Inventory planning workspace');
 await expect(dialog.getByRole('group',{name:'Budget and timing'}).getByLabel('Budget range',{exact:true})).toHaveValue('$5k–$10k');
 const privacy=dialog.getByRole('group',{name:'Privacy and matching'});
 await expect(privacy.getByText('Meridian Labs',{exact:true})).toBeVisible();
 await expect(privacy.getByLabel('Request status',{exact:true})).toHaveValue('DRAFT');
});
