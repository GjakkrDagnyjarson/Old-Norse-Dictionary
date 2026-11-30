(function () {
  var meter = 'dróttkvætt';
  function ensureUI() {
    var ov = document.getElementById('skaldicFreshOverlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'skaldicFreshOverlay';
    ov.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:#140b05;color:#f5e6c8;flex-direction:column;overflow-y:auto;padding:14px;box-sizing:border-box;font-family:inherit;';
    ov.innerHTML = ''
      + '<div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:1px solid #5c3f21;margin-bottom:10px;">'
      + '  <strong style="color:#f4d28c;font-size:18px;">Skáldic Meter</strong>'
      + '  <button type="button" id="skFreshClose" style="padding:6px 14px;border-radius:8px;border:1px solid #d6b87a;background:#2b180b;color:#f4d28c;font-size:14px;font-weight:bold;cursor:pointer;">← Home</button>'
      + '</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;">'
      + '  <button type="button" data-m="dróttkvætt" class="sk-m-btn" style="flex:1 1 30%;padding:8px 4px;border-radius:8px;border:1px solid #d6b87a;background:#3a2310;color:#f4d28c;font-size:12px;font-weight:bold;cursor:pointer;">Dróttkvætt</button>'
      + '  <button type="button" data-m="fornyrðislag" class="sk-m-btn" style="flex:1 1 30%;padding:8px 4px;border-radius:8px;border:1px solid #5c3f21;background:#1c1008;color:#d6b87a;font-size:12px;font-weight:bold;cursor:pointer;">Fornyrðislag</button>'
      + '  <button type="button" data-m="ljóðaháttr" class="sk-m-btn" style="flex:1 1 30%;padding:8px 4px;border-radius:8px;border:1px solid #5c3f21;background:#1c1008;color:#d6b87a;font-size:12px;font-weight:bold;cursor:pointer;">Ljóðaháttr</button>'
      + '  <button type="button" data-m="flyting" class="sk-m-btn" style="flex:1 1 45%;padding:8px 4px;border-radius:8px;border:1px solid #5c3f21;background:#1c1008;color:#d6b87a;font-size:12px;font-weight:bold;cursor:pointer;">Flyting (Senna)</button>'
      + '  <button type="button" data-m="gamanvísa" class="sk-m-btn" style="flex:1 1 45%;padding:8px 4px;border-radius:8px;border:1px solid #5c3f21;background:#1c1008;color:#d6b87a;font-size:12px;font-weight:bold;cursor:pointer;">Gamanvísa</button>'
      + '</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">'
      + '  <button type="button" data-s="drott" class="sk-s-btn" style="padding:5px 9px;border-radius:6px;border:1px solid #5c3f21;background:#241409;color:#d6b87a;font-size:11px;cursor:pointer;">Sample: Egill (Dróttkvætt)</button>'
      + '  <button type="button" data-s="forn" class="sk-s-btn" style="padding:5px 9px;border-radius:6px;border:1px solid #5c3f21;background:#241409;color:#d6b87a;font-size:11px;cursor:pointer;">Sample: Vǫluspá (Fornyrðislag)</button>'
      + '  <button type="button" data-s="ljod" class="sk-s-btn" style="padding:5px 9px;border-radius:6px;border:1px solid #5c3f21;background:#241409;color:#d6b87a;font-size:11px;cursor:pointer;">Sample: Hávamál (Ljóðaháttr)</button>'
      + '  <button type="button" data-s="flyt" class="sk-s-btn" style="padding:5px 9px;border-radius:6px;border:1px solid #5c3f21;background:#241409;color:#d6b87a;font-size:11px;cursor:pointer;">Sample: Lokasenna (Flyting)</button>'
      + '  <button type="button" data-s="gaman" class="sk-s-btn" style="padding:5px 9px;border-radius:6px;border:1px solid #5c3f21;background:#241409;color:#d6b87a;font-size:11px;cursor:pointer;">Sample: Haraldr (Gamanvísa)</button>'
      + '</div>'
      + '<textarea id="skFreshInput" rows="4" placeholder="Enter Old Norse verse lines..." style="width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #8a6531;background:#1a0e07;color:#f5e6c8;font-size:15px;line-height:1.45;margin-bottom:10px;"></textarea>'
      + '<div id="skFreshOut" style="display:flex;flex-direction:column;gap:8px;padding-bottom:24px;"></div>';
    document.body.appendChild(ov);
    ov.querySelector('#skFreshClose').onclick = function () { ov.style.display = 'none'; };
    ov.querySelector('#skFreshInput').oninput = scan;
    ov.querySelectorAll('.sk-m-btn').forEach(function (b) {
      b.onclick = function () { setMeter(b.getAttribute('data-m')); };
    });
    ov.querySelectorAll('.sk-s-btn').forEach(function (b) {
      b.onclick = function () { loadSample(b.getAttribute('data-s')); };
    });
    return ov;
  }

  function setMeter(m) {
    meter = m;
    var ov = ensureUI();
    ov.querySelectorAll('.sk-m-btn').forEach(function (b) {
      var on = b.getAttribute('data-m') === m;
      b.style.borderColor = on ? '#d6b87a' : '#5c3f21';
      b.style.background = on ? '#3a2310' : '#1c1008';
      b.style.color = on ? '#f4d28c' : '#d6b87a';
    });
    scan();
  }
  function loadSample(kind) {
    var ov = ensureUI();
    var box = ov.querySelector('#skFreshInput');
    if (kind === 'forn') {
      box.value = "Ár var alda\nþar er Ymir byggði\nvara sandr né sær\nné svalar unnir";
      setMeter('fornyrðislag');
    } else if (kind === 'ljod') {
      box.value = "Deyr fé,\ndeyja frændr,\ndeyr sjalfr it sama";
      setMeter('ljóðaháttr');
    } else if (kind === 'flyt') {
      box.value = "Þegi þú, Þórr!\nþess skaltu aldri\nítar ósvinnir of geta";
      setMeter('flyting');
    } else if (kind === 'gaman') {
      box.value = "Sneið ek af Svíum\nsverði roðnu\nblóðugt benja\nbráð hrafni til";
      setMeter('gamanvísa');
    } else {
      box.value = "Þat mælti mín móðir,\nat mér skyldi kaupa\nfley ok fagrar árar,\nfara á brott með víkingum";
      setMeter('dróttkvætt');
    }
  }
  function scan() {
    var ov = ensureUI();
    var box = ov.querySelector('#skFreshInput');
    var out = ov.querySelector('#skFreshOut');
    var lines = box.value.trim().split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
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
    out.innerHTML = lines.map(function (line, idx) {
      var words = line.split(/\s+/).filter(Boolean);
      var syl = (line.toLowerCase().match(/(?:au|ei|ey|[aeiouyáéíóúýæøǫœ])/g) || []).length;
      var odd = (idx % 2 === 0);
      var fullLjod = ((meter === 'ljóðaháttr' || meter === 'flyting') && idx % 3 === 2);
      var tgt = (meter === 'dróttkvætt' || meter === 'gamanvísa') ? '6' : (meter === 'fornyrðislag' ? '4–5' : (fullLjod ? '5–7' : '4'));
      var ok = (meter === 'dróttkvætt' || meter === 'gamanvísa') ? (syl >= 6 && syl <= 7) : (meter === 'fornyrðislag' ? (syl >= 4 && syl <= 6) : (fullLjod ? (syl >= 5 && syl <= 8) : (syl >= 3 && syl <= 5)));
      var ok = (meter === 'dróttkvætt' || meter === 'gamanvísa') ? (syl >= 6 && syl <= 7) : (meter === 'fornyrðislag' ? (syl >= 4 && syl <= 6) : (fullLjod ? (syl >= 5 && syl <= 8) : (syl >= 3 && syl <= 5)));
      if (fullLjod) {
        var ks = words.map(aKey).filter(Boolean);
        for (var i = 0; i < ks.length; i++) {
          if (ks.filter(function (x) { return x === ks.at(i); }).length >= 2) {
            allit = 'Self-allit (' + (ks.at(i) === 'VOWEL' ? 'vowel' : ks.at(i) + '-') + ')';
            break;
          }
        }
        if (!allit) allit = 'No self-allit';
      } else {
        var pIdx = odd ? idx + 1 : idx - 1;
        if (pIdx >= 0 && pIdx < lines.length) {
          var k1 = words.map(aKey).filter(Boolean);
          var k2 = lines.slice(pIdx, pIdx + 1).join('').split(/\s+/).map(aKey).filter(Boolean);
          var sh = k1.filter(function (k) { return k2.indexOf(k) !== -1; });
          allit = sh.length ? ('Allit: ' + (sh.at(0) === 'VOWEL' ? 'vowel' : sh.at(0) + '-')) : 'No allit';
        } else {
          allit = 'Add pair line';
        }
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
      var tag = (meter === 'dróttkvætt' || meter === 'gamanvísa') ? (odd ? ' · Odd (stuðlar + skot.)' : ' · Even (höfuðstafr + aðal.)') : '';
      return '<div style="background:#1c1008;border:1px solid #5c3f21;border-radius:8px;padding:9px 11px;font-size:13px;">'
        + '<div style="display:flex;justify-content:space-between;color:#f4d28c;font-weight:bold;"><span>' + line + '</span>'
        + '<span style="color:' + (ok ? '#7ed957' : '#e6be73') + '">' + syl + '/' + tgt + ' syl</span></div>'
        + '<div style="font-size:12px;color:#d6b87a;margin-top:4px;">' + allit + ' · Hending: ' + hTxt + tag + '</div></div>';
    }).join('');
  }
  window.openSkaldicFresh = function () {
    var ov = ensureUI();
    ov.style.display = 'flex';
    var box = ov.querySelector('#skFreshInput');
    if (!box.value.trim()) loadSample('drott');
    else scan();
  };
})();
