(function () {
  var style = 'long';
  var RUNES = [
    { lb: 'ᚠ', st: 'ᚠ', name: 'fé',      val: 'f, v' },
    { lb: 'ᚢ', st: 'ᚢ', name: 'úr',      val: 'u, o, y, ø' },
    { lb: 'ᚦ', st: 'ᚦ', name: 'þurs',    val: 'þ, ð' },
    { lb: 'ᚬ', st: 'ᚭ', name: 'óss',     val: 'ą, o' },
    { lb: 'ᚱ', st: 'ᚱ', name: 'reið',    val: 'r' },
    { lb: 'ᚴ', st: 'ᚴ', name: 'kaun',    val: 'k, g' },
    { lb: 'ᚼ', st: 'ᚽ', name: 'hagall',  val: 'h' },
    { lb: 'ᚾ', st: 'ᚿ', name: 'nauðr',   val: 'n' },
    { lb: 'ᛁ', st: 'ᛁ', name: 'íss',     val: 'i, e, j' },
    { lb: 'ᛅ', st: 'ᛆ', name: 'ár',      val: 'a, æ, ǫ' },
    { lb: 'ᛋ', st: 'ᛌ', name: 'sól',     val: 's' },
    { lb: 'ᛏ', st: 'ᛐ', name: 'týr',     val: 't, d' },
    { lb: 'ᛒ', st: 'ᛓ', name: 'bjarkan', val: 'b, p' },
    { lb: 'ᛘ', st: 'ᛙ', name: 'maðr',    val: 'm' },
    { lb: 'ᛚ', st: 'ᛚ', name: 'lǫgr',    val: 'l' },
    { lb: 'ᛦ', st: 'ᛧ', name: 'ýr',      val: 'ʀ' }
  ];

  function toRunes(txt, mode) {
    var s = (txt || '').toLowerCase();
    var m = mode === 'short' ? {
      'f':'ᚠ','v':'ᚠ','u':'ᚢ','ú':'ᚢ','o':'ᚢ','ó':'ᚢ','y':'ᚢ','ý':'ᚢ','ø':'ᚢ','œ':'ᚢ',
      'þ':'ᚦ','ð':'ᚦ','ą':'ᚭ','ǫ':'ᛆ','r':'ᚱ','k':'ᚴ','g':'ᚴ','q':'ᚴ','c':'ᚴ','x':'ᚴᛌ',
      'h':'ᚽ','n':'ᚿ','i':'ᛁ','í':'ᛁ','e':'ᛁ','é':'ᛁ','j':'ᛁ','a':'ᛆ','á':'ᛆ','æ':'ᛆ',
      's':'ᛌ','z':'ᛌ','t':'ᛐ','d':'ᛐ','b':'ᛓ','p':'ᛓ','m':'ᛙ','l':'ᛚ','ʀ':'ᛧ','w':'ᚢ'
    } : {
      'f':'ᚠ','v':'ᚠ','u':'ᚢ','ú':'ᚢ','o':'ᚢ','ó':'ᚢ','y':'ᚢ','ý':'ᚢ','ø':'ᚢ','œ':'ᚢ',
      'þ':'ᚦ','ð':'ᚦ','ą':'ᚬ','ǫ':'ᛅ','r':'ᚱ','k':'ᚴ','g':'ᚴ','q':'ᚴ','c':'ᚴ','x':'ᚴᛋ',
      'h':'ᚼ','n':'ᚾ','i':'ᛁ','í':'ᛁ','e':'ᛁ','é':'ᛁ','j':'ᛁ','a':'ᛅ','á':'ᛅ','æ':'ᛅ',
      's':'ᛋ','z':'ᛋ','t':'ᛏ','d':'ᛏ','b':'ᛒ','p':'ᛒ','m':'ᛘ','l':'ᛚ','ʀ':'ᛦ','w':'ᚢ'
    };
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === ' ') { out += ' '; continue; }
      if (m[ch]) { out += m[ch]; continue; }
      for (var k = 0; k < RUNES.length; k++) {
        if (ch === RUNES.at(k).lb || ch === RUNES.at(k).st) {
          out += (mode === 'short' ? RUNES.at(k).st : RUNES.at(k).lb);
          break;
        }
      }
    }
    return out;
  }

  function ensureUI() {
    var ov = document.getElementById('futharkFreshOverlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'futharkFreshOverlay';
    ov.style.cssText = 'display:none;position:fixed;inset:0;z-index:99999;background:#140b05;color:#f5e6c8;flex-direction:column;justify-content:space-between;overflow-y:auto;padding:14px;box-sizing:border-box;font-family:inherit;';
    ov.innerHTML = ''
      + '<div>'
      + '  <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:1px solid #5c3f21;margin-bottom:10px;">'
      + '    <strong style="color:#f4d28c;font-size:19px;">Younger Fuþark</strong>'
      + '    <button type="button" id="fuFreshClose" style="padding:6px 14px;border-radius:8px;border:1px solid #d6b87a;background:#2b180b;color:#f4d28c;font-size:14px;font-weight:bold;cursor:pointer;">← Home</button>'
      + '  </div>'
      + '  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">'
      + '    <span style="color:#e6be73;font-size:14px;font-weight:bold;">Younger Futhark (16 Runes)</span>'
      + '    <button type="button" id="fuClearAll" style="width:28px;height:28px;border-radius:6px;border:1px solid #5c3f21;background:#1c1008;color:#d6b87a;font-size:13px;cursor:pointer;">✕</button>'
      + '  </div>'
      + '  <div style="position:relative;margin-bottom:8px;">'
      + '    <input id="fuFreshInput" type="text" placeholder="Type Old Norse or tap runes below..." style="width:100%;box-sizing:border-box;padding:10px 38px 10px 11px;border-radius:8px;border:1px solid #5c3f21;background:#1a0e07;color:#f5e6c8;font-size:14px;" />'
      + '    <button type="button" id="fuBackspace" style="position:absolute;right:8px;top:50%;transform:translateY(-50%);border:none;background:transparent;color:#d6b87a;font-size:16px;cursor:pointer;">⌫</button>'
      + '  </div>'
      + '  <div id="fuRuneOut" style="min-height:46px;padding:11px 12px;border-radius:8px;border:1px solid #5c3f21;background:#1a0e07;color:#f4d28c;font-size:21px;letter-spacing:2px;word-break:break-word;margin-bottom:14px;">ᚠᚢᚦᚬᚱᚴ ᚼᚾᛁᛅᛋ ᛏᛒᛘᛚᛦ</div>'
      + '</div>'
      + '<div style="display:flex;gap:8px;margin:10px 0 12px 0;">'
      + '  <button type="button" id="fuBtnLong" style="flex:1;padding:10px 6px;border-radius:8px;border:1px solid #d6b87a;background:#3a2310;color:#f4d28c;font-size:14px;font-weight:bold;cursor:pointer;">Long-Branch</button>'
      + '  <button type="button" id="fuBtnShort" style="flex:1;padding:10px 6px;border-radius:8px;border:1px solid #5c3f21;background:#1c1008;color:#d6b87a;font-size:14px;font-weight:bold;cursor:pointer;">Short-Twig</button>'
      + '</div>'
      + '<div id="fuGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;"></div>';
    document.body.appendChild(ov);

    var grid = ov.querySelector('#fuGrid');
    grid.innerHTML = RUNES.map(function (r, idx) {
      return '<button type="button" data-idx="' + idx + '" class="fu-tile" style="background:#1c1008;border:1px solid #5c3f21;border-radius:8px;padding:8px 4px;text-align:center;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;">'
        + '<div style="font-size:18px;line-height:1.15;"><span style="color:#f4d28c;">' + r.lb + '</span> <span style="color:#8a6531;font-size:15px;">' + r.st + '</span></div>'
        + '<div style="font-size:13px;font-weight:bold;color:#e6be73;">' + r.name + '</div>'
        + '<div style="font-size:11px;color:#a88754;">' + r.val + '</div>'
        + '</button>';
    }).join('');

    function sync() {
      var inp = ov.querySelector('#fuFreshInput');
      var out = ov.querySelector('#fuRuneOut');
      var val = inp.value;
      out.textContent = val ? toRunes(val, style) : (style === 'short' ? 'ᚠᚢᚦᚭᚱᚴ ᚽᚿᛁᛆᛌ ᛐᛓᛙᛚᛧ' : 'ᚠᚢᚦᚬᚱᚴ ᚼᚾᛁᛅᛋ ᛏᛒᛘᛚᛦ');
    }

    function setStyle(m) {
      style = m;
      var bL = ov.querySelector('#fuBtnLong');
      var bS = ov.querySelector('#fuBtnShort');
      bL.style.borderColor = m === 'long' ? '#d6b87a' : '#5c3f21';
      bL.style.background = m === 'long' ? '#3a2310' : '#1c1008';
      bL.style.color = m === 'long' ? '#f4d28c' : '#d6b87a';
      bS.style.borderColor = m === 'short' ? '#d6b87a' : '#5c3f21';
      bS.style.background = m === 'short' ? '#3a2310' : '#1c1008';
      bS.style.color = m === 'short' ? '#f4d28c' : '#d6b87a';
      sync();
    }

    ov.querySelector('#fuFreshClose').onclick = function () { ov.style.display = 'none'; };
    ov.querySelector('#fuBtnLong').onclick = function () { setStyle('long'); };
    ov.querySelector('#fuBtnShort').onclick = function () { setStyle('short'); };
    ov.querySelector('#fuFreshInput').oninput = sync;
    ov.querySelector('#fuClearAll').onclick = function () {
      ov.querySelector('#fuFreshInput').value = '';
      sync();
    };
    ov.querySelector('#fuBackspace').onclick = function () {
      var inp = ov.querySelector('#fuFreshInput');
      inp.value = inp.value.slice(0, -1);
      sync();
    };
    ov.querySelectorAll('.fu-tile').forEach(function (tile) {
      tile.onclick = function () {
        var r = RUNES.at(Number(tile.getAttribute('data-idx')));
        var inp = ov.querySelector('#fuFreshInput');
        inp.value += (style === 'short' ? r.st : r.lb);
        sync();
      };
    });
    return ov;
  }

  window.openFutharkFresh = function () {
    var ov = ensureUI();
    ov.style.display = 'flex';
  };
})();
