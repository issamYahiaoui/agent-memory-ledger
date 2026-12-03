// Records the README demo (assets/demo.gif + assets/demo.png) and the captioned walkthrough
// (docs/walkthrough.mp4) from the running inspector: `make demo`. Needs the API and inspector up
// and seeded (demo/seed.ts), Playwright's Chromium and ffmpeg. Never recorded by hand.
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { chromium, type Page } from 'playwright';

const web = process.env['LEDGER_WEB_URL'] ?? 'http://localhost:3001';
const subject = process.env['LEDGER_SUBJECT'] ?? 'ada';
const size = { width: 1280, height: 720 };
const pause = (page: Page, ms: number) => page.waitForTimeout(ms);

async function caption(page: Page, text: string | null): Promise<void> {
  await page.evaluate((t) => {
    document.getElementById('demo-caption')?.remove();
    if (t === null) return;
    const el = document.createElement('div');
    el.id = 'demo-caption';
    el.textContent = t;
    el.setAttribute(
      'style',
      'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);max-width:1000px;padding:14px 22px;' +
        'background:#f5f5f5;color:#0a0a0a;font:500 22px/1.35 "DM Sans",system-ui,sans-serif;' +
        'border:1px solid #757575;border-radius:60px;z-index:99999',
    );
    document.body.appendChild(el);
  }, text);
}

async function slide(page: Page, title: string, body: string): Promise<void> {
  // Black and white, like the inspector it introduces.
  await page.setContent(`<body style="margin:0;height:100vh;display:flex;flex-direction:column;justify-content:center;
    padding:0 120px;background:#0a0a0a;color:#f5f5f5;font-family:'DM Sans',system-ui,sans-serif">
    <h1 style="font:500 56px/1.1 Outfit,system-ui,sans-serif;letter-spacing:-0.03em;margin:0 0 24px">${title}</h1>
    <pre style="font-size:22px;line-height:1.5;color:#bdbdbd;white-space:pre-wrap;margin:0">${body}</pre></body>`);
}

async function recall(page: Page, query: string, weights?: Record<string, number>): Promise<void> {
  await page.goto(`${web}/recall`);
  await page.getByLabel('Subject').selectOption(subject);
  if (weights !== undefined) {
    for (const [factor, value] of Object.entries(weights)) {
      await page.locator(`#${factor}`).fill(String(value));
    }
  }
  await page.getByLabel('Query').pressSequentially(query, { delay: 25 });
  await page.getByRole('button', { name: 'Recall' }).click();
  await page.locator('[aria-live=polite]').getByRole('img').first().waitFor();
}

async function record(name: string, script: (page: Page) => Promise<void>): Promise<string> {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: size, recordVideo: { dir: '.demo', size } });
  const page = await context.newPage();
  await script(page);
  const video = page.video();
  await context.close();
  await browser.close();
  if (video === null) throw new Error(`no video recorded for ${name}`);
  return video.path();
}

mkdirSync('.demo', { recursive: true });
mkdirSync('docs', { recursive: true });

// Short demo: under 30 seconds, no captions.
const short = await record('demo', async (page) => {
  await page.goto(`${web}/decisions?subject=${subject}`);
  await pause(page, 3500);
  await page
    .getByText(/^Compared with/)
    .first()
    .click();
  await pause(page, 2500);
  await recall(page, 'What does Ada drink in the morning?');
  await pause(page, 3500);
  await page.screenshot({ path: 'assets/demo.png' });
  await recall(page, 'What does Ada drink in the morning?', {
    similarity: 0.1,
    recency: 0,
    importance: 1,
  });
  await pause(page, 3500);
});
const palette = '.demo/palette.png';
execFileSync('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-i',
  short,
  '-vf',
  'fps=8,scale=960:-1:flags=lanczos,palettegen=max_colors=96',
  palette,
]);
execFileSync('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-i',
  short,
  '-i',
  palette,
  '-lavfi',
  'fps=8,scale=960:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4',
  'assets/demo.gif',
]);

// Walkthrough: 1 to 3 minutes, with captions.
const walkthrough = await record('walkthrough', async (page) => {
  await slide(
    page,
    '📒 Ledger',
    'A memory service for agents where every write records why it happened\nand every recall shows its score.',
  );
  await pause(page, 5000);
  await page.goto(`${web}/decisions?subject=${subject}`);
  await caption(
    page,
    'An agent sent four short conversations about Ada. Every fact went through the write policy.',
  );
  await pause(page, 7000);
  await caption(
    page,
    'Each decision is in the ledger with its reason: add, reject as a duplicate, update, contradiction.',
  );
  await pause(page, 7000);
  await page
    .getByText(/^Compared with/)
    .first()
    .click();
  await caption(
    page,
    'It also keeps everything the policy compared: each stored memory, its similarity and the relation.',
  );
  await pause(page, 7000);
  await page.goto(`${web}/memories?subject=${subject}`);
  await caption(
    page,
    'Memories are event-sourced. The current state is a projection of the ledger, rebuilt from it in tests.',
  );
  await pause(page, 7000);
  await caption(
    page,
    'A negated fact is stored, and both memories are marked as contradicting each other.',
  );
  await pause(page, 6000);
  await recall(page, 'What does Ada drink in the morning?');
  await caption(
    page,
    'Recall returns each memory with its score: similarity, recency and importance, each times its weight.',
  );
  await pause(page, 8000);
  await caption(
    page,
    'The bars are the contributions. They add up to the score, so the ranking explains itself.',
  );
  await pause(page, 6000);
  await recall(page, 'What does Ada drink in the morning?', {
    similarity: 0.1,
    recency: 0,
    importance: 1,
  });
  await caption(
    page,
    'Weight importance instead, and the peanut allergy outranks the tea preference.',
  );
  await pause(page, 7000);
  await slide(
    page,
    'Same tools over MCP',
    'remember  → goes through the write policy, returns the decision and its reason\nrecall    → results with the score breakdown\nforget    → two calls: a preview with a confirmation token, then the forget\n\n{ "type": "http", "url": "…/mcp", "headers": { "Authorization": "Bearer lk_…" } }',
  );
  await pause(page, 9000);
  await slide(
    page,
    'Measured, not claimed',
    'LongMemEval recall, recall latency at 10k and 100k memories\nand the share of each write decision are regenerated by make stats\nand make bench. See "By the numbers" in the README.',
  );
  await pause(page, 7000);
});
execFileSync('ffmpeg', [
  '-y',
  '-loglevel',
  'error',
  '-i',
  walkthrough,
  '-c:v',
  'libx264',
  '-pix_fmt',
  'yuv420p',
  '-crf',
  '28',
  '-preset',
  'slow',
  '-movflags',
  '+faststart',
  'docs/walkthrough.mp4',
]);

for (const file of ['assets/demo.gif', 'assets/demo.png', 'docs/walkthrough.mp4']) {
  console.log(`${file}: ${(statSync(file).size / 1e6).toFixed(2)} MB`);
}
