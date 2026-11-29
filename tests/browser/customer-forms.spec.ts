import {expect, test} from '@playwright/test';

const productId = '8c56a0d2-cf61-4bf1-8f0e-f1abfbb733ef';
const reference = '6a543de1-acc6-4e42-a3f9-b984d14daff4';

test('an inquiry introduces the builder and groups the brief and contact fields', async ({page}) => {
  await page.goto('/inquiry?product=stockroom', {waitUntil: 'domcontentloaded'});
  await expect(page.getByRole('heading', {name: /Tell Leah Morgan about your project/})).toBeVisible();
  await expect(page.getByRole('group', {name: 'Project details'})).toBeVisible();
  await expect(page.getByRole('group', {name: 'Contact details'})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'What happens next'})).toBeVisible();
  await expect(page.getByText('Verify your email', {exact: true})).toBeVisible();
});

test('a project report opens with the named public target', async ({page}) => {
  await page.goto('/report?productSlug=stockroom');
  await expect(page.getByRole('region', {name: 'Reporting this project'})).toContainText('Stockroom');
  await expect(page.getByRole('region', {name: 'Reporting this project'})).toContainText('Leah Morgan');
  await expect(page.getByLabel('Record ID', {exact: true})).toHaveCount(0);
  await expect(page.getByRole('link', {name: 'Report different content'})).toHaveAttribute('href', '/report');
});

test('a public project link resolves through the catalogue and the report displays its receipt', async ({page}) => {
  const requests: unknown[] = [];
  const resolutions: string[] = [];
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {value: {writeText: async (value: string) => {document.documentElement.dataset.copiedReportReference = value;}}});
  });
  await page.route('**/api/v1/products/stockroom', route => {
    resolutions.push(route.request().method());
    return route.fulfill({json: {id: productId, slug: 'stockroom', visibility: 'PUBLIC', lifecycleStatus: 'ACTIVE', approvalStatus: 'APPROVED'}});
  });
  await page.route('**/api/v1/reports', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({status: 201, json: {reference}});
  });
  await page.goto('/report');
  const link = page.getByLabel('Link to the project', {exact: true});
  await link.fill('https://example.test/products/stockroom');
  await page.getByRole('combobox', {name: 'Reason', exact: true}).selectOption('MISLEADING_CLAIM');
  const detail = 'This project makes an inaccurate claim about its demonstration.';
  await page.getByLabel('What happened?', {exact: true}).fill(detail);
  await page.getByRole('button', {name: 'Submit report', exact: true}).click();
  await expect(page.getByRole('alert')).toContainText('Paste a public project link from getLancer');
  expect(resolutions).toEqual([]);
  expect(requests).toEqual([]);
  await link.fill(new URL('/products/stockroom', page.url()).href);
  await page.getByRole('button', {name: 'Submit report', exact: true}).click();
  await expect(page.getByText(reference, {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Copy reference'}).click();
  await expect(page.getByText('Reference copied.', {exact: true})).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-copied-report-reference', reference);
  expect(resolutions).toEqual(['GET']);
  expect(requests).toEqual([{targetType: 'PRODUCT', targetId: productId, reason: 'MISLEADING_CLAIM', detail}]);
});
