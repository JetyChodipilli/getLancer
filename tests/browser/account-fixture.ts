import type {Page} from '@playwright/test';

// about:blank has an opaque origin. Give components using the real API client
// the same browser storage and Web Locks behavior as a local application page.
export async function mountAccountFixture(page:Page, content:string) {
 const path='/account-test-fixture';
 await page.route(path,route=>route.fulfill({
  contentType:'text/html',body:'<!doctype html><div id="root"></div>',
 }),{times:1});
 await page.goto(path);
 await page.addScriptTag({content});
}
