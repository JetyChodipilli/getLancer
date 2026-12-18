import { expect, test } from '@playwright/test';
import { createMaintenancePreview, type CareRequest } from '../../lib/maintenance';
import { templateDate } from '../../lib/templates';

const firstId = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';
const periodEnd = '2026-12-20T12:00:00Z';

function request(id: string, title: string, status: string): CareRequest {
  return {
    id, title, status, invoiceId: 'paid-period',
    description: 'The tenant settings need an update.',
    createdAt: '2026-12-01T12:00:00Z',
    responseDueAt: '2026-12-02T12:00:00Z',
  };
}

test('maintenance surfaces the buyer’s next action and preserves the agreement and tab link', async ({ page }) => {
  const sample = createMaintenancePreview();
  sample.setSide('BUYER');
  const agreement = sample.detail('preview-care');
  const billing = {
    id: 'billing-1', status: 'ACTIVE', mode: 'live' as const,
    cancelRequested: false, cancelConfirmed: false, createdAt: agreement.createdAt,
  };
  const first = {
    ...agreement, id: firstId, status: 'ACCEPTED', billing,
    entitlement: { ...agreement.entitlement, periodEnd },
    requests: [
      request('done', 'Previous request', 'RESOLVED'),
      request('open', 'Waiting for a fix', 'OPEN'),
      request('review', 'Settings update ready', 'SUBMITTED'),
    ],
  };
  const second = { ...agreement, id: secondId, title: 'Secondary care agreement' };
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/v1/me') return route.fulfill({ json: { id: 'user', email: 'buyer@example.test', roles: ['CLIENT'] } });
    if (path === '/api/v1/maintenance/config') return route.fulfill({ json: { enabled: true, keyId: '', mode: 'live', reason: '' } });
    if (path === '/api/v1/maintenance/sources') return route.fulfill({ json: { items: [], page: 0, hasMore: false, totalItems: 0 } });
    if (path === '/api/v1/maintenance') return route.fulfill({ json: { items: [first, second], page: 0, hasMore: false, totalItems: 2 } });
    if (path === '/api/v1/maintenance/' + firstId) return route.fulfill({ json: first });
    if (path === '/api/v1/maintenance/' + secondId) return route.fulfill({ json: second });
    return route.fulfill({ status: 404, json: {} });
  });

  await page.goto('/workspace/maintenance?tab=billing');
  const selectedAgreement = page.locator('.care-current');
  await expect(selectedAgreement.getByText('live · Active', { exact: true })).toBeVisible();
  await expect(selectedAgreement.getByText(templateDate(periodEnd), { exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Billing', exact: true })).toHaveAttribute('aria-selected', 'true');
  const priority = page.getByRole('region', { name: 'Priority support request' });
  await expect(priority).toContainText('Settings update ready');
  await expect(priority).toContainText('Submitted · Review resolution');
  await priority.getByRole('button', { name: 'View priority request' }).click();
  await expect(page.getByRole('heading', { name: 'Settings update ready', exact: true })).toBeFocused();
  await expect(page.getByRole('tabpanel').getByRole('heading', { level: 3 })).toHaveText([
    'Settings update ready', 'Waiting for a fix', 'Previous request',
  ]);
  await expect(page.getByRole('button', { name: 'Accept resolution', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/tab=requests/);

  const picker = page.getByRole('combobox', { name: 'Care agreement', exact: true });
  if ((page.viewportSize()?.width ?? 1440) <= 1024) {
    await expect(picker).toBeVisible();
    await expect(picker).toHaveValue(firstId);
    await picker.selectOption(secondId);
  } else {
    await expect(picker).toHaveCount(0);
    await page.getByRole('navigation', { name: 'Care agreements' }).getByRole('button', { name: /Secondary care agreement/ }).click();
  }
  await expect(selectedAgreement.getByRole('heading', { name: 'Secondary care agreement', exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Terms & consent' }).click();
  await expect(page).toHaveURL(/tab=terms/);
  await expect(page).toHaveURL(new RegExp('maintenanceId=' + secondId));
  await page.reload();
  await expect(selectedAgreement.getByRole('heading', { name: 'Secondary care agreement', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Terms & consent' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
