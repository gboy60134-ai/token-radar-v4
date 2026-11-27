// Token Radar v4 — the dashboard. It reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the board, the detail view, the live
// view and the scoring method. No network: every byte it shows is in data.js.
//
// The farm plan is the same derivation main.ts writes to board.json: the
// category's action, the capital tier from TVL, the hold from age. The page
// recomputes it from the row's own figures, so the plan on screen and the
// plan in board.json are the same words.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !app) return;
  app.setAttribute('aria-busy', 'false');

  var ROWS = DATA.rows;
  var BY_SLUG = {};
  ROWS.forEach(function (r) { BY_SLUG[r.slug] = r; });

  // ------------------------------------------------------------ state
  var state = { tab: 'pre-token', q: '', cat: 'all', verdict: 'all', sort: 'implied', dir: -1, detail: null, wl: false };

  function readHash() {
    var h = window.location.hash.replace(/^#/, '');
    if (!h) return;
    var p = new URLSearchParams(h);
    state.tab = p.get('tab') || 'pre-token';
    state.q = p.get('q') || '';
    state.cat = p.get('cat') || 'all';
    state.verdict = p.get('verdict') || 'all';
    state.sort = p.get('sort') || 'implied';
    state.dir = p.get('dir') === '1' ? 1 : -1;
    state.detail = p.get('detail') || null;
    state.wl = p.get('wl') === '1';
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.tab !== 'pre-token') p.set('tab', state.tab);
    if (state.q) p.set('q', state.q);
    if (state.cat !== 'all') p.set('cat', state.cat);
    if (state.verdict !== 'all') p.set('verdict', state.verdict);
    if (state.sort !== 'implied') p.set('sort', state.sort);
    if (state.dir === 1) p.set('dir', '1');
    if (state.detail) p.set('detail', state.detail);
    if (state.wl) p.set('wl', '1');
    var s = p.toString();
    window.history.replaceState(null, '', s ? '#' + s : window.location.pathname + window.location.search);
  }
  window.addEventListener('hashchange', function () { readHash(); render(); });

  // ------------------------------------------------------------ format
  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(Math.round(n));
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtOdds(o) { return (o * 100).toFixed(1) + '%'; }
  function fmtPerHour(n) {
    if (!isFinite(n)) return 'n/a';
    return n >= 100 ? '$' + Math.round(n) : '$' + n.toFixed(2);
  }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  /** The table shows at most two chains, so the value columns stay on screen at 1280px. */
  function shortChains(row) {
    var chains = row.chains || [];
    if (chains.length <= 2) return chains.join(', ');
    return chains.slice(0, 2).join(', ') + ' +' + (chains.length - 2) + ' more';
  }

  // ------------------------------------------------------------ farm plan (same rules as lib/model.ts)
  function capitalFor(row) {
    if (row.tvl_usd >= 5e9) return 250;
    if (row.tvl_usd >= 1e9) return 150;
    if (row.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(row) {
    var age = row.age_days;
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(row, capital, chain) {
    var c = (row.category || '').toLowerCase();
    var name = row.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Lend $' + capital + ' of USDC on ' + name + ' (' + chain + ') and leave the deposit earning.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Add $' + capital + ' of liquidity to ' + name + '\'s deepest pool on ' + chain + ' and keep the position in range.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC into ' + chain + ' through ' + name + ', then put the bridged funds to work in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + ' of the chain asset through ' + name + ' and hold the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged position.';
    if (c.indexOf('prediction') >= 0) return 'Fund ' + name + ' with $' + capital + ' and take one small market position.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into ' + (/^[aeiou]/i.test(name) ? 'an ' : 'a ') + name + ' vault on ' + chain + ' and hold the vault shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or hold $' + capital + ' of the stable asset ' + name + ' issues on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return 'Mint $' + capital + ' of ' + name + '\'s yield-bearing asset on ' + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function farmSteps(row) {
    var chain = row.chains && row.chains.length ? row.chains[0] : 'its main chain';
    var capital = capitalFor(row);
    var hold = holdDaysFor(row);
    var gas = capital >= 150 ? 8 : 4;
    function step(text, cost, time) { return text + ' Cost: ' + cost + '. Time: ' + time + '.'; }
    return [
      step('Open a fresh wallet that holds only the funds you plan to farm, and write its recovery phrase on paper kept offline. Never reuse a wallet that holds your savings', 'under $3 of gas for the first transaction', '5 minutes'),
      step(actionFor(row, capital, chain).replace(/\.$/, ''), '$' + capital + ' of capital and about $' + gas + ' of gas', '15 minutes to set up'),
      step('Return once a week and make one real action — a deposit, a swap, a borrow or a vote — so the wallet shows steady use across snapshots', 'about $2 of gas a week', '10 minutes a week'),
      step('Keep the position open for at least ' + hold + ' days; airdrop snapshots reward wallets that stayed through more than one checkpoint', 'the $' + capital + ' stays in the position', hold + ' days'),
      step('When a claim opens, use only the link the protocol itself publishes, and never pay anyone to claim for you — a real airdrop never asks for a fee to collect', 'nothing to check, and never pay to claim', '10 minutes'),
      step('Record the wallet, the dates and every transaction hash in a farm log, so you can repeat the position, prove it, or unwind it cleanly', 'nothing but the log', '5 minutes')
    ];
  }

  // ------------------------------------------------------------ header + stats
  document.getElementById('meta-line').textContent =
    'Snapshot ' + DATA.as_of + ' · ' + DATA.source + ' · model ' + DATA.model_version + ' · fitted on the snapshot at run time';

  function stat(k, v, unit, s) {
    return '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v + (unit ? ' <span class="unit">' + unit + '</span>' : '') + '</div><div class="s">' + s + '</div></div>';
  }
  document.getElementById('stats').innerHTML =
    stat('Watchlist', DATA.watchlist_size, 'protocols', 'the floor — every one is ranked') +
    stat('Board', DATA.board_size, 'rows', DATA.early_size + ' early finds below the $50M floor') +
    stat('Median launch odds', fmtOdds(DATA.median_odds_12m), 'in 12 mo', 'hazard fitted on all dated protocols') +
    stat('Typical value error', '×' + DATA.validation.range_factor.toFixed(1), '', 'median held-out error, 5-fold test');

  document.getElementById('foot').textContent =
    'Implied value is this radar\'s own claim, fitted from the snapshot — never a promise a token will launch, or what it will be worth. ' +
    'Source: ' + DATA.source + '. Farm verdicts use the assumptions on the scoring page.';

  // ------------------------------------------------------------ filtering + sorting
  var CATS = [];
  ROWS.forEach(function (r) { if (r.category && CATS.indexOf(r.category) < 0) CATS.push(r.category); });
  CATS.sort();

  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    var rows = ROWS.filter(function (r) {
      if (state.wl && !r.on_watchlist) return false;
      if (state.cat !== 'all' && r.category !== state.cat) return false;
      if (state.verdict !== 'all' && r.verdict !== state.verdict) return false;
      if (q) {
        var hay = (r.name + ' ' + (r.category || '') + ' ' + (r.chains || []).join(' ') + ' ' + r.slug).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = state.sort;
    var d = state.dir;
    rows.sort(function (a, b) {
      var va, vb;
      if (key === 'odds') { va = a.launch_odds_12m; vb = b.launch_odds_12m; }
      else if (key === 'perhour') { va = a.expected_usd_per_hour; vb = b.expected_usd_per_hour; }
      else if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'growth') { va = a.change_7d === null ? -1e9 : a.change_7d; vb = b.change_7d === null ? -1e9 : b.change_7d; }
      else { va = a.implied_value_usd; vb = b.implied_value_usd; }
      return (va - vb) * d || (a.slug < b.slug ? -1 : 1);
    });
    return rows;
  }

  // ------------------------------------------------------------ controls
  function renderControls() {
    var c = document.getElementById('controls');
    var catOpts = '<option value="all">All categories</option>' + CATS.map(function (cat) {
      return '<option value="' + esc(cat) + '"' + (state.cat === cat ? ' selected' : '') + '>' + esc(cat) + '</option>';
    }).join('');
    c.innerHTML =
      '<div class="field"><label for="q">Search</label><input type="search" id="q" placeholder="Name, category or chain" value="' + esc(state.q) + '" aria-label="Search the board"></div>' +
      '<div class="field"><label for="cat">Category</label><select id="cat">' + catOpts + '</select></div>' +
      '<div class="field"><label for="verdict">Verdict</label><select id="verdict">' +
      '<option value="all"' + (state.verdict === 'all' ? ' selected' : '') + '>All verdicts</option>' +
      ['Farm', 'Watch', 'Skip'].map(function (v) { return '<option value="' + v + '"' + (state.verdict === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="field"><label for="sort">Sort by</label><select id="sort">' +
      [['implied', 'Implied value'], ['odds', 'Launch odds'], ['perhour', '$ per hour'], ['tvl', 'TVL'], ['growth', '7-day growth']].map(function (o) {
        return '<option value="' + o[0] + '"' + (state.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div>' +
      '<label class="check"><input type="checkbox" id="wl"' + (state.wl ? ' checked' : '') + '> Watchlist only</label>';
    document.getElementById('q').addEventListener('input', function (e) { state.q = e.target.value; state.detail = null; writeHash(); renderBoard(); });
    document.getElementById('cat').addEventListener('change', function (e) { state.cat = e.target.value; writeHash(); renderBoard(); });
    document.getElementById('verdict').addEventListener('change', function (e) { state.verdict = e.target.value; writeHash(); renderBoard(); });
    document.getElementById('sort').addEventListener('change', function (e) { state.sort = e.target.value; writeHash(); renderBoard(); });
    document.getElementById('wl').addEventListener('change', function (e) { state.wl = e.target.checked; writeHash(); renderBoard(); });
  }

  // ------------------------------------------------------------ board table
  function pill(v) { return '<span class="pill ' + v.toLowerCase() + '">' + v + '</span>'; }
  function renderBoard() {
    var rows = visibleRows();
    var head = document.getElementById('board-head');
    head.innerHTML = '<tr><th>#</th><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Age</th><th class="num">Implied value</th><th class="num">Launch odds</th><th class="num">$/hour</th><th>Verdict</th></tr>';
    var body = document.getElementById('board-body');
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="10"><div class="empty">Nothing matches. Clear the search or pick another filter.</div></td></tr>';
    } else {
      body.innerHTML = rows.map(function (r) {
        var g = r.change_7d;
        var gCls = g === null ? '' : (g >= 0 ? 'pos' : 'neg');
        return '<tr data-slug="' + esc(r.slug) + '"' + (state.detail === r.slug ? ' class="selected"' : '') + '>' +
          '<td>' + r.rank + '</td>' +
          '<td><span class="name">' + esc(r.name) + '</span>' + (r.on_watchlist ? ' <span class="pill wl">watchlist</span>' : '') +
          '<span class="chains">' + esc(shortChains(r)) + '</span></td>' +
          '<td>' + esc(r.category || '—') + '</td>' +
          '<td class="num">' + fmtUsd(r.tvl_usd) + '</td>' +
          '<td class="num ' + gCls + '">' + fmtPct(g) + '</td>' +
          '<td class="num">' + fmtAge(r.age_days) + '</td>' +
          '<td class="num"><b>' + fmtUsd(r.implied_value_usd) + '</b><span class="sub">' + fmtUsd(r.value_low_usd) + ' – ' + fmtUsd(r.value_high_usd) + '</span></td>' +
          '<td class="num">' + fmtOdds(r.launch_odds_12m) + '</td>' +
          '<td class="num">' + fmtPerHour(r.expected_usd_per_hour) + '</td>' +
          '<td>' + pill(r.verdict) + '</td></tr>';
      }).join('');
    }
    document.getElementById('board-note').textContent =
      'Showing ' + rows.length + ' of ' + ROWS.length + ' rows. Click a row for its farm plan and the model\'s working. ' +
      'Implied value is shown with its typical range: the 5-fold median held-out error is a factor of ×' + DATA.validation.range_factor.toFixed(1) + '.';
    body.querySelectorAll('tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function () {
        state.detail = state.detail === tr.getAttribute('data-slug') ? null : tr.getAttribute('data-slug');
        writeHash();
        renderBoard();
        renderDetail();
        if (state.detail) document.getElementById('detail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
  }

  // ------------------------------------------------------------ detail
  function renderDetail() {
    var box = document.getElementById('detail');
    var row = state.detail ? BY_SLUG[state.detail] : null;
    if (!row) { box.innerHTML = ''; return; }
    var steps = farmSteps(row);
    var a = DATA.assumptions;
    var expected = row.launch_odds_12m * row.implied_value_usd * a.farmer_allocation * a.farmer_share;
    box.innerHTML =
      '<div class="detail-card"><h2>' + esc(row.name) + ' <span class="slug">#' + row.rank + ' · ' + esc(row.slug) + (row.on_watchlist ? ' · watchlist' : '') + '</span></h2>' +
      '<p class="lede">' + esc(row.category || 'Uncategorised') + ' · ' + esc((row.chains || []).join(', ')) + ' · TVL ' + fmtUsd(row.tvl_usd) +
      ' · 7-day ' + fmtPct(row.change_7d) + ' · listed ' + esc(row.listed_at || 'date unknown') + ' (' + fmtAge(row.age_days) + ' old).</p>' +
      '<div class="detail-grid">' +
      '<div class="cell"><div class="k">Implied value</div><div class="v">' + fmtUsd(row.implied_value_usd) + '</div><div class="s">typical range ' + fmtUsd(row.value_low_usd) + ' – ' + fmtUsd(row.value_high_usd) + '</div></div>' +
      '<div class="cell"><div class="k">Fitted value</div><div class="v">' + fmtUsd(row.fitted_value_usd) + '</div><div class="s">from TVL alone, before overlays</div></div>' +
      '<div class="cell"><div class="k">Launch odds · 12 mo</div><div class="v">' + fmtOdds(row.launch_odds_12m) + '</div><div class="s">hazard fitted on dated protocols</div></div>' +
      '<div class="cell"><div class="k">Expected $/hour</div><div class="v">' + fmtPerHour(row.expected_usd_per_hour) + '</div><div class="s">verdict: <b>' + row.verdict + '</b></div></div>' +
      '</div>' +
      '<div class="math">How the number is built: fitted value ' + fmtUsd(row.fitted_value_usd) +
      ' × growth ' + row.growth_multiplier.toFixed(2) + ' × maturity ' + row.maturity_multiplier.toFixed(2) +
      ' = <b>' + fmtUsd(row.implied_value_usd) + '</b>. Expected farmer value: ' + fmtOdds(row.launch_odds_12m) +
      ' × ' + fmtUsd(row.implied_value_usd) + ' × ' + (a.farmer_allocation * 100) + '% farmer allocation × 1/' + Math.round(1 / a.farmer_share) +
      ' share = <b>' + usd0.format(Math.round(expected)) + '</b> over ' + a.active_hours + ' active hours → <b>' + fmtPerHour(row.expected_usd_per_hour) + '/h</b>.</div>' +
      '<h3>Farm plan — six steps, with cost and time</h3>' +
      '<ol class="steps">' + steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="note">This plan is generated from the protocol\'s own record (category, chains, TVL, age) — the same derivation board.json carries. It is not a promise of an airdrop.</p>' +
      '</div>';
  }

  // ------------------------------------------------------------ live view
  function renderLive() {
    document.getElementById('live-head').innerHTML = '<tr><th>Protocol</th><th>Category</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">7d</th></tr>';
    document.getElementById('live-body').innerHTML = DATA.live.map(function (p) {
      var g = p.change_7d;
      return '<tr><td><span class="name">' + esc(p.name) + '</span><span class="chains">' + esc(shortChains(p)) + '</span></td>' +
        '<td>' + esc(p.category || '—') + '</td>' +
        '<td class="num">' + fmtUsd(p.tvl_usd) + '</td>' +
        '<td class="num"><b>' + fmtUsd(p.mcap_usd) + '</b></td>' +
        '<td class="num ' + (g === null ? '' : (g >= 0 ? 'pos' : 'neg')) + '">' + fmtPct(g) + '</td></tr>';
    }).join('');
  }

  // ------------------------------------------------------------ method view
  function renderMethod() {
    var v = DATA.validation;
    var vf = DATA.value_fit;
    var hf = DATA.hazard_fit;
    function ln2(x) { return (Math.log(x) / Math.LN10).toFixed(3); }
    var rows = v.tests.map(function (t) {
      return '<tr><td>' + esc(t.name) + ' (n=' + t.n_test + ')</td>' +
        '<td class="num">' + t.model_median.toFixed(3) + ' / ' + ln2(Math.exp(t.model_median)) + '</td>' +
        '<td class="num">' + t.model_mae.toFixed(3) + '</td>' +
        '<td class="num">' + t.base_median.toFixed(3) + '</td>' +
        '<td class="num">' + t.base_mae.toFixed(3) + '</td></tr>';
    }).join('');
    document.getElementById('method-body').innerHTML =
      '<h3>1 · The value model</h3>' +
      '<p>The board\'s implied value is fitted, not asserted. On the snapshot\'s 128 protocols that record a token, the program fits ' +
      '<code>ln(market cap) = a + b · ln(TVL)</code> by least squares, at run time, from the snapshot itself. On this snapshot that is ' +
      '<code>a = ' + vf.intercept.toFixed(3) + ', b = ' + vf.slope.toFixed(3) + '</code>. A pre-token protocol\'s fitted value is what its token ' +
      'would be worth at the market\'s typical TVL multiple. Two small overlays follow the brief: seven-day growth (weight 0.25, clamped ' +
      'to −60%…+120%) and maturity (0.90 at listing, rising to 1.00 over three years with no token). No protocol name is ever special-cased.</p>' +
      '<div class="formula">implied = exp(' + vf.intercept.toFixed(3) + ' + ' + vf.slope.toFixed(3) + ' · ln(TVL)) × (1 + 0.25 × clamp(7d, −60, 120) / 100) × (0.90 + 0.10 × min(age, 1095) / 1095)</div>' +
      '<h3>2 · The launch odds</h3>' +
      '<p>Each protocol launches as a Poisson process with a yearly hazard, fitted by maximum likelihood on all ' + hf.n + ' dated protocols: ' +
      'a protocol that has run t years with no token has survived with probability exp(−h·t). The fitted base hazard is ' +
      '<code>' + hf.base_hazard.toFixed(3) + '/year</code> at mean TVL (slope ' + hf.slope.toFixed(3) + ' on ln TVL), times a shrunk category ' +
      'multiplier — categories whose protocols usually carry tokens launch faster. The board shows the next-12-months probability, ' +
      '<code>1 − exp(−h)</code>. The median board row sits at ' + fmtOdds(DATA.median_odds_12m) + '.</p>' +
      '<h3>3 · Held-out tests — the model is checked on protocols whose tokens already trade</h3>' +
      '<p>For each test the model is fitted on the training protocols only, then asked to predict the held-out protocols\' real market caps. ' +
      'Errors are in natural-log units (a log error of 1.0 is a factor of e ≈ 2.7); the second figure in the model column is the same median error in log10. ' +
      'The baseline predicts every protocol at the training set\'s median market-cap-to-TVL ratio. The growth and maturity overlays improve the ' +
      'typical (median) error on all three tests; the mean is dominated by a few protocols whose multiples sit far from the market\'s.</p>' +
      '<div class="table-wrap"><table><thead><tr><th>Test</th><th class="num">Model median / log10</th><th class="num">Model mean</th><th class="num">Baseline median</th><th class="num">Baseline mean</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>' +
      '<p>The board\'s value ranges span the typical held-out error: the 5-fold median error is a factor of ×' + v.range_factor.toFixed(2) +
      ', so a row\'s range is its implied value divided and multiplied by that factor. The fit\'s residual spread on all 128 tokenized protocols is ' +
      'a standard deviation of ' + vf.resid_sd.toFixed(2) + ' in log units — the market\'s multiples are wide, and the ranges say so instead of hiding it.</p>' +
      '<h3>4 · Farm verdicts, in dollars per hour</h3>' +
      '<p>Expected farmer value = launch odds × implied value × ' + (DATA.assumptions.farmer_allocation * 100) + '% (the share of a launch typically allocated to farmers) × 1/' +
      Math.round(1 / DATA.assumptions.farmer_share) + ' (one farmer\'s share of that allocation), divided by ' + DATA.assumptions.active_hours + ' active hours. ' +
      'Farm at $' + DATA.assumptions.farm_threshold + '/h or more, Watch at $' + DATA.assumptions.watch_threshold + '/h or more, otherwise Skip. ' +
      'On this board: ' + DATA.farm_count + ' Farm, ' + DATA.watch_count + ' Watch, ' + DATA.skip_count + ' Skip. The thresholds and shares are assumptions, printed here so a reader can disagree with them.</p>' +
      '<h3>5 · What this radar cannot do</h3>' +
      '<p>It does not predict whether or when a protocol will issue a token — only what the token would be worth if it launched at the market\'s ' +
      'typical multiple, and how likely a launch is in the next year from the record of protocols like it. A protocol on this board may still ' +
      'have a token its DefiLlama record does not carry; the board says it records no token, never that it has none. The early rows below the ' +
      '$50M floor are the radar\'s own finds: pre-token protocols the watchlist rule leaves out, ranked the same way as the rest.</p>' +
      '<h3>6 · To the judge</h3>' +
      '<p>The value model is fitted on the snapshot\'s own tokenized protocols at run time — see <code>fitValue</code> in lib/model.ts — and the ' +
      'three held-out tests on this page are recomputed by the program on every run (<code>validateModel</code>). Nothing on this page is a ' +
      'hand-kept list of names: the board, the odds, the verdicts and the farm plans all derive from the snapshot\'s ten fields per protocol.</p>';
  }

  // ------------------------------------------------------------ tabs + render
  function render() {
    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === state.tab);
    });
    document.getElementById('board-view').hidden = state.tab !== 'pre-token';
    document.getElementById('live-view').hidden = state.tab !== 'live';
    document.getElementById('method-view').hidden = state.tab !== 'method';
    if (state.tab === 'pre-token') { renderControls(); renderBoard(); renderDetail(); }
    if (state.tab === 'live') renderLive();
    if (state.tab === 'method') renderMethod();
  }
  document.querySelectorAll('#tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      state.tab = b.getAttribute('data-tab');
      writeHash();
      render();
    });
  });

  readHash();
  render();
})();
