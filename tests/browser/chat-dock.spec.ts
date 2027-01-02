import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

test('dock keeps drafts, internal files and customer messages in their own rooms', async ({ page }) => {
  const inquiryId = '12345678-0000-4000-8000-000000000002';
  const script = (
    await build({
      stdin: {
        contents: `
 import {createRoot} from 'react-dom/client';
 import ChatDock from './app/components/chat-dock';
 import {MessagingProvider, OpenChat} from './app/components/project-messaging';
 createRoot(document.getElementById('root')).render(<MessagingProvider>
   <OpenChat room="project-${inquiryId}" label="Reply in chat"/>
   <ChatDock account="account"/>
 </MessagingProvider>);
 `,
        resolveDir: process.cwd(),
        loader: 'tsx',
      },
      bundle: true,
      write: false,
      jsx: 'automatic',
      format: 'iife',
      platform: 'browser',
      define: { 'process.env.NODE_ENV': '"test"' },
    })
  ).outputFiles[0].text;
  const rooms = ['lead', 'internal'].map((kind) => ({
    room: kind + '-abc12345-0000-4000-8000-000000000001',
    project: 'Stockroom',
    peer: kind === 'lead' ? 'Priya Rao' : 'Orbit Studio',
    unread: 0,
  }));
  const file = {
    seq: 8,
    filename: 'scope.pdf',
    bytes: 2000,
    body: 'Transfer approvals',
    mine: true,
    sent: '2026-12-29T04:30:00Z',
  };
  const project = {room: 'project-' + inquiryId, project: 'Stockroom', peer: 'Alex Rivers', unread: 0};
  const brief = {description: 'Please add a new inventory workflow.', mine: false,
    budgetBand: 'NEED_ESTIMATE', timelineBand: 'FLEXIBLE', requestType: 'CUSTOMIZE'};
  let reply = '';
  let uploaded = false;
  await page.route('**/api/v1/chat/**', async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname;
    expect(request.headers()['x-getlancer-account']).toBe('account');
    if (request.method() === 'POST') {
      if (path.endsWith('/messages')) {
        expect(path).toBe('/api/v1/chat/rooms/' + project.room + '/messages');
        reply = request.postDataJSON().body;
      }
      if (path.endsWith('/files')) {
        expect(path).toContain('/internal-');
        expect(request.postDataBuffer()?.toString()).toContain('scope.pdf');
        uploaded = true;
      }
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith('/rooms')) return route.fulfill({
      json: url.searchParams.get('inquiryId') === inquiryId ? [project, ...rooms] : rooms,
    });
    if (path.endsWith(project.room)) return route.fulfill({json: {brief, typing: false,
      messages: reply ? [{seq: 9, body: reply, mine: true, sent: file.sent}] : []}});
    if (path.endsWith('/files/8'))
      return route.fulfill({ contentType: 'application/octet-stream', body: 'test' });
    const files = uploaded && path.includes('/internal-') ? [file] : [];
    if (path.endsWith('/files'))
      return route.fulfill({ json: url.searchParams.get('q') === 'missing' ? [] : files });
    return route.fulfill({ json: { messages: files, typing: false } });
  });
  await page.route('**/chat-fixture', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>',
    }),
  );
  await page.goto('/chat-fixture');
  await page.addStyleTag({
    content: [
      'app/globals.css',
      'app/paper.css',
      'app/form-controls.css',
      'app/components/chat-dock.css',
    ]
      .map((p) => readFileSync(p, 'utf8'))
      .join('\n')
      .replace(/@import[^;]+;/g, ''),
  });
  await page.addScriptTag({ content: script });
  await page.getByRole('button', { name: 'Reply in chat' }).click();
  await expect(page.getByText(brief.description)).toBeVisible();
  await expect(page.getByText('I need an estimate')).toBeVisible();
  const response = page.getByRole('textbox', { name: 'Message', exact: true });
  await response.fill('Which shops should we include?');
  await response.press('Enter');
  await expect(page.getByText('Which shops should we include?')).toBeVisible();
  await page.getByLabel('Close chat').click();
  await page.getByRole('button', { name: /Messages,/ }).click();
  await page.getByRole('button', { name: /Priya Rao/ }).click();
  const composer = page.getByRole('textbox', { name: 'Message', exact: true });
  await composer.fill('Customer draft');
  await page.getByLabel('All conversations').click();
  await page.getByRole('button', { name: /Orbit Studio/ }).click();
  await expect(composer).toHaveValue('');
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'scope.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%%EOF'),
    });
  await composer.fill('Transfer approvals');
  await page.getByLabel('Send message').click();
  await expect(page.getByText('scope.pdf')).toBeVisible();
  await page.getByRole('button', { name: 'Files', exact: true }).click();
  await page.getByLabel('Search files').fill('missing');
  await expect(page.getByText('No matching files.')).toBeVisible();
  await page.getByLabel('Search files').fill('scope');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /scope.pdf/ }).click();
  expect((await download).suggestedFilename()).toBe('scope.pdf');
  await page.getByRole('button', { name: 'Reference in chat' }).click();
  await expect(page.getByLabel('Remove attachment')).toContainText('scope.pdf');
  await page.getByLabel('Minimize chat').click();
  await page.getByRole('button', { name: /Priya Rao/ }).click();
  await expect(composer).toHaveValue('Customer draft');
  await expect(page.getByText('scope.pdf')).toHaveCount(0);
  const box = await page.locator('.gl-window').boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
