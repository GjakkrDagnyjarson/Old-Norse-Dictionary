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
  const raw = r.zoega_def || r.mod_def || r.cleasby_def || r.onp_def || "";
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
      <button class="back-pill" onclick="if(typeof RETURN_TO_GRAMMAR!=='undefined'&&RETURN_TO_GRAMMAR){openGrammarList();}else{var dc=document.getElementById('detailCard');if(dc)dc.style.display='none';var rt=document.querySelector('.root');if(rt)rt.classList.remove('open');var ss=document.getElementById('subStatus');if(ss)ss.style.display='block';var lc=document.getElementById('listCard');if(lc){lc.style.cssText='display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 8px !important; align-content: start !important; flex: 1; min-height: 0; overflow-y: auto;';}}">←</button>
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
    ${(r.zoega_def || r.cleasby_def || r.onp_def || r.mod_def) ? `
    <details style="margin-top:10px;border-top:1px solid rgba(218,165,50,0.3);padding-top:8px;">
      <summary style="cursor:pointer;color:#e6c088;font-size:12px;font-weight:700;letter-spacing:0.5px;user-select:none;">FULL SCHOLARLY SOURCES ▾</summary>
      ${r.zoega_def ? `<div class="sec-head">ZOËGA (1910)</div><div class="sec-body">${fmtRawDef(r.zoega_def)}</div>` : ""}
      ${r.cleasby_def ? `<div class="sec-head">CLEASBY &amp; VIGFÚSSON (1874)</div><div class="sec-body">${fmtRawDef(r.cleasby_def)}</div>` : ""}
      ${r.onp_def ? `<div class="sec-head">ONP - UNIV. OF COPENHAGEN (CC BY-SA 4.0)</div><div class="sec-body">${fmtRawDef(r.onp_def)}</div>` : ""}
      ${r.mod_def ? `<div class="sec-head">WIKTIONARY (CC BY-SA 4.0)</div><div class="sec-body">${fmtRawDef(r.mod_def)}</div>` : ""}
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
    const res = await fetch('old_norse.db.gz');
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
  const isSkaldic = (window.GRAM_MODE === 'skaldic');
  const norm = s => (s || '').normalize('NFC').toLowerCase().replace(/[^a-z0-9áéíóúýæøœǫþðöäå]/g, '');

  const parsed = words.map(w => ({
    raw: w,
    clean: norm(w),
    hits: lookupGrammarToken(w),
    notes: []
  }));

  // 1. Preposition & Verb Case Government Tables
  const PREP_GOV = {
    'af': ['DAT'], 'frá': ['DAT'], 'ór': ['DAT'], 'úr': ['DAT'], 'hjá': ['DAT'],
    'gegn': ['DAT'], 'mót': ['DAT'], 'móti': ['DAT'], 'undan': ['DAT'], 'handa': ['DAT'],
    'um': ['ACC'], 'gegnum': ['ACC'], 'fram': ['ACC'], 'umhverfis': ['ACC'],
    'til': ['GEN'], 'án': ['GEN'], 'milli': ['GEN'], 'miðli': ['GEN'], 'innan': ['GEN'], 'utan': ['GEN'],
    'í': ['ACC', 'DAT'], 'á': ['ACC', 'DAT'], 'undir': ['ACC', 'DAT'], 'yfir': ['ACC', 'DAT'],
    'fyrir': ['ACC', 'DAT'], 'at': ['ACC', 'DAT'], 'að': ['ACC', 'DAT'], 'við': ['ACC', 'DAT'],
    'með': ['ACC', 'DAT'], 'eptir': ['ACC', 'DAT'], 'eftir': ['ACC', 'DAT']
  };

  const VERB_DAT = new Set(['lyfta', 'hjálpa', 'fagna', 'svara', 'heita', 'þykkja', 'unna', 'trúa', 'bregða', 'kasta', 'skjóta']);
  const VERB_GEN = new Set(['bíða', 'leita', 'njóta', 'geta', 'spyrja', 'missa', 'þurfa', 'krefja', 'hefna']);
  const CONJ_ADV = new Set(['ok', 'og', 'en', 'eða', 'er', 'sem', 'þar', 'þá', 'því', 'ef', 'svá', 'hér', 'nú', 'eigi', 'ekki', 'at', 'að']);

  const hitPos = h => (h.pos || '').toLowerCase();
  const hitCase = h => (h.case_name || '').toUpperCase();
  const hitNum = h => (h.number || '').toUpperCase();
  const hitGen = h => (h.gender || '').toLowerCase();

  const isNoun = h => hitPos(h) === 'noun';
  const isAdj = h => hitPos(h) === 'adj';
  const isDet = h => /^(pron|det)$/.test(hitPos(h)) && /^(NOM|ACC|DAT|GEN)$/.test(hitCase(h));
  const isVerb = h => hitPos(h) === 'verb';
  const isNominal = h => isNoun(h) || isAdj(h) || isDet(h);

  // 2. Modern Icelandic & Classical Orthography Check
  const MODERN_OVERRIDES = {
    'verðskuldað': 'Modern Icelandic neuter -ð participle — use Classical Old Norse "verðskuldat"',
    'grugguðu': 'Modern Icelandic form — use Classical Old Norse "gruggóttu" (from gruggóttr)'
  };

  for (let i = 0; i < parsed.length; i++) {
    const tok = parsed[i];
    const c = tok.clean;
    if (!c) continue;

    if (MODERN_OVERRIDES[c]) {
      tok.notes.push({ ok: false, text: MODERN_OVERRIDES[c] });
    continue;
  }

  // Algorithmic Modern Icelandic & Modern Scandinavian Detector
  if (/ö/.test(c)) {
    tok.notes.push({ ok: false, text: `Modern Icelandic orthography ("ö" in "${tok.raw}") — Classical Old Norse uses "ǫ" or "ø".` });
    continue;
  }
  if (/[äå]/.test(c) || (/ck/.test(c) && !tok.hits.length)) {
    tok.notes.push({ ok: false, text: `Modern Scandinavian orthography ("${tok.raw}") — not Classical Old Norse.` });
    continue;
  }
  // 1. Algorithmic epenthetic -ur (-ur -> -r against Classical Old Norse lexicon)
  if (c.endsWith('ur') && c.length > 3) {
    const onR = c.slice(0, -2) + 'r';
    const genuineUr = tok.hits.some(h => (h.form || '').toLowerCase() === c && !(h.case_name || '').includes('NOM') && (typeof fastInflected === 'function' && fastInflected(c, false).some(x => (x.form || '').toLowerCase() === c)));
    const hasClassicalR = (!genuineUr) && (
      (typeof fastInflected === 'function' && fastInflected(onR, false).length > 0) ||
      (typeof fastLemmas === 'function' && fastLemmas(onR, false).length > 0)
    );
    if (hasClassicalR) {
      tok.notes.push({ ok: false, text: `Modern Icelandic epenthetic "-ur" in "${tok.raw}" — Classical Old Norse uses "${onR}".` });
      continue;
    }
  }
  // 2. Algorithmic final stop lenition (-g/-ð -> -k/-t against Classical Old Norse lexicon)
  if ((c.endsWith('g') || c.endsWith('ð')) && c.length >= 2) {
    const unlenited = c.slice(0, -1) + (c.endsWith('g') ? 'k' : 't');
    const candidates = [unlenited, unlenited.replace(/é/g, 'e')];
    const isClassicalStop = candidates.some(k => (
      (typeof ON_CLOSED_CLASS !== 'undefined' && !!ON_CLOSED_CLASS[k]) ||
      (typeof ON_INDECLINABLES !== 'undefined' && !!ON_INDECLINABLES[k]) ||
      (typeof ON_DETERMINERS !== 'undefined' && !!ON_DETERMINERS[k]) ||
      (typeof fastInflected === 'function' && fastInflected(k, false).length > 0 || (typeof lookupGrammarToken === 'function' && lookupGrammarToken(k).some(h => h.pos && !h.isCompound)))
    ));
    const isAttestedOldNorse = (
      (typeof ON_CLOSED_CLASS !== 'undefined' && !!ON_CLOSED_CLASS[c]) ||
      (typeof ON_INDECLINABLES !== 'undefined' && !!ON_INDECLINABLES[c]) ||
      (typeof ON_DETERMINERS !== 'undefined' && !!ON_DETERMINERS[c]) || (!['ég','mig','þig','sig','það','að','og','hvað'].includes(c) && ((typeof fastInflected === 'function' && fastInflected(c, false).some(x => (x.form || '').toLowerCase() === c)) || (typeof fastLemmas === 'function' && fastLemmas(c, false).some(x => (x.headword || x.lemma || '').toLowerCase() === c))))
    );
    if (isClassicalStop && !isAttestedOldNorse) {
      tok.notes.push({ ok: false, text: `Modern Icelandic lenited form "${tok.raw}" — Classical Old Norse uses "${candidates.find(k => k !== c) || unlenited}".` });
      continue;
    }
  }
  // 3. Modern Scandinavian function words & morphology
  const MODERN_SCANDI_CORE = new Set([
    'och','jag','jeg','inte','ikke','som','till','fra','efter','mycket','mange',
    'huset','boken','flicka','pojke','jente','gutt','dreng','pige','det','den',
    'har','kan','ska','skall','vill','vil','också','men','eller','om','av','med','for',
    'her','der','nu','da','hvem','vem','vad','hvad','hvor','var','hur','hvordan',
    'hvorfor','varför','flickor','pojkar','jenter','gutter','piger','drenge'
  ]);
  if (MODERN_SCANDI_CORE.has(c) || (!tok.hits.length && /(ena|erna|arna|ene|ade|ede)$/.test(c))) {
    tok.notes.push({ ok: false, text: `Modern Scandinavian word ("${tok.raw}") — not Classical Old Norse.` });
    continue;
  }
  // 4. Modern Icelandic lexical innovations (unattested in Classical ON lexicon)
  if (!tok.hits.length && (/[þðáéíóúýæ]/.test(c) || /(vél|sími|bíll|fræðibok)$/.test(c) || /^(hvernig|núna|stelpa|strákur)$/.test(c) || /(ll|nn)/.test(c))) {
    tok.notes.push({ ok: false, text: `Modern Icelandic vocabulary ("${tok.raw}") — not attested in Classical Old Norse.` });
    continue;
  }

  if (!tok.hits.length) {
      if (CONJ_ADV.has(c) || PREP_GOV[c]) {
        tok.notes.push({ ok: true, text: `Valid invariant particle/preposition "${tok.raw}"` });
      } else {
        tok.notes.push({ ok: false, text: `Unrecognized form "${tok.raw}" — check spelling, umlaut, or inflection` });
      }
    }
  }

  // 3. Preposition & Verb Case Government Pass
  for (let i = 0; i < parsed.length; i++) {
    const tok = parsed[i];
    if (tok.notes.some(n => !n.ok)) continue;

    const reqCases = PREP_GOV[tok.clean];
    const isVerbGov = !reqCases && tok.hits.some(h => isVerb(h) && (VERB_DAT.has((h.headword || '').toLowerCase()) || VERB_GEN.has((h.headword || '').toLowerCase())));

    if (!reqCases && !isVerbGov) continue;

    let expectedCases = reqCases;
    let govLabel = `Preposition "${tok.raw}"`;

    if (!expectedCases && isVerbGov) {
      const vHit = tok.hits.find(h => isVerb(h) && (VERB_DAT.has((h.headword || '').toLowerCase()) || VERB_GEN.has((h.headword || '').toLowerCase())));
      const hw = (vHit.headword || '').toLowerCase();
      expectedCases = VERB_DAT.has(hw) ? ['DAT'] : ['GEN'];
      govLabel = `Verb "${vHit.headword}"`;
    }

    const windowLimit = isSkaldic ? Math.min(parsed.length, i + 6) : Math.min(parsed.length, i + 5);
    const phraseTokens = [];
    for (let j = i + 1; j < windowLimit; j++) {
      const cand = parsed[j];
      if (PREP_GOV[cand.clean]) break;
      if (cand.clean === 'ok' || cand.clean === 'eða') continue;
      if (CONJ_ADV.has(cand.clean)) break;
      if (cand.hits.some(isVerb) && !cand.hits.some(isNominal)) break;
      if (cand.hits.some(isNominal)) {
        phraseTokens.push(cand);
        if (cand.hits.some(isNoun)) {
          const nextTok = parsed[j + 1];
          if (nextTok && nextTok.hits.some(isDet)) {
            phraseTokens.push(nextTok);
          }
          break;
        }
      }
    }

    if (phraseTokens.length) {
      let allMatch = true;
      for (const pTok of phraseTokens) {
        if (pTok.notes.some(n => !n.ok)) continue;
        const nomHits = pTok.hits.filter(isNominal);
        const isMascDatI = pTok.clean.endsWith('i') && nomHits.some(h => isNoun(h) && /^m/i.test(hitGen(h)));
      const isAdjGenIns = pTok.clean.endsWith('ins');
        const caseOk = nomHits.some(h => expectedCases.includes(hitCase(h))) || (expectedCases.includes('DAT') && isMascDatI) || (expectedCases.includes('GEN') && isAdjGenIns) || (expectedCases.includes('GEN') && nomHits.some(h => /gen/i.test((h.case_name || '') + ' ' + (hitGen(h) || ''))));
        if (!caseOk) {
          allMatch = false;
          const foundCases = [...new Set(nomHits.map(hitCase).filter(Boolean))].join('/') || 'unknown case';
          pTok.notes.push({
            ok: false,
            text: `${govLabel} requires ${expectedCases.join('/')} case, but "${pTok.raw}" is ${foundCases}`
          });
        }
      }
      if (allMatch) {
        tok.notes.push({ ok: true, text: `${govLabel} governs ${expectedCases.join('/')} case properly` });
      }
    } else if (reqCases) {
      tok.notes.push({ ok: true, text: `Preposition "${tok.raw}" (${reqCases.join('/')})` });
    }
  }

  // 4. Noun Phrase Agreement Pass (Determiner / Adjective + Noun)
  for (let i = 0; i < parsed.length; i++) {
    const cur = parsed[i];
    if (cur.notes.some(n => !n.ok)) continue;

    const modHits = cur.hits.filter(h => isAdj(h) || isDet(h));
    if (!modHits.length) continue;
    if (cur.hits.some(isNoun) && !cur.hits.some(isAdj)) continue;

    const searchOffsets = isSkaldic ? [-2, -1, 1, 2, 3] : [-1, 1, 2];
    let headNoun = null;
    for (const off of searchOffsets) {
      const cand = parsed[i + off];
      if (cand && cand.hits.some(isNoun)) {
        headNoun = cand;
        break;
      }
    }

    if (!headNoun) continue;

    const nounHits = headNoun.hits.filter(isNoun);
    const agreement = modHits.find(m =>
      nounHits.some(n =>
        (!hitCase(m) || !hitCase(n) || hitCase(m) === hitCase(n)) &&
        (!hitNum(m) || !hitNum(n) || hitNum(m) === hitNum(n)) &&
        (!hitGen(m) || !hitGen(n) || hitGen(m) === hitGen(n))
      )
    );

    if (agreement) {
      const desc = [hitCase(agreement), hitNum(agreement), hitGen(agreement)].filter(Boolean).join(' ');
      cur.notes.push({
        ok: true,
        text: `Agrees with "${headNoun.raw}" (${desc || 'valid inflection'})`
      });
    } else {
      const mDesc = [...new Set(modHits.map(m => `${hitCase(m)} ${hitNum(m)} ${hitGen(m)}`.trim()))].join(' or ');
      const nDesc = [...new Set(nounHits.map(n => `${hitCase(n)} ${hitNum(n)} ${hitGen(n)}`.trim()))].join(' or ');
      cur.notes.push({
        ok: false,
        text: `Agreement mismatch: "${cur.raw}" (${mDesc}) does not match "${headNoun.raw}" (${nDesc})`
      });
    }
  }

  // 4B. Subject-Verb Person & Number Agreement Pass
  const PRON_PN = {
    'ek': ['1', 'SG'], 'þú': ['2', 'SG'], 'hann': ['3', 'SG'], 'hon': ['3', 'SG'], 'hún': ['3', 'SG'], 'þat': ['3', 'SG'],
    'vit': ['1', 'PL'], 'vér': ['1', 'PL'], 'þit': ['2', 'PL'], 'þér': ['2', 'PL'], 'þeir': ['3', 'PL'], 'þær': ['3', 'PL'], 'þau': ['3', 'PL']
  };
  const parseVerbPN = (h) => {
    const zd = (h.zorga_def || '').toUpperCase();
    const pnMatches = [...zd.matchAll(/\b([123])(SG|PL)\b/g)];
    const pairs = pnMatches.map(m => ({ per: m[1], num: m[2] }));
    if (!pairs.length) {
      const num = hitNum(h) || (/\bPL\b/.test(zd) ? 'PL' : (/\bSG\b/.test(zd) ? 'SG' : ''));
      const perM = zd.match(/\b([123])\b/);
      pairs.push({ per: perM ? perM[1] : '', num });
    }
    const isInfOnly = /\bINF\b/.test(zd) && !/\b(?:IND|SUBJ|IMP|PRES|PAST)\b/.test(zd);
    const isPartOnly = /\b(?:PP|PART)\b/.test(zd) && !/\b[123](?:SG|PL)\b/.test(zd);
    return { pairs, isInfOnly, isPartOnly };
  };

  for (let i = 0; i < parsed.length; i++) {
    const vTok = parsed[i];
    if (!vTok.hits.length) continue;
    const verbHits = vTok.hits.filter(isVerb);
    if (!verbHits.length || vTok.hits.some(isNominal)) continue;

    let subjTok = null;
    for (const off of [-1, -2, -3, 1, 2]) {
      const cand = parsed[i + off];
      if (!cand) continue;
      if (CONJ_ADV.has(cand.clean) || PREP_GOV[cand.clean]) break;
      if (PRON_PN[cand.clean] || cand.hits.some(h => isNominal(h) && hitCase(h) === 'NOM')) {
        subjTok = cand;
        break;
      }
    }
    if (!subjTok) continue;

    let expPer = '3', expNum = '';
    if (PRON_PN[subjTok.clean]) {
      [expPer, expNum] = PRON_PN[subjTok.clean];
    } else {
      const nomHits = subjTok.hits.filter(h => isNominal(h) && hitCase(h) === 'NOM');
      const nums = [...new Set(nomHits.map(hitNum).filter(Boolean))];
      if (nums.length === 1) expNum = nums[0];
    }
    if (!expNum) continue;

    const finiteHits = verbHits.map(parseVerbPN).filter(p => !p.isPartOnly);
    if (!finiteHits.length) continue;

    const agrees = finiteHits.some(p => {
        if (p.infOnly && !(p.pairs && p.pairs.length)) return false;
      return p.pairs.some(pr => (!pr.num || pr.num.replace(/^\?/, '') === expNum) && (!pr.per || pr.per.replace(/^\?/, '') === expPer));
    });

    if (agrees) {
      vTok.notes.push({ ok: true, text: `Agrees with subject "${subjTok.raw}" (${expPer}${expNum})` });
    } else {
      const found = [...new Set(finiteHits.flatMap(p => p.isInfOnly ? ['INF'] : p.pairs.map(pr => `${pr.per || '?'}${pr.num || '?'}`)))].join('/');
      vTok.notes.push({ ok: false, text: `Subject-verb mismatch: "${subjTok.raw}" (${expPer}${expNum}) vs "${vTok.raw}" (${found})` });
    }
  }

  // 4C. Umlaut & Stem-Shift Mutation Validator (u-umlaut & i-umlaut)
  const stripAcc = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (let i = 0; i < parsed.length; i++) {
    const tok = parsed[i];
    if (!tok.hits.length) continue;
    const top = tok.hits[0];
    const hw = (top.headword || '').toLowerCase();
    const form = tok.clean;
    if (!hw || hw === form) continue;

    if (/(?:um|u|unni|unum)$/.test(form) && /a[^aeiouyáéíóúýæøǫœ]*$/.test(hw)) {
      const stemA = hw.replace(/a([^aeiouyáéíóúýæøǫœ]*)$/, 'ǫ$1');
      if (form.includes('a') && !form.includes('ǫ') && stripAcc(form).startsWith(stripAcc(stemA.slice(0, -1)))) {
        tok.notes.push({ ok: false, text: `Missing u-umlaut shift (a → ǫ before -u): expected "${stemA}..."` });
      } else if (form.includes('ǫ')) {
        tok.notes.push({ ok: true, text: `Valid u-umlaut stem shift (a → ǫ)` });
      }
    }

    if (isVerb(top) && /(?:r|ð|t|st)$/.test(form)) {
      const zd = (top.zorga_def || '').toUpperCase();
      if (/\b[23]SG\b/.test(zd) && /\bPRES\b/.test(zd)) {
        const iPairs = [['jó', 'ý'], ['jú', 'ý'], ['á', 'æ'], ['ó', 'œ'], ['ú', 'ý'], ['a', 'e'], ['o', 'ø'], ['u', 'y']];
        for (const [unmut, mut] of iPairs) {
          if (hw.includes(unmut) && form.includes(mut) && !form.includes(unmut)) {
            tok.notes.push({ ok: true, text: `Valid i-umlaut stem shift (${unmut} → ${mut})` });
            break;
          }
        }
      }
    }
  }

  // 4D. Copula / Linking Verb Predicate Adjective & Participle Agreement Pass
  const COPULA_FORMS = new Set(['er', 'eru', 'em', 'ert', 'erum', 'eruð', 'var', 'vart', 'váru', 'várum', 'váruð', 'verðr', 'verða', 'varð', 'urðu', 'sé', 'sért', 'séum', 'séuð', 'séu', 'væri', 'værir', 'værim', 'værið', 'væru']);
  const inferFormGenders = (tok, h) => {
    const gs = new Set();
    const gRaw = (h.gender || '').toLowerCase();
    for (const part of gRaw.split(/[^a-z]+/)) {
      if (['m', 'f', 'n'].includes(part)) gs.add(part);
      if (gs.size === 3 && isAdj(h)) { const w = tok.clean; if (/(tt|it|at|t)$/.test(w)) { gs.clear(); gs.add('n'); } else if (/(r|nn|ll)$/.test(w)) { gs.clear(); gs.add('m'); } else if (w !== (h.headword || '').toLowerCase()) { gs.clear(); gs.add('f'); } }
    }
    const zd = (h.zorga_def || '').toLowerCase();
    if (/(?:^|[^a-z])(?:neut|n\.)(?:$|[^a-z])/.test(zd)) gs.add('n');
    if (/(?:^|[^a-z])(?:fem|f\.)(?:$|[^a-z])/.test(zd)) gs.add('f');
    if (/(?:^|[^a-z])(?:masc|m\.)(?:$|[^a-z])/.test(zd)) gs.add('m');
    if (isAdj(h) || /\bpp\b/.test(zd)) {
      if (/(?:tt|it|at|rt|lt|nt|st|kt|gt|pt|ðt|dt)$/.test(tok.clean)) gs.add('n');
    }
    return gs;
  };

  for (let i = 1; i < parsed.length - 1; i++) {
    const cop = parsed[i];
    if (!COPULA_FORMS.has(cop.clean)) continue;
    const subj = parsed[i - 1];
    const pred = parsed[i + 1];
    if (!subj.hits.length || !pred.hits.length) continue;

    const isNomHit = (h) => hitCase(h) === 'NOM' || /\bNOM\b/i.test(h.zorga_def || '');
    const subjNom = subj.hits.filter(h => isNominal(h) && !/\b(ACC|DAT|GEN)\b/i.test(h.case_name || ''));
    const predAdj = pred.hits.filter(h => (isAdj(h) || /\bpp\b/i.test(h.zorga_def || '')) && isNomHit(h));
    if (!subjNom.length || !predAdj.length) continue;

    const sGens = new Set();
    const sNums = new Set();
    subjNom.forEach(h => {
      inferFormGenders(subj, h).forEach(g => sGens.add(g));
      const n = hitNum(h);
      if (n) sNums.add(n);
    });

    const pGens = new Set();
    const pNums = new Set();
    predAdj.forEach(h => {
      inferFormGenders(pred, h).forEach(g => pGens.add(g));
      const n = hitNum(h);
      if (n) pNums.add(n);
    });

    const genMatch = !sGens.size || !pGens.size || [...sGens].some(g => pGens.has(g));
    const numMatch = !sNums.size || !pNums.size || [...sNums].some(n => pNums.has(n));

    if (genMatch && numMatch) {
      pred.notes.push({ ok: true, text: `Predicate agrees with "${subj.raw}" (${[...sGens].join('/') || '?'} ${[...sNums].join('/') || '?'})` });
    } else {
      pred.notes.push({ ok: false, text: `Predicate mismatch: "${subj.raw}" (${[...sGens].join('/') || '?'} ${[...sNums].join('/') || '?'}) vs "${pred.raw}" (${[...pGens].join('/') || '?'} ${[...pNums].join('/') || '?'})` });
    }
  }

  // 5. Finalize Validated Notes for Clean Tokens
  for (const tok of parsed) {
    if (!tok.notes.length && tok.hits.length) {
      const top = tok.hits[0];
      const meta = [top.pos, top.case_name, top.number, top.gender].filter(Boolean).join(' · ');
      tok.notes.push({
        ok: true,
        text: `${top.headword || tok.raw}${meta ? ' (' + meta + ')' : ''}`
      });
    }
  }

  return parsed;
}

window.GRAM_MODE = window.GRAM_MODE || 'standard';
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
    const isCraftable = allOk && topHit.headword && topHit.headword.includes(' + ');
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
