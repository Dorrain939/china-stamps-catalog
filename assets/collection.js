/* 中国邮政邮票全集图录 · 集邮记录 v2（新票 / 信销票 双计数）
   存储: localStorage['stamp_collection_v2'] = { "code::itemId": {n:新票, u:信销票} }
   清单: window.__COLLECTION_DATA  assets/collection-data.js
   索引: window.__STAMP_IDX       assets/search-index.js（仅集邮册页用，取票名/年份/日期/图） */
(function () {
  'use strict';
  var DATA = window.__COLLECTION_DATA;
  if (!DATA) return;

  var K2 = 'stamp_collection_v2', K1 = 'stamp_collection_v1', KMODE = 'stamp_rec_mode';
  var KEDIT = 'stamp_edit_mode'; // 编辑态，跨页共享（localStorage）
  var MODS = { 'jite.html': '老纪特', 'wenge.html': '文革时期', 'jt.html': 'J、T',
               'biannian.html': '编年票', 'pu.html': '普票' };
  var ORDER = ['jite.html', 'wenge.html', 'jt.html', 'biannian.html', 'pu.html'];
  var IS_BOOK = /(^|\s)mod-book(\s|$)/.test(document.body.className || '');

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function kOf(code, id) { return code + '::' + id; }

  /* ---------- 数据：v2 + 迁移旧版 v1 ---------- */
  function load() {
    var raw = null;
    try { raw = localStorage.getItem(K2); } catch (e) {}
    if (raw) { try { var o = JSON.parse(raw); if (o && typeof o === 'object') return o; } catch (e) {} }
    // 迁移旧版：单数字计为新票
    var v1 = {};
    try { v1 = JSON.parse(localStorage.getItem(K1) || '{}') || {}; } catch (e) {}
    var out = {};
    Object.keys(v1).forEach(function (k) {
      var v = v1[k];
      if (typeof v === 'number' && v > 0) out[k] = { n: v, u: 0 };
      else if (v && typeof v === 'object') {
        var n = v.n || 0, u = v.u || 0;
        if (n || u) out[k] = { n: n, u: u };
      }
    });
    try { localStorage.setItem(K2, JSON.stringify(out)); } catch (e) {}
    return out;
  }
  var OWN = load();
  var KT = 'stamp_collection_saved_at';
  function save() {
    try {
      localStorage.setItem(K2, JSON.stringify(OWN));
      try { localStorage.setItem(KT, String(Date.now())); } catch (e) {}
      paintSaveTime();
      return true;
    }
    catch (e) { alert('本地存储写入失败，可能空间不足。请用「导出备份」保存进度。'); return false; }
  }
  function paintSaveTime() {
    var el = document.getElementById('bk-savetime'); if (!el) return;
    var t = 0;
    try { t = Number(localStorage.getItem(KT) || 0); } catch (e) {}
    if (!t) { el.textContent = ''; return; }
    var d = new Date(t), p = function (n) { return n < 10 ? '0' + n : '' + n; };
    el.textContent = '已保存 ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function counts(code, id) {
    var v = OWN[kOf(code, id)];
    if (typeof v === 'number') return { n: v, u: 0 }; // 容忍旧格式
    return (v && typeof v === 'object') ? { n: v.n || 0, u: v.u || 0 } : { n: 0, u: 0 };
  }
  function owned(code, id) { var c = counts(code, id); return (c.n || 0) + (c.u || 0); }

  /* ---------- DOM 索引（刷新只更新受影响的行/徽标） ---------- */
  var rowIdx = {}, badgeIdx = {};
  function indexDOM() {
    rowIdx = {}; badgeIdx = {};
    [].forEach.call(document.querySelectorAll('.own-row[data-id][data-code]'), function (r) {
      var k = kOf(r.getAttribute('data-code'), r.getAttribute('data-id'));
      (rowIdx[k] || (rowIdx[k] = [])).push(r);
    });
    [].forEach.call(document.querySelectorAll('.own-badge[data-code]'), function (b) {
      var c = b.getAttribute('data-code');
      (badgeIdx[c] || (badgeIdx[c] = [])).push(b);
    });
  }
  function fmt(n) { return n > 0 ? String(n) : '—'; }
  function refreshKeys(keys) {
    var codes = {};
    keys.forEach(function (k) {
      codes[k.split('::')[0]] = 1;
      (rowIdx[k] || []).forEach(function (r) {
        var ct = counts(k.split('::')[0], k.slice(k.indexOf('::') + 2));
        var tot = ct.n + ct.u;
        var nn = r.querySelector('.oc-n'); if (nn) nn.textContent = fmt(ct.n);
        var uu = r.querySelector('.oc-u'); if (uu) uu.textContent = fmt(ct.u);
        r.classList.toggle('owned', tot > 0);
        r.classList.toggle('miss', tot <= 0);
        var mn = r.querySelector('[data-act="n-"]'); if (mn) mn.disabled = ct.n <= 0;
        var mu = r.querySelector('[data-act="u-"]'); if (mu) mu.disabled = ct.u <= 0;
      });
    });
    Object.keys(codes).forEach(refreshBadge);
    refreshGlobal();
    if (IS_BOOK) {
      // 更新受影响卡片的状态标签（按当前票种）
      Object.keys(codes).forEach(function (c) {
        var card = document.querySelector('.bk-card[data-code="' + (window.CSS && CSS.escape ? CSS.escape(c) : c) + '"]');
        if (!card) return;
        var st = setStatus(c, BOOK.kind);
        var lab = card.querySelector('.bk-status');
        if (lab) {
          lab.className = 'bk-status ' + (st === 'full' ? 'full' : st === 'some' ? 'some' : 'none');
          lab.textContent = st === 'full' ? '已集齐' : st === 'some' ? '集了一部分' : '还没集';
        }
      });
      refreshBookSummary();
    }
  }
  function refreshBadge(code) {
    var rec = DATA[code]; if (!rec || !badgeIdx[code]) return;
    var got = 0;
    rec.items.forEach(function (it) { if (owned(code, it.id) > 0) got++; });
    var total = rec.items.length;
    badgeIdx[code].forEach(function (b) {
      b.textContent = '已集 ' + got + '/' + total;
      b.classList.toggle('full', got === total);
      b.title = got === total ? '这套已集齐' : '还缺 ' + (total - got) + ' 枚';
    });
  }

  /* ---------- 统计（可按票种口径） ---------- */
  function stats(kind) {
    kind = kind || 'both'; // 'n' 新票 / 'u' 信销票 / 'both' 合并
    var per = {}, totalSets = 0, gotSets = 0, totalItems = 0, gotItems = 0,
        newTotal = 0, usedTotal = 0, missing = [];
    ORDER.forEach(function (p) { per[p] = { sets: 0, got: 0, items: 0, gotItems: 0, n: 0, u: 0 }; });
    Object.keys(DATA).forEach(function (code) {
      var rec = DATA[code], page = rec.page;
      if (!per[page]) per[page] = { sets: 0, got: 0, items: 0, gotItems: 0, n: 0, u: 0 };
      var s = per[page], got = 0;
      rec.items.forEach(function (it) {
        var c = counts(code, it.id);
        var has = kind === 'n' ? (c.n > 0) : kind === 'u' ? (c.u > 0) : ((c.n + c.u) > 0);
        s.items++; totalItems++; s.n += c.n; s.u += c.u;
        newTotal += c.n; usedTotal += c.u;
        if (has) { got++; s.gotItems++; gotItems++; }
        else missing.push({ code: code, page: page, id: it.id, label: it.label });
      });
      s.sets++; totalSets++;
      if (got === rec.items.length && got > 0) { s.got++; gotSets++; }
    });
    return { per: per, totalSets: totalSets, gotSets: gotSets, totalItems: totalItems,
      gotItems: gotItems, newTotal: newTotal, usedTotal: usedTotal, missing: missing,
      pct: totalItems ? Math.round(gotItems / totalItems * 100) : 0 };
  }
  function refreshGlobal() {
    var s = stats();
    [].forEach.call(document.querySelectorAll('.cpct'), function (e) { e.textContent = s.pct + '%'; });
  }

  /* ---------- 逐枚控件（两枚票：新 / 销） ---------- */
  function rowHtml(code, it) {
    return '<div class="own-row" data-code="' + esc(code) + '" data-id="' + esc(it.id) + '">' +
      '<span class="own-dot"></span><span class="on" title="' + esc(it.label) + '">' + esc(it.label) + '</span>' +
      '<span class="pair">' +
        '<span class="pl new"><i>新</i><button type="button" data-act="n-" aria-label="新票减一">−</button>' +
          '<b class="oc-n">0</b><button type="button" data-act="n+" aria-label="新票加一">+</button></span>' +
        '<span class="pl used"><i>销</i><button type="button" data-act="u-" aria-label="信销票减一">−</button>' +
          '<b class="oc-u">0</b><button type="button" data-act="u+" aria-label="信销票加一">+</button></span>' +
      '</span></div>';
  }
  function listHtml(code, rec) {
    var c = esc(code);
    var head = '<div class="own-head"><span class="oh-title">我的集邮</span>' +
      '<span class="oh-grp new"><i>全新</i>' +
        '<button type="button" data-act="all-n-" data-code="' + c + '" aria-label="全套新票减一">−</button>' +
        '<button type="button" data-act="all-n" data-code="' + c + '" aria-label="全套新票加一">+</button></span>' +
      '<span class="oh-grp used"><i>全销</i>' +
        '<button type="button" data-act="all-u-" data-code="' + c + '" aria-label="全套信销票减一">−</button>' +
        '<button type="button" data-act="all-u" data-code="' + c + '" aria-label="全套信销票加一">+</button></span>' +
      '<button type="button" class="oh-clear" data-act="clear" data-code="' + esc(code) + '">清空</button></div>';
    return head + '<div class="own-rows">' +
      rec.items.map(function (it) { return rowHtml(code, it); }).join('') + '</div>';
  }

  /* ---------- 介绍页：注入记录条 ---------- */
  function injectIntro() {
    [].forEach.call(document.querySelectorAll('.card[data-code]'), function (card) {
      var code = card.getAttribute('data-code'), rec = DATA[code];
      if (!rec || card.querySelector('.own-list')) return;
      var h3 = card.querySelector('.body h3'); if (!h3) return;
      var badge = document.createElement('span');
      badge.className = 'own-badge'; badge.setAttribute('data-code', code);
      h3.appendChild(badge);
      var wrap = document.createElement('div');
      wrap.className = 'own-list'; wrap.innerHTML = listHtml(code, rec);
      card.querySelector('.body').appendChild(wrap);
    });
  }

  /* ---------- 统一的编辑态（两处共用 localStorage） ---------- */
  function editOn() {
    try { return localStorage.getItem(KEDIT) === '1'; } catch (e) { return false; }
  }
  function setEdit(on, silent) {
    try { localStorage.setItem(KEDIT, on ? '1' : '0'); } catch (e) {}
    try { sessionStorage.setItem(KMODE, on ? '1' : '0'); } catch (e) {} // 兼容旧键
    document.body.classList.toggle('editing', on);
    document.body.classList.toggle('rec-mode', on); // 介绍页沿用旧样式钩子
    paintEditBtn();
    if (on && !IS_BOOK && window.__alignCards) window.__alignCards();
    if (!silent && IS_BOOK) { /* 集邮册只读/编辑只切换按钮可见性，无需重绘 */ }
  }
  function paintEditBtn() {
    var on = editOn();
    [].forEach.call(document.querySelectorAll('.editbtn'), function (btn) {
      btn.textContent = on ? '✓ 保存' : '✎ 编辑';
      btn.classList.toggle('on', on);
      btn.setAttribute('data-act', on ? 'save-all' : 'edit');
      btn.setAttribute('aria-label', on ? '保存并退出编辑' : '进入编辑模式');
    });
  }

  /* ---------- 顶栏按钮（两处统一） ---------- */
  function initTopbar() {
    var bar = document.querySelector('.topbar'); if (!bar) return;
    var box = document.createElement('div'); box.className = 'coll-actions';
    var book = document.createElement('a');
    book.className = 'cbtn'; book.href = IS_BOOK ? 'index.html' : 'collection.html';
    book.innerHTML = IS_BOOK
      ? '<span aria-hidden="true">◀</span><span class="ctxt">返回图录</span>'
      : '<span aria-hidden="true">▣</span><span class="ctxt">集邮册</span><span class="cpct">0%</span>';
    box.appendChild(book);
    var edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'editbtn recbtn';
    edit.setAttribute('data-act', 'edit'); edit.textContent = '✎ 编辑';
    box.appendChild(edit);
    bar.appendChild(box);
    paintEditBtn();
  }

  /* ---------- 索引（票名 / 年份 / 日期 / 图 / 图名 / 标签） ---------- */
  var IDX = {};
  (function () {
    var items = (window.__STAMP_IDX && window.__STAMP_IDX.items) || [];
    items.forEach(function (it) {
      IDX[it[0]] = { name: it[1], page: it[2], year: it[4], titles: it[5], date: it[6], tags: it[8], img: it[9] };
    });
  })();

  /* ---------- 独立集邮册页 ---------- */
  var BOOK = { mod: '', kind: 'n', status: 'all', year: '', q: '' };

  /* ---------- 就地检索工具（全角归一 + 语义联想） ---------- */
  function fold(s) {
    return String(s == null ? '' : s)
      .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/\u3000/g, ' ').toLowerCase();
  }
  function codeKey(s) { return fold(s).replace(/[\s.·]/g, ''); }
  var SYN = window.__STAMP_SYN || [];
  function associations(qf, toks) {
    var add = [], from = [], g, i, wf, hit;
    for (g = 0; g < SYN.length; g++) {
      hit = false;
      for (i = 0; i < SYN[g].length; i++) {
        wf = fold(SYN[g][i]);
        if (qf === wf || qf.indexOf(wf) > -1 || wf.indexOf(qf) > -1 || toks.indexOf(wf) > -1) {
          from.push(SYN[g][i]); hit = true;
        }
      }
      if (hit) for (i = 0; i < SYN[g].length; i++) if (add.indexOf(SYN[g][i]) < 0) add.push(SYN[g][i]);
    }
    var out = add.filter(function (w) {
      var wf = fold(w);
      return qf !== wf && qf.indexOf(wf) < 0 && wf.indexOf(qf) < 0;
    });
    return { words: out, from: from };
  }
  // 某套是否直接命中检索词（多词 AND）：志号/票名/图名/标签/日期/模块/年份/逐枚票名
  function matchQuery(code, qf, toks) {
    var m = IDX[code] || {}, rec = DATA[code], ck = codeKey(code);
    var fields = [fold(m.name), fold(m.titles), fold(m.tags), fold(m.date),
                  fold(MODS[m.page]), String(m.year || '')];
    if (rec && rec.items) rec.items.forEach(function (i) { fields.push(fold(i.title)); });
    for (var j = 0; j < toks.length; j++) {
      var t = toks[j];
      if (ck.indexOf(codeKey(t)) > -1) continue;
      var ok = false;
      for (var f = 0; f < fields.length; f++) if (fields[f].indexOf(t) > -1) { ok = true; break; }
      if (!ok) return false;
    }
    return true;
  }
  function matchAssoc(code, assoc) {
    var m = IDX[code] || {}, rec = DATA[code];
    var hay = fold([m.name, m.titles, m.tags].join(' '));
    if (rec && rec.items) hay += ' ' + fold(rec.items.map(function (i) { return i.title; }).join(' '));
    for (var w = 0; w < assoc.words.length; w++) {
      var wf = fold(assoc.words[w]);
      if (wf && hay.indexOf(wf) > -1) return assoc.words[w];
    }
    return '';
  }
  function imgOf(code) {
    var m = IDX[code];
    return (m && m.img) ? m.img : ('images/' + encodeURIComponent(code) + '.jpg');
  }
  function bookCard(code) {
    var rec = DATA[code], m = IDX[code] || {}, img = imgOf(code);
    var st = setStatus(code, BOOK.kind);
    var stLab = st === 'full' ? '已集齐' : st === 'some' ? '集了一部分' : '还没集';
    var stCls = st === 'full' ? 'full' : st === 'some' ? 'some' : 'none';
    return '<article class="card bk-card" data-code="' + esc(code) + '">' +
      '<div class="fig"><a class="zoom" href="' + esc(img) + '" target="_blank" rel="noopener">' +
        '<img src="' + esc(img) + '" loading="lazy" decoding="async" alt="' + esc(code + ' ' + (m.name || '')) + '"></a></div>' +
      '<div class="body"><h3><b class="code">' + esc(code) + '</b>' +
        '<span class="nm">' + esc(m.name || code) + '</span>' +
        (codeVia[code] && codeVia[code] !== 'direct' ? '<span class="bk-via" title="通过语义联想命中">联想·' + esc(codeVia[code]) + '</span>' : '') +
        '<span class="bk-status ' + stCls + '" title="按当前票种判断">' + stLab + '</span>' +
        '<span class="own-badge" data-code="' + esc(code) + '"></span></h3>' +
        '<div class="kv"><span class="yr">' + esc(m.year || '') + '</span>' +
          '<span class="date">' + esc(m.date || '') + '</span>' +
          '<span class="sep">·</span><span>' + rec.items.length + ' 枚</span>' +
          '<a class="to-desc" href="' + esc(rec.page) + '#c-' + encodeURIComponent(code) + '">看介绍 →</a></div>' +
        '<div class="own-list">' + listHtml(code, rec) + '</div>' +
      '</div></article>';
  }
  // 某套在「当前票种」口径下的收集状态：none 完全没有 / some 有几枚 / full 完全有
  function setStatus(code, kind) {
    var rec = DATA[code], got = 0, total = rec.items.length;
    rec.items.forEach(function (it) {
      var c = counts(code, it.id);
      if (kind === 'n' ? c.n > 0 : c.u > 0) got++;
    });
    if (got === 0) return 'none';
    if (got >= total) return 'full';
    return 'some';
  }
  // 解析检索词 -> 查询上下文
  function searchCtx() {
    var qf = fold(BOOK.q).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
    if (!qf) return null;
    var toks = qf.split(' ').filter(Boolean);
    return { qf: qf, qk: qf.replace(/[\s.·]/g, ''), toks: toks, assoc: associations(qf, toks) };
  }
  function filteredCodes(ctx) {
    return Object.keys(DATA).filter(function (code) {
      var rec = DATA[code], m = IDX[code] || {};
      if (BOOK.mod && rec.page !== BOOK.mod) return false;
      if (BOOK.year && String(m.year || '') !== String(BOOK.year)) return false;
      if (BOOK.status !== 'all' && setStatus(code, BOOK.kind) !== BOOK.status) return false;
      if (ctx) {
        var via = matchQuery(code, ctx.qf, ctx.toks) ? 'direct' : matchAssoc(code, ctx.assoc);
        if (!via) return false;
        codeVia[code] = via; // 记录命中方式，供卡片标注
      }
      return true;
    });
  }
  var codeVia = {};
  function renderBook() {
    var root = document.getElementById('book-list'); if (!root) return;
    codeVia = {};
    var ctx = searchCtx();
    var codes = filteredCodes(ctx);
    var groups = {};
    codes.forEach(function (c) {
      var y = (IDX[c] && IDX[c].year) || '其他';
      (groups[y] || (groups[y] = [])).push(c);
    });
    var years = Object.keys(groups).sort(function (a, b) {
      if (a === '其他') return 1; if (b === '其他') return -1;
      return Number(a) - Number(b);
    });
    var html = '';
    if (!codes.length) {
      html = '<div class="bk-empty">这里没有符合条件的邮票 🎉</div>';
    } else {
      html = '<nav class="jump bk-jump"><div class="jump-outer"><div class="jump-in">' +
        years.map(function (y) {
          return '<a href="#by-' + esc(y) + '">' + esc(y) + '<span>' + groups[y].length + '</span></a>';
        }).join('') + '</div></div></nav>';
      html += years.map(function (y) {
        return '<section class="year-sec" id="by-' + esc(y) + '">' +
          '<h2 class="year-h">' + esc(y) + '<span>' + groups[y].length + ' 套</span></h2>' +
          '<div class="cards">' + groups[y].map(bookCard).join('') + '</div></section>';
      }).join('');
    }
    root.innerHTML = html;
    indexDOM();
    Object.keys(DATA).forEach(function (c) { if (badgeIdx[c]) refreshBadge(c); });
    buildChips();
    refreshSearchHint(codes.length, ctx);
    refreshGlobal();
    refreshBookSummary();
  }
  function refreshSearchHint(count, ctx) {
    var el = document.getElementById('bk-search-hint'); if (!el) return;
    if (!ctx) { el.textContent = ''; el.className = 'bk-search-hint'; return; }
    var via = 0;
    Object.keys(codeVia).forEach(function (k) { if (codeVia[k] && codeVia[k] !== 'direct') via++; });
    var txt = '找到 ' + count + ' 套';
    if (via) txt += '（含 ' + via + ' 套联想）';
    if (ctx.assoc && ctx.assoc.words.length) {
      txt += ' · 已联想「' + ctx.assoc.from.slice(0, 3).join('、') + '」→ ' + ctx.assoc.words.slice(0, 6).join('、') + (ctx.assoc.words.length > 6 ? '…' : '');
    }
    el.textContent = txt;
    el.className = 'bk-search-hint' + (count ? ' has' : ' none');
  }
  function buildChips() {
    // 模块
    var box = document.getElementById('bk-mods'); if (!box) return;
    var h = '<button type="button" data-mod="" class="' + (BOOK.mod ? '' : 'on') + '">全部</button>';
    ORDER.forEach(function (p) {
      h += '<button type="button" data-mod="' + p + '" class="' + (BOOK.mod === p ? 'on' : '') + '">' +
        esc(MODS[p]) + '</button>';
    });
    box.innerHTML = h;
    // 票种：新票 / 信销票
    var kb = document.getElementById('bk-kinds');
    if (kb) {
      kb.innerHTML = '<button type="button" data-kind="n" class="' + (BOOK.kind === 'n' ? 'on' : '') + '">新票</button>' +
        '<button type="button" data-kind="u" class="' + (BOOK.kind === 'u' ? 'on' : '') + '">信销票</button>';
    }
    // 收集状态：全部 / 完全没有 / 有几枚 / 完全有
    var sb = document.getElementById('bk-status');
    if (sb) {
      var st = [['all', '全部'], ['none', '完全没有'], ['some', '有几枚'], ['full', '完全有']];
      sb.innerHTML = st.map(function (x) {
        return '<button type="button" data-status="' + x[0] + '" class="' +
          (BOOK.status === x[0] ? 'on' : '') + '">' + x[1] + '</button>';
      }).join('');
    }
    // 年份（当前模块下所有有票年份）
    var yb = document.getElementById('bk-years');
    if (yb) {
      var ys = {};
      Object.keys(DATA).forEach(function (c) {
        var rec = DATA[c], m = IDX[c] || {};
        if (BOOK.mod && rec.page !== BOOK.mod) return;
        if (m.year) ys[m.year] = 1;
      });
      var ylist = Object.keys(ys).map(Number).sort(function (a, b) { return a - b; });
      var yh = '<button type="button" data-year="" class="' + (BOOK.year === '' ? 'on' : '') + '">全部年份</button>';
      ylist.forEach(function (y) {
        yh += '<button type="button" data-year="' + y + '" class="' + (Number(BOOK.year) === y ? 'on' : '') + '">' + y + '</button>';
      });
      yb.innerHTML = yh;
    }
  }
  function refreshBookSummary() {
    var s = stats(BOOK.kind), el = document.getElementById('bk-sum'); if (!el) return;
    var kn = BOOK.kind === 'u' ? '信销票' : '新票';
    var mhEl = document.getElementById('bk-miss-hint');
    if (mhEl) mhEl.textContent = '下面按「' + kn + '」口径列出尚未收集到的枚次（' + kn + '数量为 0 视为缺）。点志号可跳到介绍页那一套。';
    el.innerHTML = '<div class="bk-pct"><b>' + s.pct + '%</b><span>已集 ' + s.gotItems + ' / ' + s.totalItems +
      ' 枚 · ' + s.gotSets + ' / ' + s.totalSets + ' 套集齐 · 缺 ' + s.missing.length + ' 枚 <em>（按' + kn + '）</em></span></div>' +
      '<div class="bk-split"><span>新票 <b>' + s.newTotal + '</b> 枚</span><span>信销票 <b>' + s.usedTotal + '</b> 枚</span></div>';
    var miss = document.getElementById('bk-miss-list');
    if (miss) {
      ORDER.forEach(function (p) {});
      var byMod = {};
      s.missing.forEach(function (x) { (byMod[x.page] || (byMod[x.page] = [])).push(x); });
      var mh = '';
      ORDER.forEach(function (p) {
        var list = byMod[p]; if (!list || !list.length) return;
        mh += '<div class="bk-miss-mod"><h4>' + esc(MODS[p]) + ' · 缺 ' + list.length + ' 枚</h4><div class="bk-miss-rows">' +
          list.slice(0, 300).map(function (x) {
            return '<a href="' + x.page + '#c-' + encodeURIComponent(x.code) + '">' +
              esc(x.code) + '</a><span>' + esc(x.label) + '</span>';
          }).join('') + '</div>' +
          (list.length > 300 ? '<p class="bk-hint">仅列前 300 条，共 ' + list.length + ' 条。</p>' : '') + '</div>';
      });
      miss.innerHTML = mh || '<div class="bk-empty">全部集齐，没有缺票 🎉</div>';
    }
  }

  /* ---------- 备份 ---------- */
  function doExport() {
    var s = stats();
    var payload = {
      app: 'china-stamps-collection', version: 2, exported: new Date().toISOString(),
      owned: s.gotItems, total: s.totalItems, new: s.newTotal, used: s.usedTotal, data: OWN
    };
    downloadJSON(payload, '我的集邮记录-' + new Date().toISOString().slice(0, 10) + '.json');
  }
  function downloadJSON(obj, name) {
    var blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function importData(d) {
    if (!d || typeof d !== 'object') throw new Error('bad');
    var src = d.data && typeof d.data === 'object' ? d.data : d;
    var out = {};
    Object.keys(src).forEach(function (k) {
      var v = src[k];
      if (typeof v === 'number' && v > 0) out[k] = { n: v, u: 0 }; // v1 兼容
      else if (v && typeof v === 'object') {
        var n = v.n || 0, u = v.u || 0; if (n || u) out[k] = { n: n, u: u };
      }
    });
    OWN = out; save();
    if (IS_BOOK) renderBook(); else { indexDOM(); Object.keys(DATA).forEach(function (c) { if (badgeIdx[c]) refreshBadge(c); }); refreshGlobal(); }
  }
  function initFileInput() {
    var f = document.getElementById('bk-file');
    if (!f) return;
    f.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0]; if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        try { importData(JSON.parse(rd.result)); alert('导入成功：已恢复记录。'); }
        catch (err) { alert('导入失败：文件格式不正确。'); }
        e.target.value = '';
      };
      rd.readAsText(file);
    });
  }

  /* ---------- 集邮册就地检索（不弹层、不跳转，只筛本页卡片） ---------- */
  function initBookSearch() {
    var panel = document.querySelector('.bk-filter-panel'); if (!panel) return;
    var row = document.createElement('div');
    row.className = 'bk-frow bk-search-row';
    row.innerHTML = '<span class="bk-flab">查找</span>' +
      '<div class="bk-search-wrap">' +
        '<span class="bk-search-ico" aria-hidden="true">' +
          '<svg viewBox="0 0 16 16" width="14" height="14"><circle cx="6.7" cy="6.7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10.2 10.2 14.2 14.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>' +
        '</span>' +
        '<input type="search" id="bk-search" autocomplete="off" spellcheck="false" ' +
          'placeholder="志号 / 票名 / 图名 / 年份，如 普5、桂林、2014-20" aria-label="在集邮册中查找">' +
        '<button type="button" id="bk-search-x" aria-label="清除查找" title="清除">✕</button>' +
      '</div>' +
      '<span class="bk-search-hint" id="bk-search-hint"></span>';
    panel.insertBefore(row, panel.firstChild);
    var input = document.getElementById('bk-search'), x = document.getElementById('bk-search-x');
    var timer = 0;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      var v = input.value;
      timer = setTimeout(function () { BOOK.q = v; renderBook(); }, 90);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); clearSearch(); }
    });
    x.addEventListener('click', clearSearch);
    function clearSearch() {
      clearTimeout(timer);
      input.value = ''; BOOK.q = ''; renderBook();
      try { input.focus(); } catch (e) {}
    }
  }

  /* ---------- 事件 ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var b = t.closest('button[data-act]');
    if (b) {
      var act = b.getAttribute('data-act');
      if (act === 'edit') { e.preventDefault(); setEdit(true); return; }
      if (act === 'save-all' || act === 'save') {
        e.preventDefault();
        var ok = save();
        setEdit(false); // 退出编辑，回到只读
        if (ok) {
          var s = stats('both');
          toast('已保存 ' + s.gotItems + ' 枚 · ' + s.gotSets + ' 套集齐');
        }
        return;
      }
      if (act === 'export') { e.preventDefault(); doExport(); return; }
      if (act === 'import') { e.preventDefault(); var fi = document.getElementById('bk-file'); if (fi) fi.click(); return; }
      if (act === 'reset') {
        e.preventDefault();
        if (confirm('确定清空全部集邮记录？此操作不可撤销，建议先导出备份。')) {
          OWN = {}; save();
          // 连旧版残留 key 一起清掉，避免下次打开又被迁移回来
          try { localStorage.removeItem(K1); } catch (err) {}
          try { localStorage.removeItem(KT); } catch (err) {}
          paintSaveTime();
          if (IS_BOOK) { renderBook(); refreshBookSummary(); }
          else { indexDOM(); Object.keys(DATA).forEach(function (c) { if (badgeIdx[c]) refreshBadge(c); }); refreshGlobal(); }
          toast('已清空全部记录');
        }
        return;
      }
      var clear = (act === 'clear');
      var field = /^(n|u)/.test(act) ? act.charAt(0) : null;
      if (/^all/.test(act)) field = act.charAt(4); // all-n / all-n- / all-u / all-u-
      if (!field && !clear) return;
      if (!editOn()) return; // 只读态不允许改
      e.preventDefault(); e.stopPropagation();
      var row = b.closest('.own-row'), code, ids;
      if (row) { code = row.getAttribute('data-code'); ids = [row.getAttribute('data-id')]; }
      else { code = b.getAttribute('data-code'); ids = (DATA[code] ? DATA[code].items : []).map(function (it) { return it.id; }); }
      if (!code) return;
      var plus = (act.charAt(act.length - 1) !== '-'); // 以 - 结尾表示减一
      var keys = [];
      ids.forEach(function (id) {
        var k = kOf(code, id), c = counts(code, id), v = { n: c.n, u: c.u };
        if (clear) { v = { n: 0, u: 0 }; }
        else if (plus) v[field] = Math.min(99, (v[field] || 0) + 1);
        else v[field] = Math.max(0, (v[field] || 0) - 1);
        if (v.n || v.u) OWN[k] = v; else delete OWN[k];
        keys.push(k);
      });
      save(); refreshKeys(keys);
      return;
    }

    if (IS_BOOK) {
      var mb = t.closest('#bk-mods button[data-mod]');
      if (mb) { BOOK.mod = mb.getAttribute('data-mod'); BOOK.year = ''; buildChips(); renderBook(); return; }
      var kb = t.closest('#bk-kinds button[data-kind]');
      if (kb) { BOOK.kind = kb.getAttribute('data-kind'); buildChips(); renderBook(); refreshBookSummary(); return; }
      var sb = t.closest('#bk-status button[data-status]');
      if (sb) { BOOK.status = sb.getAttribute('data-status'); buildChips(); renderBook(); return; }
      var yb = t.closest('#bk-years button[data-year]');
      if (yb) { BOOK.year = yb.getAttribute('data-year'); buildChips(); renderBook(); return; }
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && document.body.classList.contains('editing')) {
      save(); setEdit(false); toast('记录已保存');
    }
  });

  var toastTimer;
  function toast(msg) {
    var el = document.getElementById('coll-toast');
    if (!el) {
      el = document.createElement('div'); el.id = 'coll-toast'; el.className = 'coll-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg; el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 1600);
  }

  /* ---------- 启动 ---------- */
  function boot() {
    initTopbar();
    setEdit(editOn(), true); // 恢复跨页共享的编辑态
    if (IS_BOOK) { initBookSearch(); renderBook(); refreshBookSummary(); initFileInput(); paintSaveTime(); }
    else { injectIntro(); indexDOM(); refreshGlobal(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // 供验收 / 调试
  window.__COLL = { stats: stats, counts: counts, owned: owned, data: function () { return OWN; },
                    edit: function (on) { setEdit(!!on); }, editing: editOn,
                    render: function () { if (IS_BOOK) renderBook(); } };
})();
