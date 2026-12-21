// Edit Name layout check: iPhone 402, iPad portrait/landscape, desktop 1440.
// Screenshots go to OUT (default /opt/cursor/artifacts).
const { chromium } = require('playwright-core');
const chromePath = require('./chrome_path');
const L = require('./lib262');
const fs = require('fs');
const path = require('path');

const ROOT = process.env.ROOT || path.join(__dirname, '..');
const OUT = process.env.OUT || '/opt/cursor/artifacts';
const PORT = Number(process.env.PORT || 54341);
fs.mkdirSync(OUT, { recursive: true });

const VPS = [
  { n: 'phone402', w: 402, h: 874, s: 3, m: true, top: 62, bottom: 34 },
  { n: 'ipadP', w: 820, h: 1180, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'ipadL', w: 1180, h: 820, s: 2, m: true, top: 24, bottom: 20 },
  { n: 'desk', w: 1440, h: 900, s: 1, m: false, top: 0, bottom: 0 }
];

let failed = 0;
function check(name, ok, extra) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  if (!ok) failed++;
}

(async () => {
  const server = L.serve(ROOT, PORT);
  const browser = await chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox'] });
  try {
    for (const vp of VPS) {
      const { ctx, P, errs } = await L.open(browser, vp, PORT);
      await P.click('#nav-social');
      await L.sleep(700);
      const card = await P.evaluate(() => ({
        name: (document.getElementById('soc-display-name-label') || {}).textContent,
        edit: (() => { const b = document.getElementById('btn-edit-display-name'); const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), visible: b.checkVisibility() }; })(),
        scroll: document.documentElement.scrollWidth === innerWidth
      }));
      check(vp.n + ' friends card shows the name and a 44px Edit', card.name && card.edit.visible && card.edit.h >= 44 && card.edit.w >= 44 && card.scroll, card);
      await P.screenshot({ path: path.join(OUT, 'display-name-' + vp.n + '-friends-card.png') });

      await P.click('#btn-header-menu');
      await L.sleep(200);
      const menu = await P.evaluate(() => {
        const b = document.getElementById('btn-menu-edit-name');
        const r = b.getBoundingClientRect();
        return {
          open: !document.getElementById('v20-header-menu').hidden,
          label: b.textContent.replace(/\s+/g, ' ').trim(),
          name: (document.getElementById('v20-hmenu-name') || {}).textContent,
          h: Math.round(r.height),
          scroll: document.documentElement.scrollWidth === innerWidth
        };
      });
      check(vp.n + ' account menu has Edit Name under the display name', menu.open && menu.label === 'Edit Name' && menu.h >= 44 && menu.scroll, menu);
      await P.screenshot({ path: path.join(OUT, 'display-name-' + vp.n + '-account-menu.png') });

      await P.click('#btn-menu-edit-name');
      await L.sleep(250);
      const sheet = await P.evaluate(() => {
        const s = document.getElementById('dn-sheet');
        const inp = document.getElementById('soc-display-name');
        const save = document.getElementById('btn-save-display-name');
        const cancel = document.getElementById('dn-cancel');
        const cs = getComputedStyle(inp);
        const card = s.querySelector('.dn-card');
        return {
          open: !s.hidden,
          role: s.getAttribute('role'),
          modal: s.getAttribute('aria-modal'),
          font: parseFloat(cs.fontSize),
          save: save.textContent.trim(),
          saveH: Math.round(save.getBoundingClientRect().height),
          cancelH: Math.round(cancel.getBoundingClientRect().height),
          blur: getComputedStyle(card).backdropFilter,
          scroll: document.documentElement.scrollWidth === innerWidth,
          navHidden: getComputedStyle(document.querySelector('.bottom-nav')).visibility === 'hidden'
        };
      });
      check(vp.n + ' Edit Name sheet is solid, 16px, 44px actions, no sideways scroll', sheet.open && sheet.role === 'dialog' && sheet.modal === 'true' && sheet.font >= 16 && sheet.save === 'Save Name' && sheet.saveH >= 44 && sheet.cancelH >= 44 && (sheet.blur === 'none' || sheet.blur === '') && sheet.scroll && sheet.navHidden, sheet);
      await P.screenshot({ path: path.join(OUT, 'display-name-' + vp.n + '-sheet.png') });

      await P.fill('#soc-display-name', '   ');
      await P.click('#btn-save-display-name');
      await L.sleep(150);
      const empty = await P.evaluate(() => ({ err: document.getElementById('dn-error').textContent, open: !document.getElementById('dn-sheet').hidden }));
      check(vp.n + ' empty name stays on the sheet with an inline error', empty.open && /Enter a name/.test(empty.err), empty);

      const next = 'Rand ' + vp.n;
      await P.fill('#soc-display-name', next);
      await P.keyboard.press('Enter');
      await L.sleep(400);
      const saved = await P.evaluate(() => ({
        open: !document.getElementById('dn-sheet').hidden,
        label: document.getElementById('soc-display-name-label').textContent,
        self: window.ScoreTracker.getState().selfPlayer && window.ScoreTracker.getState().selfPlayer.name,
        cached: window.SocialAPI.getCachedProfile() && window.SocialAPI.getCachedProfile().display_name,
        scroll: document.documentElement.scrollWidth === innerWidth
      }));
      check(vp.n + ' save updates the profile card and default player with no reload', !saved.open && saved.label === next && saved.self === next && saved.cached === next && saved.scroll, saved);
      await P.screenshot({ path: path.join(OUT, 'display-name-' + vp.n + '-friends-updated.png') });

      await P.click('#nav-new');
      await L.sleep(300);
      const chip = await P.evaluate(() => {
        const c = document.getElementById('chip-self');
        return c ? c.textContent.replace(/\s+/g, ' ').trim() : '';
      });
      // Setup may not be open yet; open a game if the chip is not on screen.
      if (!chip) {
        await P.evaluate(() => window.quickStart && window.quickStart('catan'));
        await L.sleep(400);
      }
      const chip2 = await P.evaluate(() => {
        const c = document.getElementById('chip-self');
        return { text: c ? c.textContent.replace(/\s+/g, ' ').trim() : '', scroll: document.documentElement.scrollWidth === innerWidth };
      });
      check(vp.n + ' You chip uses the new name', chip2.text.indexOf(next) === 0 && chip2.scroll, chip2);
      check(vp.n + ' no page errors', errs.length === 0, errs.slice(0, 4));
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASSED');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
