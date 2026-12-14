/* 卡片详情展开 / 收起 + 桌面端简介预览高度对齐（事件委托，无需逐卡绑定） */
(function () {
  var MOBILE = function () { return window.matchMedia('(max-width:720px)').matches; };

  function setOpen(card, open) {
    card.classList.toggle('open', open);
    var btn = card.querySelector('.card-toggle');
    if (btn) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      var lab = btn.querySelector('.t-lab');
      if (lab) lab.textContent = open ? '收起详情' : '展开详情';
    }
    if (!open) alignOne(card);
  }

  /* 桌面端：把简介预览的高度调到与图片拼齐，多余文字自然隐藏 */
  function alignOne(card) {
    var peek = card.querySelector('.intro-peek');
    if (!peek || card.classList.contains('open') || MOBILE()) {
      if (peek) peek.style.maxHeight = '';
      return;
    }
    var fig = card.querySelector('.fig');
    var toggle = card.querySelector('.card-toggle');
    var kv = card.querySelector('.kv');
    var body = card.querySelector('.body');
    if (!fig || !toggle || !body) return;

    peek.style.maxHeight = '';                       // 先还原再测量
    var figH = fig.offsetHeight;                     // 图片框高度（含内边距）
    var bodyTop = body.getBoundingClientRect().top;
    var kvBottom = kv ? (kv.getBoundingClientRect().bottom - bodyTop) : 44;
    var toggleH = toggle.offsetHeight + 6;           // 按钮高度 + 间距
    var avail = Math.round(figH - kvBottom - toggleH - 6);
    // 至少露出 3 行，最多不超过图片高度，避免预览比图还高
    var minH = Math.round(parseFloat(getComputedStyle(peek).lineHeight) * 3) || 72;
    peek.style.maxHeight = Math.max(minH, Math.min(figH, avail)) + 'px';
  }

  function alignAll() {
    [].forEach.call(document.querySelectorAll('.card'), alignOne);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.card-toggle') : null;
    if (!btn) return;
    var card = btn.closest('.card');
    if (!card) return;
    setOpen(card, !card.classList.contains('open'));
  });

  /* 灯箱退出时展开当前卡片，让"定位到介绍"仍然成立 */
  window.__openCard = function (card) {
    if (card && card.classList.contains('card') && !card.classList.contains('open')) {
      setOpen(card, true);
    }
  };

  window.__alignCards = alignAll;

  var rt;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(alignAll, 120);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { requestAnimationFrame(alignAll); });
  } else {
    requestAnimationFrame(alignAll);
  }
  window.addEventListener('load', function () { requestAnimationFrame(alignAll); });
})();
