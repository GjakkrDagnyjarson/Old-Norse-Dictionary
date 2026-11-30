(function(){
  var activeMeter = 'dróttkvætt';
  window.openSkaldicOverlay = function() {
    var ov = document.getElementById('skMeterOverlay');
    if (!ov) return;
    ov.style.display = 'flex';
    var box = document.getElementById('skVerseBox');
    if (box && !box.value.trim()) loadSkSample('drott');
    else scanSkaldicVerse();
  };
  window.closeSkaldicOverlay = function() {
    var ov = document.getElementById('skMeterOverlay');
    if (ov) ov.style.display = 'none';
  };
  window.selectSkMeter = function(m) {
    activeMeter = m;
    ['skBtnDrott','skBtnForn','skBtnLjod'].forEach(function(id) {
      var b = document.getElementById(id);
      if (!b) return;
      var on = (id === 'skBtnDrott' && m === 'dróttkvætt') || (id === 'skBtnForn' && m === 'fornyrðislag') || (id === 'skBtnLjod' && m === 'ljóðaháttr');
      b.style.borderColor = on ? '#d6b87a' : '#5c3f21';
      b.style.background = on ? '#3a2310' : '#1c1008';
      b.style.color = on ? '#f4d28c' : '#d6b87a';
    });
    scanSkaldicVerse();
  };
  window.loadSkSample = function(kind) {
    var box = document.getElementById('skVerseBox');
    if (!box) return;
    if (kind === 'forn') { box.value = "Ár var alda\nþar er Ymir byggði\nvara sandr né sær\nné svalar unnir"; selectSkMeter('fornyrðislag'); }
    else if (kind === 'ljod') { box.value = "Deyr fé,\ndeyja frændr,\ndeyr sjalfr it sama"; selectSkMeter('ljóðaháttr'); }
    else { box.value = "Þat mælti mín móðir,\nat mér skyldi kaupa\nfley ok fagrar árar,\nfara á brott með víkingum"; selectSkMeter('dróttkvætt'); }
  };
  window.scanSkaldicVerse = function() {
    var box = document.getElementById('skVerseBox'), out = document.getElementById('skScanOut');
    if (!box || !out) return;
    var lines = box.value.trim().split(/\r?\n/).map(function(s){return s.trim();}).filter(Boolean);
    var VOW = /^[aeiouyáéíóúýæøǫœ]/;
    function aKey(w) {
      var c = w.toLowerCase().replace(/^[^a-zðþæøǫœáéíóúý]+/g, '');
      if (!c) return '';
      if (VOW.test(c)) return 'VOWEL';
      if (/^(sk|sp|st)/.test(c)) return c.slice(0, 2);
      return c.charAt(0);
    }
    function rCore(w) {
      var c = w.toLowerCase().replace(/[^a-zðþæøǫœáéíóúý]/g, '');
      var res = c.match(/^[^aeiouyáéíóúýæøǫœ]*([aeiouyáéíóúýæøǫœ]+)([bcdfghjklmnpqrstvwxzðþ]+)/);
      if (!res) return null;
      var vv = res.slice(1, 2).join(''), cc = res.slice(2, 3).join('');
      return { v: vv, c: cc, full: vv + cc };
    }
    out.innerHTML = lines.map(function(line, idx) {
      var words = line.split(/\s+/).filter(Boolean);
      var syl = (line.toLowerCase().match(/(?:au|ei|ey|[aeiouyáéíóúýæøǫœ])/g) || []).length;
      var odd = (idx % 2 === 0), fullLjod = (activeMeter === 'ljóðaháttr' && idx % 3 === 2);
      var tgt = activeMeter === 'dróttkvætt' ? '6' : (activeMeter === 'fornyrðislag' ? '4–5' : (fullLjod ? '5–7' : '4'));
      var ok = activeMeter === 'dróttkvætt' ? (syl >= 6 && syl <= 7) : (activeMeter === 'fornyrðislag' ? (syl >= 4 && syl <= 6) : (fullLjod ? (syl >= 5 && syl <= 8) : (syl >= 3 && syl <= 5)));
      var allit = '';
      if (fullLjod) {
        var ks = words.map(aKey).filter(Boolean);
        for (var i = 0; i < ks.length; i++) {
          if (ks.filter(function(x){ return x === ks.at(i); }).length >= 2) { allit = 'Self-allit (' + (ks.at(i) === 'VOWEL' ? 'vowel' : ks.at(i) + '-') + ')'; break; }
        }
        if (!allit) allit = 'No self-allit';
      } else {
        var pIdx = odd ? idx + 1 : idx - 1;
        if (pIdx >= 0 && pIdx < lines.length) {
          var k1 = words.map(aKey).filter(Boolean), k2 = lines.slice(pIdx, pIdx + 1).join('').split(/\s+/).map(aKey).filter(Boolean);
          var sh = k1.filter(function(k){ return k2.indexOf(k) !== -1; });
          allit = sh.length ? ('Allit: ' + (sh.at(0) === 'VOWEL' ? 'vowel' : sh.at(0) + '-')) : 'No allit';
        } else { allit = 'Add pair line'; }
      }
      var rh = words.map(rCore).filter(Boolean), hTxt = 'none';
      for (var a = 0; a < rh.length; a++) {
        for (var b = a + 1; b < rh.length; b++) {
          if (rh.at(a).c === rh.at(b).c) {
            if (rh.at(a).v === rh.at(b).v) { hTxt = 'aðalhending (-' + rh.at(a).full + ')'; break; }
            else if (hTxt === 'none') { hTxt = 'skothending (-' + rh.at(a).full + ' / -' + rh.at(b).full + ')'; }
          }
        }
        if (hTxt.indexOf('aðalhending') === 0) break;
      }
      var tag = activeMeter === 'dróttkvætt' ? (odd ? ' · Odd (stuðlar + skot.)' : ' · Even (höfuðstafr + aðal.)') : '';
      return '<div style="background:#1c1008;border:1px solid #5c3f21;border-radius:8px;padding:9px 11px;font-size:13px;"><div style="display:flex;justify-content:space-between;color:#f4d28c;font-weight:bold;"><span>' + line + '</span><span style="color:' + (ok ? '#7ed957' : '#e6be73') + '">' + syl + '/' + tgt + ' syl</span></div><div style="font-size:12px;color:#d6b87a;margin-top:4px;">' + allit + ' · Hending: ' + hTxt + tag + '</div></div>';
    }).join('');
  };
  document.addEventListener('click', function(e) {
    var b = e.target && e.target.closest ? e.target.closest('#topMedBtn') : null;
    if (b) { e.preventDefault(); e.stopImmediatePropagation(); openSkaldicOverlay(); }
  }, true);
})();
