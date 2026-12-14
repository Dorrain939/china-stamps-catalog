/* 横向跳转条 / 模块条的滑动支持
   解决：滚动条被 CSS 隐藏后，鼠标与触控板无法移动年份条的问题

   - 滚轮（含触控板竖向）转横向滚动，滚到头时把滚动交还给页面
   - 鼠标按住拖动平移，拖动结束不会误触年份跳转
   - 两端箭头按钮（结构在 HTML 里，不在滚动容器内，不会随内容移动）
   - 点击年份后把该芯片滚到中间
   - 触屏保留系统原生惯性滚动                                        */
(function () {
  'use strict';

  var STEP_RATIO = 0.82;  // 箭头一次滚动可视宽度的比例
  var DRAG_MIN = 4;       // 超过这个位移才算拖动

  function maxScroll(box) { return Math.max(0, box.scrollWidth - box.clientWidth); }

  /* ---------------- 状态类 ---------------- */
  function paint(box) {
    var max = maxScroll(box);
    var bar = box.closest ? box.closest('.jump') : box.parentNode;
    var has = max > 1;
    var canL = has && box.scrollLeft > 1;
    var canR = has && box.scrollLeft < max - 1;
    if (!bar || !bar.classList) return;
    bar.classList.toggle('scrollable', has);
    bar.classList.toggle('can-l', canL);
    bar.classList.toggle('can-r', canR);
  }

  /* ---------------- 滚轮 → 横向 ---------------- */
  function onWheel(e) {
    if (e.ctrlKey || e.metaKey) return;                 // 留给浏览器缩放
    var box = e.currentTarget;
    var max = maxScroll(box);
    if (max <= 1) return;

    var dy = e.deltaY, dx = e.deltaX;
    if (e.deltaMode === 1) { dy *= 16; dx *= 16; }      // 行 → 像素
    else if (e.deltaMode === 2) { dy *= box.clientWidth; dx *= box.clientWidth; }

    var d = Math.abs(dx) > Math.abs(dy) ? dx : dy;      // 竖向滚轮也走横向
    if (!d) return;

    // 已经到头了，就把滚动让回页面，不做劫持
    if ((d < 0 && box.scrollLeft <= 0) || (d > 0 && box.scrollLeft >= max - 1)) return;

    e.preventDefault();
    box.scrollLeft = Math.max(0, Math.min(max, box.scrollLeft + d));
    paint(box);
  }

  /* ---------------- 鼠标拖动 ---------------- */
  function bindDrag(box) {
    var pending = false, moved = false, startX = 0, startL = 0, pid = null;

    box.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;  // 触屏走原生滚动
      if (maxScroll(box) <= 1) return;
      // 先不捕获指针：立刻捕获会把后续 click 重定向到容器，年份芯片就点不动了
      pending = true; moved = false; startX = e.clientX; startL = box.scrollLeft; pid = e.pointerId;
    });

    box.addEventListener('pointermove', function (e) {
      if (!pending) return;
      var d = e.clientX - startX;
      if (!moved) {
        if (Math.abs(d) < DRAG_MIN) return;
        moved = true;                                            // 确认是拖动，此刻才捕获
        box.classList.add('dragging');
        try { box.setPointerCapture(pid); } catch (err) {}
      }
      box.scrollLeft = startL - d;
      paint(box);
    });

    function end() {
      if (moved) {
        var kill = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
        box.addEventListener('click', kill, { capture: true, once: true });
        setTimeout(function () { box.removeEventListener('click', kill, true); }, 0);
        try { box.releasePointerCapture(pid); } catch (err) {}
      }
      pending = false; moved = false; pid = null;
      box.classList.remove('dragging');
    }
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    window.addEventListener('pointerup', end);
  }

  /* ---------------- 箭头 ---------------- */
  function bindArrows(box, bar) {
    var btns = bar.querySelectorAll('.jarrow');
    for (var i = 0; i < btns.length; i++) {
      (function (b) {
        b.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          var step = Math.max(140, box.clientWidth * STEP_RATIO);
          box.scrollBy({ left: b.classList.contains('l') ? -step : step, behavior: 'smooth' });
        });
      })(btns[i]);
    }
  }

  /* ---------------- 点选后居中 ---------------- */
  function centerChip(box, a) {
    var target = a.offsetLeft - (box.clientWidth - a.offsetWidth) / 2;
    target = Math.max(0, Math.min(maxScroll(box), target));
    if (box.scrollTo) box.scrollTo({ left: target, behavior: 'smooth' });
    else box.scrollLeft = target;
  }

  /* ---------------- 装配 ---------------- */
  function setup(box, withArrows) {
    if (box.dataset.navReady) return;
    box.dataset.navReady = '1';

    var bar = box.closest ? box.closest('.jump') : null;
    if (withArrows && bar) bindArrows(box, bar);

    box.addEventListener('wheel', onWheel, { passive: false });
    bindDrag(box);
    box.addEventListener('scroll', function () { paint(box); }, { passive: true });

    if (withArrows) {
      box.addEventListener('click', function (e) {
        var a = e.target.closest ? e.target.closest('a') : null;
        if (a && box.contains(a)) centerChip(box, a);
      });
    }

    window.addEventListener('resize', function () { paint(box); });
    if (window.ResizeObserver) new ResizeObserver(function () { paint(box); }).observe(box);
    paint(box);
  }

  function boot() {
    var i;
    var bars = document.querySelectorAll('.jump-in');
    for (i = 0; i < bars.length; i++) setup(bars[i], true);

    var mods = document.querySelectorAll('.mods');
    for (i = 0; i < mods.length; i++) setup(mods[i], false);

    // 直接用 #y2013 这类锚点进来时，把对应芯片滚出来
    setTimeout(function () {
      var hash = location.hash;
      if (!/^#y\d{4}$/.test(hash)) return;
      var a = document.querySelector('.jump-in a[href="' + hash + '"]');
      if (a) centerChip(a.parentNode, a);
    }, 140);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
