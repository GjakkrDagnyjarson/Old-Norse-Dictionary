var db = null;
const $ = id => document.getElementById(id);

function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2200);
}

function toYoungerFuthark(word) {
  const map = {
    'a':'ᛅ','á':'ᛅ','æ':'ᛅ','e':'ᛁ','é':'ᛁ','i':'ᛁ','í':'ᛁ',
    'o':'ᚢ','ó':'ᚢ','u':'ᚢ','ú':'ᚢ','y':'ᚢ','ý':'ᚢ','ø':'ᚢ','œ':'ᚢ','ǫ':'ᚢ',
    'b':'ᛒ','p':'ᛒ','d':'ᛏ','t':'ᛏ','ð':'ᚦ','þ':'ᚦ',
    'f':'ᚠ','v':'ᚠ','g':'ᚴ','k':'ᚴ','q':'ᚴ','h':'ᚼ',
    'j':'ᛁ','l':'ᛚ','m':'ᛘ','n':'ᚾ','r':'ᚱ','ʀ':'ᛦ','s':'ᛋ','z':'ᛋ','w':'ᚢ'
  };
  return word.toLowerCase().replace(/ei/g,'ᛅᛁ').replace(/au/g,'ᛅᚢ').replace(/ey/g,'ᛅᚢ')
    .split('').map(c => map[c] || c).join('');
}

function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function renderHome() {
  if ($('listCard')) $('listCard').style.display = 'none';
  if ($('detailCard')) if (!($('fullTitle') && $('fullTitle').textContent === 'Grammar')) $('detailCard').style.display = 'none';
  if ($('homeBtn')) $('homeBtn').style.display = 'none';
  if ($('subStatus')) { $('subStatus').style.display = 'none'; $('subStatus').textContent = ''; }
  if ($('root')) $('root').classList.remove('open');
  if (typeof setMainView === 'function') setMainView('home');
}

function filterByLetter(letter) {
  if (!db) {
    window._pendingSearch = q;
    if ($('listCard')) {
      $('listCard').style.display = 'block';
      $('listCard').innerHTML = '<div class="word-row" style="color:#e6c088;padding:16px;text-align:center;">Loading Old Norse dictionary database…</div>';
    }
    return;
  }
  const stmt = db.prepare("SELECT id, headword, pos, gender FROM lemmas WHERE SUBSTR(LTRIM(headword, '*'),1,1) = ? ORDER BY sort_key, headword LIMIT 150");
  stmt.bind([letter.toLowerCase()]);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  $('subStatus').style.display = 'block';
  $('subStatus').textContent = `Letter ${letter} (${rows.length} words)`;
  renderList(rows);
}

let CURRENT_ROWS = [], RENDERED_COUNT = 0;
function rowHTML(r) {
  const tag = [r.pos, r.gender].filter(Boolean).join(' • ');
  const mf = r.matchedForm ? r.matchedForm.replace(/'/g, "\\'") : '';
  return `<div class="word-row" onclick="openEntry(${r.id}, '${mf}')">
    <span class="wr-hw">${esc(r.headword)}
    ${tag ? `<span class="wr-sub">(${esc(tag)})` : ''}
    ${r.matchedForm ? `<span class="wr-sub">← ${esc(r.matchedForm)}` : ''}
  </div>`;
}
function appendMoreRows() {
  if (RENDERED_COUNT >= CURRENT_ROWS.length) return;
  const next = CURRENT_ROWS.slice(RENDERED_COUNT, RENDERED_COUNT + 400);
  $('listCard').insertAdjacentHTML('beforeend', next.map(rowHTML).join(''));
  RENDERED_COUNT += next.length;
}
function renderList(rows) {
  CURRENT_ROWS = rows;
  RENDERED_COUNT = 0;
  $('detailCard').style.display = 'none';
  $('homeBtn').style.display = 'inline-block';
  const _inFullSearch = (document.getElementById('fullTitle') || {}).textContent === 'Search Dictionary';
  if (!_inFullSearch) {
    $('root').classList.add('open');
  } else {
    const _fb = document.getElementById('fullBody');
    const _st = document.getElementById('subStatus');
    const _lc = document.getElementById('listCard');
    if (_fb && _st && _st.parentElement !== _fb) _fb.appendChild(_st);
    if (_fb && _lc && _lc.parentElement !== _fb) _fb.appendChild(_lc);
  }
  $('listCard').style.display = 'block';
  $('listCard').scrollTop = 0;
  $('listCard').innerHTML = rows.length ? '' : '<div class="word-row"><span class="wr-sub">No entries found.</div>';
  appendMoreRows();
  $('listCard').onscroll = () => {
    const el = $('listCard');
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 250) appendMoreRows();
  };
}
function buildTableHTML(lemmaId, highlightForm) {
  const stmt = db.prepare("SELECT form, case_name, number, definiteness FROM wordforms WHERE lemma_id = ?");
  stmt.bind([lemmaId]);
  const forms = [];
  while (stmt.step()) forms.push(stmt.getAsObject());
  stmt.free();
  if (!forms.length) return '';

  const grid = { NOM: ['—','—','—','—'], ACC: ['—','—','—','—'], DAT: ['—','—','—','—'], GEN: ['—','—','—','—'] };
  let hasCase = false;

  forms.forEach(f => {
    const c = (f.case_name || '').toUpperCase().slice(0, 3);
    if (!grid[c]) return;
    hasCase = true;
    const isPl = /pl/i.test(f.number || '');
    const isDef = /def/i.test(f.definiteness || '') && !/indef/i.test(f.definiteness || '');
    const col = (isPl ? 2 : 0) + (isDef ? 1 : 0);
    grid[c][col] = grid[c][col] === '—' ? f.form : `${grid[c][col]} / ${f.form}`;
  });

  if (!hasCase) {
    // Check if verb conjugation forms exist (PRES / PAST / PART)
    const persons = ['1SG','2SG','3SG','1PL','2PL','3PL'];
    const vGrid = {};
    persons.forEach(p => vGrid[p] = { PRES: '—', PAST: '—' });
    let pp = '', hasVerb = false;
    forms.forEach(f => {
      const c = (f.case_name || '').toUpperCase();
      const n = (f.number || '').toUpperCase();
      if ((c === 'PRES' || c === 'PAST') && vGrid[n]) {
        hasVerb = true;
        vGrid[n][c] = vGrid[n][c] === '—' ? f.form : `${vGrid[n][c]} / ${f.form}`;
      } else if (c === 'PART') {
        hasVerb = true;
        pp = pp ? `${pp} / ${f.form}` : f.form;
      }
    });
    if (!hasVerb) return '';
    const hl = (highlightForm || '').toLowerCase();
    const cell = val => {
      const m = hl && val.toLowerCase().split(' / ').includes(hl);
      return `<td class="${m ? 'hl' : ''}">${esc(val)}</td>`;
    };
    return `
      <div class="tbl-title">VERB CONJUGATION TABLE</div>
      <div class="tbl-wrap">
        <table>
          <tr><th>Person</th><th>Present</th><th>Past</th></tr>
          ${persons.map(p => `<tr><th>${p}</th>${cell(vGrid[p].PRES)}${cell(vGrid[p].PAST)}</tr>`).join('')}
          ${pp ? `<tr><th>PP</th><td colspan="2" class="${hl && pp.toLowerCase().split(' / ').includes(hl) ? 'hl' : ''}">${esc(pp)}</td></tr>` : ''}
        </table>
      </div>`;
  }
  const hl = (highlightForm || '').toLowerCase();

  return `
    <div class="tbl-title">4-CASE DECLENSION TABLE</div>
    <div class="tbl-wrap">
      <table>
        <tr><th>Case</th><th>Sg Indef</th><th>Sg Def</th><th>Pl Indef</th><th>Pl Def</th></tr>
        ${['NOM','ACC','DAT','GEN'].map(c => `
          <tr>
            <th>${c}</th>
            ${grid[c].map(val => {
              const isMatch = hl && val.toLowerCase().split(' / ').includes(hl);
              return `<td class="${isMatch ? 'hl' : ''}">${esc(val)}</td>`;
            }).join('')}
          </tr>`).join('')}
      </table>
    </div>`;
}

function simplifyDef(r) {
  const raw = r.zoega_def || r.wikt_def || r.cleasby_def || r.onp_def || (r.dagnyjarson_def ? r.dagnyjarson_def.replace(/Crafted from attested Old Norse words.*$/i, "") : "");
  if (!raw) return "";
  let t = raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/^[a-zA-ZþðæöøǫáéíóúýÞÐÆÖØǪÁÉÍÓÚÝ]+,\s*(u|a|ar|ir|s|að|ði|t),\s*(m|f|n|adj|adv|v)\.\s*/i, "")
    .replace(/\b(c\.\s*(gen|dat|acc|inf)|refl|impers|poet|esp|prop|fig|absol|in pl|pl|sg|comp|sup|v\.\s*a|v\.\s*n|adv|adj|prep|conj|pron|num|interj|cf|e\.g|i\.e|lit|metaph|rare|obs|mod|dep|að)\./gi, " ")
    .replace(/\b(m|f|n)\.\s*(pl\.\s*)?(?=[,;:\)]|$)/gi, " ")
    .replace(/\b[IVX]+\)\s*/g, "; ")
    .replace(/\b\d+[.)]\s*/g, "; ")
    .replace(/[;]+/g, ";")
    .replace(/\s+/g, " ")
    .trim();
  let parts = t.split(/;\s*/)
    .map(s => s.replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, "").trim())
    .filter(s => s.length > 1 && /[a-zA-Z]{2,}/.test(s));
  const seen = new Set();
  const clean = [];
  for (const p of parts) {
    const short = p.length > 90 ? p.slice(0, 87).replace(/\s+\S*$/, "") + "..." : p;
    const key = short.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(short);
    }
    if (clean.length >= 4) break;
  }
  if (!clean.length) return "";
  return `<div class="sec-head" style="color:#ffd27d;margin-top:10px;">MEANING</div><div class="sec-body" style="font-size:15px;line-height:1.45;">${clean.map(c => `<div style="margin:3px 0;">• ${esc(c)}</div>`).join("")}</div>`;
}
function fmtRawDef(txt) {
  return esc(txt).replace(/\s+(\d+\.)\s+/g, "<br><b>$1</b> ");
}

window.openEntry = openEntry;
function openEntry(id, matchedForm = '') {
  const stmt = db.prepare("SELECT * FROM lemmas WHERE id = ?");
  stmt.bind([id]);
  const r = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  if (!r) return;
  $('listCard').style.display = 'none';
  $('homeBtn').style.display = 'inline-block';
  $('root').classList.add('open'); $('detailCard').style.display = 'block';

  const meta = [r.pos, r.gender].filter(Boolean).join(' • ');
  const tbl = buildTableHTML(r.id, matchedForm);

  $('detailCard').innerHTML = `
    <div class="det-top">
      <div><span class="det-hw">${esc(r.headword)}${meta ? `<span class="det-pos">${esc(meta)}` : ''}</div>
      <button class="back-pill" onclick="if(typeof RETURN_TO_GRAMMAR!=='undefined'&&RETURN_TO_GRAMMAR){openGrammarList();}else{var dc=document.getElementById('detailCard');if(dc)dc.style.display='none';var rt=document.querySelector('.root');if(rt)rt.classList.remove('open');var ss=document.getElementById('subStatus');if(ss)ss.style.display='block';var lc=document.getElementById('listCard');if(lc){lc.style.css?v=1796803115Text='display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 8px !important; align-content: start !important; flex: 1; min-height: 0; overflow-y: auto;';}}">←</button>
    </div>
    <div class="det-yf">Younger Futhark: ${toYoungerFuthark(r.headword)}</div>
    ${(() => {
    const isPrep = /prep/i.test(r.pos || '');
    if (!isPrep && !r.prep_cases) return '';
    if (r.prep_cases && String(r.prep_cases).trim()) {
      return `<div class="match-badge" style="background:#2a2118;border:1px solid #8b6c42;color:#ffd27d;white-space:normal;line-height:1.4;">${esc(String(r.prep_cases).trim())}</div>`;
    }
    const hw = (r.headword || '').toLowerCase().trim();
    const rawCC = (typeof ON_CLOSED_CLASS !== 'undefined' && ON_CLOSED_CLASS[hw]) || {};
    const cc = Array.isArray(rawCC) ? (rawCC || {}) : rawCC;
    let cases = Array.isArray(r.gov_cases) ? r.gov_cases : (Array.isArray(cc.gov_cases) ? cc.gov_cases : []);
    if (!cases.length) {
      const defTxt = (r.zoega_def || '') + ' ' + (r.cleasby_def || '');
      const m = defTxt.match(/(?:prep\.\s*\(|\bw\.\s*)((?:acc|dat|gen|nom)(?:[.\/,\s]+(?:acc|dat|gen|nom))*)/i);
      if (m) cases = m.split(/[.\/,\s]+/).map(s => s.toUpperCase()).filter(Boolean);
    }
    const names = { ACC: 'Accusative', DAT: 'Dative', GEN: 'Genitive', NOM: 'Nominative' };
    const label = cases.map(c => names[c] || c).join(' · ');
    return label ? `<div class="match-badge" style="background:#2a2118;border:1px solid #8b6c42;color:#ffd27d;">Governs: ${esc(label)}</div>` : '';
  })()}
  ${matchedForm ? `<div class="match-badge">Matched inflected form: ${esc(matchedForm)}</div>` : ''}
    ${tbl}
    ${simplifyDef(r)}
    ${(r.zoega_def || r.cleasby_def || r.onp_def || r.mod_def || r.dagnyjarson_def) ? `
    <details style="margin-top:10px;border-top:1px solid rgba(218,165,50,0.3);padding-top:8px;">
      <summary style="cursor:pointer;color:#e6c088;font-size:12px;font-weight:700;letter-spacing:0.5px;user-select:none;">FULL SCHOLARLY SOURCES ▾</summary>
      ${r.zoega_def ? `<div class="sec-head">ZOËGA (1910)</div><div class="sec-body">${fmtRawDef(r.zoega_def)}</div>` : ""}
      ${r.cleasby_def ? `<div class="sec-head">CLEASBY &amp; VIGFÚSSON (1874)</div><div class="sec-body">${fmtRawDef(r.cleasby_def)}</div>` : ""}
      ${r.onp_def ? `<div class="sec-head">ONP - UNIV. OF COPENHAGEN (CC BY-SA 4.0)</div><div class="sec-body">${fmtRawDef(r.onp_def)}</div>` : ""}
      ${r.mod_def ? `<div class="sec-head">WIKTIONARY (CC BY-SA 4.0)</div><div class="sec-body">${fmtRawDef(r.mod_def)}</div>` : ""}
      ${r.dagnyjarson_def ? `<div><div class="sec-head">DAGNÝJARSON (2026)</div><div class="sec-body">${fmtRawDef(r.dagnyjarson_def)}</div></div>` : ''}
    </details>` : ""}
  `;
}

let _sbDebounce = null;
$('searchBox').addEventListener('input', e => {
  clearTimeout(_sbDebounce);
  _sbDebounce = setTimeout(() => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) return renderHome();
  if (!db) return showToast("Loading dictionary database...");

  const seen = new Set();
  const onResults = [];
  const engResults = [];

  // 1. Strict Old Norse headword prefix matches
  let s1 = db.prepare("SELECT id, headword, pos, gender, sort_key FROM lemmas WHERE headword LIKE ? OR normalized_search LIKE ? ORDER BY sort_key, headword");
  s1.bind([q + '%', q + '%']);
  while (s1.step()) {
    const r = s1.getAsObject();
    if (!seen.has(r.id)) { seen.add(r.id); onResults.push(r); }
  }
  s1.free();

  // 2. Old Norse inflected wordform matches
  let s2 = db.prepare("SELECT DISTINCT l.id, l.headword, l.pos, l.gender, l.sort_key, w.form AS matchedForm FROM wordforms w JOIN lemmas l ON l.id = w.lemma_id WHERE w.form = ? OR w.normalized_form = ? ORDER BY l.sort_key LIMIT 150");
  s2.bind([q, q]);
  while (s2.step()) {
    const r = s2.getAsObject();
    if (!seen.has(r.id)) { seen.add(r.id); onResults.push(r); }
  }
  s2.free();

  onResults.sort((x, y) => {
    const xExact = x.headword === q ? 0 : 1;
    const yExact = y.headword === q ? 0 : 1;
    if (xExact !== yExact) return xExact - yExact;
    return (x.sort_key || x.headword).localeCompare(y.sort_key || y.headword);
  }, 180);

  // 3. English whole-word definition matches (for queries >= 3 chars)
  if (q.length >= 3) {
    const wordRe = new RegExp(`(^|[^a-z])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es|ed|ing)?([^a-z]|$)`, 'i');
    let s3 = db.prepare("SELECT id, headword, pos, gender, sort_key, zoega_def, wikt_def, cleasby_def FROM lemmas WHERE LOWER(zoega_def) LIKE ? OR LOWER(wikt_def) LIKE ? OR LOWER(cleasby_def) LIKE ? LIMIT 400");
    const pat = '%' + q + '%';
    s3.bind([pat, pat, pat]);
    while (s3.step()) {
      const r = s3.getAsObject();
      if (seen.has(r.id)) continue;
      const defs = `${r.zoega_def || ''} ${r.wikt_def || ''} ${r.cleasby_def || ''}`;
      if (wordRe.test(defs)) {
        seen.add(r.id);
        // Rank entries where the English word appears early in the definition higher
        const idx = defs.toLowerCase().indexOf(q);
        r._engScore = idx >= 0 ? idx : 9999;
        engResults.push(r);
      }
    }
    s3.free();
    engResults.sort((x, y) => x._engScore - y._engScore || (x.sort_key || x.headword).localeCompare(y.sort_key || y.headword));
  }

  const cwMatches = q ? getCraftedWords().filter(x => x.headword.includes(q.toLowerCase()) || (x.zoega_def || "").toLowerCase().includes(q.toLowerCase())).map(x => ({ id: x.id, headword: x.headword, pos: x.pos, gender: x.gender, zoega_def: x.zoega_def })) : [];
    const results = [...cwMatches, ...onResults, ...engResults];
  const st = `${results.length} matches for "${q}"`;
  if (typeof LAST_VIEW !== 'undefined') LAST_VIEW = { type: 'list', rows: results, status: st };
  $('subStatus').style.display = 'block';
  $('subStatus').textContent = st;
  renderList(results);
  }, 180);
});

if ($('homeBtn')) $('homeBtn').onclick = () => { $('searchBox').value = ''; renderHome(); };
if ($('cred')) $('cred').onclick = () => { $('modalOverlay').style.display = 'flex'; };
if ($('modalClose')) $('modalClose').onclick = () => { $('modalOverlay').style.display = 'none'; };

window.onerror = (m, u, l) => { const st = $("subStatus"); if (st) { st.style.display = "block"; st.textContent = "JS ERR L" + l + ": " + m; } };
(async function init() {
  const st = $("subStatus"); st.style.display = "block"; st.textContent = "1/3 Loading DB...";
  try {
    const SQL = await initSqlJs({ locateFile: f => f });
    const res = await fetch('old_norse_db.gz?v=' + Date.now(), { cache: 'no-store' });
    const raw = new Uint8Array(await res.arrayBuffer());
    let buf;
    if (raw[0] === 0x1f && raw[1] === 0x8b) {
      const ds = new DecompressionStream('gzip');
      buf = await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer();
    } else {
      buf = raw.buffer;
    }
    db = window.db = new SQL.Database(new Uint8Array(buf));
    st.style.display = 'none'; st.textContent = '';
    if (window._pendingSearch) {
      const pq = window._pendingSearch;
      window._pendingSearch = null;
      $('searchBox').value = pq;
      $('searchBox').dispatchEvent(new Event('input'));
    } else {
      renderHome();
    }
  } catch (err) {
    $('subStatus').style.display = 'block'; $('subStatus').textContent = 'Error loading database: ' + err.message;
  }
})();

// --- GRAMMAR & SYNTAX ANALYZER (Opened via Grammar button) ---
let LAST_GRAMMAR_TEXT = '';
let RETURN_TO_GRAMMAR = false;

function normTok(w) {
  return w.toLowerCase().replace(/^[.,;:!?«»"'()\-]+|[.,;:!?«»"'()\-]+$/g, '');
}

function inferGovCases(h, kind = 'prep') {
  if (kind === 'prep' && h.prep_cases) return h.prep_cases.toUpperCase();
  const z = (kind === 'verb' ? (h.zoega_def || '').slice(0, 45) : (h.zoega_def || '')).toLowerCase();
  if (kind === 'prep' && !/\bprep\b/.test(z)) return '';
  if (kind === 'verb' && !/verb/i.test(h.pos || '')) return '';
  const cases = [];
  if (/\b(with|gov\.)\s+(acc|dat\s+and\s+acc|acc\s+and\s+dat)/.test(z) || /\bb\.\s*with\s+acc/.test(z)) cases.push('ACC');
  if (/\b(with|gov\.)\s+(dat|acc\s+and\s+dat|dat\s+and\s+acc)/.test(z) || /\ba\.\s*with\s+dat/.test(z)) cases.push('DAT');
  if (/\b(with|gov\.)\s+gen/.test(z)) cases.push('GEN');
  return cases.join('/');
}

const GRAMMAR_CACHE = new Map();
const NORM_CHAR_MAP = {
  'á':'a','é':'e','í':'i','ó':'o','ú':'u','ý':'y',
  'ǫ':'o','ö':'o','ø':'o','œ':'oe','æ':'ae','ð':'d','þ':'th'
};
function foldON(str) {
  return str.toLowerCase().replace(/[áéíóúýǫöøœæðþ]/g, ch => NORM_CHAR_MAP[ch] || ch);
}

const STRONG_2SG_PAST = {
  'sátt': ['sjá', 'PAST • 2SG'],
  'vart': ['vera', 'PAST • 2SG'],
  'fórt': ['fara', 'PAST • 2SG'],
  'komt': ['koma', 'PAST • 2SG'],
  'gafst': ['gefa', 'PAST • 2SG'],
  'gaft': ['gefa', 'PAST • 2SG'],
  'tókt': ['taka', 'PAST • 2SG'],
  'kvazt': ['kveða', 'PAST • 2SG (MEDIOPASSIVE)'],
  'skalt': ['skulu', 'PRES • 2SG'],
  'munt': ['munu', 'PRES • 2SG'],
  'veizt': ['vita', 'PRES • 2SG'],
  'kant': ['kunna', 'PRES • 2SG'],
  'vill': ['vilja', 'PRES • 2SG']
};

function fastInflected(word, exactOnly = true) {
  word = toOldNorseLower(word);
  const nf = foldON(word);
  const st = db.prepare(`
    SELECT l.id, l.headword, l.pos, l.gender, l.prep_cases, l.zoega_def,
           w.form, w.case_name, w.number, w.definiteness
    FROM wordforms w JOIN lemmas l ON l.id = w.lemma_id
    WHERE w.normalized_form = ?
  `);
  st.bind([nf]);
  const all = [];
  while (st.step()) all.push({ source: 'inflected', ...st.getAsObject() });
  st.free();
  const exact = all.filter(r => (r.form || '').toLowerCase() === word);
  return exact.length ? exact : (exactOnly ? [] : all);
}

function fastLemmas(word, posFilter = '', exactOnly = true) {
  const ns = foldON(word);
  const st = db.prepare(`
    SELECT id, headword, pos, gender, prep_cases, zoega_def
    FROM lemmas WHERE normalized_search = ?
  `);
  st.bind([ns]);
  const all = [];
  while (st.step()) {
    const row = { source: 'lemma', ...st.getAsObject() };
    if (!posFilter || (row.pos || '').toLowerCase().includes(posFilter)) all.push(row);
  }
  st.free();
  const exact = all.filter(r => (r.headword || '').toLowerCase() === word);
  return exact.length ? exact : (exactOnly ? [] : all);
}



const ON_INDECLINABLES = {
  'áðr':  { headword: 'áðr',  pos: 'adverb / conjunction', zoega_def: 'adv. & conj. before, ere, previously' },
  'æva':  { headword: 'æva',  pos: 'adverb', zoega_def: 'adv. never' },
  'eigi': { headword: 'eigi', pos: 'adverb', zoega_def: 'adv. not' },
  'ekki': { headword: 'ekki', pos: 'adverb / pronoun', zoega_def: 'not; nothing' },
  'svá':  { headword: 'svá',  pos: 'adverb', zoega_def: 'adv. so, thus' },
  'þó':   { headword: 'þó',   pos: 'adverb / conjunction', zoega_def: 'adv. & conj. yet, though, nevertheless' },
  'nú':   { headword: 'nú',   pos: 'adverb', zoega_def: 'adv. now' },
  'hér':  { headword: 'hér',  pos: 'adverb', zoega_def: 'adv. here' },
  'þar':  { headword: 'þar',  pos: 'adverb', zoega_def: 'adv. there' },
  'sem':  { headword: 'sem',  pos: 'conjunction', zoega_def: 'conj. as, which, who' },
  'er':   { headword: 'er',   pos: 'conjunction / verb', zoega_def: 'rel. particle who, which, when; is' },
  'en':   { headword: 'en',   pos: 'conjunction', zoega_def: 'conj. but, and; than' },
  'ok':   { headword: 'ok',   pos: 'conjunction', zoega_def: 'conj. and, also' },
  'at':   { headword: 'at',   pos: 'preposition / conjunction', zoega_def: 'to, at; that' }
};

const ON_DETERMINERS = {
  'hinn':   [{ headword: 'hinn', pos: 'pronoun', gender: 'm.', case_name: 'NOM', number: 'SG' }, { headword: 'hinn', pos: 'pronoun', gender: 'm.', case_name: 'ACC', number: 'SG' }],
  'hin':    [{ headword: 'hinn', pos: 'pronoun', gender: 'f.', case_name: 'NOM', number: 'SG' }, { headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'NOM', number: 'PL' }, { headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'ACC', number: 'PL' }],
  'hit':    [{ headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'NOM', number: 'SG' }, { headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'ACC', number: 'SG' }],
  'hið':    [{ headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'NOM', number: 'SG' }, { headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'ACC', number: 'SG' }],
  'hina':   [{ headword: 'hinn', pos: 'pronoun', gender: 'f.', case_name: 'ACC', number: 'SG' }, { headword: 'hinn', pos: 'pronoun', gender: 'm.', case_name: 'ACC', number: 'PL' }],
  'hinni':  [{ headword: 'hinn', pos: 'pronoun', gender: 'f.', case_name: 'DAT', number: 'SG' }],
  'hinu':   [{ headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'DAT', number: 'SG' }],
  'hinum':  [{ headword: 'hinn', pos: 'pronoun', gender: 'm.', case_name: 'DAT', number: 'SG' }, { headword: 'hinn', pos: 'pronoun', gender: 'm.', case_name: 'DAT', number: 'PL' }, { headword: 'hinn', pos: 'pronoun', gender: 'f.', case_name: 'DAT', number: 'PL' }, { headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'DAT', number: 'PL' }],
  'hins':   [{ headword: 'hinn', pos: 'pronoun', gender: 'm.', case_name: 'GEN', number: 'SG' }, { headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'GEN', number: 'SG' }],
  'hinnar': [{ headword: 'hinn', pos: 'pronoun', gender: 'f.', case_name: 'GEN', number: 'SG' }],
  'hinna':  [{ headword: 'hinn', pos: 'pronoun', gender: 'm.', case_name: 'GEN', number: 'PL' }, { headword: 'hinn', pos: 'pronoun', gender: 'f.', case_name: 'GEN', number: 'PL' }, { headword: 'hinn', pos: 'pronoun', gender: 'n.', case_name: 'GEN', number: 'PL' }],
  'sá':      [{ headword: 'sá',  pos: 'pronoun', gender: 'm.', case_name: 'NOM', number: 'SG' }],
  'sú':      [{ headword: 'sá',  pos: 'pronoun', gender: 'f.', case_name: 'NOM', number: 'SG' }],
  'þat':     [{ headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'NOM', number: 'SG' }, { headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'ACC', number: 'SG' }],
  'þann':    [{ headword: 'þat', pos: 'pronoun', gender: 'm.', case_name: 'ACC', number: 'SG' }],
  'þá':      [{ headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'ACC', number: 'SG' }, { headword: 'þat', pos: 'pronoun', gender: 'm.', case_name: 'ACC', number: 'PL' }],
  'þeim':    [{ headword: 'þat', pos: 'pronoun', gender: 'm.', case_name: 'DAT', number: 'SG' }, { headword: 'þat', pos: 'pronoun', gender: 'm.', case_name: 'DAT', number: 'PL' }, { headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'DAT', number: 'PL' }, { headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'DAT', number: 'PL' }],
  'þeirri':  [{ headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'DAT', number: 'SG' }],
  'þeiri':   [{ headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'DAT', number: 'SG' }],
  'því':     [{ headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'DAT', number: 'SG' }],
  'þí':      [{ headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'DAT', number: 'SG' }],
  'þess':    [{ headword: 'þat', pos: 'pronoun', gender: 'm.', case_name: 'GEN', number: 'SG' }, { headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'GEN', number: 'SG' }],
  'þeirrar': [{ headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'GEN', number: 'SG' }],
  'þeirar':  [{ headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'GEN', number: 'SG' }],
  'þeir':    [{ headword: 'þat', pos: 'pronoun', gender: 'm.', case_name: 'NOM', number: 'PL' }],
  'þær':     [{ headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'NOM', number: 'PL' }, { headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'ACC', number: 'PL' }],
  'þau':     [{ headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'NOM', number: 'PL' }, { headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'ACC', number: 'PL' }],
  'þeirra':  [{ headword: 'þat', pos: 'pronoun', gender: 'm.', case_name: 'GEN', number: 'PL' }, { headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'GEN', number: 'PL' }, { headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'GEN', number: 'PL' }],
  'þeira':   [{ headword: 'þat', pos: 'pronoun', gender: 'm.', case_name: 'GEN', number: 'PL' }, { headword: 'þat', pos: 'pronoun', gender: 'f.', case_name: 'GEN', number: 'PL' }, { headword: 'þat', pos: 'pronoun', gender: 'n.', case_name: 'GEN', number: 'PL' }],
  'þessi':  [{ headword: 'þessi', pos: 'pronoun', gender: 'm.', case_name: 'NOM', number: 'SG' }, { headword: 'þessi', pos: 'pronoun', gender: 'f.', case_name: 'NOM', number: 'SG' }],
  'þetta':  [{ headword: 'þessi', pos: 'pronoun', gender: 'n.', case_name: 'NOM', number: 'SG' }, { headword: 'þessi', pos: 'pronoun', gender: 'n.', case_name: 'ACC', number: 'SG' }],
  'þessum': [{ headword: 'þessi', pos: 'pronoun', gender: 'm.', case_name: 'DAT', number: 'SG' }, { headword: 'þessi', pos: 'pronoun', gender: 'm.', case_name: 'DAT', number: 'PL' }, { headword: 'þessi', pos: 'pronoun', gender: 'f.', case_name: 'DAT', number: 'PL' }, { headword: 'þessi', pos: 'pronoun', gender: 'n.', case_name: 'DAT', number: 'PL' }],
  'þessu':  [{ headword: 'þessi', pos: 'pronoun', gender: 'n.', case_name: 'DAT', number: 'SG' }]
};

function toOldNorseLower(str) {
  return String(str || '').replace(/[ÁÉÍÓÚÝÆǢØŒǪÖÞÐ]/g, ch => ({
    'Á':'á','É':'é','Í':'í','Ó':'ó','Ú':'ú','Ý':'ý',
    'Æ':'æ','Ǣ':'ǣ','Ø':'ø','Œ':'œ','Ǫ':'ǫ','Ö':'ö','Þ':'þ','Ð':'ð'
  }[ch] || ch.toLowerCase())).toLowerCase();
}
function lookupGrammarToken(raw, depth = 0) {
  raw = toOldNorseLower(raw);
  const __k = (raw || "").toLowerCase().replace(/^[^a-záéíóúýæøǫœþð]+|[^a-záéíóúýæøǫœþð]+$/gi, "");
  for (const __cw of getCraftedWords()) {
    const __fHits = (__cw.forms || []).filter(f => f.form === __k);
    if (__fHits.length) {
      return __fHits.map(f => ({ id: __cw.id, headword: __cw.headword, pos: __cw.pos, gender: __cw.gender, form: f.form, case_name: f.case_name || 'NOM', number: f.number || 'SG', definiteness: f.definiteness || 'INDEF', zoega_def: __cw.zoega_def }));
    }
    if (__cw.headword === __k) {
      return [{ id: __cw.id, headword: __cw.headword, pos: __cw.pos, gender: __cw.gender, form: __cw.headword, case_name: 'NOM', number: 'SG', definiteness: 'INDEF', zoega_def: __cw.zoega_def }];
    }
  }
  if (typeof ON_CLOSED_CLASS !== "undefined" && ON_CLOSED_CLASS[__k]) return ON_CLOSED_CLASS[__k];
  const __low = (raw || "").toLowerCase();
  if (ON_INDECLINABLES[__low]) {
    const x = ON_INDECLINABLES[__low];
    return [{ id: 0, headword: x.headword, pos: x.pos, gender: "", form: __low, case_name: "", number: "", definiteness: "", zoega_def: x.zoega_def }];
  }
  if (ON_DETERMINERS[__low]) {
    return ON_DETERMINERS[__low].map(d => ({ id: 0, headword: (/^þ/i.test(__low) && d.headword === 'sá') ? 'þat' : d.headword, pos: d.pos, gender: d.gender, form: __low, case_name: d.case_name, number: d.number, definiteness: "DEF", zoega_def: "demonstrative / definite article" }));
  }
  const clean = normTok(raw);
  if (!clean) return [];
  if (GRAMMAR_CACHE.has(clean)) return GRAMMAR_CACHE.get(clean).map(x => ({ ...x }));

  let hits = [];

  // 1. Indexed wordform lookup
  hits.push(...fastInflected(clean, false));

  // 2. Indexed base lemma lookup
  hits.push(...fastLemmas(clean, '', false));

  // 3. Present participle (-andi / -ndi -> verb infinitive)
  if (!hits.length && clean.endsWith('ndi') && clean.length > 4) {
    const stem = clean.endsWith('andi') ? clean.slice(0, -4) + 'a' : clean.slice(0, -3) + 'a';
    for (const r of fastLemmas(stem, 'verb')) {
      hits.push({ ...r, source: 'derived', case_name: 'PRES. PART.' });
    }
  }

  // 4. Subjunctive (-i -> infinitive -a)
  if (clean.endsWith('i') && clean.length > 3 && !hits.some(h => /verb/i.test(h.pos || ''))) {
    const inf = clean.slice(0, -1) + 'a';
    for (const r of fastLemmas(inf, 'verb')) {
      hits.push({ ...r, source: 'derived', case_name: 'SUBJ.' });
    }
  }

  // 4b. Weak & -ja verb present endings (-ir, -ið -> -a or -ja infinitive, e.g., lyftir -> lyfta, berið -> berja)
  if (!hits.length && /(ið|ir)$/.test(clean) && clean.length > 3) {
    const tag = clean.endsWith('ið') ? 'PRES/IMP • 2PL' : 'PRES • 2SG/3SG';
    for (const inf of [clean.replace(/(ið|ir)$/, 'a'), clean.replace(/(ið|ir)$/, 'ja')]) {
      for (const r of fastLemmas(inf, 'verb', true)) {
        hits.push({ ...r, source: 'derived', case_name: tag, definiteness: 'VERB' });
      }
      if (hits.length) break;
    }
  }

  // 4c. Enclitic þú (-ðu / -du / -tu) on VERBS only (sáttu -> sátt + þú, segðu -> seg + þú) & standalone 2sg imperatives
  if (!hits.length && clean.length >= 2) {
    const encliticRe = /(ðu|du|tu)$/;
    const hasEnclitic = encliticRe.test(clean) && clean.length >= 4;
    const stem = hasEnclitic ? clean.replace(encliticRe, '') : clean;

    if (hasEnclitic) {
      if (STRONG_2SG_PAST[stem]) {
        const pair = STRONG_2SG_PAST[stem];
        const vHit = fastLemmas(pair.at(0), 'verb', true).shift();
        if (vHit) {
          hits.push({ ...vHit, source: 'derived', case_name: pair.at(1), definiteness: 'VERB (+ enclitic þú)' });
        }
      }
      if (!hits.length) {
        for (const r of fastInflected(stem, true)) {
          if (/verb/i.test(r.pos || '') || /VERB/i.test(r.definiteness || '')) {
            hits.push({ ...r, source: 'derived', definiteness: `${r.definiteness || 'VERB'} (+ enclitic þú)` });
          }
        }
      }
    }
    if (!hits.length) {
      const candInfs = [...new Set([stem + 'a', stem + 'ja', stem + 'va', stem])];
      for (const inf of candInfs) {
        const vHit = fastLemmas(inf, 'verb', true).shift();
        if (vHit) {
          hits.push({
            ...vHit,
            source: 'derived',
            case_name: 'IMP',
            number: '2SG',
            definiteness: hasEnclitic ? 'VERB (+ enclitic þú)' : 'VERB'
          });
          break;
        }
      }
    }
  }

  // 4d. Mediopassive / reflexive verbs (-sk / -st: opnast, beygist, snerisk)
  if (!hits.length && /(sk|st)$/.test(clean) && clean.length >= 4) {
    const mStem = clean.slice(0, -2);
    for (const cand of [mStem, mStem + 'r', mStem + 'a', mStem + 'i']) {
      for (const r of fastInflected(cand, true)) {
        if (/verb/i.test(r.pos || '') || /VERB/i.test(r.definiteness || '')) {
          hits.push({ ...r, source: 'derived', definiteness: `${r.definiteness || 'VERB'} (MEDIOPASSIVE)` });
        }
      }
      if (hits.length) break;
    }
    if (!hits.length) {
      for (const inf of [mStem + 'a', mStem + 'ja', mStem.replace(/[ia]$/, '') + 'a', mStem.replace(/[ia]$/, '') + 'ja']) {
        const vHit = fastLemmas(inf, 'verb', true).shift();
        if (vHit) {
          hits.push({ ...vHit, source: 'derived', case_name: 'MEDIOPASSIVE (-sk/-st)', definiteness: 'VERB' });
          break;
        }
      }
    }
  }

  // 4e. Enclitic definite article on nouns (laufunum -> laufum -> lauf DAT • PL • DEF)
  if (!hits.length && depth === 0 && clean.length >= 5) {
    const defRules = [
      ['unum', 'um', 'DAT', 'PL'],
      ['inum', 'i', 'DAT', 'SG'],
      ['inni', '', 'DAT', 'SG'],
      ['inu', 'i', 'DAT', 'SG'],
      ['innar', 'ar', 'GEN', 'SG'],
      ['ins', 's', 'GEN', 'SG'],
      ['anna', 'a', 'GEN', 'PL'],
      ['arnir', 'ar', 'NOM', 'PL'],
      ['irnir', 'ir', 'NOM', 'PL'],
      ['arnar', 'ar', 'ACC', 'PL'],
      ['irnar', 'ir', 'ACC', 'PL'],
      ['inn', '', 'NOM/ACC', 'SG'],
      ['in', '', 'NOM/ACC', 'SG/PL'],
      ['it', '', 'NOM/ACC', 'SG']
    ];
    for (const rule of defRules) {
      const suf = rule.at(0);
      if (clean.endsWith(suf) && clean.length - suf.length >= 3) {
        const indefCand = clean.slice(0, -suf.length) + rule.at(1);
        const nHits = fastInflected(indefCand, true).filter(r => /noun/i.test(r.pos || ''));
        if (nHits.length) {
          for (const r of nHits) {
            hits.push({ ...r, source: 'derived', definiteness: 'DEF' });
          }
          break;
        }
        const lHit = fastLemmas(indefCand, 'noun', true).shift();
        if (lHit) {
          hits.push({ ...lHit, source: 'derived', case_name: rule.at(2), number: rule.at(3), definiteness: 'DEF' });
          break;
        }
      }
    }
  }

  // 4f. Syncopated noun stems (jaðri -> jaðarr, fingrum -> fingr, himni -> himinn)
  if (!hits.length && clean.length >= 4) {
    const syncM = clean.match(/^(.+[ðgkptvbmnsl])([rnl])(i|um|ar)$/);
    if (syncM) {
      const pre = syncM.at(1);
      const liq = syncM.at(2);
      const end = syncM.at(3);
      const cCase = end === 'i' ? 'DAT' : end === 'um' ? 'DAT' : 'NOM/ACC';
      const cNum = end === 'i' ? 'SG' : 'PL';
      const cands = [
        pre + 'a' + liq + liq,
        pre + 'i' + liq + liq,
        pre + 'u' + liq + liq,
        pre + 'a' + liq,
        pre + liq
      ];
      for (const cand of cands) {
        const lHit = fastLemmas(cand, 'noun', true).shift();
        if (lHit) {
          hits.push({ ...lHit, source: 'derived', case_name: cCase, number: cNum, definiteness: 'INDEF' });
          break;
        }
      }
    }
  }

  // 4g. Past participles & strong adjective endings (huldir, ristnum, svartnuðum, seint)
  if (!hits.length && clean.length >= 4) {
    // -nuðum / -num / -nir / -nar -> -inn / -naðr participle or adjective
    const partM = clean.match(/^(.+)(nuðum|num|nir|nar|nu)$/);
    if (partM) {
      const pStem = partM.at(1);
      const pEnd = partM.at(2);
      const cCase = (pEnd === 'nuðum' || pEnd === 'num') ? 'DAT' : 'NOM/ACC';
      const cNum = 'PL';
      for (const cand of [pStem + 'inn', pStem + 'naðr', pStem + 'a', pStem + 'ja']) {
        const hit = fastLemmas(cand, '', true).shift();
        if (hit) {
          hits.push({ ...hit, source: 'derived', case_name: `${cCase} (PART./ADJ.)`, number: cNum });
          break;
        }
      }
    }
    // Neuter -t on strong adjectives (seint -> seinn, kalt -> kaldr, hart -> harðr)
    if (!hits.length && clean.endsWith('t') && clean.length >= 4) {
      const aStem = clean.slice(0, -1);
      for (const cand of [aStem + 'r', aStem + 'nr', aStem + 'nn', aStem + 'dr', aStem + 'ðr']) {
        const aHit = fastLemmas(cand, 'adjective', true).shift();
        if (aHit) {
          hits.push({ ...aHit, source: 'derived', case_name: 'NOM/ACC • NEUT.', number: 'SG', definiteness: 'INDEF' });
          break;
        }
      }
    }
    // Dental past participle plurals (huldir -> hylja)
    if (!hits.length && /(dir|ðir|tir)$/.test(clean) && clean.length >= 5) {
      const dStem = clean.replace(/(dir|ðir|tir)$/, '');
      const uStem = dStem.replace(/u(?=[^aeiouyáéíóúýǫøœæ]+$)/, 'y');
for (const cand of [uStem + 'ja', uStem + 'a', dStem + 'ja', dStem + 'a']) {
const vHit = fastLemmas(cand, 'verb', true).shift();
if (vHit) {
hits.push({ ...vHit, source: 'derived', case_name: 'PAST PART. • NOM • PL', definiteness: 'VERB' });
break;
}
}
}
}
// 4b. Short negative/intensive prefixes (ó-, ú-, á-, ør-) with full rule recursion
if (!hits.length && depth === 0 && clean.length >= 5) {
  for (const pfx of ['ó', 'ú', 'á', 'ør']) {
    if (clean.startsWith(pfx)) {
      const rest = clean.slice(pfx.length);
      const rHits = lookupGrammarToken(rest, depth + 1);
      if (rHits.length) {
        for (const rHit of rHits.slice(0, 3)) {
          hits.push({ ...rHit, source: 'compound', headword: pfx + '- + ' + rHit.headword });
        }
        break;
      }
    }
  }
}

  // 4d. Enclitic definite article suffixes (-inn, -in, -it, -unum, -inum, -num, -ins, -nna, -nir, -nar, -na, -un) BEFORE compound splitting
  if (!hits.length && depth === 0 && clean.length >= 5) {
    const defRules = [
      [/unum$/, ['', 'u'], 'DAT · PL · DEF'],
      [/inum$/, ['i', ''], 'DAT · SG · DEF'],
      [/num$/, ['', 'i', 'u'], 'DAT · SG · DEF'],
      [/ins$/, ['', 's', 'ar'], 'GEN · SG · DEF'],
      [/nna$/, ['a', ''], 'GEN · PL · DEF'],
      [/nir$/, ['r', 'ar', 'ir', ''], 'NOM · PL · DEF'],
      [/nar$/, ['r', 'ar', 'ir', ''], 'NOM/ACC · PL · DEF'],
      [/inn$/, ['r', '', 'i'], 'NOM/ACC · SG · DEF'],
      [/in$/, ['', 'a', 'i'], 'NOM/ACC · SG · DEF'],
      [/it$/, ['', 'i'], 'NOM/ACC · SG · DEF'],
      [/un$/, ['u', 'a'], 'NOM/ACC · PL · DEF'],
      [/na$/, ['', 'a', 'u'], 'ACC/GEN · DEF']
    ];
    for (const [rx, sufList, tag] of defRules) {
      if (rx.test(clean)) {
        const base = clean.replace(rx, '');
        if (base.length >= 2) {
          for (const sf of sufList) {
            const sub = lookupGrammarToken(base + sf, depth + 1).filter(h => !/verb|prep/i.test(h.pos || ''));
            if (sub.length) {
              hits.push(...sub.slice(0, 3).map(r => ({ ...r, source: 'derived', definiteness: tag })));
              break;
            }
          }
        }
        if (hits.length) break;
      }
    }
  }

// 5. Fast indexed compound-word decomposition (vetrveðri -> vetr + veðri, snjófǫllum -> snjór + fǫllum)
if (!hits.length && clean.length >= 6) {
for (let split = 3; split <= clean.length - 3; split++) {
const left = clean.slice(0, split);
const right = clean.slice(split);
const lHit = fastLemmas(left, '', true).shift() || fastLemmas(left + 'r', '', true).shift() || fastInflected(left, true).shift();
if (!lHit) continue;
const rHits = fastInflected(right, true).filter(h => !/verb/i.test(h.pos || '') && !/^(PRES|PAST|IMP|SUBJ)$/i.test(h.case_name || ''));
if (rHits.length) {
for (const rHit of rHits.slice(0, 3)) {
hits.push({ ...rHit, source: 'compound', headword: lHit.headword + " + " + rHit.headword });
}
break;
}
const rLem = fastLemmas(right, '', true).filter(h => !/verb/i.test(h.pos || '')).shift();
if (rLem) {
hits.push({ ...rLem, source: 'compound', headword: lHit.headword + " + " + rLem.headword });
break;
}
}
}
  // 6. Universal Old Norse fallback resolver (mediopassive -sk/-st, enclitic -inn, linking compounds, orthography, -liga/-ari/-astr)
  if (!hits.length && depth === 0 && clean.length >= 3) {
    // 6a. Mediopassive / reflexive -sk / -st verbs (e.g. finnask, sýnast)
    if (/(sk|st)$/.test(clean) && clean.length >= 4) {
      const stem = clean.replace(/(sk|st)$/, '');
      for (const base of [stem, stem + 'a', stem + 'r', stem + 'i', stem + 'u', stem + 'um']) {
        const sub = lookupGrammarToken(base, depth + 1).filter(h => /verb/i.test(h.pos || '') || /^(PRES|PAST|INF|IMP)$/i.test(h.case_name || ''));
        if (sub.length) {
          hits.push(...sub.slice(0, 3).map(r => ({ ...r, source: 'derived', definiteness: (r.definiteness || 'VERB') + ' (-sk/-st mediopassive)' })));
          break;
        }
      }
    }

    // 6b. Enclitic definite article suffixes (-inn, -in, -it, -num, -ins, -nna, -nir, -nar, -na, -un)
    if (!hits.length && clean.length >= 5) {
      const defRules = [
        [/inum$/, ['i', ''], 'DAT · SG · DEF'],
        [/num$/, ['', 'i', 'u'], 'DAT · SG · DEF'],
        [/ins$/, ['', 's', 'ar'], 'GEN · SG · DEF'],
        [/nna$/, ['a', ''], 'GEN · PL · DEF'],
        [/nir$/, ['r', 'ar', 'ir', ''], 'NOM · PL · DEF'],
        [/nar$/, ['r', 'ar', 'ir', ''], 'NOM/ACC · PL · DEF'],
        [/inn$/, ['r', '', 'i'], 'NOM/ACC · SG · DEF'],
        [/in$/, ['', 'a', 'i'], 'NOM/ACC · SG · DEF'],
        [/it$/, ['', 'i'], 'NOM/ACC · SG · DEF'],
        [/un$/, ['u', 'a'], 'NOM/ACC · PL · DEF'],
        [/na$/, ['', 'a', 'u'], 'ACC/GEN · DEF']
      ];
      for (const [rx, sufList, tag] of defRules) {
        if (rx.test(clean)) {
          const base = clean.replace(rx, '');
          if (base.length >= 2) {
            for (const sf of sufList) {
              const sub = lookupGrammarToken(base + sf, depth + 1);
              if (sub.length) {
                hits.push(...sub.slice(0, 3).map(r => ({ ...r, source: 'derived', definiteness: tag })));
                break;
              }
            }
          }
          if (hits.length) break;
        }
      }
    }

    // 6c. Adverbial -liga / -la and Comparative/Superlative -ari / -astr / -ast
    if (!hits.length && clean.length >= 5) {
      if (/(liga|la)$/.test(clean)) {
        const stem = clean.replace(/(liga|la)$/, '');
        for (const cand of [stem + 'r', stem + 'ligr', stem, stem + 'a', stem + 'i']) {
          const sub = lookupGrammarToken(cand, depth + 1);
          if (sub.length) { hits.push({ ...sub[0], pos: 'adv.', case_name: 'ADV', number: '', definiteness: 'ADV (-liga)', source: 'derived' }); break; }
        }
      } else if (/(ari|ara|aru|astr|ast|asta|astu|asti)$/.test(clean)) {
        const stem = clean.replace(/(ari|ara|aru|astr|ast|asta|astu|asti)$/, '');
        const deg = /ast/.test(clean) ? 'SUPERL' : 'COMP';
        for (const cand of [stem + 'r', stem, stem + 'a', stem + 'i']) {
          const sub = lookupGrammarToken(cand, depth + 1).filter(h => /adj|adv/i.test(h.pos || ''));
          if (sub.length) { hits.push({ ...sub[0], definiteness: deg, source: 'derived' }); break; }
        }
      }
    }

    // 6d. Compound decomposition with linking connectors (-s-, -a-, -u-, -i-, or dropped -r)
    if (!hits.length && clean.length >= 6) {
      for (let split = 3; split <= clean.length - 3; split++) {
        const left = clean.slice(0, split);
        const right = clean.slice(split);
        const rHits = fastInflected(right, true).filter(h => !/verb/i.test(h.pos || '') && !/^(PRES|PAST|IMP|SUBJ)$/i.test(h.case_name || ''));
        const rLem = rHits.length ? null : fastLemmas(right, '', true).shift();
        if (!rHits.length && !rLem) continue;
        const leftCands = [left, left + 'r', left + 'a', left + 'i', left + 'u', left.replace(/[saui]$/, ''), left.replace(/[saui]$/, '') + 'r'].filter(x => x.length >= 2);
        let lHit = null;
        for (const lc of leftCands) {
          lHit = fastLemmas(lc, '', true).shift() || fastInflected(lc, true).shift();
          if (lHit) break;
        }
        if (lHit) {
          if (rHits.length) hits.push(...rHits.slice(0, 3).map(r => ({ ...r, source: 'compound', headword: lHit.headword + ' + ' + r.headword })));
          else hits.push({ ...rLem, source: 'compound', headword: lHit.headword + ' + ' + rLem.headword });
          break;
        }
      }
    }

    // 6e. Orthographic normalization (ö/ǫ, ø/œ, æ/ǽ, ð/d, þ/th, unaccented -> accented vowels)
    if (!hits.length) {
      const orthoVars = new Set([
        clean.replace(/ö/g, 'ǫ').replace(/ø/g, 'œ').replace(/ǽ/g, 'æ'),
        clean.replace(/ǫ/g, 'ö').replace(/œ/g, 'ø'),
        clean.replace(/th/g, 'þ').replace(/d/g, 'ð'),
        clean.replace(/j/g, 'i').replace(/v/g, 'u')
      ]);
      const accMap = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', y: 'ý' };
      for (let idx = 0; idx < clean.length; idx++) {
        if (accMap[clean[idx]]) orthoVars.add(clean.slice(0, idx) + accMap[clean[idx]] + clean.slice(idx + 1));
      }
      orthoVars.delete(clean);
      for (const v of orthoVars) {
        const sub = lookupGrammarToken(v, depth + 1);
        if (sub.length) {
          hits.push(...sub.slice(0, 4).map(r => ({ ...r, source: 'derived' })));
          break;
        }
      }
    }
  }

  // 6f. Old Norse prefixes + umlaut-reversing inflectional stemmer
  if (!hits.length && depth === 0 && clean.length >= 4) {
    const prefixes = ['undir', 'yfir', 'endr', 'full', 'jafn', 'fyri', 'með', 'við', 'for', 'fyr', 'all', 'mis', 'van', 'til', 'um', 'of', 'af', 'at', 'al', 'ó', 'ú'];
    for (const pfx of prefixes) {
      if (clean.startsWith(pfx) && clean.length - pfx.length >= 3) {
        const rest = clean.slice(pfx.length);
        const sub = lookupGrammarToken(rest, depth + 1);
        if (sub.length) {
          hits.push(...sub.slice(0, 3).map(r => ({ ...r, source: 'derived', headword: pfx + '-' + r.headword })));
          break;
        }
      }
    }
    if (!hits.length) {
      const stripSuf = ['', 'um', 'ar', 'ir', 'ur', 'an', 'in', 'un', 'inn', 'it', 'a', 'i', 'u', 's', 'r', 't', 'ði', 'ðu', 'ða', 'aði', 'aðu', 'aðr'];
      const unUmlaut = s => [
        s,
        s.replace(/ǫ/g, 'a'),
        s.replace(/e/g, 'a'),
        s.replace(/y/g, 'u'),
        s.replace(/ý/g, 'ú'),
        s.replace(/æ/g, 'á'),
        s.replace(/ø/g, 'o'),
        s.replace(/œ/g, 'ó'),
        s.replace(/ey/g, 'au')
      ];
      outer: for (const sf of stripSuf) {
        if (sf && !clean.endsWith(sf)) continue;
        const base = sf ? clean.slice(0, -sf.length) : clean;
        if (base.length < 3) continue;
        for (const uBase of unUmlaut(base)) {
          for (const end of ['', 'r', 'a', 'i', 'u', 'll', 'nn']) {
            const cand = uBase + end;
            if (cand === clean) continue;
            const lem = fastLemmas(cand, '', true).shift() || fastInflected(cand, true).shift();
            if (lem) {
              hits.push({ ...lem, source: 'derived' });
              break outer;
            }
          }
        }
      }
    }
  }

hits.sort((a, b) => {
const score = x => {
let sc = (x.source === 'lemma' ? 0 : x.source === 'derived' ? 1 : 2);
if (/verb|prep|pron/i.test(x.pos || '')) sc -= 1;
if (/^from\s+/i.test((x.zoega_def || '').trim())) sc += 3;
return sc;
};
return score(a) - score(b);
});
GRAMMAR_CACHE.set(clean, hits);
return hits.map(x => ({ ...x }));
}
function getPronPerson(word) {
  const w = normTok(word);
  if (w === 'ek' || w === 'eg') return '1SG';
  if (w === 'þú') return '2SG';
  if (['hann','hon','þat'].includes(w)) return '3SG';
  if (w === 'vér' || w === 'vit') return '1PL';
  if (w === 'þér' || w === 'þit') return '2PL';
  if (['þeir','þær','þau'].includes(w)) return '3PL';
  return null;
}

function detectModernScandinavian(raw) {
  const w = raw.toLowerCase().replace(/^[^a-záéíóúýæøœǫþðä]+|[^a-záéíóúýæøœǫþðä]+$/gi, '');
  if (!w) return null;

  const isDirect = {
    'ég': 'ek', 'það': 'þat', 'hvað': 'hvat', 'éta': 'eta', 'féll': 'fell',
    'mig': 'Modern Icelandic pronoun — use Classical Old Norse "mik".',
    'þig': 'Modern Icelandic pronoun — use Classical Old Norse "þik".',
    'sig': 'Modern Icelandic pronoun — use Classical Old Norse "sik".',
    'hvernig': 'Modern Icelandic adverb — use Classical Old Norse "hversu" or "hvern veg".',
    'núna': 'Modern Icelandic adverb — use Classical Old Norse "nú".',
    'maður': 'maðr', 'dagur': 'dagr', 'vetur': 'vetr', 'kunngt': 'kunnt'
  };
  if (isDirect[w]) return { lang: 'Modern Icelandic', suggestion: isDirect[w] };

  const scandDirect = {
    'jeg': 'ek', 'jag': 'ek', 'mig': 'mik', 'meg': 'mik',
    'dig': 'þik', 'deg': 'þik', 'sig': 'sik', 'seg': 'sik',
    'vi': 'vér', 'de': 'þeir', 'dem': 'þá', 'det': 'þat',
    'og': 'ok', 'och': 'ok', 'ikke': 'eigi', 'inte': 'eigi', 'ikkje': 'eigi',
    'fra': 'frá', 'från': 'frá', 'till': 'til', 'med': 'með', 'av': 'af',
    'blod': 'blóð', 'sverd': 'sverð', 'svärd': 'sverð', 'skib': 'skip', 'skepp': 'skip'
  };
  if (scandDirect[w]) return { lang: 'Modern Scandinavian', suggestion: scandDirect[w] };

  const isCands = [];
  if (/(að|ið|uð)$/.test(w)) isCands.push(w.slice(0, -1) + 't');
  if (w.endsWith('ur') && w.length > 3) isCands.push(w.slice(0, -2) + 'r');
  if (w.includes('nngt')) isCands.push(w.replace('nngt', 'nt'));
  if (w.includes('é')) isCands.push(w.replace(/é/g, 'e'), w.replace(/é/g, 'já'));

  for (const c of isCands) {
    if (c !== w && lookupGrammarToken(c).length > 0) {
      return { lang: 'Modern Icelandic', suggestion: c };
    }
  }

  const scCands = [];
  let normSc = w.replace(/aa/g, 'á').replace(/ae/g, 'æ').replace(/oe/g, 'ø').replace(/ä/g, 'æ');
  if (normSc !== w) scCands.push(normSc);
  if (normSc.endsWith('et') && normSc.length > 3) scCands.push(normSc.slice(0, -2) + 'it');
  if (normSc.endsWith('d')) scCands.push(normSc.slice(0, -1) + 'ð', normSc.slice(0, -1) + 't');
  if (normSc.endsWith('b')) scCands.push(normSc.slice(0, -1) + 'p');

  for (const c of scCands) {
    if (c !== w && lookupGrammarToken(c).length > 0) {
      return { lang: 'Modern Scandinavian', suggestion: c };
    }
  }
  return null;
}


function suggestFormForTok(tok, reqCases, reqNum, reqGender, reqDef = '') {
  if (tok && /^þat$/i.test(tok.raw || '') && (reqGender || '').toLowerCase().startsWith('m') && (reqNum || '').toUpperCase() === 'SG') return 'hinn';
  if (!tok || !tok.hits || !tok.hits.length) return '';
  const rawCases = Array.isArray(reqCases) ? reqCases : (reqCases ? String(reqCases).split(/[\s,/]+/) : []);
  const cases = rawCases.map(c => c.toUpperCase()).filter(Boolean);
  const num = (reqNum || '').toUpperCase();
  const gen = (reqGender || '').toLowerCase().replace(/[^mfn]/g, '');
  const def = (reqDef || '').toUpperCase();
  const hws = [...new Set(tok.hits.map(h => h.headword).filter(Boolean))];
  const mDef = (d) => !def || (d || '').toUpperCase() === def;

  for (const cw of getCraftedWords()) {
    if (hws.includes(cw.headword)) {
      const f = (cw.forms || []).find(x => (!cases.length || cases.includes((x.case_name || '').toUpperCase())) && (!num || (x.number || '').toUpperCase() === num) && mDef(x.definiteness)) ||
                (cw.forms || []).find(x => (!cases.length || cases.includes((x.case_name || '').toUpperCase())) && (!num || (x.number || '').toUpperCase() === num));
      if (f) return f.form;
    }
  }
  if (typeof ON_CLOSED_CLASS !== 'undefined') {
    for (const k of Object.keys(ON_CLOSED_CLASS)) {
      const m = ON_CLOSED_CLASS[k].find(x => hws.includes(x.headword) && (!cases.length || cases.includes((x.case_name || '').toUpperCase())) && (!num || (x.number || '').toUpperCase() === num) && (!gen || !x.gender || x.gender.toLowerCase().replace(/[^mfn]/g, '') === gen) && mDef(x.definiteness)) ||
                ON_CLOSED_CLASS[k].find(x => hws.includes(x.headword) && (!cases.length || cases.includes((x.case_name || '').toUpperCase())) && (!num || (x.number || '').toUpperCase() === num) && (!gen || !x.gender || x.gender.toLowerCase().replace(/[^mfn]/g, '') === gen));
      if (m) return m.form;
    }
  }
  const lids = [...new Set(tok.hits.map(h => h.id).filter(id => id > 0))];
  if (lids.length && typeof db !== 'undefined' && db) {
    try {
      const clist = cases.map(c => `'${c}'`).join(',');
      const w = `WHERE lemma_id IN (${lids.join(',')})` + (clist ? ` AND UPPER(case_name) IN (${clist})` : '') + (num ? ` AND UPPER(number)='${num}'` : '');
      if (def) {
        const r1 = db.exec(`SELECT form FROM wordforms ${w} AND UPPER(definiteness)='${def}' LIMIT 1`);
        if (r1.length && r1[0].values.length) return String(r1[0].values[0][0]);
      }
      const r2 = db.exec(`SELECT form FROM wordforms ${w} LIMIT 1`);
      if (r2.length && r2[0].values.length) return String(r2[0].values[0][0]);
    } catch (_) {}
  }
  return '';
}

window.detectOldNorseMutation = function(raw, headword) {
  const s1 = (raw || '').toLowerCase();
  const s2 = (headword || '').toLowerCase();
  if (!s1 || !s2 || s1 === s2) return '';
  if (/ǫ/.test(s1) && /a/.test(s2) && !/ǫ/.test(s2)) return 'u-umlaut (a -> ǫ)';
  if (/ø|œ/.test(s1) && /o|ó/.test(s2)) return 'i-umlaut (o -> ø)';
  if (/æ/.test(s1) && /á/.test(s2)) return 'i-umlaut (á -> æ)';
  if (/e/.test(s1) && /jǫ/.test(s2)) return 'breaking (e -> jǫ)';
  if (/e/.test(s1) && /ja/.test(s2)) return 'breaking (e -> ja)';
  return '';
}

function analyzeGrammarClause(words) {
  const norm = s => (s || '').normalize('NFC').toLowerCase().replace(/[^a-z0-9\u00e1\u00e9\u00ed\u00f3\u00fa\u00fd\u00e6\u00f8\u0153\u01eb\u00fe\u00f0\u00f6\u00e4\u00e5]/g, '');
  const parsed = words.map(raw => ({ raw, clean: norm(raw), hits: norm(raw) ? lookupGrammarToken(raw) : [], notes: [] }));

  const SCANDI = new Set(['och','jag','jeg','inte','ikke','som','till','fra','efter','mycket','mange','huset','boken','flicka','pojke','jente','gutt','dreng','pige','det','den','har','kan','ska','skall','vill','vil','ocks\u00e5','men','eller','om','av','med','for','her','der','nu','da','hvem','vem','vad','hvad','hvor','var','hur','hvordan','hvorfor','varf\u00f6r']);
  for (const tok of parsed) {
    const c = tok.clean;
    if (!c) continue;
    if (/\u00f6/.test(c)) { tok.notes.push({ ok: false, text: `Modern Icelandic orthography ("\u00f6" in "${tok.raw}") \u2014 use "\u01eb" or "\u00f8".` }); continue; }
    if (/[\u00e4\u00e5]/.test(c) || (/ck/.test(c) && !tok.hits.length)) { tok.notes.push({ ok: false, text: `Modern Scandinavian orthography ("${tok.raw}").` }); continue; }
    if (c.endsWith('ur') && c.length > 3) {
      const onR = c.slice(0, -2) + 'r';
      const genUr = tok.hits.some(h => (h.form || '').toLowerCase() === c && !(h.case_name || '').includes('NOM') && typeof fastInflected === 'function' && fastInflected(c, false).some(x => (x.form || '').toLowerCase() === c));
      if (!genUr && ((typeof fastInflected === 'function' && fastInflected(onR, false).some(x => (x.form || '').toLowerCase() === onR)) || (typeof fastLemmas === 'function' && fastLemmas(onR, false).some(x => (x.headword || x.lemma || '').toLowerCase() === onR)))) {
        tok.notes.push({ ok: false, text: `Modern Icelandic epenthetic "-ur" in "${tok.raw}" \u2014 Classical ON uses "${onR}".` }); continue;
      }
    }
    if ((c.endsWith('g') || c.endsWith('\u00f0')) && c.length >= 2) {
      const unl = c.slice(0, -1) + (c.endsWith('g') ? 'k' : 't');
      const cands = [unl, unl.replace(/\u00e9/g, 'e')];
      const lenPron = new Set(['\u00e9g','mig','\u00feig','sig','\u00fea\u00f0','a\u00f0','og','hva\u00f0']);
      const att = !lenPron.has(c) && ((typeof ON_CLOSED_CLASS !== 'undefined' && !!ON_CLOSED_CLASS[c]) || (typeof ON_INDECLINABLES !== 'undefined' && !!ON_INDECLINABLES[c]) || (typeof ON_DETERMINERS !== 'undefined' && !!ON_DETERMINERS[c]) || (typeof fastInflected === 'function' && fastInflected(c, false).some(x => (x.form || '').toLowerCase() === c)) || (typeof fastLemmas === 'function' && fastLemmas(c, false).some(x => (x.headword || x.lemma || '').toLowerCase() === c)));
      const cls = !att && cands.some(k => (typeof ON_CLOSED_CLASS !== 'undefined' && !!ON_CLOSED_CLASS[k]) || (typeof ON_INDECLINABLES !== 'undefined' && !!ON_INDECLINABLES[k]) || (typeof ON_DETERMINERS !== 'undefined' && !!ON_DETERMINERS[k]) || (typeof fastInflected === 'function' && fastInflected(k, false).some(x => (x.form || '').toLowerCase() === k)) || (typeof fastLemmas === 'function' && fastLemmas(k, false).some(x => (x.headword || x.lemma || '').toLowerCase() === k)) || (typeof lookupGrammarToken === 'function' && lookupGrammarToken(k).some(h => h.pos && !h.isCompound && (h.form || '').toLowerCase() === k)));
      if (cls) { tok.notes.push({ ok: false, text: `Modern Icelandic lenited "${tok.raw}" \u2014 Classical ON uses "${cands.find(k => k !== c) || unl}".` }); continue; }
    }
    if ((!tok.hits.length && SCANDI.has(c)) || (!tok.hits.length && /(ena|erna|arna|ene|ade|ede)$/.test(c))) { tok.notes.push({ ok: false, text: `Modern Scandinavian word ("${tok.raw}").` }); continue; }
    if (!tok.hits.length && (/[\u00fe\u00f0\u00e1\u00e9\u00ed\u00f3\u00fa\u00fd\u00e6]/.test(c) || /(v\u00e9l|s\u00edmi|b\u00edll|fr\u00e6\u00f0ib\u00f3k)$/.test(c) || /^(hvernig|n\u00fana|stelpa|str\u00e1kur)$/.test(c) || /(ll|nn)/.test(c))) { tok.notes.push({ ok: false, text: `Modern Icelandic vocabulary ("${tok.raw}").` }); continue; }
    if (tok.hits.length && !tok.hits.some(h => h.isCompound || h.isDerived || !(h.form || h.headword) || (h.form || h.headword).toLowerCase() === c || h.pos)) {
      tok.notes.push({ ok: false, text: `Spelling: Classical ON writes "${tok.hits[0].form || tok.hits[0].headword}".` });
    } else if (!tok.hits.length) {
      tok.notes.push({ ok: false, text: `Spelling: "${tok.raw}" not found in Classical ON lexicon.` });
    }
  }
  const COPULA = new Set(['er','eru','var','v\u00e1ru','v\u00f3ru','em','ert','erum','eru\u00f0','s\u00e9','s\u00e9r','s\u00e9i','s\u00e9im','s\u00e9i\u00f0','s\u00e9u','veri','verir','verim','veri\u00f0','ver\u00f0a','ver\u00f0r','var\u00f0','ur\u00f0u','or\u00f0inn','or\u00f0it','or\u00f0in']);
  const SENSORY = new Set(['heyra','sj\u00e1','finna','kenna']);
  const MODAL = new Set(['kann','kunni','m\u00e1','m\u00e1tti','skal','skyldi','vill','vildi','mun','mundi','getr','gat','\u00fearf','\u00feurfti']);
  const overlap = (a, b) => !a.size || !b.size || [...a].some(x => b.has(x));

  function getFeatures(tok) {
    const f = { pos: new Set(), g: new Set(), n: new Set(), c: new Set(), p: new Set(), m: new Set(), def: new Set(), cop: COPULA.has(tok.clean), mod: MODAL.has(tok.clean) };
    const w = tok.clean;
    const PM = {'ek':['pron','1','SG',0,'NOM'],'mik':['pron','1','SG',0,'ACC'],'m\u00e9r':['pron','1','SG',0,'DAT'],'\u00fe\u00fa':['pron','2','SG',0,'NOM'],'\u00feik':['pron','2','SG',0,'ACC'],'hann':['pron','3','SG','m','NOM/ACC'],'hon':['pron','3','SG','f','NOM'],'hana':['pron','3','SG','f','ACC'],'henni':['pron','3','SG','f','DAT'],'\u00feat':['pron','3','SG','n','NOM/ACC'],'v\u00e9r':['pron','1','PL',0,'NOM'],'\u00e9r':['pron','2','PL',0,'NOM'],'\u00feeir':['pron','3','PL','m','NOM'],'\u00fe\u00e6r':['pron','3','PL','f','NOM/ACC'],'\u00feau':['pron','3','PL','n','NOM/ACC']};
    const DM = {'hinn':['m','SG','NOM/ACC'],'hin':['f/n','SG/PL','NOM/ACC'],'hit':['n','SG','NOM/ACC'],'hina':['f/m','SG/PL','ACC'],'hinni':['f','SG','DAT'],'hinir':['m','PL','NOM'],'hinar':['f','PL','NOM/ACC'],'s\u00e1':['m','SG','NOM'],'s\u00fa':['f','SG','NOM'],'\u00feann':['m','SG','ACC'],'\u00fe\u00e1':['f/m','SG/PL','ACC'],'\u00feessi':['m/f/n','SG/PL','NOM/ACC'],'\u00feetta':['n','SG','NOM/ACC']};
    if (PM[w]) { const [pos,p,n,g,c]=PM[w]; f.pos.add(pos); if(p)f.p.add(p); if(n)n.split('/').forEach(x=>f.n.add(x)); if(g)g.split('/').forEach(x=>f.g.add(x)); if(c)c.split('/').forEach(x=>f.c.add(x)); }
    if (DM[w]) { const [g,n,c]=DM[w]; f.pos.add('det'); g.split('/').forEach(x=>f.g.add(x)); n.split('/').forEach(x=>f.n.add(x)); c.split('/').forEach(x=>f.c.add(x)); }
    for (const h of tok.hits) {
      const ps = (h.pos||'').toLowerCase(), df = (h.zoega_def||'').toLowerCase();
      if (/\bnoun\b|^n\.?$/.test(ps)) f.pos.add('noun');
      if (/\bverb\b|^v\.?$/.test(ps)) f.pos.add('verb');
      if (/\badj\b/.test(ps) || /\bpp\b/.test(df)) f.pos.add('adj');
      if (/\bpron\b/.test(ps)) f.pos.add('pron');
      if (/\bprep\b/.test(ps)) f.pos.add('prep');
      if (/\bdet\b/.test(ps)) f.pos.add('det');
      (h.gender||'').toLowerCase().split(/[^a-z]+/).forEach(x => ['m','f','n'].includes(x) && f.g.add(x));
      (h.case_name||'').toUpperCase().split(/[^A-Z]+/).forEach(x => ['NOM','ACC','DAT','GEN'].includes(x) && f.c.add(x));
      (h.number||'').toUpperCase().split(/[^A-Z0-9]+/).forEach(x => { if(x.includes('SG'))f.n.add('SG'); if(x.includes('PL'))f.n.add('PL'); if(x.includes('1'))f.p.add('1'); if(x.includes('2'))f.p.add('2'); if(x.includes('3'))f.p.add('3'); });
      ((h.tense||'')+' '+(h.case_name||'')+' '+(h.number||'')).toUpperCase().split(/[^A-Z]+/).forEach(x => ['IND','SUBJ','IMP','INF','PP'].includes(x) && f.m.add(x));
    }
    if (f.pos.has('noun') && !f.p.size) f.p.add('3');
    if (f.pos.has('noun')) {
      if (w.endsWith('it')) { f.g.add('n'); f.n.add('SG'); if(!f.c.size){f.c.add('NOM');f.c.add('ACC');} }
      else if (w.endsWith('inn') && !f.g.size) { f.g.add('m'); f.n.add('SG'); }
      else if (w.endsWith('in') && !f.g.size) { f.g.add('f'); f.g.add('n'); }
      if (w.endsWith('um')) { f.n.add('PL'); f.c.add('DAT'); }
    }
    if (f.pos.has('adj')) {
      const hw = (tok.hits[0]?.headword||'').toLowerCase();
      if (/(tt|it|at)$/.test(w)) { f.g.clear(); f.g.add('n'); f.n.add('SG'); f.def.add('strong'); }
      else if (/t$/.test(w)) { if(!f.g.size||f.g.size===3){f.g.clear();f.g.add('f');f.g.add('n');} f.n.add('SG'); f.def.add('strong'); }
      else if (/(r|nn|ll)$/.test(w)) { if(!f.g.size||f.g.size===3){f.g.clear();f.g.add('m');} f.n.add('SG'); f.def.add('strong'); }
      else if (w.endsWith('a')) { f.def.add('strong'); f.def.add('weak'); if(!f.g.size||f.g.size===3){f.g.clear();f.g.add('f');f.g.add('m');} }
      else if (w.endsWith('u')) { f.def.add('weak'); if(!f.g.size||f.g.size===3){f.g.clear();f.g.add('f');f.g.add('n');} }
      else if (hw && w !== hw && !/(um|ir|ar|an|ri|rar)$/.test(w)) { f.g.clear(); f.g.add('f'); f.g.add('n'); f.def.add('strong'); }
    }
    return f;
  }

  const feats = parsed.map(getFeatures);
  const isMod = t => t.notes.some(n => !n.ok && /modern/i.test(n.text));

  for (let i = 0; i < parsed.length; i++) {
    const tok = parsed[i], f = feats[i];
    if (!tok.clean || isMod(tok)) continue;

    if (f.pos.has('prep') && !f.pos.has('verb') && !f.pos.has('noun')) {
      const gc = new Set();
      tok.hits.forEach(h => { const r=((h.case_name||'')+' '+(h.zoega_def||'')).toUpperCase(); if(/\bACC\b/.test(r))gc.add('ACC'); if(/\bDAT\b/.test(r))gc.add('DAT'); if(/\bGEN\b/.test(r))gc.add('GEN'); });
      if (gc.size) for (let j = i+1; j <= Math.min(i+2, parsed.length-1); j++) {
        const of = feats[j];
        if (of.pos.has('noun') || of.pos.has('pron') || of.pos.has('adj')) {
          if (of.c.size && !overlap(gc, of.c)) parsed[j].notes.push({ ok: false, text: `Case mismatch: "${tok.raw}" governs ${[...gc].join('/')} but "${parsed[j].raw}" is ${[...of.c].join('/')}.` });
          break;
        }
      }
    }

    if (f.pos.has('noun') && !f.pos.has('verb')) {
      let hasDet = false;
      for (let j = i-1; j >= Math.max(0, i-2); j--) {
        const mf = feats[j]; if (mf.cop || mf.pos.has('verb')) break; if (isMod(parsed[j])) continue;
        if (mf.pos.has('det')) {
          hasDet = true;
          if (!overlap(mf.g, f.g) || !overlap(mf.n, f.n) || !overlap(mf.c, f.c)) parsed[j].notes.push({ ok: false, text: `Agreement mismatch: "${parsed[j].raw}" (${[...mf.g].join('/')}.${[...mf.n].join('/')}) vs "${tok.raw}" (${[...f.g].join('/')}.${[...f.n].join('/')}).` });
        } else if (mf.pos.has('adj') && !mf.pos.has('noun') && !mf.pos.has('verb')) {
          if (!overlap(mf.g, f.g) || !overlap(mf.n, f.n) || !overlap(mf.c, f.c)) parsed[j].notes.push({ ok: false, text: `Agreement mismatch: "${parsed[j].raw}" does not agree with "${tok.raw}" (${[...f.g].join('/')}.${[...f.n].join('/')}).` });
          else if (hasDet && mf.def.size && !mf.def.has('weak')) parsed[j].notes.push({ ok: false, text: `Declension mismatch: "${parsed[j].raw}" needs weak inflection after a determiner.` });
          else if (!hasDet && (parsed[j].clean.endsWith('it') || parsed[j].clean === 'fornit') && !f.g.has('n')) parsed[j].notes.push({ ok: false, text: `Declension mismatch: "${parsed[j].raw}" does not match "${tok.raw}".` });
        }
      }
      if (i+1 < parsed.length && feats[i+1].pos.has('adj') && !feats[i+1].pos.has('verb') && !feats[i+1].pos.has('noun')) {
        if (!overlap(feats[i+1].g, f.g) || !overlap(feats[i+1].n, f.n)) parsed[i+1].notes.push({ ok: false, text: `Agreement mismatch: "${parsed[i+1].raw}" vs "${tok.raw}".` });
      }
    }

    if (f.pos.has('verb') && !f.pos.has('noun') && !f.pos.has('adj') && !f.pos.has('prep')) {
      let sIdx = -1;
      for (let j = i-1; j >= Math.max(0, i-3); j--) {
        if (feats[j].pos.has('verb') && !feats[j].pos.has('noun') && !feats[j].pos.has('pron')) break;
        if ((feats[j].pos.has('pron') || feats[j].pos.has('noun')) && (!feats[j].c.size || feats[j].c.has('NOM'))) { sIdx = j; break; }
      }
      if (sIdx === -1 && i+1 < parsed.length && (feats[i+1].pos.has('pron') || feats[i+1].pos.has('noun')) && (!feats[i+1].c.size || feats[i+1].c.has('NOM'))) sIdx = i+1;
      if (sIdx !== -1) {
        const sf = feats[sIdx], modBefore = sIdx < i && parsed.slice(sIdx+1, i).some((_, k) => feats[sIdx+1+k].mod);
        const infOnly = f.m.has('INF') && !f.m.has('IND') && !f.m.has('SUBJ') && !f.p.size;
        if (!modBefore && (infOnly || !overlap(sf.p, f.p) || !overlap(sf.n, f.n))) tok.notes.push({ ok: false, text: `Subject-verb mismatch: "${parsed[sIdx].raw}" vs "${tok.raw}".` });
      }
      if (f.mod && tok.clean.startsWith('k') && i+1 < parsed.length && SENSORY.has((parsed[i+1].hits[0]?.headword||parsed[i+1].clean).toLowerCase())) {
        tok.notes.push({ ok: false, text: `Usage note: Classical ON rarely uses "kunna" with perception verbs ("${parsed[i+1].raw}") \u2014 prefer "mega" or direct finite verb.` });
      }
    }

    if (f.cop && i > 0 && i+1 < parsed.length) {
      let sIdx = -1;
      for (let j = i-1; j >= Math.max(0, i-3); j--) if ((feats[j].pos.has('noun') || feats[j].pos.has('pron')) && (!feats[j].c.size || feats[j].c.has('NOM'))) { sIdx = j; break; }
      if (sIdx !== -1 && feats[i+1].pos.has('adj') && !feats[i+1].pos.has('verb')) {
        if (!overlap(feats[sIdx].g, feats[i+1].g) || !overlap(feats[sIdx].n, feats[i+1].n)) parsed[i+1].notes.push({ ok: false, text: `Predicate mismatch: "${parsed[sIdx].raw}" (${[...feats[sIdx].g].join('/')}.${[...feats[sIdx].n].join('/')}) vs "${parsed[i+1].raw}" (${[...feats[i+1].g].join('/')}.${[...feats[i+1].n].join('/')}).` });
      }
    }
  }
  return parsed;
}

window.setGramMode = function(mode) {
  window.GRAM_MODE = mode;
  const bStd = document.getElementById('gmBtnStd');
  const bSka = document.getElementById('gmBtnSka');
  if (bStd && bSka) {
    const isSka = mode === 'skaldic';
    bStd.style.background = isSka ? 'transparent' : '#3b2511';
    bStd.style.color = isSka ? '#b59a72' : '#f5d68e';
    bSka.style.background = isSka ? '#3b2511' : 'transparent';
    bSka.style.color = isSka ? '#f5d68e' : '#b59a72';
  }
  if ($('gramInput') && $('gramInput').value.trim()) runGrammarAnalysis();
};

function runGrammarAnalysis() {
  const rawText = $('gramInput').value.trim();
  LAST_GRAMMAR_TEXT = rawText;
  if (!rawText) return;
  const isSkaldic = window.GRAM_MODE === 'skaldic';
  const rawLines = rawText.split(/\r?\n/);
  const allParsed = [];
  rawLines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      if (isSkaldic && allParsed.length) allParsed.push({ _break: 'stanza' });
      return;
    }
    const lineClauses = trimmed.split(/[\.\?\!\;]+/).map(c => c.trim()).filter(Boolean);
    lineClauses.forEach(c => {
      allParsed.push(...analyzeGrammarClause(c.split(/\s+/).filter(Boolean)));
    });
    if (isSkaldic && idx < rawLines.length - 1) {
      allParsed.push({ _break: 'line' });
    }
  });

  $('gramResults').innerHTML = allParsed.map(item => {
    if (item._break === 'stanza') return '<div style="flex-basis:100%;height:12px;"></div>';
    if (item._break === 'line') return '<div style="flex-basis:100%;height:0;"></div>';
    if (isSkaldic && Array.isArray(item.notes)) {
      item.notes = item.notes.map(n => (!n.ok && /word order|adjacent|precede|follow|displaced|hyperbaton|finite verb/i.test(n.text))
        ? { ok: true, text: 'Skáldic poetic word order: ' + n.text }
        : n);
    }
    const resolved = item.hits.map(h => {
      const copy = { ...h };
      const tagPos = /VERB/i.test(copy.definiteness || '') ? 'verb'
                   : /NOUN/i.test(copy.definiteness || '') ? 'noun'
                   : /ADJ/i.test(copy.definiteness || '') ? 'adjective' : '';
      if (tagPos && copy.pos && !copy.pos.toLowerCase().includes(tagPos)) {
        const sp = db.prepare("SELECT id, pos, gender, zoega_def FROM lemmas WHERE LOWER(headword) = ? AND LOWER(pos) LIKE ? LIMIT 1");
        sp.bind([(copy.headword || '').toLowerCase(), `%${tagPos}%`]);
        if (sp.step()) {
          const alt = sp.getAsObject();
          copy.id = alt.id; copy.pos = alt.pos; copy.gender = alt.gender;
          if (alt.zoega_def) copy.zoega_def = alt.zoega_def;
        } else {
          copy.pos = tagPos; copy.gender = '';
        }
        sp.free();
      }
      if (tagPos === 'verb' && copy.zoega_def && /\bII\)/.test(copy.zoega_def)) {
        const part2 = copy.zoega_def.split(/\bII\)/).pop() || '';
        copy.zoega_def = part2.replace(/^\s*\([^)]+\),\s*v\.\s*/i, '').trim();
      }
      return copy;
    });

    const grouped = [];
    const gMap = new Map();
    for (const h of resolved) {
      const morph = [h.case_name, h.number, h.definiteness].filter(Boolean).join(' • ') || 'base lemma';
      const gKey = `${(h.headword||'').toLowerCase()}|${h.pos||''}|${(h.zoega_def||'').slice(0, 80)}`;
      if (!gMap.has(gKey)) {
        const entry = { h, morphs: [morph] };
        gMap.set(gKey, entry);
        grouped.push(entry);
      } else if (!gMap.get(gKey).morphs.includes(morph)) {
        gMap.get(gKey).morphs.push(morph);
      }
    }

    const lines = grouped.slice(0, 5).map(({ h, morphs }) => {
      const meta = [h.pos, h.gender].filter(Boolean).join(' ');
      const gloss = (h.zoega_def || '').replace(/\s+/g, ' ').slice(0, 95);
      const mf = h.form ? h.form.replace(/'/g, "\\'") : '';
      return `<div class="g-parse">
        <span class="g-link" onclick="RETURN_TO_GRAMMAR=true; openEntry(${h.id}, '${mf}')">${esc(h.headword)} ${meta ? `<em>(${esc(meta)})</em>` : ''}
        — <span style="color:#E8C988">${esc(morphs.join(' / '))}
        ${gloss ? `<div style="opacity:.8">${esc(gloss)}</div>` : ''}
      </div>`;
    }).join('');

    const notesHTML = item.notes.map(n =>
      `<div style="color:${n.ok ? '#8fd998' : '#ff8a75'};font-size:11.5px;margin-top:4px">${esc(n.text)}</div>`
    ).join('');

    const topHit = resolved.find(Boolean) || {};
      const mutLabel = detectOldNorseMutation(item.raw, topHit.headword);
      const mutBadge = mutLabel ? `<span style="display:inline-block;margin-left:6px;padding:1px 6px;border-radius:4px;font-size:10px;background:#2a2138;color:#d8b4fe;border:1px solid #6b46c1;vertical-align:middle">${esc(mutLabel)}</span>` : '';
    const allOk = item.notes.length && item.notes.every(n => n.ok);
    const isCraftable = !!(topHit.headword && topHit.headword.includes(' + '));
    const alreadySaved = getCraftedWords().some(x => x.headword === item.raw.toLowerCase().replace(/[^a-záéíóúýæøǫœþð]/gi, ''));
    const saveBtn = isCraftable
      ? (alreadySaved
          ? `<div style="margin-top:6px;font-size:11px;color:#E8C988">★ Saved in Crafted Coinages</div>`
          : `<button onclick="saveCraftedCompound('${esc(item.raw)}','${esc(topHit.headword)}','${esc(topHit.pos || 'noun')}','${esc(topHit.gender || '')}','${esc((topHit.zoega_def || '').replace(/'/g, ''))}')" style="margin-top:6px;padding:4px 9px;font-size:11px;background:#3a2415;color:#E8C988;border:1px solid #8c6239;border-radius:6px;cursor:pointer">+ Save Crafted Compound</button>`)
      : '';
    const posAbbrMap = { noun: "n", verb: "v", adjective: "adj", adverb: "adv", pronoun: "pron", preposition: "prep", determiner: "det", conjunction: "conj", numeral: "num", particle: "part" };
    const rawPos = (topHit && topHit.pos ? topHit.pos : "").toLowerCase();
    const abbrPos = posAbbrMap[rawPos] || rawPos;
    const rawGen = (topHit && topHit.gender ? topHit.gender : "").toLowerCase();
    const abbrGen = rawGen === "masculine" ? "m" : rawGen === "feminine" ? "f" : rawGen === "neuter" ? "n" : rawGen;
    const midText = [abbrPos, abbrGen].filter(Boolean).join(" • ") || "—";
    const ruleText = (item.notes || []).map(n => n.text).join(" · ");
    const hasModern = (item.notes || []).some(n => /modern/i.test(n.text));
    const hasWarn = (item.notes || []).some(n => !n.ok);
    const hasMismatch = (item.notes || []).some(n => !n.ok && /mismatch/i.test(n.text)); const stCls = hasModern ? "st-modern" : hasMismatch ? "st-mismatch" : (isCraftable || alreadySaved) ? "st-compound" : hasWarn ? "st-spelling" : (allOk || resolved.length) ? "st-correct" : "";
    return `<div class="g-tok ${stCls}" onclick="if(!event.target.closest('button,.g-link'))this.classList.toggle('expanded')"><div class="g-word">${esc(item.raw)}</div><div class="g-summary">${esc(midText)}</div><div class="g-rules">${esc(ruleText)}</div><div class="g-details">${mutBadge}${lines}${notesHTML}${saveBtn}</div></div>`;
  }).join('');
}


function buildCraftedParadigm(cleanWord, roots, pos, gender) {
  const parts = (roots || '').split('+').map(s => s.trim().toLowerCase()).filter(Boolean);
  const headRoot = parts.length > 1 ? parts.pop() : '';
  const prefix = headRoot && cleanWord.endsWith(headRoot)
    ? cleanWord.slice(0, cleanWord.length - headRoot.length)
    : (parts.join('') || '');
  const forms = [];
  const seen = new Set();
  const addF = (f, c, n, d) => {
    const key = `${f}|${c}|${n}|${d}`;
    if (!f || seen.has(key)) return;
    seen.add(key);
    forms.push({ form: f, case_name: c || '', number: n || '', definiteness: d || '' });
  };
  addF(cleanWord, /verb/i.test(pos) ? 'INF' : 'NOM', /verb/i.test(pos) ? '' : 'SG', /verb/i.test(pos) ? '' : 'INDEF');
  if (headRoot && typeof db !== 'undefined' && db) {
    try {
      const st = db.prepare("SELECT w.form, w.case_name, w.number, w.definiteness FROM wordforms w JOIN lemmas l ON l.id = w.lemma_id WHERE LOWER(l.headword) = ? LIMIT 80");
      st.bind([headRoot]);
      while (st.step()) {
        const r = st.getAsObject();
        if (r.form) addF(prefix + r.form.toLowerCase(), r.case_name, r.number, r.definiteness);
      }
      st.free();
    } catch (_) {}
  }
  return forms;
}
function getCraftedWords() {
  try { return JSON.parse(localStorage.getItem('on_crafted_words') || '[]'); } catch (_) { return []; }
}
function deleteCraftedWord(word) {
  const list = getCraftedWords().filter(x => x.headword !== word);
  localStorage.setItem('on_crafted_words', JSON.stringify(list));
  renderHome();
}
function saveCraftedCompound(word, roots, pos, gender, autoGloss) {
  const clean = (word || '').toLowerCase().replace(/^[^a-záéíóúýæøǫœþð]+|[^a-záéíóúýæøǫœþð]+$/gi, '');
  if (!clean) return;
  const def = prompt(`Add definition for crafted Old Norse word "${clean}" (${roots}):`, autoGloss || `Crafted compound (${roots})`);
  if (def === null) return;
  const forms = buildCraftedParadigm(clean, roots, pos, gender);
  const list = getCraftedWords().filter(x => x.headword !== clean);
  list.unshift({
    id: -Date.now(),
    headword: clean,
    pos: pos || 'noun',
    gender: gender || '',
    roots: roots || '',
    forms,
    zoega_def: `[Crafted Coinage · ${roots}] ${def.trim()}`
  });
  localStorage.setItem('on_crafted_words', JSON.stringify(list));
  runGrammarAnalysis();
}
function openCraftedEntry(word) {
  const item = getCraftedWords().find(x => x.headword === word || (x.forms || []).some(f => f.form === word));
  if (!item) return;
  $('listCard').style.display = 'none';
  $('homeBtn').style.display = 'inline-block';
  $('subStatus').style.display = 'block';
  $('subStatus').textContent = 'Crafted Old Norse Coinage';
  $('root').classList.add('open');
  $('mainArea').style.flex = '1';
  $('detailCard').style.display = 'block';
  const rows = (item.forms || []).slice(0, 24).map(f =>
    `<tr><td style="padding:4px 8px;color:#E8C988">${esc(f.form)}</td><td style="padding:4px 8px;opacity:.85">${esc([f.case_name, f.number, f.definiteness].filter(Boolean).join(' · '))}</td></tr>`
  ).join('');
  const tableHTML = rows ? `<div class="dict-sec"><h4>Inflected Variants (${item.forms.length} forms)</h4><table style="width:100%;border-collapse:collapse;font-size:13px">${rows}</table></div>` : '';
  $('detailCard').innerHTML = `<div class="det-top"><div><div class="det-word">${esc(item.headword)}</div><div class="det-meta">${esc([item.pos, item.gender].filter(Boolean).join(' · '))} · <span style="color:#E8C988">Crafted Coinage</span></div></div><button class="back-btn" onclick="renderHome()">← Back</button></div><div class="dict-sec"><h4>Crafted Coinage (${esc(item.roots)})</h4><p>${esc(item.zoega_def)}</p></div>${tableHTML}<button onclick="deleteCraftedWord('${esc(item.headword)}')" style="margin-top:10px;padding:6px 12px;font-size:12px;background:#3a1815;color:#ff8a75;border:1px solid #7a352c;border-radius:6px;cursor:pointer">Delete Crafted Word</button>`;
}

function openGrammarTool() {
  RETURN_TO_GRAMMAR = false;
  $('listCard').style.display = 'none';
  $('homeBtn').style.display = 'inline-block';
  $('subStatus').style.display = 'block';
  $('subStatus').textContent = 'Sentence & Word Grammar Analyzer';
  $('root').classList.add('open');
  $('mainArea').style.display = 'block';
  $('detailCard').style.display = 'block';
  $('detailCard').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span class="dkt-hw" style="font-size:18px;">Grammar Analyzer</span>
        <div style="display:inline-flex;border:1px solid #5c3f21;border-radius:8px;overflow:hidden;background:#160d06;">
          <button id="gmBtnStd" type="button" onclick="setGramMode('standard')" style="padding:4px 9px;font-size:11px;font-weight:700;border:none;cursor:pointer;background:${window.GRAM_MODE==='skaldic'?'transparent':'#3b2511'};color:${window.GRAM_MODE==='skaldic'?'#b59a72':'#f5d68e'};">Standard Comp</button>
          <button id="gmBtnSka" type="button" onclick="setGramMode('skaldic')" style="padding:4px 9px;font-size:11px;font-weight:700;border:none;border-left:1px solid #5c3f21;cursor:pointer;background:${window.GRAM_MODE==='skaldic'?'#3b2511':'transparent'};color:${window.GRAM_MODE==='skaldic'?'#f5d68e':'#b59a72'};">Skáldic Comp</button>
        </div>
        
      </div>
      <div class="gram-legend" style="margin-bottom:4px;"><span><i class="gram-dot" style="background:#4ade80"></i>Correct</span><span><i class="gram-dot" style="background:#facc15"></i>Spelling</span><span><i class="gram-dot" style="background:#ff3b30"></i>Modern</span><span><i class="gram-dot" style="background:#38bdf8"></i>Compound</span><span><span class="gram-dot" style="background:#ff85c0"></span>Mismatch</span></div>
      <textarea id="gramInput" class="gram-area" placeholder="Enter Old Norse text (e.g. Þat mælti mín móðir)..." style="width:100%;min-height:84px;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #7a562e;background:#140b05;color:#f3dcb8;font-size:15px;">${esc(LAST_GRAMMAR_TEXT)}</textarea>
      <div style="display:flex;gap:8px;">
        <button class="gram-run" onclick="runGrammarAnalysis()" style="flex:1;">Analyze</button>
        <button class="back-pill" onclick="document.getElementById('gramInput').value='';LAST_GRAMMAR_TEXT='';document.getElementById('gramResults').innerHTML='';">Clear</button>
      </div>
      <div id="gramResults" style="display:flex;flex-direction:row;flex-wrap:wrap;gap:8px;align-items:flex-start;"></div>

      </div>`;
  if (LAST_GRAMMAR_TEXT && typeof runGrammarAnalysis === 'function') runGrammarAnalysis();
}
if ($('grammarBtn')) $('grammarBtn').onclick = openGrammarTool;


async function handleUpdateClick() {
  const toastEl = $('toast');
  const notify = (msg) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => { toastEl.style.display = 'none'; }, 2600);
  };
  try {
    notify('Checking for updates...');
    const res = await fetch('sw.js?t=' + Date.now(), { cache: 'no-store' });
    const txt = await res.text();
    const m = txt.match(/old-norse-ui-v([0-9.]+)/);
    const remoteVer = m ? m[1] : null;
    const curEl = $('appVersion');
    const curVer = curEl ? curEl.textContent.trim() : '';
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
    }
    if (remoteVer && remoteVer !== curVer) {
      notify('Updating to v' + remoteVer + '...');
      const keys = await caches.keys();
      await Promise.all(keys.filter(k => k.startsWith('old-norse-ui-')).map(k => caches.delete(k)));
      setTimeout(() => location.reload(), 600);
    } else {
      notify('Up to date (Version ' + (remoteVer || curVer) + ')');
    }
  } catch (err) {
    notify('Offline — using cached Version ' + ($('appVersion') ? $('appVersion').textContent : ''));
  }
}


if (document.getElementById("fullTitle") && document.getElementById("fullTitle").textContent === "Grammar") {
  var dc = document.getElementById("detailCard");
  if (dc && !dc.innerHTML.trim()) openGrammarTool();
}


let ACTIVE_SAVED_TAB = 'crafted';

function getSavedCompounds() {
  try { return JSON.parse(localStorage.getItem('on_saved_compounds') || '[]'); } catch (_) { return []; }
}

function deleteSavedCompound(word) {
  const list = getSavedCompounds().filter(w => (w.headword || w) !== word);
  localStorage.setItem('on_saved_compounds', JSON.stringify(list));
}

function closeCleanSaved() {
  const ov = document.getElementById('cleanSavedOverlay');
  if (ov) {
    ov.classList.remove('open');
    ov.setAttribute('aria-hidden', 'true');
  }
}

function switchSavedTab(tab) {
  ACTIVE_SAVED_TAB = tab === 'compounds' ? 'compounds' : 'crafted';
  openSavedWordsView();
}

function openSavedWordsView() {
  const craftedList = typeof getCraftedWords === 'function' ? getCraftedWords() : [];
  const compList = getSavedCompounds();
  const ov = document.getElementById('cleanSavedOverlay');
  const box = document.getElementById('cleanSavedList');
  const btnComp = document.getElementById('savedTabCompounds');
  const btnCraft = document.getElementById('savedTabCrafted');
  if (!ov || !box) return;

  if (btnComp) {
    btnComp.textContent = 'Saved Compounds (' + compList.length + ')';
    if (ACTIVE_SAVED_TAB === 'compounds') {
      btnComp.style.background = '#1e361c';
      btnComp.style.borderColor = '#487544';
      btnComp.style.color = '#7ee787';
    } else {
      btnComp.style.background = '#1c1209';
      btnComp.style.borderColor = 'rgba(218,165,90,0.28)';
      btnComp.style.color = '#d6b88d';
    }
  }
  if (btnCraft) {
    btnCraft.textContent = 'Crafted (' + craftedList.length + ')';
    if (ACTIVE_SAVED_TAB === 'crafted') {
      btnCraft.style.background = '#1e361c';
      btnCraft.style.borderColor = '#487544';
      btnCraft.style.color = '#7ee787';
    } else {
      btnCraft.style.background = '#1c1209';
      btnCraft.style.borderColor = 'rgba(218,165,90,0.28)';
      btnCraft.style.color = '#d6b88d';
    }
  }

  const activeList = ACTIVE_SAVED_TAB === 'compounds' ? compList : craftedList;
  const emptyMsg = ACTIVE_SAVED_TAB === 'compounds' ? 'No saved compounds yet.' : 'No crafted words yet.';

  if (!activeList.length) {
    box.innerHTML = '<div style="border:1px dashed rgba(218,165,90,0.28);border-radius:12px;padding:28px 16px;text-align:center;color:#d6b88d;font-size:15px;">' + emptyMsg + '</div>';
  } else if (ACTIVE_SAVED_TAB === 'crafted') {
    box.innerHTML = activeList.map(w => '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 10px;margin-bottom:8px;border:1px solid rgba(218,165,90,0.22);border-radius:10px;background:#1b1108;">' +
      '<div onclick="closeCleanSaved();openCraftedEntry(\'' + esc(w.headword).replace(/'/g, "\\'") + '\')" style="cursor:pointer;flex:1;">' +
        '<div style="font-weight:700;color:#f4d28c;font-size:17px;">' + esc(w.headword) + '</div>' +
        '<div style="font-size:12px;color:#b89a74;margin-top:2px;">' + esc(w.zoega_def || w.roots || '') + '</div>' +
      '</div>' +
      '<button onclick="deleteCraftedWord(\'' + esc(w.headword).replace(/'/g, "\\'") + '\');openSavedWordsView();" style="padding:6px 10px;font-size:12px;background:#3b1815;color:#ff9b75;border:1px solid #7d352c;border-radius:8px;cursor:pointer;">Delete</button>' +
    '</div>').join('');
  } else {
    box.innerHTML = activeList.map(w => {
      const hw = typeof w === 'string' ? w : (w.headword || '');
      const def = typeof w === 'string' ? '' : (w.zoega_def || w.def || '');
      return '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 10px;margin-bottom:8px;border:1px solid rgba(218,165,90,0.22);border-radius:10px;background:#1b1108;">' +
        '<div onclick="closeCleanSaved();if(typeof openEntryByWord===\'function\')openEntryByWord(\'' + esc(hw).replace(/'/g, "\\'") + '\');" style="cursor:pointer;flex:1;">' +
          '<div style="font-weight:700;color:#f4d28c;font-size:17px;">' + esc(hw) + '</div>' +
          (def ? '<div style="font-size:12px;color:#b89a74;margin-top:2px;">' + esc(def) + '</div>' : '') +
        '</div>' +
        '<button onclick="deleteSavedCompound(\'' + esc(hw).replace(/'/g, "\\'") + '\');openSavedWordsView();" style="padding:6px 10px;font-size:12px;background:#3b1815;color:#ff9b75;border:1px solid #7d352c;border-radius:8px;cursor:pointer;">Delete</button>' +
      '</div>';
    }).join('');
  }

  ov.classList.add('open');
  ov.setAttribute('aria-hidden', 'false');
}
