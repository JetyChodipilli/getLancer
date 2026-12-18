import { test, expect } from '@playwright/test';
import { buildSync } from 'esbuild';

test('native validation uses the workspace summary and preserves the draft', async ({ page }) => {
  const bundle = buildSync({
    stdin: {
      contents: `
        import { createRoot } from 'react-dom/client';
        import { Field, TeamForm } from './app/components/workspace-form';

        function Harness() {
          return (
            <TeamForm onSave={async data => {
              document.getElementById('saved').textContent = data.label + ' | ' + data.memo;
            }}>
              <Field name="label" label="Public label" hint="This appears on your profile." />
              <Field name="memo" label="Internal memo" value="Keep this draft." />
            </TeamForm>
          );
        }

        createRoot(document.getElementById('root')).render(<Harness />);
      `,
      loader: 'tsx',
      resolveDir: process.cwd(),
    },
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'iife',
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"test"' },
  }).outputFiles[0].text;

  await page.setContent('<div id="root"></div><p id="saved"></p>');
  await page.addScriptTag({ content: bundle });
  const submit = page.getByRole('button', { name: 'Save changes', exact: true });
  const field = page.getByRole('textbox', { name: 'Public label' });
  const summary = page.getByRole('alert');
  await submit.click();

  await expect(summary).toBeFocused();
  await expect(page.locator('#saved')).toBeEmpty();
  await expect(page.getByRole('textbox', { name: 'Internal memo' })).toHaveValue('Keep this draft.');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(field).toHaveAttribute('aria-describedby', /-hint.*-error/);
  await summary.getByRole('button', { name: /^Public label:/ }).click();
  await expect(field).toBeFocused();

  await field.fill('North project');
  await submit.click();
  await expect(summary).toHaveCount(0);
  await expect(page.locator('#saved')).toHaveText('North project | Keep this draft.');
  await expect(page.getByRole('status')).toHaveText('Changes saved.');
});
