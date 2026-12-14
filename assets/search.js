/* 中国邮政邮票全集图录 · 关键词检索
   索引：assets/search-index.js（window.__STAMP_IDX）
   条目：[志号, 票名, 页面, 卡片id, 年份, 图名, 发行日期, 枚数] */
(function () {
  var IDX = window.__STAMP_IDX;
  if (!IDX || !IDX.items || !IDX.items.length) return;

  var MODS = IDX.mods || {};
  var ORDER = ['jite.html', 'wenge.html', 'jt.html', 'biannian.html', 'pu.html'];
  var ALIAS = {
    'jite.html': '老纪特 老纪特票 纪 特 纪念邮票 特种邮票',
    'wenge.html': '文革 文 文票 编号 编号票',
    'jt.html': 'jt J字头 T字头 纪念邮票 特种邮票',
    'biannian.html': '编年 编年票 年票 年份票',
    'pu.html': '普 普票 普通邮票 民居 长城 中国鸟 美丽中国 天安门'
  };
  var LIMIT = 60;

  /* 全角转半角 + 小写，保证 Ｊ１ / j1 都能命中 */
  function fold(s) {
    return String(s == null ? '' : s)
      .replace(/[\uFF01-\uFF5E]/g, function (c) {
        return String.fromCharCode(c.charCodeAt(0) - 0xFEE0);
      })
      .replace(/\u3000/g, ' ')
      .toLowerCase();
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function codeKey(s) { return fold(s).replace(/[\s.·]/g, ''); }

  var ITEMS = IDX.items.map(function (it, i) {
    var page = it[2] || '';
    return {
      i: i,
      code: it[0] || '',
      name: it[1] || '',
      page: page,
      cid: it[3] || '',
      year: it[4] || 0,
      titles: it[5] || '',
      date: it[6] || '',
      n: it[7] || 0,
      tags: it[8] || '',
      img: it[9] || '',
      mod: MODS[page] || '',
      ck: codeKey(it[0]),
      nf: fold(it[1]),
      tf: fold(it[5]),
      hay: fold([it[0], it[1], it[5], it[6], it[4], it[8], MODS[page], ALIAS[page]].join(' '))
    };
  });

  var COUNTS = {}, TOTN = 0;
  ITEMS.forEach(function (it) {
    COUNTS[it.page] = (COUNTS[it.page] || 0) + 1;
    TOTN += it.n;
  });

  /* ---------- 语义联想词库 ---------- */
  var SYN = window.__STAMP_SYN || [];
  // 查询命中的联想组 → { words:[联想词], from:[命中词] }
  function associations(qf, toks) {
    var found = [], add = [], from = [], g, i, w, wf, hit;
    for (g = 0; g < SYN.length; g++) {
      hit = false;
      for (i = 0; i < SYN[g].length; i++) {
        wf = fold(SYN[g][i]);
        if (qf === wf || qf.indexOf(wf) > -1 || wf.indexOf(qf) > -1) {
          from.push(SYN[g][i]);
          hit = true;
        } else if (toks.indexOf(wf) > -1) {
          from.push(SYN[g][i]);
          hit = true;
        }
      }
      if (hit) {
        for (i = 0; i < SYN[g].length; i++) {
          w = SYN[g][i];
          if (add.indexOf(w) < 0) add.push(w);
        }
        found.push(SYN[g]);
      }
    }
    // 只保留不同于查询词的联想词
    var out = add.filter(function (w) {
      var wf = fold(w);
      return qf !== wf && qf.indexOf(wf) < 0 && wf.indexOf(qf) < 0;
    });
    return { words: out, from: from, groups: found };
  }

  /* ---------- 打分 ---------- */
  function baseScore(it, qf, qk, toks) {
    var j, t, s = 0;
    for (j = 0; j < toks.length; j++) {
      t = toks[j];
      if (it.hay.indexOf(t) < 0 && it.ck.indexOf(codeKey(t)) < 0) return 0;
    }
    if (it.ck === qk) s = 1400;
    else if (qk && it.ck.indexOf(qk) === 0) s = 900;
    else if (qk && it.ck.indexOf(qk) > 0) s = 700;

    var pn = it.nf.indexOf(qf);
    if (pn === 0) s = Math.max(s, 1250);
    else if (pn > 0) s = Math.max(s, 640 - Math.min(pn, 80) * 2);
    else if (it.nf.indexOf(toks[0]) === 0) s = Math.max(s, 480);

    if (it.tf.indexOf(qf) > -1) s = Math.max(s, 400);
    if (String(it.year) === qk) s = Math.max(s, 460);
    return s;
  }
  // 返回 {s, via}：via 为命中的联想词（空表示直接命中）
  function scoreOf(it, qf, qk, toks, assoc) {
    var s = baseScore(it, qf, qk, toks);
    if (s) return { s: s, via: '' };
    if (!assoc || !assoc.words.length) return { s: 0, via: '' };
    // 联想匹配：命中任一同义词即算，分数低于直接命中
    var best = 0, via = '';
    for (var i = 0; i < assoc.words.length; i++) {
      var wf = fold(assoc.words[i]);
      if (it.nf.indexOf(wf) > -1) {
        if (wf.length > best) { best = wf.length; via = assoc.words[i]; }
      } else if (it.tf.indexOf(wf) > -1) {
        if (260 > best) { best = 260; via = assoc.words[i]; }
      } else if (it.hay.indexOf(wf) > -1) {
        if (120 > best) { best = 120; via = assoc.words[i]; }
      }
    }
    if (!best) return { s: 0, via: '' };
    return { s: 300 + best, via: via };
  }

  /* ---------- 高亮 ---------- */
  function mark(text, qf) {
    text = String(text || '');
    if (!qf) return esc(text);
    var lt = text.toLowerCase(), out = '', pos = 0, k;
    while ((k = lt.indexOf(qf, pos)) > -1) {
      out += esc(text.slice(pos, k)) + '<mark>' + esc(text.slice(k, k + qf.length)) + '</mark>';
      pos = k + qf.length;
    }
    return out + esc(text.slice(pos));
  }
  function snip(it, qf) {
    var k = it.tf.indexOf(qf);
    if (k < 0) return '';
    var a = Math.max(0, k - 10), b = Math.min(it.titles.length, k + qf.length + 14);
    return '图名：' + (a > 0 ? '…' : '') + esc(it.titles.slice(a, b)) + (b < it.titles.length ? '…' : '');
  }

  /* ---------- DOM ---------- */
  var ICON = '<svg class="sico" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">' +
    '<circle cx="6.7" cy="6.7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
    '<path d="M10.2 10.2 14.2 14.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
    '</svg>';

  var dlg = document.createElement('div');
  dlg.id = 'srch';
  dlg.setAttribute('role', 'dialog');
  dlg.setAttribute('aria-modal', 'true');
  dlg.setAttribute('aria-label', '检索邮票');
  dlg.innerHTML =
    '<div class="srch-panel" role="document">' +
      '<div class="srch-bar">' +
        '<span class="srch-ico" aria-hidden="true">' +
          '<svg viewBox="0 0 16 16" width="15" height="15">' +
            '<circle cx="6.7" cy="6.7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.7"/>' +
            '<path d="M10.2 10.2 14.2 14.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' +
          '</svg></span>' +
        '<input id="srch-in" type="search" autocomplete="off" spellcheck="false" ' +
          'aria-label="检索关键词" placeholder="志号 / 票名 / 图名 / 年份，如 普5、长城、2014-20">' +
        '<button id="srch-x" type="button" aria-label="关闭检索">Esc</button>' +
      '</div>' +
      '<div class="srch-hint" id="srch-hint"></div>' +
      '<div class="srch-res" id="srch-res"></div>' +
      '<div class="srch-foot">' +
        '<span>↑↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span>' +
        '<span class="srch-src">共 ' + ITEMS.length + ' 套 · ' + TOTN + ' 枚</span>' +
      '</div>' +
    '</div>';
  document.body.appendChild(dlg);

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'sbtn';
  btn.id = 'srch-btn';
  btn.setAttribute('aria-label', '检索邮票（⌘K）');
  btn.innerHTML = ICON + '<em>检索</em><kbd>⌘K</kbd>';
  var bar = document.querySelector('.topbar');
  if (bar) bar.appendChild(btn); else dlg.parentNode.insertBefore(btn, dlg);

  var input = dlg.querySelector('#srch-in');
  var hint = dlg.querySelector('#srch-hint');
  var res = dlg.querySelector('#srch-res');
  var open = false, sel = -1, rows = [], timer = 0, flashT = 0, padTmp = '';

  /* hash 里的中文志号会被百分号编码，取 id 前先解码 */
  function hashId() {
    var h = (location.hash || '').slice(1);
    if (!h) return '';
    try { h = decodeURIComponent(h); } catch (e) {}
    return h;
  }

  /* ---------- 定位到卡片 ---------- */
  function land(cid) {
    var el = document.getElementById(cid || hashId());
    if (!el) return;
    var y = el.getBoundingClientRect().top + (window.pageYOffset || 0) - 130;
    window.scrollTo(0, Math.max(0, y));
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
    clearTimeout(flashT);
    flashT = setTimeout(function () { el.classList.remove('flash'); }, 2200);
    try { history.replaceState(null, '', '#' + el.id); } catch (e) {}
  }

  /* ---------- 渲染 ---------- */
  function emptyState() {
    hint.hidden = true;
    var h = '<div class="srch-mods">';
    ORDER.forEach(function (p) {
      if (!COUNTS[p]) return;
      h += '<a href="' + p + '"><b>' + COUNTS[p] + '</b>' + esc(MODS[p] || p) + '</a>';
    });
    h += '</div><div class="srch-empty">也可直接搜：长城 · 黄山 · 1998 · 未发行</div>';
    res.innerHTML = h;
    rows = []; sel = -1;
  }

  function render(q) {
    var qf = fold(q).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    if (!qf) { emptyState(); return; }
    hint.hidden = false;
    var qk = qf.replace(/[\s.·]/g, '');
    var toks = qf.split(' ').filter(Boolean);
    var assoc = associations(qf, toks);
    var hits = [], i, r;
    for (i = 0; i < ITEMS.length; i++) {
      r = scoreOf(ITEMS[i], qf, qk, toks, assoc);
      if (r.s > 0) hits.push([r.s, i, r.via]);
    }
    hits.sort(function (a, b) { return b[0] - a[0] || (a[2] ? 1 : 0) - (b[2] ? 1 : 0) || a[1] - b[1]; });

    if (!hits.length) {
      hint.textContent = '没有匹配的邮票' + (assoc.words.length ? '（已尝试联想 ' + assoc.words.slice(0, 8).join('、') + '）' : '');
      res.innerHTML = '<div class="srch-empty">没有找到“' + esc(q) + '”<br>' +
        '可试志号（普5、J1、2014-20）、票名（长城）、图名（黄山）或年份（1998）</div>';
      rows = []; sel = -1; return;
    }

    var top = hits.slice(0, LIMIT), h = '';
    var viaCnt = hits.filter(function (p) { return !!p[2]; }).length;
    var asTxt = assoc.words.length
      ? ' · 已联想「' + assoc.from.slice(0, 3).join('、') + '」→ ' + assoc.words.slice(0, 6).join('、') +
        (assoc.words.length > 6 ? '…' : '')
      : '';
    hint.textContent = '匹配 ' + hits.length + ' 套' + (viaCnt ? '（含 ' + viaCnt + ' 套联想）' : '') +
      (hits.length > LIMIT ? '，显示前 ' + LIMIT + ' 套' : '') + asTxt;
    top.forEach(function (p, k) {
      var it = ITEMS[p[1]], via = p[2] || '';
      var sn = (it.nf.indexOf(qf) < 0 && !via) ? snip(it, qf) : '';
      h += '<a class="sres' + (it.img ? '' : ' nothumb') + '" href="' + it.page + '#' + it.cid + '" data-k="' + k + '">' +
        (it.img ? '<span class="sthumb"><img src="' + esc(it.img) + '" alt="" width="56" height="42" ' +
          'loading="lazy" decoding="async" onerror="this.parentNode.style.visibility=\'hidden\'"></span>' : '') +
        '<b class="scode">' + mark(it.code, qf) + '</b>' +
        '<span class="stxt">' +
          '<span class="sname">' + mark(it.name, qf) + '</span>' +
          '<span class="smeta"><em>' + esc(it.mod) + '</em>' +
            (it.date || (it.year ? it.year + ' 年' : '')) +
            (it.n ? ' · 全套 ' + it.n + ' 枚' : '') +
            (via ? ' <i class="stag via">联想·' + esc(via) + '</i>' : '') +
            (it.tags ? ' <i class="stag' + (it.tags.indexOf('未发行') > -1 ? ' warn' : '') + '">' +
              esc(it.tags) + '</i>' : '') +
          '</span>' +
          (sn ? '<span class="ssnip">' + sn + '</span>' : '') +
        '</span></a>';
    });
    res.innerHTML = h;
    rows = Array.prototype.slice.call(res.querySelectorAll('.sres'));
    sel = -1;
    bind();
    res.scrollTop = 0;
  }

  function bind() {
    rows.forEach(function (a) {
      a.addEventListener('click', function (e) {
        var parts = (a.getAttribute('href') || '').split('#');
        var here = (location.pathname || '').split('/').pop() || 'index.html';
        close();
        if (parts[0] === here) {
          e.preventDefault();
          if (hashId() !== parts[1]) location.hash = parts[1];
          else land(parts[1]);
        }
      });
      a.addEventListener('mouseenter', function () {
        sel = +a.getAttribute('data-k');
        paint();
      });
    });
  }

  function paint() {
    rows.forEach(function (a, k) { a.classList.toggle('on', k === sel); });
  }

  function move(d) {
    if (!rows.length) return;
    sel = Math.max(0, Math.min(rows.length - 1, (sel < 0 ? (d > 0 ? 0 : rows.length - 1) : sel + d)));
    paint();
    var a = rows[sel];
    if (!a) return;
    var rb = res.getBoundingClientRect(), ar = a.getBoundingClientRect();
    if (ar.top < rb.top + 4) res.scrollTop -= (rb.top + 4 - ar.top);
    else if (ar.bottom > rb.bottom - 4) res.scrollTop += (ar.bottom - rb.bottom + 4);
  }

  function openPanel() {
    if (open) return;
    open = true;
    dlg.classList.add('on');
    var sw = window.innerWidth - document.documentElement.clientWidth;
    if (sw > 2) { padTmp = document.body.style.paddingRight; document.body.style.paddingRight = sw + 'px'; }
    document.body.style.overflow = 'hidden';
    input.value = '';
    input.placeholder = window.innerWidth < 560
      ? '志号 / 票名 / 图名 / 年份'
      : '志号 / 票名 / 图名 / 年份，如 普5、长城、2014-20';
    render('');
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
    setTimeout(function () { try { input.focus({ preventScroll: true }); } catch (e) {} }, 40);
  }

  function close() {
    if (!open) return;
    open = false;
    dlg.classList.remove('on');
    document.body.style.overflow = '';
    document.body.style.paddingRight = padTmp;
    padTmp = '';
    clearTimeout(timer);
    if (btn && btn.focus) { try { btn.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* ---------- 事件 ---------- */
  btn.addEventListener('click', openPanel);
  dlg.querySelector('#srch-x').addEventListener('click', close);
  dlg.addEventListener('mousedown', function (e) { if (e.target === dlg) close(); });

  input.addEventListener('input', function () {
    clearTimeout(timer);
    var v = input.value;
    timer = setTimeout(function () { render(v); }, 80);
  });

  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      var a = rows[sel > -1 ? sel : 0];
      if (a) a.click();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  });

  function lbOpen() {
    var lb = document.getElementById('lb');
    return !!lb && getComputedStyle(lb).display !== 'none';
  }

  document.addEventListener('keydown', function (e) {
    if (lbOpen()) return;
    if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
      e.preventDefault();
      open ? close() : openPanel();
      return;
    }
    if (e.key === 'Escape' && open) { e.preventDefault(); close(); return; }
    if (e.key === '/' && !open) {
      var t = e.target, tag = (t.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || t.isContentEditable) return;
      e.preventDefault();
      openPanel();
    }
  });

  /* 从检索结果跳进来：落到卡片并高亮 */
  function fromHash() {
    var h = hashId();
    if (!/^c-/.test(h)) return;
    setTimeout(function () { land(h); }, 60);
  }
  window.addEventListener('hashchange', function () {
    var h = hashId();
    if (/^c-/.test(h)) land(h);
  });
  window.addEventListener('load', function () {
    var h = hashId();
    if (/^c-/.test(h)) setTimeout(function () { land(h); }, 40);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fromHash);
  else fromHash();
})();
