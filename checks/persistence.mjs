import { startRuntime, expect } from '/home/user/oss-new/control/runtime/index.mjs';
import { createProject, createLocation, saveScene } from './lib.mjs';

const runtime = await startRuntime();
try {
  let page = await (await runtime.context('owner')).newPage();
  await createProject(page, 'Night market');
  const locationId = await createLocation(page, 'Stalls', 'Empty floor');
  await page.getByRole('tab', { name: 'Set' }).click();
  await page.getByTestId('add-part-box').click();
  await page.getByTestId('field-name').fill('Noodle stall');
  await page.getByRole('tab', { name: 'Stage' }).click();
  await page.getByTestId('add-asset-figure').click();
  await page.getByTestId('field-name').fill('Vendor');
  await page.getByTestId('save-pose').click();
  await page.getByTestId('library-name').fill('Vendor wave');
  await page.getByTestId('library-save').click();
  await expect(page.getByTestId('library-item').filter({ hasText: 'Vendor wave' })).toBeVisible();
  await page.getByTestId('save-shot').click();
  await expect(page.getByText('Cut 1 saved')).toBeVisible();
  await saveScene(page);

  await runtime.restart();

  page = await (await runtime.context('owner')).newPage();
  await page.goto('/');
  await expect(page.getByTestId('project-row').filter({ hasText: 'Night market' })).toBeVisible();
  await page.goto(`/locations/${locationId}`);
  await expect(page.getByTestId('viewport').locator('canvas')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('part-row').filter({ hasText: 'Noodle stall' })).toBeVisible();
  await page.getByRole('tab', { name: 'Stage' }).click();
  await expect(page.getByTestId('object-row').filter({ hasText: 'Vendor' })).toBeVisible();
  await expect(page.getByTestId('library-item').filter({ hasText: 'Vendor wave' })).toBeVisible();
  await page.goto(`/locations/${locationId}/cuts`);
  await expect(page.getByTestId('cut-card')).toHaveCount(1);
  console.log('persistence: ok');
} finally {
  await runtime.close();
}
