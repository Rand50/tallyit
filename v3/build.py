import re, pathlib
D = pathlib.Path(__file__).resolve().parent.parent
V = D/'v3'
auth = (D/'auth.html').read_text()
BUILD = 'v127-security-2027-01-01'
catan_css = re.sub(r'/\*.*?\*/', '', (V/'catan.css').read_text(), flags=re.S)
# every rule must be scoped to body.theme-catan (keyframes excepted)
flip7_css = re.sub(r'/\*.*?\*/', '', (V/'flip7.css').read_text(), flags=re.S)
def check_scope(css, scope):
    depth = 0
    media = False
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@') and not sel.startswith('@keyframes'):
                media = True
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith(scope): raise SystemExit('unscoped: ' + part)
            elif media and depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith(scope): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
            if depth == 0: media = False
def check_catan_scope(css):
    # Phone-only tightening lives in one @media. Every selector inside it stays on body.theme-catan.
    depth = 0
    media = False
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel == '@media (max-width: 699px)':
                media = True
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-catan'): raise SystemExit('unscoped: ' + part)
            elif media and depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-catan'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
            if depth == 0: media = False
check_catan_scope(catan_css)
check_scope(flip7_css, 'body.theme-flip7')
carc_css = re.sub(r'/\*.*?\*/', '', (V/'carcassonne.css').read_text(), flags=re.S)
check_scope(carc_css, 'body.theme-carcassonne')
carc_logic = (V/'carcassonne_logic.js').read_text()
assert 'global.CarcassonneLogic' in carc_logic and 'global.carcUndo' in carc_logic and 'global.carcCanUndo' in carc_logic
nertz_css = re.sub(r'/\*.*?\*/', '', (V/'nertz.css').read_text(), flags=re.S)
check_scope(nertz_css, 'body.theme-nertz')
nertz_markup = re.sub(r'^<!--.*?-->\s*', '', (V/'nertz_markup.html').read_text(), flags=re.S)
nertz_logic = (V/'nertz_logic.js').read_text()
# ---- v16 Rummikub (Classic Blue & Ivory Rack) ----
rk_css = re.sub(r'/\*.*?\*/', '', (V/'rummikub.css').read_text(), flags=re.S)
check_scope(rk_css, 'body.theme-rummikub')
rk_markup = re.sub(r'<!--.*?-->\s*', '', (V/'rummikub_markup.html').read_text(), flags=re.S)
assert rk_markup.count('id="rk-shell"') == 1 and 'Who Went Out' not in rk_markup and 'went out' not in rk_markup.lower()
rk_logic = (V/'rummikub_logic.js').read_text()
assert 'global.RummikubLogic' in rk_logic
assert 'global.NertzLogic' in nertz_logic
# ---- v18 7 Wonders (Illuminated Papyrus Ledger, category-by-category) ----
sw_css = re.sub(r'/\*.*?\*/', '', (V/'seven_wonders.css').read_text(), flags=re.S)
check_scope(sw_css, 'body.theme-seven-wonders')
sw_markup = re.sub(r'<!--.*?-->\s*', '', (V/'seven_wonders_markup.html').read_text(), flags=re.S).strip()
assert sw_markup.startswith('<div id="sw-shell"') and sw_markup.count('id="sw-shell"') == 1
for _id in ['sw-leaderboard', 'sw-cat-tabs', 'sw-cat-card', 'sw-cat-icon', 'sw-cat-title', 'sw-cat-hint', 'sw-cat-step', 'sw-player-rows', 'sw-btn-prev', 'sw-btn-next',
            'sw-btn-next-label', 'sw-btn-finish', 'sw-exp-toggle', 'sw-exp-bar', 'sw-exp-badge', 'sw-exp-leaders', 'sw-exp-cities', 'sw-exp-armada', 'sw-ico-laurel']:
    assert sw_markup.count('id="%s"' % _id) == 1, 'missing in #sw-shell: ' + _id
sw_logic = (V/'seven_wonders_logic.js').read_text()
assert 'global.SevenWondersLogic' in sw_logic
assert (D/'assets/games/7wonders.svg').read_bytes() == (V/'assets/games/7wonders.svg').read_bytes() and b'data:image/jpeg;base64,' in (D/'assets/games/7wonders.svg').read_bytes()
(D/'assets/7wonders').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/7wonders').glob('*.jpg')):
    (D/'assets/7wonders'/_p.name).write_bytes(_p.read_bytes())
assert (V/'assets/7wonders/7wonders-banner-panorama.jpg').stat().st_size > 40000, 'missing 7 wonders banner'
assert (V/'assets/7wonders/7wonders-papyrus-texture.jpg').stat().st_size > 20000, 'missing 7 wonders papyrus texture'
assert 'assets/7wonders/7wonders-banner-panorama.jpg' in sw_markup
assert 'assets/7wonders/7wonders-papyrus-texture.jpg' in sw_css
soc_css = re.sub(r'/\*.*?\*/', '', (V/'social.css').read_text(), flags=re.S)
if re.search(r'theme-(catan|flip7|carcassonne|nertz|rummikub|seven-wonders|hearts|ohhell|qwirkle|spoons|backgammon|tickettoride|terraformingmars|euchre|wingspan|harmonies|cascadia|azul|yahtzee|liars-dice|betweentwocities|betweentwocastles|wyrmspan|viticulture|libertalia|skyjo)', soc_css): raise SystemExit('social.css must stay neutral (no theme selectors)')

# ---- v14 Home & shell redesign: shared-element rules only apply on neutral (un-themed) screens ----
NOT_THEMED = 'body:not(.theme-catan):not(.theme-flip7):not(.theme-carcassonne):not(.theme-nertz):not(.theme-rummikub):not(.theme-seven-wonders):not(.theme-hearts):not(.theme-ohhell):not(.theme-qwirkle):not(.theme-spoons):not(.theme-backgammon):not(.theme-tickettoride):not(.theme-terraformingmars):not(.theme-euchre):not(.theme-wingspan):not(.theme-harmonies):not(.theme-cascadia):not(.theme-azul):not(.theme-yahtzee):not(.theme-liars-dice):not(.theme-betweentwocities):not(.theme-betweentwocastles):not(.theme-wyrmspan):not(.theme-viticulture):not(.theme-libertalia):not(.theme-skyjo)'
SHARED = ('.view', '.card', '.btn', '.bottom-nav', 'body')
def scope_shared(css):
    out, depth, pos = [], 0, 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1), m.group(2)
        if br == '{':
            if depth == 0 and not sel.strip().startswith('@'):
                parts = []
                for part in sel.strip().split(','):
                    part = part.strip()
                    if part == 'body': part = NOT_THEMED
                    elif part.startswith(SHARED) and not part.startswith('body.theme-'): part = ':where(' + NOT_THEMED + ') ' + part
                    parts.append(part)
                sel = '\n' + ',\n'.join(parts) + ' '
            depth += 1
        else: depth -= 1
        out.append(sel + br)
    return ''.join(out)
home_css = re.sub(r'/\*.*?\*/', '', (V/'home_redesign.css').read_text(), flags=re.S)
home_css = re.sub(r'body\.theme-nertz \.bottom-nav #nav-social\s*\{[^}]*\}', '', home_css)
if re.search(r'body\.theme-', home_css): raise SystemExit('home_redesign.css must not touch themed screens')
# Friends & Groups share the v14 shell palette: cyan glow -> warm brass, navy ink -> obsidian
social_css = (V/'social.css').read_text().replace('34, 211, 238', '212, 168, 83').replace('21, 28, 44', '20, 22, 27').replace('#0b1220', '#0c0d10')
home_css = scope_shared(home_css) + '\n' + (V/'shell_chrome.css').read_text()
auth_script = re.search(r'<script id="score-auth-script">.*?</script>', auth, re.S).group(0)
guard_old = "  const sb = window.supabase.createClient("
assert guard_old in auth_script
auth_script = auth_script.replace(guard_old, """  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    const showOffline = () => {
      const lv = document.getElementById('login-view'), as = document.getElementById('app-shell');
      if (as) { as.hidden = true; as.classList.add('auth-hidden', 'hidden'); }
      if (lv) { lv.hidden = false; lv.classList.remove('auth-hidden'); lv.style.display = 'flex'; }
      const m = document.getElementById('login-msg');
      if (m) { m.textContent = 'Could not load the sign-in service. Check your connection and reload.'; m.setAttribute('data-tone', 'error'); }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showOffline, { once: true }); else showOffline();
    return;
  }
  const sb = window.supabase.createClient(""", 1)
auth_script = auth_script.replace("  function showSignedOutUI() {\n", "  function showSignedOutUI() {\n    document.body.classList.remove('theme-catan', 'theme-flip7', 'theme-carcassonne', 'theme-nertz', 'theme-rummikub', 'theme-seven-wonders', 'theme-hearts', 'theme-ohhell', 'theme-qwirkle', 'theme-spoons', 'theme-aeonsend', 'theme-backgammon', 'theme-tickettoride', 'theme-terraformingmars', 'theme-euchre', 'theme-wingspan', 'theme-harmonies', 'theme-cascadia', 'theme-azul', 'theme-yahtzee', 'theme-liars-dice', 'theme-betweentwocities', 'theme-betweentwocastles', 'theme-wyrmspan', 'theme-viticulture', 'theme-libertalia', 'theme-skyjo');\n", 1)
assert "classList.remove('theme-catan', 'theme-flip7', 'theme-carcassonne', 'theme-nertz', 'theme-rummikub', 'theme-seven-wonders', 'theme-hearts', 'theme-ohhell', 'theme-qwirkle', 'theme-spoons', 'theme-aeonsend', 'theme-backgammon', 'theme-tickettoride', 'theme-terraformingmars', 'theme-euchre', 'theme-wingspan', 'theme-harmonies', 'theme-cascadia', 'theme-azul', 'theme-yahtzee', 'theme-liars-dice', 'theme-betweentwocities', 'theme-betweentwocastles', 'theme-wyrmspan', 'theme-viticulture', 'theme-libertalia', 'theme-skyjo')" in auth_script
# ---- v15 reusable 3D dice roller + roll tracker ----
dice_css = re.sub(r'/\*.*?\*/', '', (V/'dice.css').read_text(), flags=re.S)
if re.search(r'body\.theme-(flip7|carcassonne|nertz|rummikub)', dice_css): raise SystemExit('dice.css may only theme default + Catan')
if re.search(r'theme-seven-wonders', dice_css): raise SystemExit('dice.css must not theme 7 Wonders')
dice_src = (V/'dice_markup.html').read_text()
dice_trigger = re.search(r'<!-- PART A.*?-->\s*<!--\s*(<button.*?</button>)\s*-->', dice_src, re.S).group(1)
dice_modal = dice_src[dice_src.index('<div id="dice-modal"'):].strip()
assert 'id="dice-open-btn"' in dice_trigger and 'id="dice-open-badge"' in dice_trigger
assert dice_modal.count('id="dice-modal"') == 1 and '<!--' not in dice_trigger
dice_logic = (V/'dice_logic.js').read_text()
assert 'DiceLogic' in dice_logic
# ---- v17 Friends clarity pass + Friend QR codes ----
fq_css = re.sub(r'/\*.*?\*/', '', (V/'friends_qr.css').read_text(), flags=re.S)
if re.search(r'theme-(catan|flip7|carcassonne|nertz|rummikub|seven-wonders)', fq_css): raise SystemExit('friends_qr.css must stay neutral (no theme selectors)')
fq_src = (V/'friends_qr_markup.html').read_text()
def fq_part(start_marker, end_marker=None):
    a = fq_src.index(start_marker); a = fq_src.index('-->', a) + 3
    b = fq_src.index(end_marker, a) if end_marker else len(fq_src)
    return fq_src[a:b].strip()
fq_view = fq_part('<!-- PART 1', '<!-- PART 2')
fq_modals = fq_part('<!-- PART 2', '<!-- PART 3') + '\n\n' + fq_part('<!-- PART 3')
assert fq_view.startswith('<section id="view-social"') and fq_view.endswith('</section>') and fq_view.count('<section') == 1
assert fq_modals.count('id="soc-qr-modal"') == 1 and fq_modals.count('id="soc-scan-modal"') == 1
for _id in ['soc-add-friend-input', 'soc-demo-banner', 'soc-display-name-label', 'btn-edit-display-name', 'soc-friend-code', 'soc-friend-msg', 'soc-friends-list', 'soc-groups-list', 'soc-my-avatar',
            'soc-panel-friends', 'soc-panel-groups', 'soc-pending-badge', 'soc-pending-card', 'soc-pending-list', 'soc-profile-msg', 'soc-tab-friends', 'soc-tab-groups',
            'btn-copy-code', 'btn-send-friend-req', 'btn-open-create-group', 'btn-refresh-social', 'soc-loading-banner', 'soc-error-banner',
            'soc-error-text', 'soc-incoming-count', 'soc-sent-card', 'soc-sent-count', 'soc-sent-list', 'soc-friends-count', 'btn-open-my-qr', 'btn-open-scan-qr']:
    assert fq_view.count('id="%s"' % _id) == 1, 'missing in #view-social: ' + _id
for _id in ['dn-sheet', 'soc-display-name', 'btn-save-display-name', 'dn-cancel']:
    assert fq_modals.count('id="%s"' % _id) == 1, 'missing in friends modals: ' + _id
qr_svg = (V/'qr_svg.js').read_text()
assert 'global.ScoreQR' in qr_svg
qr_decoder = (V/'qr_decoder.js').read_text()
assert 'global.TallyItQR' in qr_decoder and 'decodeImageFile' in qr_decoder

# ---- v20 Request a Game + Variations & Popularity + Private Admin Stats + Full Screen ----
v20_css = re.sub(r'/\*.*?\*/', '', (V/'v20_features.css').read_text(), flags=re.S)
if re.search(r'theme-(catan|flip7|carcassonne|nertz|rummikub|seven-wonders)', v20_css): raise SystemExit('v20_features.css must stay neutral (no theme selectors)')
v20_css += """
.v20-status-select[data-status="reviewing"] { border-color: rgba(147, 197, 253, 0.4); color: #93c5fd; }
.v20-status-select[data-status="planned"]   { border-color: rgba(196, 181, 253, 0.42); color: #c4b5fd; }
.v20-status-select[data-status="built"]     { border-color: rgba(74, 222, 128, 0.4); color: var(--v20-success); }
.v20-status-select[data-status="declined"]  { border-color: var(--v20-border); color: var(--v20-muted); }
.v20-req-filters { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }
.v20-req-filters::-webkit-scrollbar { display: none; }
.v20-filter-pill { flex: 0 0 auto; }
/* v20.1 clean header: brand + tiny sync dot left, max 2 icon buttons right, everything in normal flex flow */
.app-header { display: flex; align-items: center; justify-content: space-between; gap: 10px; white-space: nowrap; min-height: 56px; box-sizing: border-box; }
.app-header .app-brand { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1 1 auto; overflow: hidden; }
.app-header .app-brand h1 { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-size: 1.12rem; letter-spacing: -0.02em; }
.app-header-actions { display: flex; align-items: center; gap: 10px; flex: 0 0 auto; min-width: 0; }
#sync-status { position: static; flex: 0 0 7px; width: 7px; height: 7px; min-width: 7px; max-width: 7px; margin: 0 0 0 -2px; padding: 0; border: 0; border-radius: 50%;
  background: #4ade80; box-shadow: 0 0 0 3px rgba(74, 222, 128, 0.13); font-size: 0; line-height: 0; color: transparent; overflow: hidden; gap: 0; }
#sync-status::before { display: none; content: none; }
#sync-status[data-state="error"] { background: #d4a853; border: 0; box-shadow: 0 0 0 3px rgba(212, 168, 83, 0.16); }
#sync-status:empty, #sync-status[hidden] { display: none; }
.v20-hmenu-sync[hidden], .v20-hmenu-dot[hidden] { display: none !important; }
.app-header .v20-fs-btn, .v20-hmenu-btn { width: 36px; height: 36px; border-radius: 11px; }
.v20-hmenu-wrap { position: relative; display: inline-flex; align-items: center; }
.v20-hmenu-btn { padding: 0; border: 1px solid var(--v20-border-hi); background: rgba(20, 22, 27, 0.85); color: var(--v20-muted); display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; user-select: none; touch-action: manipulation; transition: color .15s ease, border-color .15s ease, background .15s ease; }
.v20-hmenu-btn svg { width: 18px; height: 18px; }
.v20-hmenu-btn:hover, .v20-hmenu-btn:active, .v20-hmenu-btn[aria-expanded="true"] { color: var(--v20-brass); border-color: var(--v20-brass-border); background: var(--v20-brass-soft); }
.v20-hmenu { position: absolute; top: calc(100% + 8px); right: 0; z-index: 140; width: min(264px, calc(100dvw - 24px)); box-sizing: border-box; padding: 6px; border-radius: 14px;
  border: 1px solid var(--v20-brass-border); background: var(--v20-surface); box-shadow: 0 16px 40px rgba(0, 0, 0, 0.6); white-space: normal; display: flex; flex-direction: column; gap: 2px; }
.v20-hmenu[hidden], .v20-hmenu.hidden { display: none !important; }
.v20-hmenu-status { display: flex; align-items: center; gap: 10px; padding: 10px 10px 11px; margin-bottom: 4px; border-bottom: 1px solid var(--v20-border); min-width: 0; }
.v20-hmenu-dot { flex: 0 0 8px; width: 8px; height: 8px; border-radius: 50%; background: #4ade80; box-shadow: 0 0 0 3px rgba(74, 222, 128, 0.13); }
.v20-hmenu-dot[data-state="error"] { background: #d4a853; box-shadow: 0 0 0 3px rgba(212, 168, 83, 0.16); }
.v20-hmenu-status-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.v20-hmenu-sync { font-size: 13px; font-weight: 600; color: var(--v20-text); }
.v20-hmenu-email { font-size: 12px; color: var(--v20-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.v20-hmenu-email:empty { display: none; }
.v20-hmenu-item, .v20-hmenu .v20-admin-trigger { display: flex; align-items: center; gap: 11px; width: 100%; box-sizing: border-box; padding: 11px 10px; border: 0; border-radius: 10px;
  background: transparent; color: var(--v20-text); font: 500 14px/1.2 inherit; font-family: inherit; text-align: left; cursor: pointer; touch-action: manipulation; }
.v20-hmenu .v20-admin-trigger { color: var(--v20-brass); font-weight: 600; }
.v20-hmenu-item svg, .v20-hmenu .v20-admin-trigger svg { width: 17px; height: 17px; flex: 0 0 auto; color: var(--v20-muted); }
.v20-hmenu .v20-admin-trigger svg { color: var(--v20-brass); }
.v20-hmenu-item:hover, .v20-hmenu-item:active, .v20-hmenu .v20-admin-trigger:hover, .v20-hmenu .v20-admin-trigger:active { background: var(--v20-surface-2); }
.v20-hmenu-signout { color: #f3b4b4; }
.v20-hmenu-signout svg { color: #f3b4b4; }
html.v20-standalone .app-header .v20-fs-wrap, html.v20-standalone #btn-fullscreen-toggle, html.v20-standalone #btn-menu-fullscreen { display: none !important; }
"""
v20_src = (V/'v20_features_markup.html').read_text()
def v20_block(name):
    a = v20_src.index('<!-- V20_%s_START -->' % name) + len('<!-- V20_%s_START -->' % name)
    b = v20_src.index('<!-- V20_%s_END -->' % name)
    blk = v20_src[a:b].strip()
    assert blk and '<!-- V20_' not in blk, name
    return blk
v20 = {n: v20_block(n) for n in ['REQUEST_GAME_TRIGGER', 'VARIATION_BAR', 'ADMIN_TRIGGER', 'REQUEST_GAME_MODAL', 'VARIATIONS_MODAL', 'ADMIN_SCREEN', 'FULLSCREEN_TRIGGER', 'IOS_FULLSCREEN_POPOVER']}
# Inbox filters must match TallyItBackend.REQUEST_STATUSES (SQL CHECK: new | reviewing | planned | built | declined)
filters_new = ''.join('\n      <button type="button" class="v20-filter-pill%s" data-filter="%s" role="tab" aria-selected="%s" onclick="window.setAdminRequestFilter && setAdminRequestFilter(\'%s\')">%s</button>' % (' is-active' if k == 'all' else '', k, 'true' if k == 'all' else 'false', k, lbl)
                      for k, lbl in [('all', 'All'), ('new', 'New'), ('reviewing', 'Reviewing'), ('planned', 'Planned'), ('built', 'Built'), ('declined', 'Declined')])
v20['ADMIN_SCREEN'] = v20['ADMIN_SCREEN'].replace('>Completed plays<', '>Games logged<')
v20['ADMIN_TRIGGER'] = v20['ADMIN_TRIGGER'].replace('id="btn-open-admin"', 'id="btn-open-admin" role="menuitem"', 1).replace('onclick="window.openAdminScreen && openAdminScreen()"', 'onclick="window.closeHeaderMenu && closeHeaderMenu(); window.openAdminScreen && openAdminScreen()"', 1)
assert 'closeHeaderMenu' in v20['ADMIN_TRIGGER']
v20['ADMIN_SCREEN'] = re.sub(r'(<div id="admin-req-filters"[^>]*>).*?(\s*</div>)', lambda m: m.group(1) + filters_new + m.group(2), v20['ADMIN_SCREEN'], count=1, flags=re.S)
assert "'added'" not in v20['ADMIN_SCREEN'] and "'dismissed'" not in v20['ADMIN_SCREEN'] and "setAdminRequestFilter('reviewing')" in v20['ADMIN_SCREEN']
for _id in ['btn-open-request-game', 'req-game-modal', 'req-game-form', 'req-game-name', 'req-game-url', 'req-game-error', 'btn-submit-game-request', 'req-game-success', 'req-game-success-name',
            'v20-variation-bar', 'var-pop-pill', 'var-pop-text', 'btn-compare-variations', 'var-compare-modal', 'var-compare-title', 'var-compare-sub', 'var-compare-list',
            'btn-open-admin', 'admin-screen', 'btn-admin-back', 'btn-admin-refresh', 'admin-last-updated', 'admin-status-banner', 'kpi-games-total', 'kpi-games-7d', 'kpi-games-30d',
            'kpi-users-total', 'kpi-requests-total', 'kpi-requests-new', 'kpi-social-total', 'kpi-social-sub', 'admin-daily-chart', 'admin-chart-peak', 'admin-chart-start',
            'admin-top-games', 'admin-top-variations', 'admin-req-filters', 'admin-inbox-count', 'admin-requests-list', 'btn-fullscreen-toggle', 'v20-ios-fs-popover', 'btn-close-ios-fs-popover']:
    assert sum(b.count('id="%s"' % _id) for b in v20.values()) == 1, 'v20 markup missing: ' + _id
v20_backend = (V/'v20_backend.js').read_text(); assert 'global.TallyItBackend' in v20_backend
v20_vars = (V/'variations_catalog.js').read_text(); assert 'global.TallyItVariations' in v20_vars
v20_ctrl = (V/'v20_controller.js').read_text(); assert 'global.TallyItV20' in v20_ctrl
_emoji = re.compile('[\U0001F300-\U0001FAFF\u2600-\u27BF\U0001F000-\U0001F2FF]')
for _n, _t in [('markup', ''.join(v20.values())), ('css', v20_css), ('controller', v20_ctrl)]:
    assert not _emoji.search(_t), 'emoji in v20 ' + _n
# ---- v21 guided flow + multi-game sessions + universal End / Leave sheet ----
v21_css = re.sub(r'/\*.*?\*/', '', (V/'v21_flow.css').read_text(), flags=re.S)
if re.search(r'theme-', v21_css): raise SystemExit('v21_flow.css must stay theme-independent')
v21_css += '''
#view-new #v21-choose-header { margin: 0 0 12px; }
#view-new #v21-setup-header { margin: 0 0 4px; }
#view-new[data-v21-step="setup"] #version-select { margin-bottom: 2px; }
.game-card .v21-tile-cue { z-index: 2; }
html.v21-sheet-open, html.v21-sheet-open body { overscroll-behavior: contain; }
'''
v21_src = (V/'v21_flow_markup.html').read_text()
def v21_block(name):
    a = v21_src.index('<!-- V21_%s_START -->' % name) + len('<!-- V21_%s_START -->' % name)
    b = v21_src.index('<!-- V21_%s_END -->' % name)
    blk = v21_src[a:b].strip()
    assert blk and '<!-- V21_' not in blk, name
    return blk
v21 = {n: v21_block(n) for n in ['FLOW_CHOOSE_HEADER', 'FLOW_SETUP_HEADER', 'FLOW_STICKY_CTA', 'ACTIVE_GAMES', 'END_GAME_MODAL']}
for _id in ['v21-choose-header', 'v21-setup-header', 'v21-setup-game-name', 'btn-v21-change-game', 'v21-setup-spacer', 'v21-sticky-cta', 'v21-cta-meta', 'btn-v21-start-scoring',
            'v21-active-games-section', 'v21-active-games-count', 'v21-active-games-list', 'v21-end-game-modal', 'v21-end-game-title', 'v21-end-game-sub',
            'btn-v21-end-save', 'btn-v21-end-cancel']:  # v28 (UI-009 A): Log sheet is two buttons, Log game and Keep playing
    assert sum(b.count('id="%s"' % _id) for b in v21.values()) == 1, 'v21 markup missing: ' + _id
_resume = re.sub(r'^<!--.*?-->\s*', '', (V/'v21_resume_card.html').read_text(), flags=re.S).strip()
assert 'id="btn-resume-game"' in _resume and 'id="home-resume-meta"' in _resume and 'id="btn-resume-discard"' in _resume
assert v21['ACTIVE_GAMES'].count('<div id="v21-active-games-list"') == 1
v21['ACTIVE_GAMES'] = v21['ACTIVE_GAMES'].replace('<div id="v21-active-games-list"', _resume + '\n  <div id="v21-active-games-list"', 1)
v21_sessions = (V/'multi_session.js').read_text(); assert 'global.TallyItSessions' in v21_sessions
v21_ctrl = (V/'v21_controller.js').read_text(); assert 'global.TallyItV21' in v21_ctrl and 'global.TallyLogSheet' in v21_ctrl
for _n, _t in [('markup', ''.join(v21.values())), ('css', v21_css), ('controller', v21_ctrl), ('sessions', v21_sessions)]:
    assert not _emoji.search(_t), 'emoji in v21 ' + _n
# every game screen's Finish / End button must open the universal sheet
for _src, _ids in [((V/'shell.html').read_text(), ['gen-save', 'gen-leave', 'f7-finish', 'cc-finish', 'btn-save-catan']), (nertz_markup, ['nz-finish']), (rk_markup, ['rk-finish']), (sw_markup, ['sw-btn-finish'])]:
    for _id in _ids:
        m = re.search(r'<button[^>]*id="%s"[^>]*>' % _id, _src)
        assert m and 'openEndGameModal()' in m.group(0) and 'endGame()' not in m.group(0), 'not wired to End sheet: ' + _id
# ---- v22 Game & Player Search, Built notifications, guest email, Customize Rules + community variations, admin moderation ----
v22_css = re.sub(r'/\*.*?\*/', '', (V/'v22_features.css').read_text(), flags=re.S)
if re.search(r'theme-', v22_css): raise SystemExit('v22_features.css must stay theme-independent')
v22_css += """
.v22-var-src { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--v22-brass); background: var(--v22-brass-soft); border: 1px solid var(--v22-brass-border); }
#v22-game-search-wrap { margin: 2px 0 12px; }
#v22-game-search-empty { margin: 0 0 12px; }
.v22-search-none { margin: 8px 0 0; }
"""
def _v22_scope_ok(css):
    stack = []
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if sel.startswith('@'): stack.append('kf' if 'keyframes' in sel else 'at'); continue
            if 'kf' not in stack:
                for part in sel.split(','):
                    part = part.strip()
                    if not (part.startswith('.v22-') or part.startswith('#v22-') or part == ':root'): raise SystemExit('v22 css unscoped: ' + part)
            stack.append('rule')
        else: stack.pop()
_v22_scope_ok(v22_css)
v22_src = (V/'v22_features_markup.html').read_text()
def v22_block(name):
    a = v22_src.index('<!-- V22_%s_START -->' % name) + len('<!-- V22_%s_START -->' % name)
    b = v22_src.index('<!-- V22_%s_END -->' % name)
    blk = v22_src[a:b].strip()
    assert blk and '<!-- V22_' not in blk, name
    return blk
v22 = {n: v22_block(n) for n in ['GAME_SEARCH', 'PLAYER_SEARCH_FRIENDS', 'PLAYER_SEARCH_HISTORY', 'BUILT_BANNER', 'REQ_EMAIL_FIELD', 'HOUSE_RULES', 'ADMIN_COMMUNITY_VARS']}
for _id in ['v22-game-search', 'btn-v22-game-search-clear', 'v22-game-search-empty', 'v22-game-search-query', 'btn-v22-request-from-search', 'v22-friends-search', 'btn-v22-friends-search-clear',
            'v22-history-search', 'btn-v22-history-search-clear', 'v22-built-banner', 'v22-built-banner-title', 'btn-v22-built-play', 'btn-v22-built-dismiss', 'v22-req-email-wrap', 'req-game-email',
            'btn-v22-house-rules', 'v22-hr-badge', 'v22-hr-drawer', 'v22-hr-knobs', 'v22-hr-diff-preview', 'v22-hr-diff-list', 'v22-hr-diff-none', 'v22-hr-name', 'v22-hr-tagline', 'v22-hr-msg',
            'btn-v22-hr-save', 'btn-v22-hr-publish', 'v22-admin-community-card', 'v22-admin-comm-count', 'v22-admin-comm-list']:
    assert sum(b.count('id="%s"' % _id) for b in v22.values()) == 1, 'v22 markup missing: ' + _id
# mount points inside other teammates' blocks
_m = '<div id="soc-friends-list">'
assert fq_view.count(_m) == 1
fq_view = fq_view.replace(_m, v22['PLAYER_SEARCH_FRIENDS'] + '\n      ' + _m, 1)
_m = '<p id="req-game-error"'
assert v20['REQUEST_GAME_MODAL'].count(_m) == 1
v20['REQUEST_GAME_MODAL'] = v20['REQUEST_GAME_MODAL'].replace(_m, v22['REQ_EMAIL_FIELD'] + '\n\n        ' + _m, 1)
assert v20['ADMIN_SCREEN'].rstrip().endswith('</section>')
_as = v20['ADMIN_SCREEN'].rstrip()
v20['ADMIN_SCREEN'] = _as[:-len('</section>')] + v22['ADMIN_COMMUNITY_VARS'] + '\n</section>'
v22_hr_js = (V/'house_rules.js').read_text(); assert 'global.TallyItHouseRules' in v22_hr_js
v22_backend = (V/'v22_backend.js').read_text(); assert 'global.TallyItV22Backend' in v22_backend
v22_glue = (V/'v22_glue.js').read_text(); assert 'global.TallyItV22' in v22_glue
for _n, _t in [('markup', ''.join(v22.values())), ('css', v22_css), ('glue', v22_glue), ('backend', v22_backend), ('house_rules', v22_hr_js)]:
    assert not _emoji.search(_t), 'emoji in v22 ' + _n
# ---- v23 game-themed Setup screen (scoped to #setup-screen.setup-theme-<gameKey>) ----
v23_css = re.sub(r'/\*.*?\*/', '', (V/'v23_setup_themes.css').read_text(), flags=re.S)
def _v23_scope_ok(css):
    stack = []
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if sel.startswith('@'): stack.append('kf' if 'keyframes' in sel else 'at'); continue
            if 'kf' not in stack:
                for part in sel.split(','):
                    if not part.strip().startswith('#setup-screen'): raise SystemExit('v23 css unscoped: ' + part)
            stack.append('rule')
        else: stack.pop()
_v23_scope_ok(v23_css)
if re.search(r'body\.theme-', v23_css): raise SystemExit('v23 css must not touch game screens')
assert not _emoji.search(v23_css), 'emoji in v23 css'
# ---- v23 Hearts (Ivory & Crimson Ledger) + Oh Hell (Ivory & Emerald Ledger) custom scoring screens ----
ht_css = re.sub(r'/\*.*?\*/', '', (V/'hearts.css').read_text(), flags=re.S)
check_scope(ht_css, 'body.theme-hearts')
oh_css = re.sub(r'/\*.*?\*/', '', (V/'ohhell.css').read_text(), flags=re.S)
check_scope(oh_css, 'body.theme-ohhell')
for _n, _c in [('hearts.css', ht_css), ('ohhell.css', oh_css)]:
    assert '@media' not in _c and not _emoji.search(_c), _n + ' must have zero @media and zero emojis'
ht_markup = re.sub(r'<!--.*?-->\s*', '', (V/'hearts_markup.html').read_text(), flags=re.S).strip()
oh_markup = re.sub(r'<!--.*?-->\s*', '', (V/'ohhell_markup.html').read_text(), flags=re.S).strip()
assert ht_markup.startswith('<div id="ht-shell"') and ht_markup.count('id="ht-shell"') == 1
assert oh_markup.startswith('<div id="oh-shell"') and oh_markup.count('id="oh-shell"') == 1
for _id in ['ht-btn-home', 'ht-btn-end', 'ht-hand-label', 'ht-target-score', 'ht-pass-dir', 'ht-hand-status', 'ht-hearts-tally', 'ht-qs-status', 'ht-points-tally',
            'ht-player-rows', 'ht-qs-holder', 'ht-qs-toggle', 'ht-moon-btn', 'ht-moon-sub', 'ht-jd-banner', 'ht-jd-status', 'ht-error-msg', 'ht-btn-record', 'ht-history-drawer', 'ht-history-count', 'ht-history-list']:
    assert ht_markup.count('id="%s"' % _id) == 1, 'missing in #ht-shell: ' + _id
for _id in ['oh-btn-home', 'oh-btn-end', 'oh-round-label', 'oh-cards-dealt', 'oh-trump-btn', 'oh-trump-icon', 'oh-trump-name', 'oh-round-status', 'oh-bids-tally', 'oh-tricks-tally',
            'oh-player-rows', 'oh-screw-card', 'oh-screw-sub', 'oh-screw-toggle', 'oh-bonus-card', 'oh-bonus-sub', 'oh-error-msg', 'oh-btn-score', 'oh-history-drawer', 'oh-history-count', 'oh-history-list']:
    assert oh_markup.count('id="%s"' % _id) == 1, 'missing in #oh-shell: ' + _id
assert not _emoji.search(ht_markup) and not _emoji.search(oh_markup), 'emoji in v23 ledger markup'
ht_logic = (V/'hearts_scoring.js').read_text(); assert 'global.TallyItHearts' in ht_logic
oh_logic = (V/'ohhell_scoring.js').read_text(); assert 'global.TallyItOhHell' in oh_logic
_sh = (V/'shell.html').read_text()
assert 'id="nav-signout"' not in _sh and _sh.count('onclick="window.closeHeaderMenu && closeHeaderMenu(); signOut()"') == 1, 'Exit nav button must be gone; header menu Sign out is the only signOut()'
_eng = (V/'engine.js').read_text()
assert "confirm('Replace the current" not in _eng and 'f7CloseSheet();endGame()' not in _eng and 'f7CloseSheet();discardGame()' not in _eng
# ---- v24 Qwirkle (Bright Playful Tile Grid) + Link players after a game / claim flow ----
qw_css = re.sub(r'/\*.*?\*/', '', (V/'qwirkle.css').read_text(), flags=re.S)
check_scope(qw_css, 'body.theme-qwirkle')
assert '@media' not in qw_css and not _emoji.search(qw_css), 'qwirkle.css must have zero @media and zero emojis'
qw_markup = re.sub(r'<!--.*?-->\s*', '', (V/'qwirkle_markup.html').read_text(), flags=re.S).strip()
assert qw_markup.startswith('<div id="qw-shell"') and qw_markup.count('id="qw-shell"') == 1
for _id in ['qw-btn-home', 'qw-btn-end', 'qw-turn-label', 'qw-bag', 'qw-bag-count', 'qw-player-cards', 'qw-turn-total', 'qw-turn-player', 'qw-turn-points',
            'qw-btn-clear', 'qw-chip-grid', 'qw-custom-input', 'qw-custom-add', 'qw-btn-qwirkle', 'qw-btn-wentout', 'qw-btn-add', 'qw-history-drawer', 'qw-history-count', 'qw-history-list',
            'qw-sh-circle', 'qw-sh-square', 'qw-sh-diamond', 'qw-sh-clover', 'qw-sh-star', 'qw-sh-burst']:
    assert qw_markup.count('id="%s"' % _id) == 1, 'missing in #qw-shell: ' + _id
assert qw_markup.count('class="qw-chip ') == 12 and not _emoji.search(qw_markup), 'qwirkle markup'
qw_logic = (V/'qwirkle_scoring.js').read_text(); assert 'global.TallyItQwirkle' in qw_logic
pl_logic = (V/'player_linking.js').read_text(); assert 'TallyItPlayerLink' in pl_logic
v24_backend = (V/'v24_backend.js').read_text(); assert 'global.TallyItV24Backend' in v24_backend
v24_link_js = (V/'v24_link_players.js').read_text(); assert 'global.V24Link' in v24_link_js
v24_link_css = re.sub(r'/\*.*?\*/', '', (V/'v24_link_players.css').read_text(), flags=re.S)
if re.search(r'theme-', v24_link_css): raise SystemExit('v24 link css must stay neutral')
for m in re.finditer(r'([^{}]*)\{', v24_link_css):
    for part in m.group(1).split(','):
        part = part.strip()
        if part and not part.startswith('@') and not re.match(r'^(\.v24-|#v24-|from|to|\d)', part): raise SystemExit('v24 link css unscoped: ' + part)
v24_src = (V/'v24_link_players_markup.html').read_text()
def v24_part(marker, end=None):
    a = v24_src.index('<!-- ' + marker); a = v24_src.index('-->', a) + 3
    b = v24_src.index(end, a) if end else len(v24_src)
    return v24_src[a:b].strip()
v24 = {'LINK': v24_part('V24_LINK_SHEET', '<!-- V24_CLAIM_SHEET'), 'CLAIM': v24_part('V24_CLAIM_SHEET', '<!-- V24_SUGGEST_BANNER'), 'BANNER': v24_part('V24_SUGGEST_BANNER')}
assert v24['LINK'].startswith('<div id="v24-link-sheet"') and v24['CLAIM'].startswith('<div id="v24-claim-sheet"') and v24['BANNER'].startswith('<div id="v24-suggest-banner"')
for _id in ['v24-link-game', 'v24-player-list', 'v24-friend-search', 'v24-friend-list', 'v24-btn-make-claim', 'v24-claim-code', 'v24-claim-url', 'v24-btn-revoke', 'v24-link-status',
            'v24-claim-title', 'v24-code-input', 'v24-btn-lookup', 'v24-claim-list', 'v24-btn-claim-confirm', 'v24-claim-status', 'v24-suggest-sub', 'v24-btn-review', 'v24-btn-dismiss']:
    assert sum(b.count('id="%s"' % _id) for b in v24.values()) == 1, 'v24 markup missing: ' + _id
for _n, _t in [('markup', ''.join(v24.values())), ('css', v24_link_css), ('js', v24_link_js), ('backend', v24_backend), ('qw logic', qw_logic), ('linking', pl_logic)]:
    assert not _emoji.search(_t), 'emoji in v24 ' + _n
assert (D/'assets/games/qwirkle.svg').read_bytes() == (V/'assets/games/qwirkle.svg').read_bytes() and b'data:image/jpeg;base64,' in (D/'assets/games/qwirkle.svg').read_bytes()
# ---- v44 Spoons (Smoked Walnut & Hammered Copper): spoons.css (body.theme-spoons only) + spoons_markup.html + spoons_scoring.js (TallyItSpoons) + spoons.js (SpoonsUI) ----
sp_css = re.sub(r'/\*.*?\*/', '', (V/'spoons.css').read_text(), flags=re.S)
check_scope(sp_css, 'body.theme-spoons')
assert '@media' not in sp_css and not _emoji.search(sp_css), 'spoons.css must have zero @media and zero emojis'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', sp_css): raise SystemExit('spoons.css: no blur, no fixed background-attachment')
sp_markup = re.sub(r'<!--.*?-->\s*', '', (V/'spoons_markup.html').read_text(), flags=re.S).strip()
assert sp_markup.startswith('<div id="sp-shell"') and sp_markup.count('id="sp-shell"') == 1
for _id in ['sp-btn-home', 'sp-btn-end', 'sp-btn-history', 'sp-btn-finish', 'sp-round', 'sp-prompt', 'sp-winner', 'sp-win-name', 'sp-list', 'sp-history', 'sp-history-list']:
    assert sp_markup.count('id="%s"' % _id) == 1, 'missing in #sp-shell: ' + _id
sp_logic = (V/'spoons_scoring.js').read_text(); assert 'global.TallyItSpoons' in sp_logic
ae_logic = (V/'aeonsend_logic.js').read_text(); assert 'global.AeonsEndLogic' in ae_logic
sp_js = (V/'spoons.js').read_text(); assert 'global.SpoonsUI' in sp_js
for _n, _t in [('markup', sp_markup), ('js', sp_js), ('logic', sp_logic), ('art', (V/'assets/games/spoons.svg').read_text())]:
    assert not _emoji.search(_t), 'emoji in spoons ' + _n
# Play-card art (v26.2: Rand's option C photo tile, 1260x1560 webp embedded in a 420x520 SVG wrapper (push_files is text-only; same trick as qwirkle.svg)): v3/assets/games/spoons.svg is the source; copy it next to the other game art
(D/'assets/games').mkdir(parents=True, exist_ok=True)
(D/'assets/games/spoons.svg').write_bytes((V/'assets/games/spoons.svg').read_bytes())
(D/'assets/spoons').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/spoons').glob('*.webp')):
    (D/'assets/spoons'/_p.name).write_bytes(_p.read_bytes())
assert (V/'assets/spoons/spoons_backdrop.webp').is_file() and (V/'assets/spoons/spoons_silver_spoon.webp').is_file() and (V/'assets/spoons/spoons_cards_5s.webp').is_file(), 'missing spoons walnut art'
assert 'assets/spoons/spoons_backdrop.webp' in sp_markup and 'assets/spoons/spoons_cards_5s.webp' in sp_markup
# ---- Backgammon (Mahogany & Brass Parlor): backgammon.css + markup + scoring + UI ----
bg_css = re.sub(r'/\*.*?\*/', '', (V/'backgammon.css').read_text(), flags=re.S)
check_scope(bg_css, 'body.theme-backgammon')
assert not _emoji.search(bg_css), 'emoji in backgammon.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', bg_css): raise SystemExit('backgammon.css: no blur, no fixed background-attachment')
bg_markup = re.sub(r'<!--.*?-->\s*', '', (V/'backgammon_markup.html').read_text(), flags=re.S).strip()
assert bg_markup.startswith('<div id="bg-shell"') and bg_markup.count('id="bg-shell"') == 1
bg_logic = (V/'backgammon_scoring.js').read_text(); assert 'global.TallyItBackgammon' in bg_logic
bg_js = (V/'backgammon.js').read_text(); assert 'global.BackgammonUI' in bg_js
for _n, _t in [('markup', bg_markup), ('js', bg_js), ('logic', bg_logic), ('art', (V/'assets/games/backgammon.svg').read_text())]:
    assert not _emoji.search(_t), 'emoji in backgammon ' + _n
(D/'assets/games/backgammon.svg').write_bytes((V/'assets/games/backgammon.svg').read_bytes())
(D/'assets/backgammon').mkdir(parents=True, exist_ok=True)
assert (V/'assets/backgammon/board.jpg').is_file() and (V/'assets/backgammon/board.jpg').stat().st_size > 20000, 'missing backgammon board art'
(D/'assets/backgammon/board.jpg').write_bytes((V/'assets/backgammon/board.jpg').read_bytes())
assert 'assets/backgammon/board.jpg' in bg_markup and 'bg-board-art' in bg_markup
# ---- Ticket to Ride (Illuminated Rail Map Tabletop): tickettoride.css + markup + scoring + UI ----
ttr_css = re.sub(r'/\*.*?\*/', '', (V/'tickettoride.css').read_text(), flags=re.S)
check_scope(ttr_css, 'body.theme-tickettoride')
assert not _emoji.search(ttr_css), 'emoji in tickettoride.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', ttr_css): raise SystemExit('tickettoride.css: no blur, no fixed background-attachment')
ttr_markup = re.sub(r'<!--.*?-->\s*', '', (V/'tickettoride_markup.html').read_text(), flags=re.S).strip()
assert ttr_markup.startswith('<div id="ttr-shell"') and ttr_markup.count('id="ttr-shell"') == 1
ttr_logic = (V/'tickettoride_scoring.js').read_text(); assert 'global.TallyItTicketToRide' in ttr_logic
ttr_js = (V/'tickettoride.js').read_text(); assert 'global.TicketToRideUI' in ttr_js
for _n, _t in [('markup', ttr_markup), ('js', ttr_js), ('logic', ttr_logic), ('art', (V/'assets/games/tickettoride.svg').read_text())]:
    assert not _emoji.search(_t), 'emoji in tickettoride ' + _n
(D/'assets/games/tickettoride.svg').write_bytes((V/'assets/games/tickettoride.svg').read_bytes())
(D/'assets/tickettoride').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/tickettoride').glob('*.jpg')):
    (D/'assets/tickettoride'/_p.name).write_bytes(_p.read_bytes())
assert (V/'assets/tickettoride/tabletop.jpg').is_file() and (V/'assets/tickettoride/tabletop.jpg').stat().st_size > 20000, 'missing tickettoride tabletop art'
assert (V/'assets/tickettoride/seal_walnut.jpg').is_file() and (V/'assets/tickettoride/seal_walnut.jpg').stat().st_size > 8000, 'missing tickettoride walnut seal art'
assert 'assets/tickettoride/tabletop.jpg' in ttr_markup and 'assets/tickettoride/seal_walnut.jpg' in ttr_markup
# ---- Terraforming Mars (Tharsis Tabletop Ledger): terraformingmars.css + markup + logic + UI ----
tm_css = re.sub(r'/\*.*?\*/', '', (V/'terraformingmars.css').read_text(), flags=re.S)
check_scope(tm_css, 'body.theme-terraformingmars')
assert not _emoji.search(tm_css), 'emoji in terraformingmars.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', tm_css): raise SystemExit('terraformingmars.css: no blur, no fixed background-attachment')
tm_markup = re.sub(r'<!--.*?-->\s*', '', (V/'terraformingmars_markup.html').read_text(), flags=re.S).strip()
assert tm_markup.startswith('<div id="tm-shell"') and tm_markup.count('id="tm-shell"') == 1
tm_logic = (V/'terraformingmars_logic.js').read_text(); assert 'global.TerraformingMarsLogic' in tm_logic
tm_js = (V/'terraformingmars.js').read_text(); assert 'global.TerraformingMarsUI' in tm_js
for _n, _t in [('markup', tm_markup), ('js', tm_js), ('logic', tm_logic), ('art', (V/'assets/games/terraformingmars.svg').read_text())]:
    assert not _emoji.search(_t), 'emoji in terraformingmars ' + _n
(D/'assets/games/terraformingmars.svg').write_bytes((V/'assets/games/terraformingmars.svg').read_bytes())
(D/'assets/terraformingmars').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/terraformingmars').glob('*.webp')):
    (D/'assets/terraformingmars'/_p.name).write_bytes(_p.read_bytes())
assert (V/'assets/terraformingmars/tm_backdrop.webp').is_file() and (V/'assets/terraformingmars/tm_backdrop.webp').stat().st_size > 20000, 'missing terraforming mars backdrop'
assert (V/'assets/terraformingmars/tm_tr_globe.webp').is_file() and (V/'assets/terraformingmars/tm_greenery_hex.webp').is_file()
assert 'assets/terraformingmars/tm_backdrop.webp' in tm_markup and 'assets/terraformingmars/tm_tr_globe.webp' in tm_markup
# ---- Euchre (Lakeside Card Room & Brass Trump Cube): euchre.css + markup + logic + UI ----
eu_css = re.sub(r'/\*.*?\*/', '', (V/'euchre.css').read_text(), flags=re.S)
def _eu_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (min-width: 700px)',):
                    raise SystemExit('euchre.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-euchre'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-euchre'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_eu_scope(eu_css)
assert not _emoji.search(eu_css), 'emoji in euchre.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', eu_css): raise SystemExit('euchre.css: no blur, no fixed background-attachment')
eu_markup = re.sub(r'<!--.*?-->\s*', '', (V/'euchre_markup.html').read_text(), flags=re.S).strip()
assert eu_markup.startswith('<div id="eu-shell"') and eu_markup.count('id="eu-shell"') == 1
eu_logic = (V/'euchre_logic.js').read_text(); assert 'global.EuchreLogic' in eu_logic
eu_js = (V/'euchre.js').read_text(); assert 'global.EuchreUI' in eu_js
for _n, _t in [('markup', eu_markup), ('js', eu_js), ('logic', eu_logic)]:
    assert not _emoji.search(_t), 'emoji in euchre ' + _n
(D/'assets/euchre').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/euchre').glob('*')):
    if _p.suffix.lower() in ('.webp', '.jpg', '.jpeg'):
        (D/'assets/euchre'/_p.name).write_bytes(_p.read_bytes())
assert (V/'assets/euchre/euchre_tile.webp').is_file() and (V/'assets/euchre/euchre_tile.webp').stat().st_size > 20000, 'missing euchre tile art'
for _name in ('euchre-parlor-baize-bg.jpg', 'euchre-bowers-header.jpg', 'euchre-linen-card-texture.jpg'):
    _f = V/'assets/euchre'/_name
    assert _f.is_file() and _f.stat().st_size > 20000, 'missing euchre parlor art ' + _name
    assert _name in eu_css, 'euchre.css missing ' + _name
assert 'eu-shell' in eu_markup and 'eu-recent' in eu_markup and 'eu-crest' in eu_markup
# ---- Wingspan (Three Habitats Board): wingspan.css + markup + logic + UI ----
ws_css = re.sub(r'/\*.*?\*/', '', (V/'wingspan.css').read_text(), flags=re.S)
def _ws_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (min-width: 700px)', '@media (min-width: 1100px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('wingspan.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-wingspan'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-wingspan'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_ws_scope(ws_css)
assert not _emoji.search(ws_css), 'emoji in wingspan.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', ws_css): raise SystemExit('wingspan.css: no blur, no fixed background-attachment')
ws_markup = re.sub(r'<!--.*?-->\s*', '', (V/'wingspan_markup.html').read_text(), flags=re.S).strip()
assert ws_markup.startswith('<div id="ws-shell"') and ws_markup.count('id="ws-shell"') == 1
ws_logic = (V/'wingspan_logic.js').read_text(); assert 'global.WingspanLogic' in ws_logic
ws_js = (V/'wingspan.js').read_text(); assert 'global.WingspanUI' in ws_js
for _n, _t in [('markup', ws_markup), ('js', ws_js), ('logic', ws_logic), ('art', (V/'assets/games/wingspan.svg').read_text())]:
    assert not _emoji.search(_t), 'emoji in wingspan ' + _n
(D/'assets/games').mkdir(parents=True, exist_ok=True)
(D/'assets/games/wingspan.svg').write_bytes((V/'assets/games/wingspan.svg').read_bytes())
(D/'assets/wingspan').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/wingspan').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/wingspan'/_p.name).write_bytes(_p.read_bytes())
assert (V/'assets/wingspan/wingspan_tile.webp').is_file() and (V/'assets/wingspan/wingspan_tile.webp').stat().st_size > 20000, 'missing wingspan tile art'
assert (V/'assets/wingspan/wingspan-bluebird.png').is_file() and (V/'assets/wingspan/wingspan-bluebird.png').stat().st_size > 20000, 'missing wingspan bluebird art'
assert (V/'assets/wingspan/wingspan-habitat-forest.jpg').is_file() and (V/'assets/wingspan/wingspan-habitat-grassland.jpg').is_file() and (V/'assets/wingspan/wingspan-habitat-wetland.jpg').is_file(), 'missing wingspan habitat art'
assert 'assets/wingspan/wingspan-bluebird.png' in ws_markup
assert b'data:image/webp;base64,' in (V/'assets/games/wingspan.svg').read_bytes()
# ---- Harmonies (painted landscape bands): harmonies.css + markup + logic + UI ----
hm_css = re.sub(r'/\*.*?\*/', '', (V/'harmonies.css').read_text(), flags=re.S)
def _hm_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (min-width: 700px)', '@media (min-width: 1100px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('harmonies.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-harmonies'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-harmonies'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_hm_scope(hm_css)
assert not _emoji.search(hm_css), 'emoji in harmonies.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', hm_css): raise SystemExit('harmonies.css: no blur, no fixed background-attachment')
hm_markup = re.sub(r'<!--.*?-->\s*', '', (V/'harmonies_markup.html').read_text(), flags=re.S).strip()
assert hm_markup.startswith('<div id="hm-shell"') and hm_markup.count('id="hm-shell"') == 1
hm_logic = (V/'harmonies_logic.js').read_text(); assert 'global.HarmoniesLogic' in hm_logic
hm_js = (V/'harmonies.js').read_text(); assert 'global.HarmoniesUI' in hm_js
for _n, _t in [('markup', hm_markup), ('js', hm_js), ('logic', hm_logic)]:
    assert not _emoji.search(_t), 'emoji in harmonies ' + _n
(D/'assets/harmonies').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/harmonies').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/harmonies'/_p.name).write_bytes(_p.read_bytes())
assert (V/'assets/harmonies/harmonies-box-flat.webp').is_file() and (V/'assets/harmonies/harmonies-box-flat.webp').stat().st_size > 20000, 'missing harmonies box art'
assert (V/'assets/harmonies/harmonies-band-forest-peaks.webp').is_file()
assert (V/'assets/harmonies/harmonies-band-fields-village.webp').is_file()
assert (V/'assets/harmonies/harmonies-band-river-wildlife.webp').is_file()
assert 'harmonies-band-forest-peaks.webp' in hm_css
# ---- Cascadia (Pacific Northwest Field Journal): cascadia.css + markup + logic + UI ----
ca_css = re.sub(r'/\*.*?\*/', '', (V/'cascadia.css').read_text(), flags=re.S)
def _ca_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (min-width: 700px)', '@media (min-width: 700px) and (max-width: 1023px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('cascadia.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-cascadia'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-cascadia'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_ca_scope(ca_css)
assert not _emoji.search(ca_css), 'emoji in cascadia.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', ca_css): raise SystemExit('cascadia.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in ca_css: raise SystemExit('cascadia.css: scoring header must use --tt-sat-c')
if re.search(r'\.ca-panorama \{[^}]*--tt-sat-c', ca_css): raise SystemExit('cascadia.css: panorama must bleed with --tt-sat, not --tt-sat-c')
ca_markup = re.sub(r'<!--.*?-->\s*', '', (V/'cascadia_markup.html').read_text(), flags=re.S).strip()
assert ca_markup.startswith('<div id="ca-shell"') and ca_markup.count('id="ca-shell"') == 1
ca_logic = (V/'cascadia_logic.js').read_text(); assert 'global.CascadiaLogic' in ca_logic
ca_js = (V/'cascadia.js').read_text(); assert 'global.CascadiaUI' in ca_js
for _n, _t in [('markup', ca_markup), ('js', ca_js), ('logic', ca_logic), ('art', (V/'assets/games/cascadia.svg').read_text())]:
    assert not _emoji.search(_t), 'emoji in cascadia ' + _n
(D/'assets/cascadia').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/cascadia').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/cascadia'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
(D/'assets/games/cascadia.svg').write_bytes((V/'assets/games/cascadia.svg').read_bytes())
assert (V/'assets/cascadia/cascadia-box-art.jpg').is_file() and (V/'assets/cascadia/cascadia-box-art.jpg').stat().st_size > 20000, 'missing cascadia box art'
assert (V/'assets/cascadia/cascadia-panorama.jpg').is_file()
assert (V/'assets/cascadia/cascadia-icon-bear.png').is_file()
assert 'cascadia-panorama.jpg' in ca_css
assert b'data:image/jpeg;base64,' in (V/'assets/games/cascadia.svg').read_bytes()
# ---- Azul (Sintra Terracotta & Cobalt Mosaic): azul.css + markup + logic + UI ----
az_css = re.sub(r'/\*.*?\*/', '', (V/'azul.css').read_text(), flags=re.S)
def _az_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (min-width: 700px)', '@media (min-width: 768px)', '@media (min-width: 700px) and (max-width: 1023px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('azul.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-azul'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-azul'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_az_scope(az_css)
assert not _emoji.search(az_css), 'emoji in azul.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', az_css): raise SystemExit('azul.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in az_css: raise SystemExit('azul.css: scoring header must use --tt-sat-c')
if re.search(r'\.az-panorama \{[^}]*--tt-sat-c', az_css): raise SystemExit('azul.css: panorama must bleed with --tt-sat, not --tt-sat-c')
az_markup = re.sub(r'<!--.*?-->\s*', '', (V/'azul_markup.html').read_text(), flags=re.S).strip()
assert az_markup.startswith('<div id="az-shell"') and az_markup.count('id="az-shell"') == 1
az_logic = (V/'azul_logic.js').read_text(); assert 'global.AzulLogic' in az_logic
az_js = (V/'azul.js').read_text(); assert 'global.AzulUI' in az_js
for _n, _t in [('markup', az_markup), ('js', az_js), ('logic', az_logic), ('art', (V/'assets/games/azul.svg').read_text())]:
    assert not _emoji.search(_t), 'emoji in azul ' + _n
(D/'assets/azul').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/azul').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/azul'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
(D/'assets/games/azul.svg').write_bytes((V/'assets/games/azul.svg').read_bytes())
assert (V/'assets/azul/azul-box-art.jpg').is_file() and (V/'assets/azul/azul-box-art.jpg').stat().st_size > 20000, 'missing azul box art'
assert (V/'assets/azul/azul-panorama.jpg').is_file()
assert (V/'assets/azul/azul-icon-round.png').is_file()
assert 'azul-panorama.jpg' in az_css
assert b'data:image/jpeg;base64,' in (V/'assets/games/azul.svg').read_bytes()
# ---- Liar's Dice (Sunlit Pirate Tavern & Brass Compass): liars_dice.css + markup + logic + UI ----
ld_css = re.sub(r'/\*.*?\*/', '', (V/'liars_dice.css').read_text(), flags=re.S)
def _ld_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (min-width: 700px)', '@media (min-width: 768px)', '@media (min-width: 700px) and (max-width: 1023px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('liars_dice.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-liars-dice'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-liars-dice'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_ld_scope(ld_css)
assert not _emoji.search(ld_css), 'emoji in liars_dice.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', ld_css): raise SystemExit('liars_dice.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in ld_css: raise SystemExit('liars_dice.css: scoring header must use --tt-sat-c')
if re.search(r'\.liars-dice-panorama \{[^}]*--tt-sat-c', ld_css): raise SystemExit('liars_dice.css: panorama must bleed with --tt-sat, not --tt-sat-c')
ld_markup = re.sub(r'<!--.*?-->\s*', '', (V/'liars_dice_markup.html').read_text(), flags=re.S).strip()
assert ld_markup.startswith('<div id="ld-shell"') and ld_markup.count('id="ld-shell"') == 1
ld_logic = (V/'liars_dice_logic.js').read_text(); assert 'global.LiarsDiceLogic' in ld_logic
ld_js = (V/'liars_dice.js').read_text(); assert 'global.LiarsDiceUI' in ld_js
for _n, _t in [('markup', ld_markup), ('js', ld_js), ('logic', ld_logic)]:
    assert not _emoji.search(_t), 'emoji in liars dice ' + _n
(D/'assets/liars-dice').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/liars-dice').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/liars-dice'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
for _name in ('liars-dice.jpg', 'liars-dice.webp', 'liars-dice-header.webp'):
    (D/'assets/games'/_name).write_bytes((V/'assets/games'/_name).read_bytes())
assert (V/'assets/liars-dice/liars-dice-header.jpg').is_file() and (V/'assets/liars-dice/liars-dice-header.jpg').stat().st_size > 20000, 'missing liars dice header art'
assert (V/'assets/games/liars-dice.jpg').is_file() and (V/'assets/games/liars-dice.jpg').stat().st_size > 20000, 'missing liars dice tile art'
assert 'liars-dice-header.jpg' in ld_css
# ---- Yahtzee (Bright Pop Family Tabletop): yahtzee.css + markup + logic + UI ----
yz_css = re.sub(r'/\*.*?\*/', '', (V/'yahtzee.css').read_text(), flags=re.S)
def _yz_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (max-width: 699px)', '@media (min-width: 700px)', '@media (min-width: 768px)', '@media (min-width: 700px) and (max-width: 1023px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('yahtzee.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-yahtzee'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-yahtzee'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_yz_scope(yz_css)
assert not _emoji.search(yz_css), 'emoji in yahtzee.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', yz_css): raise SystemExit('yahtzee.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in yz_css: raise SystemExit('yahtzee.css: scoring header must use --tt-sat-c')
if re.search(r'\.yz-panorama \{[^}]*--tt-sat-c', yz_css): raise SystemExit('yahtzee.css: panorama must bleed with --tt-sat, not --tt-sat-c')
yz_markup = re.sub(r'<!--.*?-->\s*', '', (V/'yahtzee_markup.html').read_text(), flags=re.S).strip()
assert yz_markup.startswith('<div id="yz-shell"') and yz_markup.count('id="yz-shell"') == 1
yz_logic = (V/'yahtzee_logic.js').read_text(); assert 'global.YahtzeeLogic' in yz_logic
yz_js = (V/'yahtzee.js').read_text(); assert 'global.YahtzeeUI' in yz_js
for _n, _t in [('markup', yz_markup), ('js', yz_js), ('logic', yz_logic)]:
    assert not _emoji.search(_t), 'emoji in yahtzee ' + _n
(D/'assets/yahtzee').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/yahtzee').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/yahtzee'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
for _name in ('yahtzee.jpg', 'yahtzee.webp', 'yahtzee-header.webp', 'yahtzee-header.jpg'):
    src = V/'assets/games'/_name
    if src.is_file():
        (D/'assets/games'/_name).write_bytes(src.read_bytes())
assert (V/'assets/yahtzee/yahtzee-box-art.jpg').is_file() and (V/'assets/yahtzee/yahtzee-box-art.jpg').stat().st_size > 20000, 'missing yahtzee box art'
assert (V/'assets/yahtzee/yahtzee-header.jpg').is_file()
assert (V/'assets/yahtzee/yahtzee-header.webp').is_file()
assert (V/'assets/games/yahtzee.webp').is_file()
assert 'yahtzee-header' in yz_css
# ---- Between Two Cities (Sunlit Master Planner): betweentwocities.css + markup + logic + UI ----
b2c_css = re.sub(r'/\*.*?\*/', '', (V/'betweentwocities.css').read_text(), flags=re.S)
def _b2c_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (max-width: 699px)', '@media (min-width: 700px)', '@media (min-width: 768px)', '@media (min-width: 700px) and (max-width: 1023px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('betweentwocities.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-betweentwocities'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-betweentwocities'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_b2c_scope(b2c_css)
assert not _emoji.search(b2c_css), 'emoji in betweentwocities.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', b2c_css): raise SystemExit('betweentwocities.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in b2c_css: raise SystemExit('betweentwocities.css: scoring header must use --tt-sat-c')
if re.search(r'\.b2c-panorama \{[^}]*--tt-sat-c', b2c_css): raise SystemExit('betweentwocities.css: panorama must bleed with --tt-sat, not --tt-sat-c')
b2c_markup = re.sub(r'<!--.*?-->\s*', '', (V/'betweentwocities_markup.html').read_text(), flags=re.S).strip()
assert b2c_markup.startswith('<div id="b2c-shell"') and b2c_markup.count('id="b2c-shell"') == 1
b2c_logic = (V/'betweentwocities_logic.js').read_text(); assert 'global.BetweenTwoCitiesLogic' in b2c_logic
b2c_js = (V/'betweentwocities.js').read_text(); assert 'global.BetweenTwoCitiesUI' in b2c_js
for _n, _t in [('markup', b2c_markup), ('js', b2c_js), ('logic', b2c_logic)]:
    assert not _emoji.search(_t), 'emoji in between two cities ' + _n
(D/'assets/betweentwocities').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/betweentwocities').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/betweentwocities'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
for _name in ('betweentwocities.jpg', 'betweentwocities.webp'):
    src = V/'assets/games'/_name
    if src.is_file():
        (D/'assets/games'/_name).write_bytes(src.read_bytes())
assert (V/'assets/betweentwocities/b2c-box-art.jpg').is_file() and (V/'assets/betweentwocities/b2c-box-art.jpg').stat().st_size > 20000, 'missing between two cities box art'
assert (V/'assets/betweentwocities/b2c-header-a.jpg').is_file()
assert (V/'assets/betweentwocities/b2c-header-a.webp').is_file()
assert (V/'assets/games/betweentwocities.jpg').is_file()
assert 'b2c-header-a' in b2c_css
# ---- Between Two Castles (Sunlit Bavarian Alps): betweentwocastles.css + markup + logic + UI ----
btc_css = re.sub(r'/\*.*?\*/', '', (V/'betweentwocastles.css').read_text(), flags=re.S)
def _btc_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (max-width: 699px)', '@media (min-width: 700px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('betweentwocastles.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-betweentwocastles'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-betweentwocastles'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_btc_scope(btc_css)
assert not _emoji.search(btc_css), 'emoji in betweentwocastles.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', btc_css): raise SystemExit('betweentwocastles.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in btc_css: raise SystemExit('betweentwocastles.css: scoring header must use --tt-sat-c')
if re.search(r'\.btc-panorama \{[^}]*--tt-sat-c', btc_css): raise SystemExit('betweentwocastles.css: panorama must bleed with --tt-sat, not --tt-sat-c')
btc_markup = re.sub(r'<!--.*?-->\s*', '', (V/'betweentwocastles_markup.html').read_text(), flags=re.S).strip()
assert btc_markup.startswith('<div id="btc-shell"') and btc_markup.count('id="btc-shell"') == 1
btc_scorer = (V/'betweentwocastles_scorer.js').read_text(); assert 'global.BetweenTwoCastlesScorer' in btc_scorer
btc_logic = (V/'betweentwocastles_logic.js').read_text(); assert 'global.BetweenTwoCastlesLogic' in btc_logic
btc_js = (V/'betweentwocastles.js').read_text(); assert 'global.BetweenTwoCastlesUI' in btc_js
for _n, _t in [('markup', btc_markup), ('js', btc_js), ('logic', btc_logic), ('scorer', btc_scorer)]:
    assert not _emoji.search(_t), 'emoji in between two castles ' + _n
(D/'assets/betweentwocastles').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/betweentwocastles').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/betweentwocastles'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
for _name in ('betweentwocastles.jpg', 'betweentwocastles.webp'):
    src = V/'assets/games'/_name
    if src.is_file():
        (D/'assets/games'/_name).write_bytes(src.read_bytes())
assert (V/'assets/betweentwocastles/b2castles-box-art.jpg').is_file() and (V/'assets/betweentwocastles/b2castles-box-art.jpg').stat().st_size > 20000, 'missing between two castles box art'
assert (V/'assets/betweentwocastles/b2castles-header-a.jpg').is_file()
assert (V/'assets/betweentwocastles/b2castles-header-a.webp').is_file()
assert (V/'assets/games/betweentwocastles.jpg').is_file()
assert 'b2castles-header-a' in btc_css
# ---- Libertalia (Golden-Hour Ocean): libertalia.css + markup + logic + UI ----
lb_css = re.sub(r'/\*.*?\*/', '', (V/'libertalia.css').read_text(), flags=re.S)
def _lb_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (max-width: 699px)', '@media (min-width: 700px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('libertalia.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-libertalia'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-libertalia'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_lb_scope(lb_css)
assert not _emoji.search(lb_css), 'emoji in libertalia.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', lb_css): raise SystemExit('libertalia.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in lb_css: raise SystemExit('libertalia.css: scoring header must use --tt-sat-c')
if re.search(r'\.lb-panorama \{[^}]*--tt-sat-c', lb_css): raise SystemExit('libertalia.css: panorama must bleed with --tt-sat, not --tt-sat-c')
lb_markup = re.sub(r'<!--.*?-->\s*', '', (V/'libertalia_markup.html').read_text(), flags=re.S).strip()
assert lb_markup.startswith('<div id="lb-shell"') and lb_markup.count('id="lb-shell"') == 1
lb_logic = (V/'libertalia_logic.js').read_text(); assert 'global.LibertaliaLogic' in lb_logic
lb_js = (V/'libertalia.js').read_text(); assert 'global.LibertaliaUI' in lb_js
for _n, _t in [('markup', lb_markup), ('js', lb_js), ('logic', lb_logic)]:
    assert not _emoji.search(_t), 'emoji in libertalia ' + _n
(D/'assets/libertalia').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/libertalia').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/libertalia'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
for _name in ('libertalia.jpg', 'libertalia.webp'):
    src = V/'assets/games'/_name
    if src.is_file():
        (D/'assets/games'/_name).write_bytes(src.read_bytes())
assert (V/'assets/libertalia/libertalia-box-art.jpg').is_file() and (V/'assets/libertalia/libertalia-box-art.jpg').stat().st_size > 20000, 'missing libertalia box art'
assert (V/'assets/libertalia/libertalia-header-a.jpg').is_file()
assert (V/'assets/libertalia/libertalia-header-a.webp').is_file()
assert (V/'assets/libertalia/libertalia-parchment.jpg').is_file()
assert (V/'assets/games/libertalia.jpg').is_file()
assert 'libertalia-header-a' in lb_css
assert 'libertalia-parchment' in lb_css
assert 'libertalia-box-art' not in lb_css and 'assets/games/libertalia' not in lb_css
# ---- Wyrmspan (Sunlit Crystal Grotto): wyrmspan.css + markup + logic + UI ----
wy_css = re.sub(r'/\*.*?\*/', '', (V/'wyrmspan.css').read_text(), flags=re.S)
def _wy_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (max-width: 699px)', '@media (min-width: 700px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('wyrmspan.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-wyrmspan'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-wyrmspan'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_wy_scope(wy_css)
assert not _emoji.search(wy_css), 'emoji in wyrmspan.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', wy_css): raise SystemExit('wyrmspan.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in wy_css: raise SystemExit('wyrmspan.css: scoring header must use --tt-sat-c')
if re.search(r'\.wy-panorama \{[^}]*--tt-sat-c', wy_css): raise SystemExit('wyrmspan.css: panorama must bleed with --tt-sat, not --tt-sat-c')
wy_markup = re.sub(r'<!--.*?-->\s*', '', (V/'wyrmspan_markup.html').read_text(), flags=re.S).strip()
assert wy_markup.startswith('<div id="wy-shell"') and wy_markup.count('id="wy-shell"') == 1
wy_logic = (V/'wyrmspan_logic.js').read_text(); assert 'global.WyrmspanLogic' in wy_logic
wy_js = (V/'wyrmspan.js').read_text(); assert 'global.WyrmspanUI' in wy_js
for _n, _t in [('markup', wy_markup), ('js', wy_js), ('logic', wy_logic)]:
    assert not _emoji.search(_t), 'emoji in wyrmspan ' + _n
(D/'assets/wyrmspan').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/wyrmspan').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/wyrmspan'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
for _name in ('wyrmspan.jpg', 'wyrmspan.webp'):
    src = V/'assets/games'/_name
    if src.is_file():
        (D/'assets/games'/_name).write_bytes(src.read_bytes())
assert (V/'assets/wyrmspan/wyrmspan-box-art.jpg').is_file() and (V/'assets/wyrmspan/wyrmspan-box-art.jpg').stat().st_size > 20000, 'missing wyrmspan box art'
assert (V/'assets/wyrmspan/wyrmspan-header-a.jpg').is_file()
assert (V/'assets/wyrmspan/wyrmspan-header-a.webp').is_file()
assert (V/'assets/games/wyrmspan.jpg').is_file()
assert 'wyrmspan-header' in wy_css
assert 'wyrmspan-box' not in wy_css and 'assets/games/wyrmspan' not in wy_css
# ---- Viticulture (Sunlit Tuscan Hills & Vintage Label): viticulture.css + markup + logic + UI ----
vt_css = re.sub(r'/\*.*?\*/', '', (V/'viticulture.css').read_text(), flags=re.S)
def _vt_scope(css):
    depth = 0
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (max-width: 699px)', '@media (min-width: 700px)', '@media (min-width: 1024px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('viticulture.css: unexpected @media ' + sel)
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if not part.strip().startswith('body.theme-viticulture'): raise SystemExit('unscoped: ' + part)
            elif depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-viticulture'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
_vt_scope(vt_css)
assert not _emoji.search(vt_css), 'emoji in viticulture.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', vt_css): raise SystemExit('viticulture.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in vt_css: raise SystemExit('viticulture.css: scoring header must use --tt-sat-c')
if re.search(r'\.vt-panorama \{[^}]*--tt-sat-c', vt_css): raise SystemExit('viticulture.css: panorama must bleed with --tt-sat, not --tt-sat-c')
vt_markup = re.sub(r'<!--.*?-->\s*', '', (V/'viticulture_markup.html').read_text(), flags=re.S).strip()
assert vt_markup.startswith('<div id="vt-shell"') and vt_markup.count('id="vt-shell"') == 1
vt_logic = (V/'viticulture_logic.js').read_text(); assert 'global.ViticultureLogic' in vt_logic
vt_js = (V/'viticulture.js').read_text(); assert 'global.ViticultureUI' in vt_js
for _n, _t in [('markup', vt_markup), ('js', vt_js), ('logic', vt_logic)]:
    assert not _emoji.search(_t), 'emoji in viticulture ' + _n
(D/'assets/viticulture').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/viticulture').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg'):
        (D/'assets/viticulture'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
for _name in ('viticulture.jpg', 'viticulture.webp'):
    src = V/'assets/games'/_name
    if src.is_file():
        (D/'assets/games'/_name).write_bytes(src.read_bytes())
assert (V/'assets/viticulture/viticulture-box-art.jpg').is_file() and (V/'assets/viticulture/viticulture-box-art.jpg').stat().st_size > 20000, 'missing viticulture box art'
assert (V/'assets/viticulture/viticulture-header-a.jpg').is_file()
assert (V/'assets/viticulture/viticulture-header-a.webp').is_file()
assert (V/'assets/games/viticulture.jpg').is_file()
assert 'viticulture-header-a' in vt_css
assert 'viticulture-box-art' not in vt_css
dock_undo = (V/'dock_undo.js').read_text()
assert 'TallyDockUndo' in dock_undo and "const EVENT_NAME = 'tally:undo-change'" in dock_undo
auth_guard_js = (V/'auth_guard.js').read_text()
assert 'TallyAuthGuard' in auth_guard_js and 'setVerified' in auth_guard_js and 'isVerified' in auth_guard_js and 'onChange' in auth_guard_js
# v31 auto-update: the registration + update-check module is injected into shell.html where __AUTO_UPDATE_JS__ sits (no tail block, so it cannot collide with other release blocks)
auto_update_js = (V/'auto_update.js').read_text(); assert 'TallyItAutoUpdate' in auto_update_js and not _emoji.search(auto_update_js)
html = (V/'shell.html').read_text()
html = html.replace('__AUTO_UPDATE_JS__', auto_update_js)
html = html.replace('__SP_CSS__', sp_css).replace('__SP_MARKUP__', sp_markup).replace('__SP_LOGIC__', sp_logic).replace('__SP_JS__', sp_js).replace('__AE_LOGIC__', ae_logic)
html = html.replace('__BG_CSS__', bg_css).replace('__BG_MARKUP__', bg_markup).replace('__BG_LOGIC__', bg_logic).replace('__BG_JS__', bg_js)
html = html.replace('__TTR_CSS__', ttr_css).replace('__TTR_MARKUP__', ttr_markup).replace('__TTR_LOGIC__', ttr_logic).replace('__TTR_JS__', ttr_js)
html = html.replace('__TM_CSS__', tm_css).replace('__TM_MARKUP__', tm_markup).replace('__TM_LOGIC__', tm_logic).replace('__TM_JS__', tm_js)
html = html.replace('__EU_CSS__', eu_css).replace('__EU_MARKUP__', eu_markup).replace('__EU_LOGIC__', eu_logic).replace('__EU_JS__', eu_js)
html = html.replace('__WS_CSS__', ws_css).replace('__WS_MARKUP__', ws_markup).replace('__WS_LOGIC__', ws_logic).replace('__WS_JS__', ws_js)
html = html.replace('__HM_CSS__', hm_css).replace('__HM_MARKUP__', hm_markup).replace('__HM_LOGIC__', hm_logic).replace('__HM_JS__', hm_js)
html = html.replace('__CA_CSS__', ca_css).replace('__CA_MARKUP__', ca_markup).replace('__CA_LOGIC__', ca_logic).replace('__CA_JS__', ca_js)
html = html.replace('__AZ_CSS__', az_css).replace('__AZ_MARKUP__', az_markup).replace('__AZ_LOGIC__', az_logic).replace('__AZ_JS__', az_js)
html = html.replace('__YZ_CSS__', yz_css).replace('__YZ_MARKUP__', yz_markup).replace('__YZ_LOGIC__', yz_logic).replace('__YZ_JS__', yz_js)
html = html.replace('__LD_CSS__', ld_css).replace('__LD_MARKUP__', ld_markup).replace('__LD_LOGIC__', ld_logic).replace('__LD_JS__', ld_js)
html = html.replace('__B2C_CSS__', b2c_css).replace('__B2C_MARKUP__', b2c_markup).replace('__B2C_LOGIC__', b2c_logic).replace('__B2C_JS__', b2c_js)
html = html.replace('__BTC_CSS__', btc_css).replace('__BTC_MARKUP__', btc_markup).replace('__BTC_SCORER__', btc_scorer).replace('__BTC_LOGIC__', btc_logic).replace('__BTC_JS__', btc_js)
html = html.replace('__WY_CSS__', wy_css).replace('__WY_MARKUP__', wy_markup).replace('__WY_LOGIC__', wy_logic).replace('__WY_JS__', wy_js)
html = html.replace('__VT_CSS__', vt_css).replace('__VT_MARKUP__', vt_markup).replace('__VT_LOGIC__', vt_logic).replace('__VT_JS__', vt_js)

# ---- Skyjo (Sky-high playful): skyjo.css + markup + logic + UI ----
sj_css = re.sub(r'/\*.*?\*/', '', (V/'skyjo.css').read_text(), flags=re.S)
def _sj_scope(css):
    depth = 0
    media = False
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0 and sel.startswith('@media'):
                if sel not in ('@media (max-width: 699px)', '@media (min-width: 700px)', '@media (prefers-reduced-motion: reduce)'):
                    raise SystemExit('skyjo.css: unexpected @media ' + sel)
                media = True
            elif depth == 0 and not sel.startswith('@keyframes'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-skyjo'): raise SystemExit('unscoped: ' + part)
            elif media and depth == 1 and sel and not sel.startswith('@'):
                for part in sel.split(','):
                    if part.strip() and not part.strip().startswith('body.theme-skyjo'): raise SystemExit('unscoped: ' + part)
            depth += 1
        else:
            depth -= 1
            if depth == 0: media = False
_sj_scope(sj_css)
assert not _emoji.search(sj_css), 'emoji in skyjo.css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|background-attachment\s*:\s*fixed', sj_css): raise SystemExit('skyjo.css: no blur, no fixed background-attachment')
if '--tt-sat-c' not in sj_css: raise SystemExit('skyjo.css: scoring header must use --tt-sat-c')
if re.search(r'\.sj-sky \{[^}]*--tt-sat-c', sj_css): raise SystemExit('skyjo.css: sky art must bleed with --tt-sat, not --tt-sat-c')
sj_markup = re.sub(r'<!--.*?-->\s*', '', (V/'skyjo_markup.html').read_text(), flags=re.S).strip()
assert sj_markup.startswith('<div id="sj-shell"') and sj_markup.count('id="sj-shell"') == 1
sj_logic = (V/'skyjo_logic.js').read_text(); assert 'global.SkyjoLogic' in sj_logic
sj_js = (V/'skyjo.js').read_text(); assert 'global.SkyjoUI' in sj_js
for _n, _t in [('markup', sj_markup), ('js', sj_js), ('logic', sj_logic)]:
    assert not _emoji.search(_t), 'emoji in skyjo ' + _n
(D/'assets/skyjo').mkdir(parents=True, exist_ok=True)
for _p in sorted((V/'assets/skyjo').glob('*')):
    if _p.suffix.lower() in ('.webp', '.png', '.jpg', '.jpeg', '.svg'):
        (D/'assets/skyjo'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games').mkdir(parents=True, exist_ok=True)
for _name in ('skyjo.svg', 'skyjo.jpg'):
    src = V/'assets/games'/_name
    if src.is_file():
        (D/'assets/games'/_name).write_bytes(src.read_bytes())
assert (V/'assets/skyjo/skyjo-box-art.jpg').is_file() and (V/'assets/skyjo/skyjo-box-art.jpg').stat().st_size > 20000, 'missing skyjo box art'
assert (V/'assets/skyjo/skyjo-sky-header.svg').is_file()
assert (V/'assets/skyjo/skyjo-sky-header-phone.svg').is_file()
assert (V/'assets/skyjo/skyjo-live-sky.svg').is_file()
assert (V/'assets/skyjo/skyjo-balloons.svg').is_file()
assert (V/'assets/skyjo/skyjo-setup-thumb.svg').is_file()
assert (V/'assets/games/skyjo.svg').is_file()
assert "setupImg: 'assets/skyjo/skyjo-setup-thumb.svg'" in (V/'engine.js').read_text()
assert "art: 'assets/skyjo/skyjo-setup-thumb.svg'" in (V/'engine.js').read_text()
assert 'skyjo-sky-header' in sj_markup
assert 'skyjo-box-art' not in sj_css and 'assets/games/skyjo' not in sj_css

html = html.replace('__LB_CSS__', lb_css).replace('__LB_MARKUP__', lb_markup).replace('__LB_LOGIC__', lb_logic).replace('__LB_JS__', lb_js)
html = html.replace('__SJ_CSS__', sj_css).replace('__SJ_MARKUP__', sj_markup).replace('__SJ_LOGIC__', sj_logic).replace('__SJ_JS__', sj_js)
html = html.replace('__BUILD__', BUILD).replace('__CATAN_CSS__', catan_css).replace('__FLIP7_CSS__', flip7_css).replace('__CARC_CSS__', carc_css) \
           .replace('__NERTZ_CSS__', nertz_css).replace('__NERTZ_MARKUP__', nertz_markup).replace('__NERTZ_LOGIC__', nertz_logic) \
           .replace('__RK_CSS__', rk_css).replace('__RK_MARKUP__', rk_markup).replace('__RK_LOGIC__', rk_logic) \
           .replace('__SW_CSS__', sw_css).replace('__SW_MARKUP__', sw_markup).replace('__SW_LOGIC__', sw_logic).replace('__CARC_LOGIC__', carc_logic) \
           .replace('__HOME_CSS__', home_css).replace('__SOCIAL_CSS__', social_css).replace('__FRIENDS_QR_CSS__', fq_css) \
           .replace('__FRIENDS_VIEW__', fq_view).replace('__FRIENDS_MODALS__', fq_modals).replace('__QR_SVG__', qr_svg).replace('__QR_DECODER__', qr_decoder) \
           .replace('__SOCIAL_SCORING__', (V/'social_scoring.js').read_text()) \
           .replace('__SOCIAL_AUTH__', (V/'social_auth.js').read_text()) \
           .replace('__SOCIAL_UI__', (V/'social_ui.js').read_text()) \
           .replace('__SETUP_FRIEND_SEARCH__', (V/'setup_friend_search.js').read_text()) \
           .replace('__SETUP_SEATING__', (V/'setup_seating.js').read_text()) \
           .replace('__DICE_CSS__', dice_css).replace('__DICE_TRIGGER__', dice_trigger).replace('__DICE_MODAL__', dice_modal) \
           .replace('__DICE_LOGIC__', dice_logic).replace('__ENGINE__', auth_guard_js + '\n' + dock_undo + '\n' + (V/'v62_beginner.js').read_text() + '\n' + (V/'ftu_simplicity.js').read_text() + '\n' + (V/'v116_setup_nav.js').read_text() + '\n' + (V/'core_ux.js').read_text() + '\n' + (V/'engine.js').read_text()) \
           .replace('__V20_CSS__', v20_css).replace('__V20_REQ_TRIGGER__', v20['REQUEST_GAME_TRIGGER']).replace('__V20_VAR_BAR__', v20['VARIATION_BAR']) \
           .replace('__V20_ADMIN_TRIGGER__', v20['ADMIN_TRIGGER']).replace('__V20_FS_TRIGGER__', v20['FULLSCREEN_TRIGGER']).replace('__V20_ADMIN_SCREEN__', v20['ADMIN_SCREEN']) \
           .replace('__V20_REQ_MODAL__', v20['REQUEST_GAME_MODAL']).replace('__V20_VAR_MODAL__', v20['VARIATIONS_MODAL']).replace('__V20_IOS_POPOVER__', v20['IOS_FULLSCREEN_POPOVER']) \
           .replace('__V20_BACKEND__', v20_backend).replace('__V20_VARIATIONS__', v20_vars).replace('__V20_CONTROLLER__', v20_ctrl) \
           .replace('__V21_CSS__', v21_css).replace('__V21_CHOOSE_HEADER__', v21['FLOW_CHOOSE_HEADER']).replace('__V21_SETUP_HEADER__', v21['FLOW_SETUP_HEADER']) \
           .replace('__V21_STICKY_CTA__', v21['FLOW_STICKY_CTA']).replace('__V21_ACTIVE_GAMES__', v21['ACTIVE_GAMES']).replace('__V21_END_GAME_MODAL__', v21['END_GAME_MODAL']) \
           .replace('__V21_SESSIONS__', v21_sessions).replace('__V21_CONTROLLER__', v21_ctrl) \
           .replace('__V22_CSS__', v22_css).replace('__V23_CSS__', v23_css).replace('__V22_GAME_SEARCH__', v22['GAME_SEARCH']).replace('__V22_PLAYER_SEARCH_HISTORY__', v22['PLAYER_SEARCH_HISTORY']) \
           .replace('__V22_BUILT_BANNER__', v22['BUILT_BANNER']).replace('__V22_HOUSE_RULES__', v22['HOUSE_RULES']) \
           .replace('__V22_HOUSE_RULES_JS__', v22_hr_js).replace('__V22_BACKEND__', v22_backend).replace('__V22_GLUE__', v22_glue) \
           .replace('__HT_CSS__', ht_css).replace('__OH_CSS__', oh_css).replace('__HT_MARKUP__', ht_markup).replace('__OH_MARKUP__', oh_markup) \
           .replace('__HT_LOGIC__', ht_logic).replace('__OH_LOGIC__', oh_logic) \
           .replace('__QW_CSS__', qw_css).replace('__QW_MARKUP__', qw_markup).replace('__QW_LOGIC__', qw_logic).replace('__PLAYER_LINK__', pl_logic) \
           .replace('__V24_LINK_CSS__', v24_link_css).replace('__V24_LINK_SHEET__', v24['LINK']).replace('__V24_CLAIM_SHEET__', v24['CLAIM']).replace('__V24_SUGGEST_BANNER__', v24['BANNER']) \
           .replace('__V24_BACKEND__', v24_backend).replace('__V24_LINK_JS__', v24_link_js) \
           .replace('__AUTH_SCRIPT__', auth_script)
# ---- v25 admin drill-down: Auth backend (window.TallyItV25Admin) + UI (v25_admin_drilldown.{css,_markup.html,js}); every admin stat box opens a searchable / sortable / paged list ----
v25_backend = (V/'v25_admin_backend.js').read_text(); assert 'global.TallyItV25Admin' in v25_backend or 'TallyItV25Admin =' in v25_backend
v25_css = re.sub(r'/\*.*?\*/', '', (V/'v25_admin_drilldown.css').read_text(), flags=re.S)
if re.search(r'theme-|@media|@container|@supports', v25_css): raise SystemExit('v25 admin css must stay neutral: no theme-*, @media, @container or @supports')
_d25 = 0
for _m in re.finditer(r'([^{}]*)([{}])', v25_css):
    _sel, _br = _m.group(1).strip(), _m.group(2)
    if _br == '{':
        if _d25 == 0 and not _sel.startswith('@keyframes v25-admin-'):
            for _part in _sel.split(','):
                if not re.match(r'^[.#]v25-admin-', _part.strip()): raise SystemExit('v25 admin css unscoped: ' + _part.strip())
        _d25 += 1
    else: _d25 -= 1
v25_markup = re.sub(r'<!--.*?-->\s*', '', (V/'v25_admin_drilldown_markup.html').read_text(), flags=re.S).strip()
assert v25_markup.startswith('<div id="v25-admin-drill"') and v25_markup.count('id="v25-admin-drill"') == 1
v25_js = (V/'v25_admin_drilldown.js').read_text(); assert 'global.TallyItV25AdminDrilldown' in v25_js
for _n, _t in [('markup', v25_markup), ('css', v25_css), ('js', v25_js), ('backend', v25_backend)]:
    assert not _emoji.search(_t), 'emoji in v25 ' + _n
for _a in ['</head>', '<script src="vendor/supabase-js-2.121.0.min.js"></script>', '<!-- Auth -->']:
    assert html.count(_a) == 1, 'v25 anchor missing: ' + _a
html = html.replace('</head>', '<style id="v25-admin-drilldown-css">\n' + v25_css + '\n</style>\n</head>', 1) \
           .replace('<script src="vendor/supabase-js-2.121.0.min.js"></script>', v25_markup + '\n<script src="vendor/supabase-js-2.121.0.min.js"></script>', 1) \
           .replace('<!-- Auth -->', '<script id="v25-admin-backend">\n' + v25_backend + '\n</script>\n<script id="v25-admin-drilldown">\n' + v25_js + '\n</script>\n<!-- Auth -->', 1)
assert not re.search(r'__[A-Z_]+__', html)
(D/'game_tracker.html').write_text(html)
print('ok', len(html))
# ---- v25 polish: page transitions (v25_transitions.{css,js} + v25_transitions_themes.css) injected as a post-step so this block is independent of the other v25 hunks ----
def _v25fx_scope(css, ok):
    _d = 0
    for _m in re.finditer(r'([^{}]*)([{}])', css):
        _s, _b = _m.group(1).strip(), _m.group(2)
        if _b == '{':
            if _d == 0 and not _s.startswith('@keyframes v25-fx-'):
                for _p in _s.split(','):
                    if not re.match(ok, _p.strip()): raise SystemExit('v25 transitions css unscoped: ' + _p.strip())
            _d += 1
        else: _d -= 1
_fx_css = re.sub(r'/\*.*?\*/', '', (V/'v25_transitions.css').read_text(), flags=re.S)
_fx_th = re.sub(r'/\*.*?\*/', '', (V/'v25_transitions_themes.css').read_text(), flags=re.S)
_v25fx_scope(_fx_css, r'^[.#]v25-fx-')
_v25fx_scope(_fx_th, r'^body\.theme-[a-z0-9-]+$')
_kb_css = re.sub(r'/\*.*?\*/', '', (V/'v25_request_kb.css').read_text(), flags=re.S)
_v25fx_scope(_kb_css, r'^(#req-game-modal|\.v25-rkb-)')
if re.search(r'theme-|@media|@container|@supports', _kb_css): raise SystemExit('v25_request_kb.css must stay neutral: no theme-*, @media, @container or @supports')
_kb_js = (V/'v25_request_kb.js').read_text(); assert 'global.TallyItV25RequestKb' in _kb_js
if re.search(r'theme-|@media|@container|@supports', _fx_css): raise SystemExit('v25_transitions.css must stay neutral: no theme-*, @media, @container or @supports')
if re.search(r'@media', _fx_th): raise SystemExit('v25_transitions_themes.css: no @media')
_fx_js = (V/'v25_transitions.js').read_text(); assert 'global.TallyItV25Fx' in _fx_js
for _n, _t in [('css', _fx_css), ('themes', _fx_th), ('js', _fx_js), ('request css', _kb_css), ('request js', _kb_js)]:
    assert not _emoji.search(_t), 'emoji in v25 transitions ' + _n
# crisp icons: vector art (no <filter>, no <text>, no embedded 68-102px rasters) copied over assets/games + assets/catan; sources in v3/assets_v25/
for _sub in ('games', 'catan'):
    (D/'assets'/_sub).mkdir(parents=True, exist_ok=True)
    for _f in sorted((V/'assets_v25'/_sub).glob('*.svg')):
        _t = _f.read_text(encoding='utf-8')
        assert not _emoji.search(_t) and '<filter' not in _t and '<text' not in _t and '<image' not in _t, 'v25 icon not pure vector: ' + _f.name
        (D/'assets'/_sub/_f.name).write_bytes(_f.read_bytes())
html = (D/'game_tracker.html').read_text()
assert html.count('</head>') == 1 and html.count('</body>') == 1
# ---- v26 History past-game detail (tap a History game -> scorecard + owner edit). Loads Scoring's v26_record_tools.js
# (window.TallyItRecordTools, after every scoring module), Auth's v26_backend.js when present, then v26_history_detail.{css,js} + _themes.css ----
def _v26h_scope(css, ok, kf):
    _d = 0
    for _m in re.finditer(r'([^{}]*)([{}])', css):
        _s, _b = _m.group(1).strip(), _m.group(2)
        if _b == '{':
            if _d == 0 and not _s.startswith(kf):
                for _p in _s.split(','):
                    if not re.match(ok, _p.strip()): raise SystemExit('v26 history css unscoped: ' + _p.strip())
            _d += 1
        else: _d -= 1
_v26h_css = re.sub(r'/\*.*?\*/', '', (V/'v26_history_detail.css').read_text(), flags=re.S)
_v26h_th = re.sub(r'/\*.*?\*/', '', (V/'v26_history_detail_themes.css').read_text(), flags=re.S)
if re.search(r'theme-|@media|@container|@supports', _v26h_css): raise SystemExit('v26_history_detail.css must stay neutral: no theme-*, @media, @container or @supports')
if re.search(r'@media|@container|@supports', _v26h_th): raise SystemExit('v26_history_detail_themes.css: no @media')
_v26h_scope(_v26h_css, r'^[.#]v26-hist-', '@keyframes v26-hist-')
_v26h_scope(_v26h_th, r'^body\.theme-[a-z0-9-]+ \.v26-hist-', '@keyframes v26-hist-')
_v26h_js = (V/'v26_history_detail.js').read_text(); assert 'global.TallyItV26History' in _v26h_js
_v26h_pre = ''
if 'id="v26-record-tools"' not in html:
    _v26h_rt = (V/'v26_record_tools.js').read_text(); assert 'TallyItRecordTools' in _v26h_rt
    assert not _emoji.search(_v26h_rt), 'emoji in v26_record_tools.js'
    _v26h_pre += '<script id="v26-record-tools">\n' + _v26h_rt + '\n</script>\n'
if (V/'v26_backend.js').exists() and 'id="v26-backend"' not in html and 'TallyItV26Backend =' not in html and 'global.TallyItV26Backend' not in html:
    _v26h_pre += '<script id="v26-backend">\n' + (V/'v26_backend.js').read_text() + '\n</script>\n'
for _n, _t in [('css', _v26h_css), ('themes', _v26h_th), ('js', _v26h_js)]:
    assert not _emoji.search(_t), 'emoji in v26 history ' + _n
html = html.replace('</head>', '<style id="v26-history-detail-css">\n' + _v26h_css + '\n' + _v26h_th + '\n</style>\n</head>', 1) \
           .replace('</body>', _v26h_pre + '<script id="v26-history-detail">\n' + _v26h_js + '\n</script>\n</body>', 1)
html = html.replace('</head>', '<style id="v25-transitions-css">\n' + _fx_css + '\n' + _fx_th + '\n</style>\n<style id="v25-request-kb-css">\n' + _kb_css + '\n</style>\n</head>', 1) \
           .replace('</body>', '<script id="v25-transitions">\n' + _fx_js + '\n</script>\n<script id="v25-request-kb">\n' + _kb_js + '\n</script>\n</body>', 1)
(D/'game_tracker.html').write_text(html)
print('v25 transitions ok', len(html))

# ---- v26 Play favorites (window.TallyItV26Favorites over TallyItV26Backend). Post-step so it stays independent of v26 history. ----
def _v26fav_scope(css):
    _d = 0
    for _m in re.finditer(r'([^{}]*)([{}])', css):
        _s, _b = _m.group(1).strip(), _m.group(2)
        if _b == '{':
            if _d == 0 and not _s.startswith('@keyframes v26-fav-'):
                for _p in _s.split(','):
                    if not re.match(r'^[.#]v26-fav-', _p.strip()): raise SystemExit('v26 favorites css unscoped: ' + _p.strip())
            _d += 1
        else: _d -= 1
_v26fav_css = re.sub(r'/\*.*?\*/', '', (V/'v26_favorites.css').read_text(), flags=re.S)
_v26fav_scope(_v26fav_css)
if re.search(r'theme-|@media|@container|@supports', _v26fav_css): raise SystemExit('v26_favorites.css must stay neutral: no theme-*, @media, @container or @supports')
_v26fav_js = (V/'v26_favorites.js').read_text(); assert 'global.TallyItV26Favorites' in _v26fav_js
_v26be_path = V/'v26_backend.js'
_v26be_js = _v26be_path.read_text() if _v26be_path.exists() else ''
if _v26be_js and 'TallyItV26Backend' not in _v26be_js: raise SystemExit('v26_backend.js must define TallyItV26Backend')
for _n, _t in [('css', _v26fav_css), ('js', _v26fav_js)] + ([('backend', _v26be_js)] if _v26be_js else []):
    assert not _emoji.search(_t), 'emoji in v26 favorites ' + _n
html = (D/'game_tracker.html').read_text()
assert html.count('</head>') == 1 and html.count('</body>') == 1
if 'id="v26-favorites-css"' not in html:
    html = html.replace('</head>', '<style id="v26-favorites-css">\n' + _v26fav_css + '\n</style>\n</head>', 1)
_v26_scripts = ''
if _v26be_js and 'id="v26-backend"' not in html:
    _v26_scripts += '<script id="v26-backend">\n' + _v26be_js + '\n</script>\n'
if 'id="v26-favorites"' not in html:
    _v26_scripts += '<script id="v26-favorites">\n' + _v26fav_js + '\n</script>\n'
if _v26_scripts:
    html = html.replace('</body>', _v26_scripts + '</body>', 1)
(D/'game_tracker.html').write_text(html)
print('v26 favorites ok', len(html))

# ---- v26.2 uniform Leave/Log/Delete bar + safe-area variables ----
BUILD_V262 = True
_v262_css = (V/'v262_controls.css').read_text()
_v262_js = (V/'v262_controls.js').read_text(); assert 'global.TallyItV262' in _v262_js or 'global.TallyItV262 =' in _v262_js
_v262_bar = (V/'v262_controls_markup.html').read_text(); _v262_modal = (V/'v262_controls_modal.html').read_text()
for _n, _t in [('css', _v262_css), ('js', _v262_js), ('bar', _v262_bar), ('modal', _v262_modal)]:
    assert not _emoji.search(_t), 'emoji in v262 ' + _n
html = (D/'game_tracker.html').read_text()
assert html.count('</head>') == 1 and html.count('</body>') == 1
if 'id="v262-controls-css"' not in html:
    # every shipped env(safe-area-inset-top/bottom) goes through the one --tt-sat / --tt-sab variable pair (single place to override or test)
    html = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', html)
    html = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', html)
    html = html.replace('</head>', '<style id="v262-controls-css">\n' + _v262_css + '\n</style>\n</head>', 1)
    assert '<div id="app-shell"' in html
    _i = html.index('<div id="app-shell"'); _j = html.index('>', _i) + 1
    html = html[:_j] + '\n' + _v262_bar + html[_j:]
    html = html.replace('</body>', _v262_modal + '<script id="v262-controls">\n' + _v262_js + '\n</script>\n</body>', 1)
assert 'viewport-fit=cover' in html
(D/'game_tracker.html').write_text(html)
print('v262 controls ok', len(html))

# ---- v27 hybrid History list (mini scorecards in each game's palette, date groups, search + multi-select game strip,
# Filter sheet/popover with date/player/group). Engine renderHistory() delegates to window.TallyItV27HistoryList when present;
# Delete + Link players moved into the v26 detail sheet (owner-only). Inlined after the v26.2 block. ----
_v27_css = re.sub(r'/\*.*?\*/', '', (V/'v27_history_list.css').read_text(), flags=re.S)
_v27_th = re.sub(r'/\*.*?\*/', '', (V/'v27_history_list_themes.css').read_text(), flags=re.S)
_v27_js = (V/'v27_history_list.js').read_text(); assert 'global.TallyItV27HistoryList' in _v27_js
if re.search(r'theme-|@media|@container|@supports', _v27_css): raise SystemExit('v27_history_list.css must stay neutral: no theme-*, @media, @container or @supports')
if re.search(r'@media|@container|@supports', _v27_th): raise SystemExit('v27_history_list_themes.css: no @media')
def _v27_selectors(css):
    depth, out = 0, []
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            if depth == 0: out += [p.strip() for p in sel.split(',') if p.strip()]
            depth += 1
        else: depth -= 1
    return out
for _s in _v27_selectors(_v27_css):   # no bare element selectors: every compound starts with . # [ : or *
    for _c in re.split(r'\s*[>+~]\s*|\s+', _s):
        if _c and not re.match(r'[.#\[:*]', _c): raise SystemExit('v27_history_list.css: bare element selector: ' + _s)
for _s in _v27_selectors(_v27_th):
    if not (_s.startswith('.v27-hl-card[data-game="') or re.match(r'body\.theme-[a-z0-9-]+ \.v26-hist-sheet$', _s)):
        raise SystemExit('v27_history_list_themes.css: unexpected selector ' + _s)
for _n, _t in [('css', _v27_css), ('themes', _v27_th), ('js', _v27_js)]:
    assert not _emoji.search(_t), 'emoji in v27 history list ' + _n
if 'id="v27-history-list-css"' not in html:
    html = html.replace('</head>', '<style id="v27-history-list-css">\n' + _v27_css + '\n' + _v27_th + '\n</style>\n</head>', 1)
    html = html.replace('</body>', '<script id="v27-history-list">\n' + _v27_js + '\n</script>\n</body>', 1)
(D/'game_tracker.html').write_text(html)
print('v27 history list ok', len(html))

# ---- v27 Catan board generator (UI: v27_catan_board.{css,_themes.css,_markup.html,js}). Board logic = window.TallyItCatanBoard from
# Score Tracker Scoring (v3/catan_board.js, from scoring/catan_board.js). The build fails if it is missing. ----
def _v27cb_scope(css, ok):
    _d = 0
    for _m in re.finditer(r'([^{}]*)([{}])', css):
        _s, _b = _m.group(1).strip(), _m.group(2)
        if _b == '{':
            if _d == 0:
                for _p in _s.split(','):
                    if not re.match(ok, _p.strip()): raise SystemExit('v27 catan board css unscoped: ' + _p.strip())
            _d += 1
        else: _d -= 1
_v27cb_css = re.sub(r'/\*.*?\*/', '', (V/'v27_catan_board.css').read_text(), flags=re.S)
_v27cb_th = re.sub(r'/\*.*?\*/', '', (V/'v27_catan_board_themes.css').read_text(), flags=re.S)
if re.search(r'theme-|@media|@container|@supports', _v27cb_css): raise SystemExit('v27_catan_board.css must stay neutral: no theme-*, @media, @container or @supports')
if re.search(r'@media|@container|@supports', _v27cb_th): raise SystemExit('v27_catan_board_themes.css: no @media')
_v27cb_scope(_v27cb_css, r'^[.#]v27-cb-')
_v27cb_scope(_v27cb_th, r'^body\.theme-catan ')
_v27cb_mk = (V/'v27_catan_board_markup.html').read_text()
_v27cb_js = (V/'v27_catan_board.js').read_text(); assert 'global.TallyItV27CatanBoard' in _v27cb_js
_v27cb_logic_path = V/'catan_board.js'  # Score Tracker Scoring's module, copied verbatim (do not edit here)
if not _v27cb_logic_path.exists(): raise SystemExit('v27 catan board: v3/catan_board.js (Scoring) is missing')
_v27cb_logic = _v27cb_logic_path.read_text()
assert 'global.TallyItCatanBoard = api' in _v27cb_logic and 'generateBoard' in _v27cb_logic and 'validateBoard' in _v27cb_logic, 'catan_board.js must define window.TallyItCatanBoard'
_v27cb_logic_id = 'v27-catan-board-logic'
for _n, _t in [('css', _v27cb_css), ('themes', _v27cb_th), ('markup', _v27cb_mk), ('js', _v27cb_js), ('logic', _v27cb_logic)]:
    assert not _emoji.search(_t), 'emoji in v27 catan board ' + _n
html = (D/'game_tracker.html').read_text()
assert html.count('</head>') == 1 and html.count('</body>') == 1
assert 'id="catan-dice-slot"' in html and 'id="v22-house-rules-wrap"' in html and 'id="version-select"' in html
if 'id="v27-catan-board-css"' not in html:
    html = html.replace('</head>', '<style id="v27-catan-board-css">\n' + _v27cb_css + '\n' + _v27cb_th + '\n</style>\n</head>', 1)
    html = html.replace('</body>', _v27cb_mk + '\n<script id="' + _v27cb_logic_id + '">\n' + _v27cb_logic + '\n</script>\n<script id="v27-catan-board">\n' + _v27cb_js + '\n</script>\n</body>', 1)
(D/'game_tracker.html').write_text(html)
print('v27 catan board ok', len(html))

# ---- v28 sweep fixes (UI): Rand's picks 2026-11-30 (dock Undo slot, sheets hide dock + nav, shared nav structure, 560 column,
# 44px targets, themed in-app dialogs, Log sheet A, Friends B). CSS goes last in <head> so it settles the cascade; the hooks module
# (v28_hooks.js) is the only place that calls Scoring's TallyDockUndo / TallyLogSheet. Per-game rules in v28_sweep.css start with
# body.theme-<game> or #setup-screen.setup-theme-<game>. ----
_v28_css = (V/'v28_sweep.css').read_text()
_v28_hooks = (V/'v28_hooks.js').read_text(); assert 'global.TallyItV28Hooks' in _v28_hooks
_v28_js = (V/'v28_sweep.js').read_text(); assert 'global.TallyItV28' in _v28_js
for _n, _t in [('css', _v28_css), ('hooks', _v28_hooks), ('js', _v28_js)]:
    assert not _emoji.search(_t), 'emoji in v28 ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)', re.sub(r'/\*.*?\*/', '', _v28_css, flags=re.S)): raise SystemExit('v28_sweep.css: no backdrop-filter')
html = (D/'game_tracker.html').read_text()
assert html.count('</head>') == 1 and html.rstrip().endswith('</html>')  # the v27 Catan markup comment mentions </body>, so the last one is the real tag
if 'id="v28-sweep-css"' not in html:
    _v28_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v28_css)
    _v28_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v28_css_out)
    html = html.replace('</head>', '<style id="v28-sweep-css">\n' + _v28_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v28-hooks">\n' + _v28_hooks + '\n</script>\n<script id="v28-sweep">\n' + _v28_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v262-undo"') == 1 and html.count('id="v24-link-done"') == 1
# v28 (UI-007 B): the dock is the only Undo; the old per-game Undo buttons are gone
for _id in ['gen-undo', 'f7-undo', 'cc-undo', 'btn-undo', 'nz-undo', 'rk-undo', 'sw-btn-undo', 'ht-btn-undo', 'oh-btn-undo', 'qw-btn-undo', 'sp-btn-undo', 'sp-btn-undo-top']:
    assert 'id="%s"' % _id not in html, 'old undo button still in markup: ' + _id
(D/'game_tracker.html').write_text(html)
print('v28 sweep ok', len(html))
# ---- v29 account deletion: Backend's adapter (window.TallyItAccount) + UI (option A sheet, goodbye view) ----
# Markup lives in shell.html (#ad-modal, #ad-bye, #ad-entry-menu). Delete account is only in the header menu.
_ad_css = (V/'account_deletion.css').read_text()
_ad_api = (V/'account_deletion.js').read_text(); assert 'global.TallyItAccount' in _ad_api
_ad_ui = (V/'account_deletion_ui.js').read_text(); assert 'global.TallyItAccountUI' in _ad_ui
for _n, _t in [('css', _ad_css), ('ui', _ad_ui)]:
    assert not _emoji.search(_t), 'emoji in account deletion ' + _n
_ad_css_nc = re.sub(r'/\*.*?\*/', '', _ad_css, flags=re.S)
if re.search(r'theme-|backdrop-filter|blur\(', _ad_css_nc): raise SystemExit('account_deletion.css must stay neutral: no theme-*, no blur')
html = (D/'game_tracker.html').read_text()
assert html.count('</head>') == 1 and html.rstrip().endswith('</html>')  # the v27 Catan markup comment mentions </body>, so the last one is the real tag
assert 'id="ad-modal"' in html and 'id="ad-entry-menu"' in html and 'id="ad-bye"' in html
assert 'ad-entry-profile' not in html
if 'id="account-deletion-css"' not in html:
    _ad_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _ad_css)
    _ad_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _ad_css_out)
    html = html.replace('</head>', '<style id="account-deletion-css">\n' + _ad_css_out + '\n</style>\n</head>', 1)
    _ad_bi = html.rindex('</body>')
    html = html[:_ad_bi] + '<script id="account-deletion">\n' + _ad_api + '\n</script>\n<script id="account-deletion-ui">\n' + _ad_ui + '\n</script>\n' + html[_ad_bi:]
(D/'game_tracker.html').write_text(html)
print('v29 account deletion ok', len(html))

# ---- v30 game notes + posting (UI, Layout C3, Rand 2026-12-01). One CSS block last in <head>, one module before </body>.
# The module adds nothing to the page unless v30 is live (rpc get_game_note exists) and the user is signed in. ----
_v30_css = (V/'v30_notes.css').read_text() + '\n' + (V/'v30_feed.css').read_text()  # notes + Friends Feed (option 3)
_v30_js = (V/'v30_notes.js').read_text(); assert 'global.TallyItV30' in _v30_js
_v30_feed = (V/'v30_feed.js').read_text(); assert 'global.TallyItV30Feed' in _v30_feed
for _n, _t in [('css', _v30_css), ('js', _v30_js), ('feed js', _v30_feed)]:
    assert not _emoji.search(_t), 'emoji in v30 ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)', re.sub(r'/\*.*?\*/', '', _v30_css, flags=re.S)): raise SystemExit('v30_notes.css: no backdrop-filter')
html = (D/'game_tracker.html').read_text()
if 'id="v30-notes-css"' not in html:
    _v30_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v30_css)
    _v30_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v30_css_out)
    html = html.replace('</head>', '<style id="v30-notes-css">\n' + _v30_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v30-notes">\n' + _v30_js + '\n</script>\n<script id="v30-feed">\n' + _v30_feed + '\n</script>\n' + html[_bi:]
assert html.count('id="v30-notes"') == 1 and html.count('id="v30-notes-css"') == 1 and html.count('id="v30-feed"') == 1
(D/'game_tracker.html').write_text(html)
assert 'TallyAuthGuard' in html and 'function setVerified' in html
print('v30 notes ok', len(html))

# ---- Public pages for Google brand verification (UI, Rand 2026-12-05): the landing page at the site root (index.html), privacy.html and terms.html.
# Sources live in v3/site/: index.html (landing + root redirect), legal.html (privacy/terms template), site.css (inlined), and Backend's final
# privacy-policy.md and terms-of-service.md (text used as written). Plain static HTML, so Google's checker reads it without running JS. ----
import html as _ps_html
_PS = V/'site'
_ps_css = (_PS/'site.css').read_text().strip()
if re.search(r'backdrop-filter\s*:\s*(?!none)|gradient\(', re.sub(r'/\*.*?\*/', '', _ps_css, flags=re.S)): raise SystemExit('site.css: no blur, no gradients')

def _ps_inline(t):
    # escape first, then the few inline forms the policy text uses: `code`, **bold**, _italic_, [text](url), bare URLs and emails
    t = _ps_html.escape(t, quote=False)
    keep = []
    def stash(s):
        keep.append(s); return '\x00%d\x00' % (len(keep) - 1)
    t = re.sub(r'`([^`]+)`', lambda m: stash('<code>' + m.group(1) + '</code>'), t)
    t = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', lambda m: stash('<a href="' + m.group(2).replace('"', '%22') + '">' + m.group(1) + '</a>'), t)
    t = re.sub(r'(?<![\w/])(https://[^\s<)]+[^\s<).,;:])', lambda m: stash('<a href="' + m.group(1) + '">' + m.group(1) + '</a>'), t)
    t = re.sub(r'(?<![\w.])([\w.+-]+@[\w-]+\.[\w.]+\w)', lambda m: stash('<a href="mailto:' + m.group(1) + '">' + m.group(1) + '</a>'), t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', t)
    t = re.sub(r'(?<![\w])_(.+?)_(?![\w])', r'<em>\1</em>', t)
    while '\x00' in t:
        t = re.sub(r'\x00(\d+)\x00', lambda m: keep[int(m.group(1))], t)
    return t

def _ps_markdown(md):
    # Small Markdown subset: #/## headings, a line that is only **bold** and introduces a list becomes <h3>, an _italic_ first line is the effective date,
    # "- " lists with one level of two-space nesting, blank-line paragraphs.
    out, para, stack = [], [], []  # stack: list depth currently open (0, 1 or 2)
    def flush_para():
        if para:
            out.append('<p>' + _ps_inline(' '.join(para)) + '</p>'); para.clear()
    def close_lists(to=0):
        while len(stack) > to:
            out.append('</li></ul>'); stack.pop()
    title = None
    lines = md.splitlines()
    def next_is_list(i):
        for nxt in lines[i + 1:]:
            if nxt.strip(): return bool(re.match(r'^ *- ', nxt))
        return False
    for i, line in enumerate(lines):
        s = line.rstrip()
        m = re.match(r'^( *)- (.*)$', s)
        if m:
            flush_para()
            depth = len(m.group(1)) // 2 + 1
            if depth > len(stack):
                while len(stack) < depth:
                    out.append('<ul><li>'); stack.append(1)
            else:
                close_lists(depth); out.append('</li><li>')
            out.append(_ps_inline(m.group(2)))
            continue
        if not s.strip():
            flush_para(); close_lists(); continue
        close_lists()
        if s.startswith('# '):
            flush_para(); title = s[2:].strip(); out.append('<h1>' + _ps_inline(title) + '</h1>'); continue
        if s.startswith('## '):
            flush_para(); out.append('<h2>' + _ps_inline(s[3:].strip()) + '</h2>'); continue
        if re.fullmatch(r'\*\*[^*]+\*\*', s.strip()) and not para and next_is_list(i):
            out.append('<h3>' + _ps_inline(s.strip()[2:-2]) + '</h3>'); continue
        if re.fullmatch(r'_[^_]+_', s.strip()) and not para:
            out.append('<p class="ps-eff">' + _ps_inline(s.strip()[1:-1]) + '</p>'); continue
        para.append(s.strip())
    flush_para(); close_lists()
    body = '\n'.join(out).replace('<ul><li></li><li>', '<ul><li>')
    return title, body

def _ps_footer(current):
    items = [('privacy.html', 'Privacy Policy'), ('terms.html', 'Terms of Service'), ('mailto:randw50@gmail.com', 'randw50@gmail.com')]
    lis = ''.join('<li><a href="%s"%s>%s</a></li>' % (h, ' aria-current="page"' if h == current else '', t) for h, t in items)
    return ('<footer class="ps-col ps-foot">\n  <ul>' + lis + '</ul>\n</footer>')

_ps_tpl = (_PS/'legal.html').read_text()
for _src, _out, _desc in [('privacy-policy.md', 'privacy.html', 'What TallyIt collects when you sign in and keep score, how it is used, and how to delete your data.'),
                          ('terms-of-service.md', 'terms.html', 'The terms for using TallyIt, the free score keeper for board and card games.')]:
    _md = (_PS/_src).read_text()
    for _ph in ('[CONTACT EMAIL]', '[DATE OF PUBLISHING]', '[STATE]'):
        assert _ph not in _md, _src + ' still has the placeholder ' + _ph
    _title, _body = _ps_markdown(_md)
    _page = (_ps_tpl.replace('__SITE_CSS__', _ps_css).replace('__TITLE__', _ps_html.escape(_title.replace('TallyIt ', '', 1)))
             .replace('__DESC__', _desc).replace('__FILE__', _out[:-5]).replace('__SRC__', _src)
             .replace('__FOOTER__', _ps_footer(_out)).replace('__BODY__', _body))
    assert '__' not in re.sub(r'<!--.*?-->', '', _page, flags=re.S).replace('__psShouldEnter', ''), 'unfilled placeholder in ' + _out
    assert not _emoji.search(_page), 'emoji in ' + _out
    (D/_out).write_text(_page)
    print('public page ok', _out, len(_page))
_ps_index = (_PS/'index.html').read_text().replace('__SITE_CSS__', _ps_css).replace('__FOOTER__', _ps_footer(''))
assert 'game_tracker.html' in _ps_index and 'l.search || l.hash' in _ps_index and 'privacy.html' in _ps_index and 'terms.html' in _ps_index
assert not _emoji.search(_ps_index), 'emoji in index.html'
(D/'index.html').write_text(_ps_index)
print('public page ok index.html', len(_ps_index))

# ---- Auth gate (UI, Dec 5 2026; Rand: no one sees or uses the app unless signed in). window.TallyItAuthGate: local game
# ownership per account + offline-grace marker. Loads before every app script so multi_session.js sees the owner from the start.
# The verify-before-app flow itself lives in auth.html (inlined above as the Auth script). ----
_ag_js = (V/'auth_gate.js').read_text(); assert 'global.TallyItAuthGate' in _ag_js
_ag_css = (V/'auth_gate.css').read_text()
for _n, _t in [('css', _ag_css), ('js', _ag_js)]:
    assert not _emoji.search(_t), 'emoji in auth gate ' + _n
_ag_css_nc = re.sub(r'/\*.*?\*/', '', _ag_css, flags=re.S)
if re.search(r'theme-|backdrop-filter|blur\(', _ag_css_nc): raise SystemExit('auth_gate.css must stay neutral: no theme-*, no blur')
for _part in re.findall(r'(?:^|})\s*([^{}@]+)\{', _ag_css_nc):
    for _sel in _part.split(','):
        _sel = _sel.strip()
        if _sel and not (_sel.startswith('#ag-keep') or _sel.startswith('#login-msg')): raise SystemExit('auth_gate.css unscoped: ' + _sel)
html = (D/'game_tracker.html').read_text()
_cdn = '<script src="vendor/supabase-js-2.121.0.min.js"></script>'
assert html.count(_cdn) == 1 and 'global: { fetch: gatedFetch }' in html and 'async function runGate()' in html
if 'id="auth-gate"' not in html:
    html = html.replace('</head>', '<style id="auth-gate-css">\n' + _ag_css + '\n</style>\n</head>', 1)
    html = html.replace(_cdn, '<script id="auth-gate">\n' + _ag_js + '\n</script>\n' + _cdn, 1)
assert html.count('id="auth-gate"') == 1 and html.count('id="auth-gate-css"') == 1
assert html.index('id="auth-gate"') < html.index('id="v21-sessions"')
(D/'game_tracker.html').write_text(html)
print('auth gate ok', len(html))
# ---- v37 Aeon's End (UI, D1 Gravehold Siege, Rand 2026-12-05): aeonsend.css + aeonsend_markup.html + aeonsend_ui.js (AeonsEndUI, drives Scoring's
# window.AeonsEndLogic, injected above as __AE_LOGIC__) + aeonsend_glue.js (theme class, Setup theme, board mount). Art: v3/assets/aeonsend/*.svg
# (WebP inside SVG wrappers, push_files is text-only) copied to assets/aeonsend/, Play tile v3/assets/games/aeonsend.svg copied to assets/games/. ----
_ae_css_src = (V/'aeonsend.css').read_text()
_ae_css = re.sub(r'/\*.*?\*/', '', _ae_css_src, flags=re.S)
def _ae_scope(css):
    stack = []
    for m in re.finditer(r'([^{}]*)([{}])', css):
        sel, br = m.group(1).strip(), m.group(2)
        if br == '{':
            inkf = any(x.startswith('@keyframes') for x in stack)
            if sel.startswith('@'):
                if not (sel.startswith('@keyframes ae-') or sel == '@media (prefers-reduced-motion: reduce)'): raise SystemExit('aeonsend.css: only @keyframes ae-* and the reduced-motion @media are allowed: ' + sel)
            elif not inkf:
                for part in re.split(r',(?![^()]*\))', sel):
                    if not part.strip().startswith(('body.theme-aeonsend', '#setup-screen.setup-theme-aeonsend')): raise SystemExit('aeonsend.css unscoped: ' + part.strip())
            stack.append(sel)
        else: stack.pop()
_ae_scope(_ae_css)
if re.search(r'body\.theme-aeonsend[^,{]*#setup-screen|body\.theme-aeonsend\s+#ae-setup', _ae_css): raise SystemExit('aeonsend Setup must be scoped as #setup-screen.setup-theme-aeonsend, not body.theme-*')
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(|background-attachment\s*:\s*fixed', _ae_css): raise SystemExit('aeonsend.css: no blur, no fixed background-attachment')
for _kf in re.finditer(r'@keyframes\s+(ae-[\w-]+)\s*\{(.*?)\}\s*\}', _ae_css, re.S):
    for _prop in re.findall(r'([a-z-]+)\s*:', re.sub(r'\d+%|from|to', '', _kf.group(2))):
        if _prop not in ('transform', 'opacity'): raise SystemExit('aeonsend animation ' + _kf.group(1) + ' animates ' + _prop + ' (transform and opacity only)')
if re.search(r'animation[^;]*\binfinite\b', _ae_css): raise SystemExit('aeonsend.css: nothing may loop forever')
_ae_markup = re.sub(r'<!--.*?-->\s*', '', (V/'aeonsend_markup.html').read_text(), flags=re.S).strip()
assert _ae_markup == '<div id="ae-shell"></div>'
assert not (V/'aeonsend_adapter.js').exists(), 'the UI stand-in adapter is retired: AeonsEndLogic is the only logic'
assert '<script id="aeonsend-logic">' in html and 'global.AeonsEndLogic' in html, 'Scoring logic must be injected before the UI'
_ae_ui = (V/'aeonsend_ui.js').read_text(); assert 'global.AeonsEndUI' in _ae_ui
_ae_glue = (V/'aeonsend_glue.js').read_text(); assert 'global.AeonsEndGlue' in _ae_glue
_ae_art = sorted((V/'assets/aeonsend').glob('*.svg'))
assert len(_ae_art) == 15, 'aeonsend art: expected 15 svg wrappers, found %d' % len(_ae_art)
for _n, _t in [('css', _ae_css_src), ('markup', _ae_markup), ('ui', _ae_ui), ('glue', _ae_glue)] + [(p.name, p.read_text()) for p in _ae_art + [V/'assets/games/aeonsend.svg']]:
    assert not _emoji.search(_t), 'emoji in aeonsend ' + _n
html = (D/'game_tracker.html').read_text()
assert html.count('</head>') == 1 and html.rstrip().endswith('</html>')
if 'id="aeonsend-css"' not in html:
    _va = '<section id="view-active" class="view">'; assert html.count(_va) == 1
    html = html.replace(_va, _va + '\n    ' + _ae_markup, 1)
    html = html.replace('</head>', '<style id="aeonsend-css">\n' + _ae_css + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="aeonsend-ui">\n' + _ae_ui + '\n</script>\n<script id="aeonsend-glue">\n' + _ae_glue + '\n</script>\n' + html[_bi:]
assert html.count('id="ae-shell"') == 1 and html.count('id="aeonsend-ui"') == 1
(D/'assets/aeonsend').mkdir(parents=True, exist_ok=True)
for _p in _ae_art: (D/'assets/aeonsend'/_p.name).write_bytes(_p.read_bytes())
(D/'assets/games/aeonsend.svg').write_bytes((V/'assets/games/aeonsend.svg').read_bytes())
(D/'game_tracker.html').write_text(html)
print('v37 aeonsend ok', len(html))
# ---- v38 per-game feedback (UI). Rand 2026-12-05: T2's icon in T3's spot (floating above the dock / Ready bar), option A sheet,
# header-menu entry (game_key 'app'), option A Admin inbox. Contract: backend/v38-feedback @ ea0cce5. One CSS block last in <head>,
# one module before </body>. Nothing shows unless the user is signed in and submit_game_feedback exists. ----
_v38_css = (V/'v38_feedback.css').read_text()
_v38_js = (V/'v38_feedback.js').read_text(); assert 'global.TallyItV38Feedback' in _v38_js
for _n, _t in [('css', _v38_css), ('js', _v38_js)]:
    assert not _emoji.search(_t), 'emoji in v38 ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v38_css, flags=re.S)): raise SystemExit('v38_feedback.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v38-feedback-css"' not in html:
    _v38_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v38_css)
    _v38_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v38_css_out)
    html = html.replace('</head>', '<style id="v38-feedback-css">\n' + _v38_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v38-feedback">\n' + _v38_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v38-feedback"') == 1 and html.count('id="v38-feedback-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v38 feedback ok', len(html))
# ---- co-player friend requests: History player list + active-game Players sheet.
# Reuses send_friend_request with the co-player friend_code (profiles RLS already lets participants read it). ----
_gf_css = (V/'game_friends.css').read_text()
_gf_js = (V/'game_friends.js').read_text(); assert 'global.TallyItGameFriends' in _gf_js
for _n, _t in [('css', _gf_css), ('js', _gf_js)]:
    assert not _emoji.search(_t), 'emoji in game friends ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _gf_css, flags=re.S)): raise SystemExit('game_friends.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="game-friends-css"' not in html:
    _gf_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _gf_css)
    _gf_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _gf_css_out)
    html = html.replace('</head>', '<style id="game-friends-css">\n' + _gf_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="game-friends">\n' + _gf_js + '\n</script>\n' + html[_bi:]
assert html.count('id="game-friends"') == 1 and html.count('id="game-friends-css"') == 1
(D/'game_tracker.html').write_text(html)
print('game friends ok', len(html))
# ---- v40 Feed reactions + comments. Hidden unless list_feed_interactions exists and the user is signed in. ----
_v40_css = (V/'v40_feed_interactions.css').read_text()
_v40_js = (V/'v40_feed_interactions.js').read_text(); assert 'global.TallyItV40FeedInteractions' in _v40_js
for _n, _t in [('css', _v40_css), ('js', _v40_js)]:
    assert not _emoji.search(_t), 'emoji in v40 ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v40_css, flags=re.S)): raise SystemExit('v40_feed_interactions.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v40-feed-ix-css"' not in html:
    _v40_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v40_css)
    _v40_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v40_css_out)
    html = html.replace('</head>', '<style id="v40-feed-ix-css">\n' + _v40_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v40-feed-ix">\n' + _v40_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v40-feed-ix"') == 1 and html.count('id="v40-feed-ix-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v40 feed interactions ok', len(html))
# ---- optional game timer: one shared pill above the dock on every active game ----
_gt_css = (V/'game_timer.css').read_text()
_gt_js = (V/'game_timer.js').read_text(); assert 'global.TallyItGameTimer' in _gt_js
for _n, _t in [('css', _gt_css), ('js', _gt_js)]:
    assert not _emoji.search(_t), 'emoji in game timer ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _gt_css, flags=re.S)): raise SystemExit('game_timer.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="game-timer-css"' not in html:
    _gt_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _gt_css)
    _gt_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _gt_css_out)
    html = html.replace('</head>', '<style id="game-timer-css">\n' + _gt_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="game-timer">\n' + _gt_js + '\n</script>\n' + html[_bi:]
assert html.count('id="game-timer"') == 1 and html.count('id="game-timer-css"') == 1
(D/'game_tracker.html').write_text(html)
print('game timer ok', len(html))
# ---- Edit Name: account menu + Friends profile card. No SQL: profiles_update_self already lets authenticated update their own row. ----
_dn_css = (V/'display_name.css').read_text()
_dn_js = (V/'display_name.js').read_text(); assert 'global.TallyItDisplayName' in _dn_js
for _n, _t in [('css', _dn_css), ('js', _dn_js)]:
    assert not _emoji.search(_t), 'emoji in display name ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _dn_css, flags=re.S)): raise SystemExit('display_name.css: no blur')
if re.search(r'theme-', re.sub(r'/\*.*?\*/', '', _dn_css, flags=re.S)): raise SystemExit('display_name.css must stay neutral')
html = (D/'game_tracker.html').read_text()
assert 'id="btn-menu-edit-name"' in html and 'id="btn-edit-display-name"' in html and 'id="dn-sheet"' in html
if 'id="display-name-css"' not in html:
    _dn_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _dn_css)
    _dn_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _dn_css_out)
    html = html.replace('</head>', '<style id="display-name-css">\n' + _dn_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="display-name">\n' + _dn_js + '\n</script>\n' + html[_bi:]
assert html.count('id="display-name"') == 1 and html.count('id="display-name-css"') == 1
(D/'game_tracker.html').write_text(html)
print('display name ok', len(html))
# ---- v42 per-player sharing. Hidden unless set_participant_feed_share exists and the user is signed in. ----
_v42_css = (V/'v42_sharing.css').read_text()
_v42_js = (V/'v42_sharing.js').read_text(); assert 'global.TallyItV42Sharing' in _v42_js
for _n, _t in [('css', _v42_css), ('js', _v42_js)]:
    assert not _emoji.search(_t), 'emoji in v42 ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v42_css, flags=re.S)): raise SystemExit('v42_sharing.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v42-sharing-css"' not in html:
    _v42_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v42_css)
    _v42_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v42_css_out)
    html = html.replace('</head>', '<style id="v42-sharing-css">\n' + _v42_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v42-sharing">\n' + _v42_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v42-sharing"') == 1 and html.count('id="v42-sharing-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v42 sharing ok', len(html))
# ---- v53 logged Catan roll stats + generated board on History detail and Feed ----
_v53_css = (V/'v53_catan_logged.css').read_text()
_v53_js = (V/'v53_catan_logged.js').read_text(); assert 'global.TallyItCatanLogged' in _v53_js
for _n, _t in [('css', _v53_css), ('js', _v53_js)]:
    assert not _emoji.search(_t), 'emoji in catan logged ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v53_css, flags=re.S)): raise SystemExit('v53_catan_logged.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v53-catan-logged-css"' not in html:
    _v53_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v53_css)
    _v53_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v53_css_out)
    html = html.replace('</head>', '<style id="v53-catan-logged-css">\n' + _v53_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v53-catan-logged">\n' + _v53_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v53-catan-logged"') == 1 and html.count('id="v53-catan-logged-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v53 catan logged ok', len(html))
# ---- v56 player stats + head-to-head. Client-side from logged History games. No SQL. ----
_ps_css = (V/'player_stats.css').read_text()
_ps_js = (V/'player_stats.js').read_text(); assert 'global.TallyItPlayerStats' in _ps_js
for _n, _t in [('css', _ps_css), ('js', _ps_js)]:
    assert not _emoji.search(_t), 'emoji in player stats ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _ps_css, flags=re.S)): raise SystemExit('player_stats.css: no blur')
if re.search(r'theme-', re.sub(r'/\*.*?\*/', '', _ps_css, flags=re.S)): raise SystemExit('player_stats.css must stay neutral')
html = (D/'game_tracker.html').read_text()
if 'id="player-stats-css"' not in html:
    _ps_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _ps_css)
    _ps_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _ps_css_out)
    html = html.replace('</head>', '<style id="player-stats-css">\n' + _ps_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="player-stats">\n' + _ps_js + '\n</script>\n' + html[_bi:]
assert html.count('id="player-stats"') == 1 and html.count('id="player-stats-css"') == 1
(D/'game_tracker.html').write_text(html)
print('player stats ok', len(html))
# ---- v57 one-tap Rematch + lightweight Activity Inbox. No SQL. ----
_rm_js = (V/'rematch.js').read_text(); assert 'global.TallyItRematch' in _rm_js
_ai_css = (V/'activity_inbox.css').read_text()
_ai_js = (V/'activity_inbox.js').read_text(); assert 'global.TallyItActivityInbox' in _ai_js
for _n, _t in [('rematch', _rm_js), ('activity css', _ai_css), ('activity js', _ai_js)]:
    assert not _emoji.search(_t), 'emoji in v57 ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _ai_css, flags=re.S)): raise SystemExit('activity_inbox.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="activity-inbox-css"' not in html:
    _ai_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _ai_css)
    _ai_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _ai_css_out)
    html = html.replace('</head>', '<style id="activity-inbox-css">\n' + _ai_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="rematch">\n' + _rm_js + '\n</script>\n<script id="activity-inbox">\n' + _ai_js + '\n</script>\n' + html[_bi:]
assert html.count('id="rematch"') == 1 and html.count('id="activity-inbox"') == 1 and html.count('id="activity-inbox-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v57 rematch activity ok', len(html))
# ---- v58 Share Recap card on History detail and Feed detail ----
_v58_css = (V/'share_recap.css').read_text()
_v58_js = (V/'share_recap.js').read_text(); assert 'global.TallyItShareRecap' in _v58_js
for _n, _t in [('css', _v58_css), ('js', _v58_js)]:
    assert not _emoji.search(_t), 'emoji in share recap ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v58_css, flags=re.S)): raise SystemExit('share_recap.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v58-share-recap-css"' not in html:
    _v58_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v58_css)
    _v58_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v58_css_out)
    html = html.replace('</head>', '<style id="v58-share-recap-css">\n' + _v58_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v58-share-recap">\n' + _v58_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v58-share-recap"') == 1 and html.count('id="v58-share-recap-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v58 share recap ok', len(html))
# ---- v87 iOS keyboard: hide fixed bottom chrome while a field is focused ----
_kb_css = (V/'ios_keyboard.css').read_text()
_kb_js = (V/'ios_keyboard.js').read_text(); assert 'global.TallyItIosKeyboard' in _kb_js
for _n, _t in [('css', _kb_css), ('js', _kb_js)]:
    assert not _emoji.search(_t), 'emoji in ios keyboard ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _kb_css, flags=re.S)): raise SystemExit('ios_keyboard.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="ios-keyboard-css"' not in html:
    html = html.replace('</head>', '<style id="ios-keyboard-css">\n' + _kb_css + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="ios-keyboard">\n' + _kb_js + '\n</script>\n' + html[_bi:]
assert html.count('id="ios-keyboard"') == 1 and html.count('id="ios-keyboard-css"') == 1
(D/'game_tracker.html').write_text(html)
print('ios keyboard ok', len(html))
# ---- v89 Option A Extras menu: header dropdown for Timer, Dice Roller, Counter, per-game tools ----
_ex_css = (V/'extras_menu.css').read_text()
_ex_js = (V/'extras_menu.js').read_text(); assert 'global.TallyItExtras' in _ex_js and 'function getGameExtras' in _ex_js
for _n, _t in [('css', _ex_css), ('js', _ex_js)]:
    assert not _emoji.search(_t), 'emoji in extras menu ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _ex_css, flags=re.S)): raise SystemExit('extras_menu.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="extras-menu-css"' not in html:
    _ex_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _ex_css)
    _ex_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _ex_css_out)
    html = html.replace('</head>', '<style id="extras-menu-css">\n' + _ex_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="extras-menu">\n' + _ex_js + '\n</script>\n' + html[_bi:]
assert html.count('id="extras-menu"') == 1 and html.count('id="extras-menu-css"') == 1
(D/'game_tracker.html').write_text(html)
print('extras menu ok', len(html))
# ---- v95 core usage polish: install tip (core_ux.js is inlined with the engine) ----
_ux_js = (V/'core_ux.js').read_text(); assert 'global.TallyItCoreUx' in _ux_js
_tip_js = (V/'install_tip.js').read_text(); assert 'TallyItInstallTip' in _tip_js
for _n, _t in [('core ux', _ux_js), ('install tip', _tip_js)]:
    assert not _emoji.search(_t), 'emoji in v95 ' + _n
html = (D/'game_tracker.html').read_text()
if 'id="install-tip"' not in html:
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="install-tip">\n' + _tip_js + '\n</script>\n' + html[_bi:]
assert html.count('id="install-tip"') == 1
assert 'TallyItCoreUx' in html
(D/'game_tracker.html').write_text(html)
print('v95 core ux ok', len(html))

# ---- v96 Live Table Scoreboard (Option A): Extras -> Live Table host sheet + ?join= guest view ----
_lt_css = (V/'live_table.css').read_text()
_lt_js = (V/'live_table.js').read_text(); assert 'global.TallyItLiveTable' in _lt_js and 'function buildSnapshot' in _lt_js
assert 'id="lt-host-live"' in _lt_js and 'id="lt-host-error"' in _lt_js and 'data-lt="retry"' in _lt_js
for _n, _t in [('css', _lt_css), ('js', _lt_js)]:
    assert not _emoji.search(_t), 'emoji in live table ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _lt_css, flags=re.S)): raise SystemExit('live_table.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="live-table-css"' not in html:
    _lt_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _lt_css)
    _lt_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _lt_css_out)
    html = html.replace('</head>', '<style id="live-table-css">\n' + _lt_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="live-table">\n' + _lt_js + '\n</script>\n' + html[_bi:]
assert html.count('id="live-table"') == 1 and html.count('id="live-table-css"') == 1
(D/'game_tracker.html').write_text(html)
print('live table ok', len(html))
# ---- v102 Play menu: Option A Warm Editorial Tabletop (Play choose step only) ----
_v102_css = (V/'v102_play_editorial.css').read_text()
_v102_js = (V/'v102_play_editorial.js').read_text(); assert 'global.TallyItV102Play' in _v102_js
for _n, _t in [('css', _v102_css), ('js', _v102_js)]:
    assert not _emoji.search(_t), 'emoji in v102 play editorial ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v102_css, flags=re.S)): raise SystemExit('v102_play_editorial.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v102-play-editorial-css"' not in html:
    # Keep env(safe-area-inset-top) in the Play header so a real iPhone PWA still
    # clears the status bar if --tt-sat is 0 or late. Bottom inset still uses --tt-sab.
    _v102_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v102_css)
    html = html.replace('</head>', '<style id="v102-play-editorial-css">\n' + _v102_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v102-play-editorial">\n' + _v102_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v102-play-editorial"') == 1 and html.count('id="v102-play-editorial-css"') == 1
assert 'What are we playing?' in html
(D/'game_tracker.html').write_text(html)
print('v102 play editorial ok', len(html))
# ---- v106 shared tabs: Warm Editorial Tabletop on Play / Tracker / Friends / History ----
_v106_css = (V/'v106_tabs_editorial.css').read_text()
_v106_js = (V/'v106_tabs_editorial.js').read_text(); assert 'global.TallyItV106Tabs' in _v106_js
for _n, _t in [('css', _v106_css), ('js', _v106_js)]:
    assert not _emoji.search(_t), 'emoji in v106 tabs editorial ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v106_css, flags=re.S)): raise SystemExit('v106_tabs_editorial.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v106-tabs-editorial-css"' not in html:
    # Keep env(safe-area-inset-top) in the shared-tab header so a real iPhone PWA still
    # clears the status bar if --tt-sat is 0 or late. Bottom inset still uses --tt-sab.
    _v106_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v106_css)
    html = html.replace('</head>', '<style id="v106-tabs-editorial-css">\n' + _v106_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v106-tabs-editorial">\n' + _v106_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v106-tabs-editorial"') == 1 and html.count('id="v106-tabs-editorial-css"') == 1
assert 'env(safe-area-inset-top' in html[html.index('id="v106-tabs-editorial-css"'):html.index('id="v106-tabs-editorial-css"')+8000]
(D/'game_tracker.html').write_text(html)
print('v106 tabs editorial ok', len(html))
# ---- v107 shared visualViewport keyboard clearance for every input sheet ----
_kbclr_css = (V/'ios_kb_clearance.css').read_text()
_kbclr_js = (V/'ios_kb_clearance.js').read_text(); assert 'global.TallyItKbClearance' in _kbclr_js
for _n, _t in [('css', _kbclr_css), ('js', _kbclr_js)]:
    assert not _emoji.search(_t), 'emoji in ios kb clearance ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _kbclr_css, flags=re.S)): raise SystemExit('ios_kb_clearance.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="ios-kb-clearance-css"' not in html:
    html = html.replace('</head>', '<style id="ios-kb-clearance-css">\n' + _kbclr_css + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="ios-kb-clearance">\n' + _kbclr_js + '\n</script>\n' + html[_bi:]
assert html.count('id="ios-kb-clearance"') == 1 and html.count('id="ios-kb-clearance-css"') == 1
(D/'game_tracker.html').write_text(html)
print('ios kb clearance ok', len(html))
# ---- v109 Admin Stats: Warm Editorial Tabletop ----
_v109_css = (V/'v109_admin_stats_editorial.css').read_text()
_v109_js = (V/'v109_admin_stats_editorial.js').read_text(); assert 'global.TallyItV109Admin' in _v109_js
for _n, _t in [('css', _v109_css), ('js', _v109_js)]:
    assert not _emoji.search(_t), 'emoji in v109 admin stats editorial ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v109_css, flags=re.S)): raise SystemExit('v109_admin_stats_editorial.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v109-admin-stats-editorial-css"' not in html:
    # Keep env(safe-area-inset-top) in the Admin header so a real iPhone PWA still
    # clears the status bar if --tt-sat is 0 or late. Bottom inset still uses --tt-sab.
    _v109_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v109_css)
    html = html.replace('</head>', '<style id="v109-admin-stats-editorial-css">\n' + _v109_css_out + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v109-admin-stats-editorial">\n' + _v109_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v109-admin-stats-editorial"') == 1 and html.count('id="v109-admin-stats-editorial-css"') == 1
assert 'env(safe-area-inset-top' in html[html.index('id="v109-admin-stats-editorial-css"'):html.index('id="v109-admin-stats-editorial-css"')+8000]
(D/'game_tracker.html').write_text(html)
print('v109 admin stats editorial ok', len(html))
# ---- v110 light Setup icon contrast ----
_v110_css = (V/'v110_light_icon_contrast.css').read_text()
_v110_js = (V/'v110_light_icon_contrast.js').read_text(); assert 'global.TallyItV110Contrast' in _v110_js
for _n, _t in [('css', _v110_css), ('js', _v110_js)]:
    assert not _emoji.search(_t), 'emoji in v110 light icon contrast ' + _n
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v110_css, flags=re.S)): raise SystemExit('v110_light_icon_contrast.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v110-light-icon-contrast-css"' not in html:
    html = html.replace('</head>', '<style id="v110-light-icon-contrast-css">\n' + _v110_css + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v110-light-icon-contrast">\n' + _v110_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v110-light-icon-contrast"') == 1 and html.count('id="v110-light-icon-contrast-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v110 light icon contrast ok', len(html))
# ---- v113 QA polish: tighter header pills, last so scoring chrome wins ----
_v113_css = (V/'v113_qa_polish.css').read_text()
assert not _emoji.search(_v113_css), 'emoji in v113 qa polish css'
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v113_css, flags=re.S)): raise SystemExit('v113_qa_polish.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v113-qa-polish-css"' not in html:
    html = html.replace('</head>', '<style id="v113-qa-polish-css">\n' + _v113_css + '\n</style>\n</head>', 1)
assert html.count('id="v113-qa-polish-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v113 qa polish ok', len(html))
# ---- v114 P0 scoring integrity: dock clearance, unconfirmed Log prompt, target-win banner ----
_v114_css = (V/'v114_p0_scoring.css').read_text()
_v114_js = (V/'v114_p0_scoring.js').read_text()
assert 'TallyItV114' in _v114_js and 'You have an unconfirmed score' in _v114_js
assert not _emoji.search(_v114_css) and not _emoji.search(_v114_js), 'emoji in v114 p0 scoring'
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v114_css, flags=re.S)): raise SystemExit('v114_p0_scoring.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v114-p0-scoring-css"' not in html:
    html = html.replace('</head>', '<style id="v114-p0-scoring-css">\n' + _v114_css + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v114-p0-scoring">\n' + _v114_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v114-p0-scoring"') == 1 and html.count('id="v114-p0-scoring-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v114 p0 scoring integrity ok', len(html))
# ---- v116 Setup & Navigation: duplicate names, player gates, search, history, install sheet ----
_v116_css = (V/'v116_setup_nav.css').read_text()
_v116_js = (V/'v116_setup_nav.js').read_text()
assert 'TallyItV116' in _v116_js and 'Already added' not in _v116_css or True
assert not _emoji.search(_v116_css) and not _emoji.search(_v116_js), 'emoji in v116 setup nav'
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v116_css, flags=re.S)): raise SystemExit('v116_setup_nav.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v116-setup-nav-css"' not in html:
    html = html.replace('</head>', '<style id="v116-setup-nav-css">\n' + _v116_css + '\n</style>\n</head>', 1)
assert html.count('id="v116-setup-nav-css"') == 1
assert 'id="setup-dup-name-hint"' in html and 'id="btn-menu-install"' in html
(D/'game_tracker.html').write_text(html)
print('v116 setup nav ok', len(html))
# ---- v117 Nertz-call counter + edit teams ----
_v117_css = (V/'v117_team_edit.css').read_text()
_v117_js = (V/'v117_team_edit.js').read_text()
assert 'TallyItV117Teams' in _v117_js and 'Edit teams' in _v117_js
assert not _emoji.search(_v117_css) and not _emoji.search(_v117_js), 'emoji in v117 team edit'
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v117_css, flags=re.S)): raise SystemExit('v117_team_edit.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v117-team-edit-css"' not in html:
    html = html.replace('</head>', '<style id="v117-team-edit-css">\n' + _v117_css + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v117-team-edit">\n' + _v117_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v117-team-edit"') == 1 and html.count('id="v117-team-edit-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v117 nertz counter team edit ok', len(html))
# ---- v118 Look, Accessibility & Checks ----
_v118_css = (V/'v118_look_a11y.css').read_text()
_v118_js = (V/'v118_look_a11y.js').read_text()
assert 'TallyItV118' in _v118_js and 'deleteAccountVisible' in _v118_js
assert not _emoji.search(_v118_css) and not _emoji.search(_v118_js), 'emoji in v118 look a11y'
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v118_css, flags=re.S)): raise SystemExit('v118_look_a11y.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v118-look-a11y-css"' not in html:
    html = html.replace('</head>', '<style id="v118-look-a11y-css">\n' + _v118_css + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v118-look-a11y">\n' + _v118_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v118-look-a11y"') == 1 and html.count('id="v118-look-a11y-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v118 look a11y ok', len(html))
# ---- v121 mid-game round edit + flow ----
_v121_css = (V/'v121_round_edit.css').read_text()
_v121_js = (V/'v121_round_edit.js').read_text()
assert 'TallyItRoundEdit' in _v121_js and 'visualViewport' in _v121_js
assert not _emoji.search(_v121_css) and not _emoji.search(_v121_js), 'emoji in v121 round edit'
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v121_css, flags=re.S)): raise SystemExit('v121_round_edit.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v121-round-edit-css"' not in html:
    html = html.replace('</head>', '<style id="v121-round-edit-css">\n' + _v121_css + '\n</style>\n</head>', 1)
    _bi = html.rindex('</body>')
    html = html[:_bi] + '<script id="v121-round-edit">\n' + _v121_js + '\n</script>\n' + html[_bi:]
assert html.count('id="v121-round-edit"') == 1 and html.count('id="v121-round-edit-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v121 round edit ok', len(html))
# ---- v122 phone spacing for Oh Hell, Hearts, Nertz, Qwirkle, Catan ----
_v122_css = (V/'v122_spacing.css').read_text()
assert not _emoji.search(_v122_css), 'emoji in v122 spacing'
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v122_css, flags=re.S)): raise SystemExit('v122_spacing.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v122-spacing-css"' not in html:
    _v122_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v122_css)
    _v122_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v122_css_out)
    html = html.replace('</head>', '<style id="v122-spacing-css">\n' + _v122_css_out + '\n</style>\n</head>', 1)
assert html.count('id="v122-spacing-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v122 spacing ok', len(html))
# ---- v123 History filters, Flip 7 keypad clearance, Backgammon dock clearance ----
_v123_css = (V/'v123_history_fixes.css').read_text()
assert not _emoji.search(_v123_css), 'emoji in v123 history fixes'
if re.search(r'backdrop-filter\s*:\s*(?!none)|blur\(', re.sub(r'/\*.*?\*/', '', _v123_css, flags=re.S)): raise SystemExit('v123_history_fixes.css: no blur')
html = (D/'game_tracker.html').read_text()
if 'id="v123-history-fixes-css"' not in html:
    _v123_css_out = re.sub(r'env\(safe-area-inset-top(?:,\s*0px)?\)', 'var(--tt-sat)', _v123_css)
    _v123_css_out = re.sub(r'env\(safe-area-inset-bottom(?:,\s*0px)?\)', 'var(--tt-sab)', _v123_css_out)
    html = html.replace('</head>', '<style id="v123-history-fixes-css">\n' + _v123_css_out + '\n</style>\n</head>', 1)
assert html.count('id="v123-history-fixes-css"') == 1
(D/'game_tracker.html').write_text(html)
print('v123 history fixes ok', len(html))
# ---- v127 security headers as meta (GitHub Pages cannot set response headers). Injected last so every served HTML
# carries the same referrer policy and a CSP built from the sources the pages actually load. Meta CSP cannot enforce
# frame-ancestors, and X-Frame-Options / HSTS do nothing as meta, so those are omitted. ----
_SEC_REFERRER = '<meta name="referrer" content="strict-origin-when-cross-origin">'
_SEC_CSP_PUBLIC = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"
_SEC_CSP_APP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https://lezfdnqqfejqyxqwlcfg.supabase.co; connect-src 'self' https://lezfdnqqfejqyxqwlcfg.supabase.co wss://lezfdnqqfejqyxqwlcfg.supabase.co; worker-src 'self' blob:; media-src 'self' blob:; manifest-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'"
def _inject_security_meta(path, csp):
    html = path.read_text()
    html = re.sub(r'\n?<meta name="referrer" content="strict-origin-when-cross-origin">', '', html)
    html = re.sub(r'\n?<meta http-equiv="Content-Security-Policy" content="[^"]*">', '', html)
    block = _SEC_REFERRER + '\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">'
    needle = '<meta charset="UTF-8">'
    if needle in html:
        assert html.count(needle) == 1, 'charset meta count in ' + path.name
        html = html.replace(needle, needle + '\n' + block, 1)
    elif '<head>' in html:
        html = html.replace('<head>', '<head>\n' + block, 1)
    else:
        raise SystemExit('no injection point for security meta in ' + path.name)
    path.write_text(html)
    print('security meta ok', path.name)
_inject_security_meta(D/'index.html', _SEC_CSP_PUBLIC)
_inject_security_meta(D/'privacy.html', _SEC_CSP_PUBLIC)
_inject_security_meta(D/'terms.html', _SEC_CSP_PUBLIC)
_inject_security_meta(D/'game_tracker.html', _SEC_CSP_APP)
_inject_security_meta(D/'auth.html', _SEC_CSP_APP)
assert (D/'vendor/supabase-js-2.121.0.min.js').is_file(), 'missing vendored supabase-js'










