(function () {
  var links = [].slice.call(document.querySelectorAll('a.zoom'));
  if (!links.length) return;
  var lb = document.getElementById('lb'),
      stage = document.getElementById('lbstage'),
      im = document.getElementById('lbimg'),
      codeEl = document.getElementById('lbcode'),
      nameEl = document.getElementById('lbname'),
      metaEl = document.getElementById('lbmeta');

  var idx = -1, z = 1, tx = 0, ty = 0, baseW = 0, baseH = 0, hlTimer = 0;
  var MINZ = 0.5, MAXZ = 5, MAXFIT = 2.6;

  function fitScale() {
    var w = im.naturalWidth, h = im.naturalHeight;
    if (!w || !h) return 1;
    return Math.min(stage.clientWidth * 0.96 / w, stage.clientHeight * 0.96 / h, MAXFIT);
  }
  function computeBase() {
    var w = im.naturalWidth, h = im.naturalHeight;
    if (!w || !h) return;
    baseW = Math.max(1, Math.round(w * fitScale()));
    baseH = Math.max(1, Math.round(h * (baseW / w)));
  }
  function clampPan() {
    var mx = Math.max(0, (baseW * z - stage.clientWidth) / 2 + 30);
    var my = Math.max(0, (baseH * z - stage.clientHeight) / 2 + 30);
    tx = Math.min(mx, Math.max(-mx, tx));
    ty = Math.min(my, Math.max(-my, ty));
  }
  function apply() {
    if (!baseW) return;
    clampPan();
    im.style.width = Math.round(baseW * z) + 'px';
    im.style.height = Math.round(baseH * z) + 'px';
    im.style.transform = 'translate(' + Math.round(tx) + 'px,' + Math.round(ty) + 'px)';
    im.style.cursor = z > 1.02 ? 'grab' : 'zoom-in';
    updateMeta();
  }
  function zoomAt(factor, cx, cy) {
    var nz = Math.min(MAXZ, Math.max(MINZ, z * factor));
    if (Math.abs(nz - z) < 1e-4) return;
    var k = nz / z;
    tx += (cx - stage.clientWidth / 2 - tx) * (1 - k);
    ty += (cy - stage.clientHeight / 2 - ty) * (1 - k);
    z = nz;
    apply();
  }
  function reset() {
    z = 1; tx = 0; ty = 0;
    computeBase();
    apply();
  }
  function updateMeta() {
    var a = links[idx];
    if (!a) return;
    metaEl.textContent = (a.dataset.date || '') + ' · 全套 ' + (a.dataset.n || '?') +
      ' 枚 · 第 ' + (idx + 1) + ' / ' + links.length + ' 张图 · ' + Math.round(z * 100) + '%';
  }
  function render(i) {
    idx = (i + links.length) % links.length;
    var a = links[idx];
    baseW = 0; baseH = 0; z = 1; tx = 0; ty = 0;
    im.style.width = ''; im.style.height = ''; im.style.transform = '';
    im.src = a.getAttribute('href');
    im.alt = a.dataset.code + ' ' + a.dataset.name;
    codeEl.textContent = a.dataset.code;
    nameEl.textContent = a.dataset.name;
    updateMeta();
    if (im.complete && im.naturalWidth) { computeBase(); apply(); }
    // 预取相邻图片，切换更跟手
    [links[(idx + 1) % links.length], links[(idx - 1 + links.length) % links.length]]
      .forEach(function (n) { if (n && n.href !== im.src) { var p = new Image(); p.src = n.getAttribute('href'); } });
  }
  im.addEventListener('load', function () { computeBase(); apply(); });
  im.addEventListener('error', function () { baseW = 0; baseH = 0; });

  function open(i) {
    lb.classList.add('on');
    document.body.style.overflow = 'hidden';
    render(i);
  }
  function currentCard() {
    var a = links[idx];
    return a ? a.closest('.card') : null;
  }

  /* 退出大图后，把页面定位到"当前正在看的这一套"，并展开其详情 */
  function syncToCard() {
    var card = currentCard();
    if (!card) return;
    // 先展开当前这套（若已展开则不动），让"定位到介绍"仍然成立
    if (window.__openCard) window.__openCard(card);
    // sticky 顶栏 56px + 年份跳转条约 54px，留出安全距离
    var SAFE_TOP = 120;
    var r = card.getBoundingClientRect();
    var vh = window.innerHeight;
    var inView = r.top >= SAFE_TOP - 6 && r.top <= vh * 0.5;
    if (!inView) {
      var y = window.pageYOffset + r.top - SAFE_TOP;
      y = Math.max(0, y);
      var far = Math.abs(y - window.pageYOffset) > vh * 2.5;
      window.scrollTo({ top: y, behavior: far ? 'auto' : 'smooth' });
    }
    card.classList.remove('flash');
    void card.offsetWidth;
    card.classList.add('flash');
    clearTimeout(hlTimer);
    hlTimer = setTimeout(function () { card.classList.remove('flash'); }, 2000);
    try { history.replaceState(null, '', '#' + card.id); } catch (e) {}
    // 展开会改变卡片高度，下一帧再校准一次预览对齐
    requestAnimationFrame(function () {
      if (window.__alignCards) window.__alignCards();
    });
  }

  function close() {
    lb.classList.remove('on');
    document.body.style.overflow = '';
    im.removeAttribute('src');
    syncToCard();
  }

  links.forEach(function (a, i) {
    a.addEventListener('click', function (e) { e.preventDefault(); open(i); });
  });

  /* 滚轮 / 触控板双指捏合（ctrl+wheel） */
  stage.addEventListener('wheel', function (e) {
    e.preventDefault();
    var r = stage.getBoundingClientRect();
    var d = e.deltaY;
    if (e.deltaMode === 1) d *= 18;
    else if (e.deltaMode === 2) d *= stage.clientHeight;
    var k = e.ctrlKey ? 0.010 : 0.0022;
    zoomAt(Math.exp(-d * k), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  /* 指针：单指拖动平移 / 双指捏合缩放 */
  var pts = new Map(), startDist = 0, startZ = 1, startU = null, startM = null, dragged = false;

  function pair() {
    return Array.from(pts.values());
  }
  function midpointPx() {
    var p = pair();
    return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
  }
  function distance() {
    var p = pair();
    return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
  }

  stage.addEventListener('pointerdown', function (e) {
    if (e.target !== im && e.target !== stage) return;
    try { stage.setPointerCapture(e.pointerId); } catch (err) {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged = false;
    if (pts.size === 1) {
      startM = { x: e.clientX, y: e.clientY };
      startZ = z;
      if (z > 1.02) im.style.cursor = 'grabbing';
    } else if (pts.size === 2) {
      startDist = distance();
      startZ = z;
      var r = stage.getBoundingClientRect();
      var m = midpointPx();
      startM = { x: m.x, y: m.y };
      startU = {
        x: (startM.x - r.left - stage.clientWidth / 2 - tx) / z,
        y: (startM.y - r.top - stage.clientHeight / 2 - ty) / z
      };
    }
  });

  stage.addEventListener('pointermove', function (e) {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pts.size === 1) {
      var dx = e.clientX - startM.x, dy = e.clientY - startM.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) dragged = true;
      if (z > 1.02) {
        tx += dx; ty += dy;
        startM = { x: e.clientX, y: e.clientY };
        apply();
      }
    } else if (pts.size === 2) {
      dragged = true;
      var r = stage.getBoundingClientRect();
      var m = midpointPx();
      var d2 = distance();
      var nz = startZ;
      if (startDist > 6) nz = Math.min(MAXZ, Math.max(MINZ, startZ * d2 / startDist));
      z = nz;
      tx = (m.x - r.left - stage.clientWidth / 2) - startU.x * z;
      ty = (m.y - r.top - stage.clientHeight / 2) - startU.y * z;
      apply();
    }
  });

  function endPointer(e) {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (pts.size === 1) {
      var p = pair()[0];
      startM = { x: p.x, y: p.y };
      startZ = z;
    }
    if (!pts.size && z <= 1.02) im.style.cursor = 'zoom-in';
  }
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);

  stage.addEventListener('click', function (e) {
    if (e.target === stage && !dragged) close();
  });

  stage.addEventListener('dblclick', function (e) {
    if (e.target !== im) return;
    e.preventDefault();
    var r = stage.getBoundingClientRect();
    if (z > 1.05) reset();
    else zoomAt(2, e.clientX - r.left, e.clientY - r.top);
  });

  document.getElementById('lbin').onclick = function () {
    zoomAt(1.3, stage.clientWidth / 2, stage.clientHeight / 2);
  };
  document.getElementById('lbout').onclick = function () {
    zoomAt(1 / 1.3, stage.clientWidth / 2, stage.clientHeight / 2);
  };
  document.getElementById('lbreset').onclick = reset;
  document.getElementById('lbprev').onclick = function () { render(idx - 1); };
  document.getElementById('lbnext').onclick = function () { render(idx + 1); };
  document.getElementById('lbclose').onclick = close;

  document.addEventListener('keydown', function (e) {
    if (!lb.classList.contains('on')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') render(idx - 1);
    else if (e.key === 'ArrowRight') render(idx + 1);
    else if (e.key === '+' || e.key === '=') zoomAt(1.25, stage.clientWidth / 2, stage.clientHeight / 2);
    else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.25, stage.clientWidth / 2, stage.clientHeight / 2);
    else if (e.key === '0') reset();
  });

  window.addEventListener('resize', function () {
    if (!lb.classList.contains('on')) return;
    computeBase();
    apply();
  });
})();