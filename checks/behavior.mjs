import { readFile } from 'node:fs/promises';
import { startRuntime, expect } from '/home/user/oss-new/control/runtime/index.mjs';
import { pickOption, createProject, createLocation, saveScene } from './lib.mjs';

const runtime = await startRuntime();
try {
  // Server route: health answers members with JSON.
  const health = await runtime.fetch('/health', { role: 'member' });
  expect(health.status).toBe(200);
  expect((await health.json()).ok).toBe(true);

  const page = await (await runtime.context('owner')).newPage();

  // F001: projects
  await page.goto('/');
  await runtime.assertBackLink(page);
  await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  await page.getByTestId('new-project-name').fill('Scratch');
  await page.getByTestId('create-project').click();
  const scratch = page.getByTestId('project-row').filter({ hasText: 'Scratch' });
  await expect(scratch).toBeVisible();
  await scratch.getByTestId('rename-project').click();
  await page.getByTestId('rename-input').fill('Scratch reel');
  await page.getByTestId('rename-save').click();
  await expect(page.getByTestId('project-row').filter({ hasText: 'Scratch reel' })).toBeVisible();
  await page.getByTestId('project-row').filter({ hasText: 'Scratch reel' }).getByTestId('delete-project').click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByTestId('project-row').filter({ hasText: 'Scratch reel' })).toHaveCount(0);

  const projectId = await createProject(page, 'Harbor Chase');
  const locationId = await createLocation(page, 'Dockside alley', 'Street corner (sample)');
  const partCount = await page.getByTestId('part-row').count();
  expect(partCount).toBeGreaterThan(3);

  // Block out the set: add a wall and size it.
  await page.getByRole('tab', { name: 'Set' }).click();
  await page.getByTestId('add-part-wall').click();
  await expect(page.getByTestId('save-state')).toHaveText('Unsaved changes');
  await expect(page.getByTestId('part-row')).toHaveCount(partCount + 1);
  await page.getByTestId('field-name').fill('Back fence');
  await page.getByTestId('field-pos-x').fill('2.5');
  await page.getByTestId('field-size-x').fill('6');
  await pickOption(page, 'field-color', 'Chart 2');
  await saveScene(page);

  // Leaving with unsaved changes asks first.
  await page.getByTestId('add-part-box').click();
  await expect(page.getByTestId('save-state')).toHaveText('Unsaved changes');
  await page.getByTestId('cuts-link').click();
  await expect(page.getByTestId('leave-dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Stay', exact: true }).click();
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('part-row')).toHaveCount(partCount + 1);

  // F002: stage figures and props
  await page.getByRole('tab', { name: 'Stage' }).click();
  await page.getByTestId('add-asset-figure').click();
  await page.getByTestId('field-name').fill('Mara');
  await page.getByTestId('field-pos-x').fill('-0.6');
  await pickOption(page, 'facing', 'Right');
  await page.getByTestId('add-asset-figure').click();
  await page.getByTestId('field-name').fill('Jonah');
  await page.getByTestId('field-pos-x').fill('0.8');
  await pickOption(page, 'facing', 'Left');
  await pickOption(page, 'pose-select', 'Pointing');
  await page.getByTestId('joint-head-y').fill('20');
  await page.getByTestId('pivot-hips').click();
  await expect(page.getByTestId('pivot-hips')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('add-asset-crate').click();
  await expect(page.getByTestId('object-row')).toHaveCount(3);
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('object-row')).toHaveCount(2);
  await page.getByTestId('redo').click();
  await expect(page.getByTestId('object-row')).toHaveCount(3);
  // Group Jonah with the crate; selecting Jonah still selects Jonah.
  await page.getByTestId('object-row').filter({ hasText: 'Jonah' }).getByTestId('object-check').check();
  await page.getByTestId('object-row').filter({ hasText: 'Crate' }).getByTestId('object-check').check();
  await page.getByTestId('group-selected').click();
  await expect(page.getByTestId('object-row').filter({ hasText: 'Group 1' })).toHaveCount(2);
  await page.getByTestId('object-row').filter({ hasText: 'Jonah' }).getByTestId('object-select').click();
  await expect(page.getByTestId('field-name')).toHaveValue('Jonah');
  await page.getByTestId('field-pos-z').fill('0.5');
  await expect(page.getByTestId('object-row').filter({ hasText: 'Crate' })).toContainText('z 0.5');
  // Delete the crate from the scene.
  await page.getByTestId('object-row').filter({ hasText: 'Crate' }).getByTestId('object-select').click();
  await page.getByTestId('delete-selected').click();
  await expect(page.getByTestId('object-row')).toHaveCount(2);

  // F008: save a pose and a part to the library.
  await page.getByTestId('object-row').filter({ hasText: 'Jonah' }).getByTestId('object-select').click();
  await page.getByTestId('save-pose').click();
  await page.getByTestId('library-name').fill('Pointing ahead');
  await page.getByTestId('library-save').click();
  await expect(page.getByTestId('library-item').filter({ hasText: 'Pointing ahead' })).toBeVisible();
  await page.getByTestId('save-pose').click();
  await page.getByTestId('library-name').fill('Pointing ahead');
  await page.getByTestId('library-save').click();
  await expect(page.getByTestId('library-item').filter({ hasText: 'Pointing ahead' })).toHaveCount(2);
  await page.getByRole('tab', { name: 'Set' }).click();
  await page.getByTestId('part-row').filter({ hasText: 'Back fence' }).getByTestId('part-check').check();
  await page.getByTestId('save-part').click();
  await page.getByTestId('library-name').fill('Fence run');
  await page.getByTestId('library-save').click();
  await expect(page.getByTestId('library-item').filter({ hasText: 'Fence run' })).toBeVisible();
  await page.getByTestId('library-item').filter({ hasText: 'Fence run' }).getByTestId('library-place').click();
  await expect(page.getByTestId('part-row').filter({ hasText: 'Back fence' })).toHaveCount(2);
  await saveScene(page);

  // F003: lens, camera, reverse angle, Save Shot
  await page.getByRole('tab', { name: 'Camera' }).click();
  await page.getByTestId('lens-85').click();
  await expect(page.getByTestId('lens-readout')).toHaveText('85 mm');
  await page.getByTestId('lens-custom').fill('40');
  await page.getByTestId('lens-custom').press('Enter');
  await expect(page.getByTestId('lens-readout')).toHaveText('40 mm');
  const before = await page.getByTestId('camera-readout').textContent();
  await page.getByTestId('viewport').hover();
  await page.mouse.wheel(0, -400);
  await expect(page.getByTestId('camera-readout')).not.toHaveText(before);
  await expect(page.getByTestId('lens-readout')).toHaveText('40 mm');
  await page.getByTestId('camera-height').fill('1.6');
  await page.getByTestId('camera-height').press('Enter');
  await expect(page.getByTestId('camera-readout')).toContainText('h 1.60');
  await page.getByTestId('save-shot').click();
  await expect(page.getByText('Cut 1 saved')).toBeVisible();
  await pickOption(page, 'rev-a', 'Mara');
  await pickOption(page, 'rev-b', 'Jonah');
  const fwd = await page.getByTestId('camera-readout').textContent();
  await page.getByTestId('rev').click();
  await expect(page.getByTestId('camera-readout')).not.toHaveText(fwd);
  await expect(page.getByTestId('lens-readout')).toHaveText('40 mm');
  await page.getByTestId('save-shot').click();
  await expect(page.getByText('Cut 2 saved')).toBeVisible();
  await expect(page.getByTestId('cuts-link')).toContainText('2');

  // F004: motion paths and a recorded take
  await page.getByRole('tab', { name: 'Motion' }).click();
  await page.getByTestId('cam-start').click();
  await page.getByTestId('viewport').hover();
  await page.mouse.wheel(0, -300);
  await page.getByTestId('cam-end').click();
  await expect(page.getByTestId('cam-points')).toContainText('Start');
  await expect(page.getByTestId('cam-points')).toContainText('End');
  await page.getByTestId('object-row').filter({ hasText: 'Mara' }).getByTestId('object-select').click();
  await page.getByTestId('asset-start').click();
  await page.getByTestId('field-pos-z').fill('2');
  await page.getByTestId('asset-end').click();
  await page.getByTestId('path-curve').click();
  await page.getByTestId('speed-300').click();
  await expect(page.getByTestId('asset-points')).toContainText('Start');
  await expect(page.getByTestId('asset-points')).toContainText('End');
  await page.getByTestId('preview-actors').click();
  await expect(page.getByTestId('motion-status')).toHaveText('Ready', { timeout: 15000 });
  await page.getByTestId('rehearse').click();
  await expect(page.getByTestId('motion-status')).toHaveText('Ready', { timeout: 15000 });
  await page.getByRole('tab', { name: 'Takes' }).click();
  await expect(page.getByTestId('take-row')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Motion' }).click();
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('motion-status')).toHaveText('Ready', { timeout: 15000 });
  await page.getByRole('tab', { name: 'Takes' }).click();
  await expect(page.getByTestId('take-row')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Motion' }).click();
  await page.getByTestId('rec').click();
  await expect(page.getByTestId('motion-status')).toHaveText('Ready', { timeout: 15000 });
  await page.getByRole('tab', { name: 'Takes' }).click();
  await expect(page.getByTestId('take-row')).toHaveCount(2);
  await expect(page.getByTestId('take-row').first()).toContainText(/\d+\.\d s/);
  await page.getByTestId('take-row').nth(1).getByTestId('take-delete').click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByTestId('take-row')).toHaveCount(1);
  await page.getByTestId('take-row').first().getByTestId('take-review').click();
  await expect(page.getByTestId('motion-status')).toHaveText('Ready', { timeout: 15000 });
  await page.getByTestId('take-row').first().getByTestId('take-add').click();
  await expect(page.getByText('Cut 3 saved')).toBeVisible();
  await page.getByTestId('take-row').first().getByTestId('take-replace').click();
  await pickOption(page, 'replace-cut', 'Cut 2');
  await page.getByTestId('replace-confirm').click();
  await expect(page.getByText('Cut 2 replaced')).toBeVisible();

  // F006: shot image and framing sheet for the current view
  await page.getByRole('tab', { name: 'Camera' }).click();
  await page.getByTestId('frame-figures').click();
  await page.getByTestId('shot-sheet').click();
  const sheet = page.getByTestId('shot-sheet-dialog');
  await expect(sheet).toContainText('40 mm');
  await expect(page.getByTestId('prompt-hint')).toHaveValue(/40 mm/);
  await page.getByTestId('prompt-hint').fill('Night, wet cobbles. Mara walks toward camera, Jonah points ahead.');
  const [png] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-png').click()]);
  expect(png.suggestedFilename()).toMatch(/\.png$/);
  const pngBytes = await readFile(await png.path());
  expect(pngBytes.subarray(1, 4).toString()).toBe('PNG');
  const [json] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-sheet').click()]);
  const data = JSON.parse(await readFile(await json.path(), 'utf8'));
  expect(data.lensMm).toBe(40);
  expect(typeof data.cameraHeightM).toBe('number');
  expect(typeof data.distanceM).toBe('number');
  expect(data.prompt).toContain('wet cobbles');
  expect(data.subjects.map((s) => s.name)).toEqual(expect.arrayContaining(['Mara']));
  await page.keyboard.press('Escape');
  await saveScene(page);

  // F005: the Cut List board
  await page.getByTestId('cuts-link').click();
  await expect(page.getByRole('heading', { level: 1, name: /Cut List/ })).toBeVisible();
  await expect(page.getByTestId('cut-card')).toHaveCount(3);
  await expect(page.getByTestId('cut-summary')).toContainText('3 of 3 active');
  const summaryBefore = await page.getByTestId('cut-summary').textContent();
  await page.getByTestId('cut-card').nth(0).getByTestId('cut-duration').fill('2.5');
  await page.getByTestId('cut-card').nth(0).getByTestId('cut-duration').press('Enter');
  await expect(page.getByTestId('cut-summary')).not.toHaveText(summaryBefore);
  await expect(page.getByTestId('cut-card').nth(0).getByTestId('cut-duration')).toHaveValue('2.5');
  await page.getByTestId('cut-card').nth(1).getByTestId('cut-active').click();
  await expect(page.getByTestId('cut-summary')).toContainText('2 of 3 active');
  await page.getByTestId('active-only').click();
  await expect(page.getByTestId('cut-card')).toHaveCount(2);
  await page.getByTestId('active-only').click();
  await expect(page.getByTestId('cut-card')).toHaveCount(3);
  await page.getByTestId('cut-card').nth(0).getByTestId('cut-note').fill('Open wide on the alley');
  await page.getByTestId('cut-card').nth(0).getByTestId('cut-note').blur();
  await page.getByTestId('cut-card').nth(0).getByTestId('cut-select').check();
  await page.getByTestId('cut-card').nth(2).getByTestId('cut-select').check();
  await page.getByTestId('bulk-marker').click();
  await expect(page.getByTestId('cut-card').nth(0).getByTestId('cut-marker')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('cut-card').nth(2).getByTestId('cut-marker')).toHaveAttribute('aria-pressed', 'true');
  // Reorder by drag: the last cut becomes number 1.
  const lastKind = await page.getByTestId('cut-card').nth(2).getAttribute('data-cut-id');
  await page.getByTestId('cut-card').nth(2).dragTo(page.getByTestId('cut-card').nth(0));
  await expect(page.getByTestId('cut-card').nth(0)).toHaveAttribute('data-cut-id', lastKind);
  await expect(page.getByTestId('cut-card').nth(0).getByTestId('cut-number')).toHaveText('1');
  await page.reload();
  await expect(page.getByTestId('cut-card').nth(0)).toHaveAttribute('data-cut-id', lastKind);
  await expect(page.getByTestId('cut-card').nth(1).getByTestId('cut-note')).toHaveValue('Open wide on the alley');

  // F006 from a cut
  await page.getByTestId('cut-card').nth(1).getByTestId('cut-sheet').click();
  await expect(page.getByTestId('shot-sheet-dialog')).toContainText('Cut 2');
  const [cutPng] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download-png').click()]);
  expect(cutPng.suggestedFilename()).toMatch(/cut-02.*\.png$/);
  await page.keyboard.press('Escape');

  // Player and export
  await page.getByRole('tab', { name: 'Player' }).click();
  await page.getByTestId('show-timecode').click();
  await page.getByTestId('player-play').click();
  await expect(page.getByTestId('player-timecode')).toContainText('Cut');
  await page.getByRole('tab', { name: 'Board' }).click();
  const [video] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.getByTestId('export-marked').click()]);
  expect(video.suggestedFilename()).toMatch(/\.webm$/);
  expect((await readFile(await video.path())).length).toBeGreaterThan(1000);

  // Delete a cut
  await page.getByTestId('cut-card').nth(2).getByTestId('cut-delete').click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByTestId('cut-card')).toHaveCount(2);

  // Double-click reopens the cut's saved state; save it back in place.
  const secondId = await page.getByTestId('cut-card').nth(1).getAttribute('data-cut-id');
  await page.getByTestId('cut-card').nth(1).getByTestId('cut-thumb').dblclick();
  await expect(page.getByTestId('editing-cut')).toContainText('Cut 2');
  await page.getByRole('tab', { name: 'Camera' }).click();
  await page.getByTestId('lens-50').click();
  await page.getByTestId('save-to-cut').click();
  await expect(page.getByText('Cut 2 updated')).toBeVisible();
  await page.goto(`/locations/${locationId}/cuts`);
  await expect(page.getByTestId('cut-card').nth(1)).toHaveAttribute('data-cut-id', secondId);
  await expect(page.getByTestId('cut-card').nth(1)).toContainText('50 mm');

  // F007: an AI proposal for this location, reviewed and saved.
  const db = await runtime.database();
  const loc = await db.prepare('select version from locations where id = ?').bind(locationId).first();
  const changes = JSON.stringify({
    add: [{ name: 'Harbor crane', kind: 'box', position: [4, 3, -6], rotation: [0, 0, 0], size: [1, 6, 1], color: 'chart-3' }],
    change: [], remove: [],
  });
  await db.prepare("insert into proposals (id, user_id, project_id, location_id, base_version, name, summary, changes, status, created_at) values ('p-ok', 'owner', ?, ?, ?, 'Add a crane', 'Adds a crane at the back', ?, 'pending', '2026-11-27 10:00:00')")
    .bind(projectId, locationId, loc.version, changes).run();
  await db.prepare("insert into proposals (id, user_id, project_id, location_id, base_version, name, summary, changes, status, created_at) values ('p-stale', 'owner', ?, ?, 0, 'Remove a ghost', 'Removes a part', ?, 'pending', '2026-11-27 10:01:00')")
    .bind(projectId, locationId, JSON.stringify({ add: [], change: [], remove: ['no-such-part'] })).run();
  await db.prepare("insert into proposals (id, user_id, project_id, location_id, base_version, name, summary, changes, status, created_at) values ('p-new', 'owner', ?, null, 0, 'Rooftop', 'A new rooftop set', ?, 'pending', '2026-11-27 10:02:00')")
    .bind(projectId, JSON.stringify({ add: [{ name: 'Roof slab', kind: 'floor', position: [0, 0, 0], rotation: [0, 0, 0], size: [12, 0.2, 12], color: 'muted' }], change: [], remove: [] })).run();
  await page.goto(`/locations/${locationId}`);
  await expect(page.getByTestId('proposal-banner')).toContainText('Add a crane');
  await page.getByTestId('proposal-banner').getByRole('link', { name: 'Review' }).first().click();
  await expect(page.getByTestId('proposal-summary')).toContainText('1 added');
  await expect(page.getByTestId('viewport').locator('canvas')).toBeVisible();
  await page.getByTestId('proposal-save').click();
  await expect(page.getByTestId('viewport').locator('canvas')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('part-row').filter({ hasText: 'Harbor crane' })).toBeVisible();
  await page.goto(`/proposals/p-stale`);
  await page.getByTestId('proposal-save').click();
  await expect(page.getByTestId('proposal-error')).toContainText('no longer');
  await page.getByTestId('proposal-discard').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Harbor Chase' })).toBeVisible();
  await expect(page.getByTestId('proposal-row')).toHaveCount(1);
  await page.getByTestId('proposal-row').getByRole('link', { name: 'Review' }).click();
  await page.getByTestId('proposal-save').click();
  await expect(page.getByTestId('viewport').locator('canvas')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('part-row').filter({ hasText: 'Roof slab' })).toBeVisible();

  // F008: the library page; place a saved pose in another project's scene.
  await page.goto('/library');
  await expect(page.getByTestId('library-row')).toHaveCount(3);
  await page.getByTestId('library-row').filter({ hasText: 'Fence run' }).getByTestId('library-rename').click();
  await page.getByTestId('rename-input').fill('Long fence');
  await page.getByTestId('rename-save').click();
  await expect(page.getByTestId('library-row').filter({ hasText: 'Long fence' })).toBeVisible();
  await page.getByTestId('library-row').filter({ hasText: 'Pointing ahead' }).first().getByTestId('library-delete').click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByTestId('library-row')).toHaveCount(2);
  await createProject(page, 'Rooftop Talk');
  await createLocation(page, 'Roof', 'Empty floor');
  await page.getByRole('tab', { name: 'Stage' }).click();
  await page.getByTestId('add-asset-figure').click();
  await page.getByTestId('library-item').filter({ hasText: 'Pointing ahead' }).getByTestId('library-place').click();
  await expect(page.getByTestId('joint-head-y')).toHaveValue('20');
  await page.getByTestId('library-item').filter({ hasText: 'Long fence' }).getByTestId('library-place').click();
  await page.getByRole('tab', { name: 'Set' }).click();
  await expect(page.getByTestId('part-row').filter({ hasText: 'Back fence' })).toHaveCount(1);
  await saveScene(page);

  // Public picture: the Harbor Chase board with its storyboard.
  await page.goto(`/locations/${locationId}/cuts`);
  await expect(page.getByTestId('cut-card')).toHaveCount(2);
  await expect(page.getByTestId('cut-thumb').first()).toBeVisible();
  await runtime.assertBackLink(page);
  await runtime.screenshot(page);

  // Phone-sized smoke
  const phone = await (await runtime.context('member', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  await phone.goto('/');
  await expect(phone.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  await phone.getByTestId('new-project-name').fill('Phone sketch');
  await phone.getByTestId('create-project').click();
  await expect(phone.getByTestId('project-row').filter({ hasText: 'Phone sketch' })).toBeVisible();
  console.log('behavior: ok');
} finally {
  await runtime.close();
}
