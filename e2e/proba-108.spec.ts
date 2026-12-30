/** #108: tymczasowa próba czerwonego wyniku w CI, nie trafia do main. */
import { spawn, spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';

for (const kontener of ['supabase_edge_runtime_redacta', 'supabase_kong_redacta']) {
  test(`próba czerwona: wstrzymany ${kontener}`, async ({ page, request }) => {
    await request.get('/api/health', { timeout: 60_000 });
    await page.goto('/');
    spawnSync('docker', ['pause', kontener]);
    // Wznowienie po końcu testu, więc zapytanie przerywa zamknięcie strony, jak w prawdziwych przypadkach.
    spawn('sh', ['-c', `sleep 6; docker unpause ${kontener}`], { detached: true, stdio: 'ignore' }).unref();
    await page.evaluate(() => {
      void fetch('/api/health?token=TAJNEKRUGS4Z&email=ewa%40iskt.example').then(() => (document.title = 'gotowe'), () => {});
    });
    await expect(page).toHaveTitle('gotowe', { timeout: 3_000 });
  });
}

test('po próbie: API znów odpowiada', async ({ request }) => {
  await expect(async () => expect((await request.get('/api/health', { timeout: 3_000 })).status()).toBe(200)).toPass({ timeout: 30_000 });
});
