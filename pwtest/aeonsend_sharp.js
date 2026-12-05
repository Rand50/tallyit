// Aeon's End art sharpness at phone 402@3x: every assets/aeonsend image on Setup and the board must carry >= 3 source px per CSS px
// (embedded bitmap width / rendered image width, using object-fit and background-size). ROOT=<repo> PORT=<port> node aeonsend_sharp.js
const path = require('path');
const L = require('./lib262.js'); const chromePath = require('./chrome_path');
const ROOT = process.env.ROOT || path.join(__dirname, '..'), PORT = Number(process.env.PORT || 54470), MIN = Number(process.env.MIN || 3);
const res = []; let fails = 0;
const check = (n, c, x) => { res.push((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + JSON.stringify(x).slice(0, 400))); if (!c) fails++; };
const probe = () => (async () => {
  const split = (s) => { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
  const meta = {}; const info = async (u) => { if (!meta[u]) { const t = await (await fetch(u)).text(); const sv = /<svg[^>]*\swidth="([\d.]+)"\s+height="([\d.]+)"/.exec(t); const m = /href="data:image\/(\w+);base64,([^"]+)"/.exec(t); const bi = new Image(); bi.src = 'data:image/' + m[1] + ';base64,' + m[2]; await bi.decode(); meta[u] = { sw: +sv[1], sh: +sv[2], bw: bi.naturalWidth, bh: bi.naturalHeight }; } return meta[u]; };
  const rows = []; const vw = innerWidth, vh = innerHeight;
  for (const el of document.querySelectorAll('body, body *')) {
    if (!el.checkVisibility || !el.checkVisibility()) continue; const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const cs = getComputedStyle(el); const id = el.id ? '#' + el.id : (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : el.tagName.toLowerCase());
    if (el.tagName === 'IMG' && /assets\/aeonsend\//.test(el.getAttribute('src') || '')) {
      const i = await info(el.getAttribute('src')); const fit = cs.objectFit; const sc = fit === 'cover' ? Math.max(r.width / i.sw, r.height / i.sh) : fit === 'contain' ? Math.min(r.width / i.sw, r.height / i.sh) : r.width / i.sw;
      rows.push({ el: id, src: el.getAttribute('src'), kind: 'img ' + fit, box: [Math.round(r.width), Math.round(r.height)], rw: +(i.sw * sc).toFixed(1), bw: i.bw, f: +(i.bw / (i.sw * sc)).toFixed(2) });
    }
    const imgs = split(cs.backgroundImage), sizes = split(cs.backgroundSize), atts = split(cs.backgroundAttachment);
    for (let k = 0; k < imgs.length; k++) { const m = /url\("?([^")]+)"?\)/.exec(imgs[k]); if (!m || !/assets\/aeonsend\//.test(m[1])) continue;
      const src = m[1].replace(location.href.replace(/[^/]*$/, ''), ''); const i = await info(m[1]); const fixed = (atts[k % atts.length] || '') === 'fixed';
      const W = fixed ? vw : el.clientWidth, H = fixed ? vh : el.clientHeight; const sz = (sizes[k % sizes.length] || 'auto').split(/\s+/); let w;
      if (sz[0] === 'cover') w = i.sw * Math.max(W / i.sw, H / i.sh); else if (sz[0] === 'contain') w = i.sw * Math.min(W / i.sw, H / i.sh);
      else if (/%$/.test(sz[0])) w = W * parseFloat(sz[0]) / 100; else if (/px$/.test(sz[0])) w = parseFloat(sz[0]);
      else if (sz[1] && /%$/.test(sz[1])) w = H * parseFloat(sz[1]) / 100 * i.sw / i.sh; else if (sz[1] && /px$/.test(sz[1])) w = parseFloat(sz[1]) * i.sw / i.sh; else w = i.sw;
      rows.push({ el: id, src, kind: 'bg ' + sizes[k % sizes.length], box: [Math.round(W), Math.round(H)], rw: +w.toFixed(1), bw: i.bw, f: +(i.bw / w).toFixed(2) }); }
  }
  return rows;
})();
(async () => {
  const srv = L.serve(ROOT, PORT);
  const b = await L.chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--hide-scrollbars'] });
  const vp = L.VPS.find((v) => v.n === 'phone402'); const { ctx, P } = await L.open(b, vp, PORT);
  const tap = async (sel) => { await P.click(sel); await L.sleep(150); };
  const all = [];
  const scan = async (where) => { const rows = await P.evaluate(probe); rows.forEach((r) => all.push(Object.assign({ where }, r))); return rows.length; };
  await P.evaluate(() => { window.discardGame && window.discardGame(); window.showView('new'); window.selectGame('aeonsend'); }); await L.sleep(600);
  await P.fill('#new-player-name', 'Audrey'); await P.click('#btn-add-player'); await L.sleep(200);
  const n1 = await scan('setup');
  const nems = await P.evaluate(() => [...document.querySelectorAll('#ae-setup .ae-ncard')].map((x) => x.dataset.key));
  await tap('#ae-setup .ae-mcard[data-key="kadir"]'); await tap('#ae-setup .ae-mcard[data-key="brama"]');
  await tap(`#ae-setup .ae-ncard[data-key="${nems[0]}"]`); const n2 = await scan('setup picked');
  for (const k of nems) {
    await P.evaluate(() => { window.discardGame && window.discardGame(); window.showView('new'); window.selectGame('aeonsend'); }); await L.sleep(500);
    if (!(await P.$('#ae-setup .ae-mcard[data-key="kadir"]'))) { await P.fill('#new-player-name', 'Audrey'); await P.click('#btn-add-player'); await L.sleep(200); }
    for (const mk of ['kadir', 'brama']) await P.evaluate((mk) => { const c = document.querySelector(`#ae-setup .ae-mcard[data-key="${mk}"]`); if (c && !c.disabled) c.click(); }, mk);
    await L.sleep(200); await tap(`#ae-setup .ae-ncard[data-key="${k}"]`);
    await P.evaluate(() => document.getElementById('btn-v21-start-scoring').click()); await L.sleep(1000);
    await scan('board ' + k);
  }
  check(`[phone402] probe found aeonsend images on Setup (${n1}, ${n2}) and on 6 boards`, n1 > 0 && n2 > 0 && new Set(all.filter((r) => /^board/.test(r.where)).map((r) => r.where)).size === 6, nems);
  const seen = {};
  for (const r of all) { const key = r.where.replace(/ \w+$/, (m) => (/^board/.test(r.where) ? ' *' : m)) + ' ' + r.el + ' ' + r.src; const k2 = r.el + ' ' + r.src + ' ' + r.kind;
    if (seen[k2] && seen[k2].f <= r.f) continue; seen[k2] = r; }
  for (const r of Object.values(seen).sort((a, b) => a.f - b.f)) check(`[phone402] ${r.src} as ${r.el} (${r.kind}, ${r.where}): ${r.bw}px over ${r.rw} CSS px = ${r.f}x >= ${MIN}x`, r.f >= MIN, r);
  await ctx.close(); await b.close(); srv.close();
  console.log(res.join('\n')); console.log(fails ? `${fails} FAILED` : `ALL ${res.length} PASSED`); process.exit(fails ? 1 : 0);
})();
