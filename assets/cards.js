/* 卡片详情：桌面端按"详情是否超图高"智能决定折叠 / 全文；手机端默认折叠
   事件委托，无需逐卡绑定 */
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

  /* 桌面端智能分类：详情全文高度 <= 图片高度 → 直接全文展示，隐藏预览和按钮 */
  function classify(card) {
    if (MOBILE()) { card.classList.remove('auto-open'); return; }
    var detail = card.querySelector('.card-detail');
    var fig = card.querySelector('.fig');
    var body = card.querySelector('.body');
    if (!detail || !fig || !body) return;
    // 临时脱离文档流测量全文高度（用 body 宽度保证换行一致）
    var prevD = detail.style.display, prevP = detail.style.position,
        prevV = detail.style.visibility, prevW = detail.style.width;
    detail.style.display = 'block';
    detail.style.position = 'absolute';
    detail.style.visibility = 'hidden';
    detail.style.width = body.clientWidth + 'px';
    var dh = detail.scrollHeight;
    detail.style.display = prevD;
    detail.style.position = prevP;
    detail.style.visibility = prevV;
    detail.style.width = prevW;
    var fh = fig.offsetHeight;
    card.classList.toggle('auto-open', dh <= fh + 8);
  }

  /* 桌面端：把简介预览的高度调到与图片拼齐，多余文字自然隐藏 */
  function alignOne(card) {
    var peek = card.querySelector('.intro-peek');
    if (!peek || card.classList.contains('open') || card.classList.contains('auto-open') || MOBILE()) {
      if (peek) peek.style.maxHeight = '';
      return;
    }
    var fig = card.querySelector('.fig');
    var toggle = card.querySelector('.card-toggle');
    var kv = card.querySelector('.kv');
    var body = card.querySelector('.body');
    if (!fig || !toggle || !body) return;

    peek.style.maxHeight = '';
    var figH = fig.offsetHeight;
    var bodyTop = body.getBoundingClientRect().top;
    var kvBottom = kv ? (kv.getBoundingClientRect().bottom - bodyTop) : 44;
    var toggleH = toggle.offsetHeight + 6;
    var avail = Math.round(figH - kvBottom - toggleH - 6);
    var minH = Math.round(parseFloat(getComputedStyle(peek).lineHeight) * 3) || 72;
    peek.style.maxHeight = Math.max(minH, Math.min(figH, avail)) + 'px';
  }

  function alignAll() {
    [].forEach.call(document.querySelectorAll('.card'), function (card) {
      classify(card);
      alignOne(card);
    });
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.card-toggle') : null;
    if (!btn) return;
    var card = btn.closest('.card');
    if (!card) return;
    setOpen(card, !card.classList.contains('open'));
  });

  /* 灯箱退出时展开当前卡片 */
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

  function boot() { requestAnimationFrame(alignAll); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  window.addEventListener('load', boot);
})();
