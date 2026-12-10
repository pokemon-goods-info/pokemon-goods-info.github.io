(function () {
  var D = window.GOODS, items = D.items, names = D.names, all = D.all || D.names;
  var today = new Date(D.today + "T00:00:00");
  var W = "日月火水木金土";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var dt = function (s) { return new Date(s + "T00:00:00"); };
  var key = function (i) { return i.r || i.v || i.a; };

  // ---------- 1 件のカード（build.py の item_li と同じ形） ----------
  function card(i) {
    var cls, lab, d;
    if (i.r) { d = dt(i.r); var fut = d > today; cls = fut ? "future" : ""; lab = fut ? "発売予定" : "発売"; }
    else if (i.v) { d = dt(i.v); cls = "future"; lab = "予約開始"; }
    else { d = dt(i.a); cls = "ann"; lab = "発表"; }
    var y = d.getFullYear() !== today.getFullYear() ? '<span class="y">' + d.getFullYear() + "</span>" : "";
    var chips = i.p.map(function (p) { return '<a class="chip" href="pokemon/' + p + '.html">' + esc(names[p]) + "</a>"; }).join("");
    var th = i.img ? '<a class="thumb" href="' + esc(i.u) + '" target="_blank" rel="noopener"><img src="' + esc(i.img) +
      '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></a>' : "";
    return '<li class="item">' + th + '<div class="date ' + cls + '"><span class="lab">' + lab + '</span><span class="md">' +
      (d.getMonth() + 1) + "/" + d.getDate() + "</span>" + y + '</div><div class="body">' +
      '<a class="title" href="' + esc(i.u) + '" target="_blank" rel="noopener">' + esc(i.t) + '<span class="ext">↗</span></a>' +
      '<span class="maker">' + esc(i.m) + "</span>" + sched(i) + (chips ? '<div class="chips">' + chips + "</div>" : "") + "</div></li>";
  }
  // 売り場ごとの日程（店頭とオンラインで日が違うときなど）。build.py の sched_html() と同じ形
  function sched(i) {
    if (!i.ds || !i.ds.length) return "";
    var md = function (d) { return (d.getMonth() + 1) + "/" + d.getDate() + "（" + W[d.getDay()] + "）"; };
    return '<ul class="sched">' + i.ds.map(function (s) {
      var d = dt(s[2]), u = s[4] ? dt(s[4]) : null, rsv = s[0] !== "発売";
      var span = md(d) + (s[3] || "") + (u ? "〜" + md(u) : "");
      // 今まさに受付中・今日からのものに目印（build.py の sched_html() と同じ）
      var live = (u && d <= today && today <= u) || +d === +today;
      var badge = live && rsv ? '<span class="live">受付中</span>' : (+d === +today ? '<span class="live">今日から</span>' : "");
      return '<li class="' + (rsv ? "rsv" : "") + '"><b>' + esc(s[0]) + "</b> " + span + ' <span class="wh">' + esc(s[1] || "") + "</span>" + badge + "</li>";
    }).join("") + "</ul>";
  }

  // 日付ごとに見出しを付けて並べる。多いときは「もっと見る」で続きを出す
  var shown = [], limit = 0;
  function render(head, list, grouped) {
    shown = list; limit = 30;
    $("listhead").firstChild.nodeValue = head + " ";
    $("count").textContent = list.length ? list.length + " 件" : "";
    $("clear").hidden = false;  // 絞り込んだ一覧には、解除ボタンを出す（新着一覧では latest() が隠す）
    draw(grouped);
  }
  function draw(grouped) {
    var out = "", last = "";
    if (!shown.length) out = '<p class="empty-msg">見つかりませんでした。別の名前でも探してみてください。</p>';
    var chunk = shown.slice(0, limit);
    var buf = [];
    // 日付の見出しもカードと同じ並びに入れる（PC で横に並べたとき、1 日 1 件でも列が空かないように）
    chunk.forEach(function (i) {
      var k = key(i);
      if (grouped && k !== last) {
        var d = dt(k);
        buf.push('<li class="dayhead">' + (d.getFullYear() !== today.getFullYear() ? d.getFullYear() + "年" : "") +
          (d.getMonth() + 1) + "月" + d.getDate() + "日（" + W[d.getDay()] + "）</li>");
        last = k;
      }
      buf.push(card(i));
    });
    if (buf.length) out += '<ul class="items">' + buf.join("") + "</ul>";
    if (shown.length > limit) out += '<button class="more" id="more">もっと見る（残り ' + (shown.length - limit) + " 件）</button>";
    $("list").innerHTML = out;
    var m = $("more");
    if (m) m.onclick = function () { limit += 30; draw(grouped); };
  }
  function latest() { render("新着グッズ", items, true); $("clear").hidden = true; $("hint").hidden = true; }
  // 日付の選択・名前の検索を解除して、すべての新着グッズに戻す
  function clearAll() {
    sel = null; $("q").value = "";
    if (typeof cal === "function") cal();
    latest();
  }
  $("clear").onclick = function () { clearAll(); $("listhead").scrollIntoView({ behavior: "smooth", block: "start" }); };

  // ---------- 推しの名前で探す（ひらがなでも OK） ----------
  // 入力候補（ブラウザ標準の候補は並びがばらばらなので自前で出す）。
  // 入力した文字で始まる名前を先に、その中は 50 音順。図鑑番号とグッズの件数も添える
  var count = {};
  items.forEach(function (i) { i.p.forEach(function (p) { count[p] = (count[p] || 0) + 1; }); });
  var box = $("suggest"), pick = -1;
  function suggest(raw) {
    var q = kata(raw.trim());
    if (!q) { box.hidden = true; return; }
    var hit = Object.keys(all).filter(function (p) { return all[p].indexOf(q) >= 0; });  // 1025 匹すべてから
    hit.sort(function (a, b) {
      var sa = all[a].indexOf(q) === 0 ? 0 : 1, sb = all[b].indexOf(q) === 0 ? 0 : 1;
      return sa - sb || all[a].localeCompare(all[b], "ja");
    });
    pick = -1;
    if (!hit.length) { box.hidden = true; return; }
    box.innerHTML = hit.slice(0, 10).map(function (p) {
      var c = count[p] || 0;
      return '<li role="option"><button type="button" data-n="' + esc(all[p]) + '"><span class="no">No.' + ("000" + p).slice(-4) +
        '</span><span class="nm">' + esc(all[p]) + '</span><span class="ct' + (c ? "" : " zero") + '">' + (c ? c + "件" : "見つかりません") + "</span></button></li>";
    }).join("");
    box.hidden = false;
  }
  function choose(n) { $("q").value = n; $("q").dispatchEvent(new Event("input")); box.hidden = true; toResults(); }
  // 結果の一覧はページの下の方にあるので、決めたらそこまで動かす（キーボードも閉じる）
  function toResults() {
    box.hidden = true; $("q").blur();
    // キーボードが閉じて画面の高さが変わってから動かす（先に動かすと位置がずれる）
    setTimeout(function () { window.scrollTo({ top: $("listhead").getBoundingClientRect().top + window.pageYOffset - 8, behavior: "smooth" }); }, 120);
  }
  $("hint").onclick = toResults;
  box.addEventListener("mousedown", function (e) { e.preventDefault(); });  // 押した瞬間に入力欄のフォーカスが外れて消えないように
  box.addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) choose(b.getAttribute("data-n")); });
  $("q").addEventListener("keydown", function (e) {
    var bs = box.querySelectorAll("button");
    if (e.isComposing || e.keyCode === 229) return;  // 日本語入力の変換を確定する Enter には何もしない（勝手に移動しない）
    if (box.hidden || !bs.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      pick = (pick + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length;
      bs.forEach(function (b, k) { b.classList.toggle("on", k === pick); });
    } else if (e.key === "Enter" && pick >= 0) { e.preventDefault(); choose(bs[pick].getAttribute("data-n")); }  // ↑↓ で候補を選んだときだけ
    else if (e.key === "Escape") { box.hidden = true; }
  });
  $("q").addEventListener("blur", function () { box.hidden = true; });
  $("q").addEventListener("focus", function () { suggest(this.value); });
  function kata(s) { return s.replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); }); }
  $("q").addEventListener("input", function () {
    var raw = this.value.trim(), q = kata(raw);
    suggest(this.value);
    if (!q) { sel = null; cal(); return latest(); }
    // ポケモン名とぴったり同じなら、そのポケモンのタグだけで探す（「プリン」で「プリント」を拾わない）
    var exact = Object.keys(names).filter(function (p) { return names[p] === q; });
    var ids = exact.length ? exact : Object.keys(names).filter(function (p) { return names[p].indexOf(q) >= 0; });
    var hit = items.filter(function (i) {
      return (!exact.length && i.t.indexOf(q) >= 0) || i.p.some(function (p) { return ids.indexOf(String(p)) >= 0; });
    });
    render("「" + raw + "」のグッズ", hit, true);
    $("hint").hidden = false;
    $("hint").textContent = hit.length ? "↓ " + hit.length + " 件見つかりました（タップで表示）" : "「" + raw + "」のグッズは、まだ見つかっていません。新作が出たらここに載ります。";
  });

  // ---------- これから発売 ----------
  // 発売日と予約開始日の両方を「予定」として並べる
  // 売り場ごとの日程があればそれを使い、無ければ発売日・予約開始日を使う
  function events(i) {
    if (i.ds && i.ds.length) return i.ds.map(function (s) { return { d: s[2], lab: (s[1] ? s[1] + " " : "") + (s[3] ? s[3] + "〜" : "") + s[0] + (s[4] ? "（〜" + (dt(s[4]).getMonth() + 1) + "/" + dt(s[4]).getDate() + "）" : "") }; });
    var ev = [];
    if (i.r) ev.push({ d: i.r, lab: "発売" });
    if (i.v && i.v !== i.r) ev.push({ d: i.v, lab: "予約開始" });
    return ev;
  }
  var up = [];
  items.forEach(function (i) {
    events(i).forEach(function (e) { if (dt(e.d) >= today) up.push({ i: i, d: e.d, lab: e.lab }); });
  });
  up.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  if (up.length) {
    $("upcoming").innerHTML = up.slice(0, 12).map(function (e) {
      var d = dt(e.d), i = e.i;
      return '<a class="up' + (/予約|抽選|受注/.test(e.lab) ? " rsv" : "") + '" href="' + esc(i.u) + '" target="_blank" rel="noopener">' +
        (i.img ? '<span class="up-img"><img src="' + esc(i.img) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></span>' : "") +
        '<div class="d">' +
        (d.getMonth() + 1) + "/" + d.getDate() + "（" + W[d.getDay()] + "）" + e.lab + '</div><div class="t">' + esc(i.t) +
        '</div><div class="m">' + esc(i.m) + "</div></a>";
    }).join("");
  } else {
    $("upsec").hidden = true;
  }

  // ---------- カレンダー ----------
  var cur = new Date(today.getFullYear(), today.getMonth(), 1), sel = null, byDay = {};
  // 発売日と予約開始日の両方をカレンダーに載せる
  items.forEach(function (i) {
    var seen = {};
    events(i).forEach(function (e) { if (!seen[e.d]) { seen[e.d] = 1; (byDay[e.d] = byDay[e.d] || []).push(i); } });
  });
  function ymd(y, m, d) { return y + "-" + ("0" + (m + 1)).slice(-2) + "-" + ("0" + d).slice(-2); }
  function cal() {
    var y = cur.getFullYear(), m = cur.getMonth();
    $("ym").textContent = y + "年" + (m + 1) + "月";
    var h = W.split("").map(function (w, k) { return '<div class="dow' + (k === 0 ? " sun" : k === 6 ? " sat" : "") + '">' + w + "</div>"; }).join("");
    var start = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    for (var k = 0; k < start; k++) h += '<div class="day empty"></div>';
    for (var d = 1; d <= days; d++) {
      var kk = ymd(y, m, d), n = (byDay[kk] || []).length, wd = (start + d - 1) % 7;
      var cls = "day" + (n ? " has" : "") + (kk === D.today ? " today" : "") + (kk === sel ? " sel" : "") + (wd === 0 ? " sun" : wd === 6 ? " sat" : "");
      h += '<button class="' + cls + '" data-k="' + kk + '" aria-label="' + (m + 1) + "月" + d + "日 " + n + '件"><span class="n">' + d + "</span>" +
        (n ? '<span class="cnt">' + n + "件</span>" : "") + "</button>";
    }
    $("grid").innerHTML = h;
  }
  $("grid").addEventListener("click", function (e) {
    var b = e.target.closest("button.day"); if (!b) return;
    // 選んでいる日をもう一度押したら、選択を解除して新着一覧に戻る
    if (b.getAttribute("data-k") === sel) { clearAll(); return; }
    sel = b.getAttribute("data-k"); cal();
    var d = dt(sel);
    render((d.getMonth() + 1) + "月" + d.getDate() + "日（" + W[d.getDay()] + "）の発売・予約", byDay[sel] || [], false);
    $("listhead").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  $("prev").onclick = function () { cur.setMonth(cur.getMonth() - 1); cal(); };
  $("next").onclick = function () { cur.setMonth(cur.getMonth() + 1); cal(); };
  cal(); latest();
})();
