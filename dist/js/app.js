"use strict";
(() => {
  const $ = (s) => document.querySelector(s);
  const dashboard = $("#dashboard"),
    dialog = $("#dialog");
  const storageKey = "trailtab.trip.v1";
  const glyphs = {
    mountain: "M2 19 9 6l5 8 3-5 5 10H2Zm4-7 3 1 2-2",
    sliders: "M3 7h7m4 0h7M3 17h11m4 0h3M10 4v6m6 4v6",
    pin: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
    wallet: "M4 7h15v13H4a1 1 0 0 1-1-1V6l13-3v4m3 5h-5v4h5",
    group:
      "M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m10-13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm3-3a4 4 0 0 1 0 7m2 4a4 4 0 0 1 3 4v1",
    move: "M3 7h16m-4-4 4 4-4 4m6 6H5m4-4-4 4 4 4",
    arrow: "M4 12h15m-5-5 5 5-5 5",
    book: "M4 4h14a2 2 0 0 1 2 2v14H6a2 2 0 0 1-2-2V4Zm0 13h16M8 5v11",
    ott: "M3 5h18v12H3zM8 21h8m-6-13 5 3-5 3z",
    stay: "M3 20V7m18 13v-8H3m3 0V7h6v5m0-5h5a4 4 0 0 1 4 4M3 17h18",
    accommodation: "M3 20V7m18 13v-8H3m3 0V7h6v5m0-5h5a4 4 0 0 1 4 4M3 17h18",
    food: "M4 3v5c0 4 6 4 6 0V3M7 3v18m11 0v-8h-4c0-5 1-9 4-10v10",
    transport: "M4 14 6 8h12l2 6m-17 0h18v5H3v-5Zm3 5v2m12-2v2M7 16h1m8 0h1",
    travel: "M4 14 6 8h12l2 6m-17 0h18v5H3v-5Zm3 5v2m12-2v2M7 16h1m8 0h1",
    activities:
      "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 0v2m0 2v2m0 2v2",
    fun:
      "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 0v2m0 2v2m0 2v2",
    entertainment:
      "M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 0v2m0 2v2m0 2v2",
    shopping: "M6 7h12l1 13H5L6 7Zm3 0a3 3 0 0 1 6 0",
    other: "M3 5h8l9 9-7 7-10-10V5Zm5 3h.01",
    radar: "M12 3a9 9 0 1 0 9 9m-9-5a5 5 0 1 0 5 5m-5-1 5-5",
    alert: "M12 9v4m0 4h.01M10.3 3.9 1.8 18.5a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
    plus: "M12 5v14M5 12h14",
    check: "m4 12 5 5 11-11",
    down: "m6 9 6 6 6-6",
    close: "m6 6 12 12M6 18 18 6",
    clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v6l4 2",
    flag: "M5 21V4c4-3 8 3 14 0v10c-6 3-10-3-14 0",
    reset: "M3 10a9 9 0 1 1 1 8M3 4v6h6",
  };
  const icon = (name) =>
    '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    glyphs[name] +
    '"/></svg>';
  document
    .querySelectorAll("[data-icon]")
    .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
  const esc = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const nf = new Intl.NumberFormat("en-IN");
  const baseCurrency=()=>trip?.baseCurrency || "INR";
  const currencyLabel=()=>baseCurrency()==="INR" ? "₹" : baseCurrency();
  const money = (paise,currency=baseCurrency()) => {
    const n = BigInt(Math.abs(paise));
    const coins = n % 100n;
    return (
      (paise < 0 ? "−" : "") +
      (currency==="INR" ? "₹" : currency+" ") +
      nf.format(n / 100n) +
      (coins ? "." + String(coins).padStart(2, "0") : "")
    );
  };
  const plural = (n, noun) => n + " " + noun + (n === 1 ? "" : "s");
  const name = (id) => trip.members.find((m) => m.id === id)?.name || "";
  const avatar = (m, i) =>
    '<span aria-hidden="true" class="avatar av' +
    (i % 6) +
    '">' +
    esc([...m.name][0].toLocaleUpperCase()) +
    "</span>";
  const pair = (from, to) =>
    '<span class="person-pair"><span>' +
    esc(name(from)) +
    "</span>" +
    icon("arrow") +
    '<span class="visually-hidden"> pays </span><span>' +
    esc(name(to)) +
    "</span></span>";
  let book, trip,
    previous = null,
    canStore = true,
    corrupt = false,
    filter = "All",
    pending = [],
    toastTimer;
  function storageWarning(message) {
    const el = $("#storage-warning");
    el.textContent = message;
    el.hidden = !message;
  }
  const loadTrip = (raw) => TripStore.parse(raw);
  function selectBook(next) { book = next; trip = TripStore.active(book); }
  let remote = false, remoteView = null, remoteHealth = null, pendingWrite = false;
  const canManage=()=>trip?.access?.owner!==false;
  function initLocal() {
  try { previous = localStorage.getItem(storageKey); } catch { canStore = false; }
  try {
    selectBook(previous ? loadTrip(previous) : TripStore.create(Ledger.sample()));
  } catch {
    corrupt = true;
    selectBook(TripStore.create(Ledger.sample()));
    storageWarning("The saved trip could not be read. Restore the sample in Trip settings to replace unreadable data.");
  }
  if (!previous && canStore) {
    try {
      const raw = JSON.stringify(book);
      localStorage.setItem(storageKey, raw);
      previous = raw;
    } catch { canStore = false; }
  }
  if (!canStore) storageWarning("Browser storage is unavailable. Changes will last for this tab only.");
  }
  async function loadRemote(id) {
    const groups = await TrailAPI.request("/groups");
    if (!groups.length) {
      dashboard.innerHTML = '<p class="notice">No database trips. <button class="btn" data-action="new-form">Create a trip</button> <button class="btn" data-action="remote-import">Import browser trips</button></p>';
      selectBook({version:2,activeTripId:"empty",trips:[{...Ledger.newTrip("No trips"),id:"empty"}]});
      return;
    }
    id = groups.some(g=>g.id===id) ? id : (groups.some(g=>g.id==="munnar") ? "munnar" : groups[0].id);
    const [groupData, healthData] = await Promise.all([
      TrailAPI.request(TrailAPI.group(id)),
      TrailAPI.request("/reports/financial-health?groupId=" + encodeURIComponent(id)),
    ]);
    remoteView = groupData;
    remoteHealth = healthData;
    selectBook({version:2,activeTripId:id,trips:groups.map(g=>g.id===id ? remoteView.trip : g)});
    render();
  }
  async function commitBook(change, allowReplace = false, sample = false) {
    if (remote) {
      if (pendingWrite) throw Error("Wait for the current change to finish.");
      pendingWrite = true;
      try {
        const next = JSON.parse(JSON.stringify(book));
        change(next);
        const id = await TrailAPI.apply(book,next,sample);
        await loadRemote(id);
      } finally { pendingWrite = false; }
      return;
    }
    if (corrupt && !allowReplace) throw Error("Restore the sample before making changes.");
    const next = JSON.parse(JSON.stringify(book));
    change(next);
    const raw = JSON.stringify(next);
    const checked = loadTrip(raw);
    if (canStore) {
      if (localStorage.getItem(storageKey) !== previous) {
        sync();
        throw Error("The trip changed in another tab. Review it and try again.");
      }
      try { localStorage.setItem(storageKey, raw); } catch {
        throw Error("The browser could not save this change. Free browser storage and try again.");
      }
    }
    selectBook(checked);
    previous = raw;
    if (corrupt) { corrupt = false; storageWarning(""); }
    render();
  }
  function commit(change) { return commitBook((next) => change(TripStore.active(next))); }
  async function createTrip(newTrip, allowReplace = false) {
    const entry = TripStore.fresh(newTrip);
    await commitBook((next) => {
      if (corrupt && allowReplace) next.trips = [];
      next.trips.push(entry);
      next.activeTripId = entry.id;
    }, allowReplace, allowReplace);
    filter = "All";
    location.hash = "overview";
    render();
  }
  function sync() {
    const raw = localStorage.getItem(storageKey);
    if (raw === previous) return;
    const before = trip.id;
    try {
      selectBook(raw ? loadTrip(raw) : TripStore.create(Ledger.sample()));
      corrupt = false;
    } catch {
      previous = raw;
      corrupt = true;
      storageWarning("The saved trip could not be read. Restore the sample in Trip settings.");
      return;
    }
    previous = raw;
    if (before !== trip.id) filter = "All";
    if (dialog.open) dialog.close();
    storageWarning("");
    render();
  }
  window.addEventListener("storage", (e) => {
    if (!remote && canStore && (e.key === storageKey || e.key === null)) sync();
  });
  function notify(text) {
    clearTimeout(toastTimer);
    $("#toast").textContent = text;
    toastTimer = setTimeout(() => ($("#toast").textContent = ""), 4200);
  }
  const btn = (action, label, style = "pine", symbol = "") =>
    !canManage() && ["expense","budget-edit","members","radar-duration"].includes(action) ? "" :
    '<button type="button" class="btn ' +
    style +
    '" data-action="' +
    action +
    '">' +
    (symbol ? icon(symbol) : "") +
    label +
    "</button>";
  const heading = (label, symbol, right = "") =>
    '<div class="panel-head"><div class="heading-group">' +
    icon(symbol) +
    "<h2>" +
    label +
    "</h2></div>" +
    right +
    "</div>";
  const totalBar = (label, value) =>
    '<div class="table-foot"><span>' +
    label +
    "</span><strong>" +
    money(value) +
    "</strong></div>";
  const pct = new Intl.NumberFormat("en-IN", {maximumFractionDigits:2});
  const {decimalText}=TrailCurrency;
  let lastBudgetTrip, lastBudgetWidth;
  function budgetPanel(s) {
    const b = Insights.budget(trip, s.net);
    const oldWidth = lastBudgetTrip === trip.id ? lastBudgetWidth : b.visualPercentage;
    lastBudgetTrip = trip.id; lastBudgetWidth = b.visualPercentage;
    const rounded = Math.round(b.percentage*100)/100;
    const percentage = rounded === 100 && b.status === "exceeded" ? ">100" :
      [75,90,100].includes(rounded) && rounded > b.percentage ? "<"+rounded : pct.format(b.percentage);
    const message = {
      normal: "Spending is within budget.",
      approaching: "You have used " + percentage + "% of your trip budget.",
      critical: "Warning! You have used " + percentage + "% of your trip budget.",
      full: "You have reached your trip budget limit.",
      exceeded: "You have exceeded your trip budget by " + money(-b.remaining) + ".",
    }[b.status];
    return '<section class="panel budget-panel">' +
      heading("Trip budget","wallet",btn("budget-edit",b.configured ? "Edit budget" : "Set budget","outline")) +
      (b.configured ? '<div class="budget-body"><dl class="budget-values">' +
        [["Total budget",money(b.limit)],["Total spent",money(b.spent)],["Remaining",money(b.remaining)],["Used",percentage+"%"]].map(([k,v]) =>
          "<div><dt>"+k+"</dt><dd>"+v+"</dd></div>").join("") +
        '</dl><div class="budget-track '+b.status+'" role="progressbar" aria-label="Trip budget used" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+b.visualPercentage+
        '" aria-valuetext="'+percentage+' percent used"><span data-width="'+b.visualPercentage+'" style="width:'+oldWidth+
        '%"></span></div><p class="budget-message">'+message+'</p></div>'
        : '<p class="budget-empty">Set a spending limit for this trip. Net spending so far: <strong>'+money(b.spent)+'</strong>.</p>') + "</section>";
  }
  function budgetForm() {
    modal("Trip budget", '<form id="budget-form" class="fields" novalidate><label>Total budget ('+currencyLabel()+')<input name="amount" inputmode="decimal" value="' +
      (trip.budget ? decimalText(trip.budget) : "") + '" placeholder="20000" required></label>' +
      '<p class="help">Refunds reduce spending. Group repayments don’t affect the budget.</p>' +
      actions("Save budget") + (trip.budget ? btn("budget-remove","Remove budget","outline") : "") + '</form>');
  }
  function hero() {
    return (
      '<section class="hero"><div class="hero-body"><div class="eyebrow">' +
      icon("pin") +
      " Group travel ledger</div><h1>" +
      esc(trip.title) +
      '</h1><button class="crew-btn" data-action="members"><span class="avatars">' +
      trip.members.filter((m) => !m.archived).slice(0, 4).map(avatar).join("") +
      '</span><span class="crew-link">' +
      plural(trip.members.filter((m) => !m.archived).length, "active member") +
      "</span>" +
      icon("down") +
      "</button></div></section>"
    );
  }
  function stats(s) {
    const same = s.rows.every((r) => r.share === s.rows[0].share) && !s.refunded;
    const avg = s.rows.length
      ? Number(
          (BigInt(s.net) * 2n + BigInt(s.rows.length)) /
            (2n * BigInt(s.rows.length)),
        )
      : 0;
    const cards = [
      [
        remote ? "Total expenses" : "Total spent",
        money(s.net),
        plural(trip.expenses.length, "expense") + " logged",
        "wallet",
        "primary",
      ],
      [
        remote ? "Repaid so far" : same ? "Per person" : "Average share",
        money(remote ? remoteView?.repaid || 0 : avg),
        "Across " + plural(trip.members.length, "member"),
        "group",
        "",
      ],
      [
        remote ? "Members" : "To settle",
        remote ? String(trip.members.filter(m=>!m.archived).length) : money(s.outstanding),
        plural(pending.length, "repayment") + " pending",
        "move",
        "",
      ],
    ];
    return (
      '<div class="row stats">' +
      cards
        .map(
          ([label, value, note, symbol, style]) =>
            '<div class="col-4"><div class="stat ' +
            style +
            '"><small>' +
            label +
            "</small><strong>" +
            value +
            '</strong><span class="sub">' +
            note +
            '</span><span class="medal ' +
            (symbol === "move" ? "rust" : "") +
            '">' +
            icon(symbol) +
            "</span></div></div>",
        )
        .join("") +
      "</div>"
    );
  }
  function expenseTable(items, full = false) {
    let rows = items
      .map(
        (e) =>
          '<tr><td><button class="row-link" data-action="receipt" data-id="' +
          esc(e.id) +
          '"><span class="cat-icon c-' +
          e.category.toLowerCase() +
          '">' +
          icon(e.category.toLowerCase()) +
          '</span><span><span class="expense-title">' +
          esc(e.description) +
          "</span><small>" +
          esc(e.category) +
          "</small></span></button></td><td>" +
          esc(name(e.payer)) +
          '</td><td class="split-col">' +
          e.type +
          '</td><td class="numeric">' +
          money(e.total) +
          "</td></tr>",
      )
      .join("");
    let content = rows
      ? '<table class="expenses" aria-label="Expenses"><thead><tr><th>Expense</th><th>Paid by</th><th class="split-col">Split</th><th class="numeric">Amount</th></tr></thead><tbody>' +
        rows +
        "</tbody></table>" +
        totalBar(
          full && filter !== "All"
            ? "Category total"
            : full || items.length === trip.expenses.length
              ? "Ledger total"
              : "Shown total",
          items.reduce((n, e) => n + e.total, 0),
        )
      : '<div class="empty"><strong>' +
        (!trip.expenses.length
          ? "The ledger is open."
          : "No expenses in this category.") +
        "</strong><p>" +
        (!trip.expenses.length
          ? "Add your first expense to start splitting."
          : "Choose another category to view its receipts.") +
        "</p></div>";
    return (
      '<section class="panel">' +
      heading(
        "Expense ledger",
        "book",
        btn("expense", "Add expense", "pine", "plus"),
      ) +
      content +
      (!full && trip.expenses.length > 4
        ? '<div class="card-bottom"><a class="link-btn" href="#expenses">View all expenses</a></div>'
        : "") +
      "</section>"
    );
  }
  function transfers(full = false) {
    const signedIn=trip.access?.signInEnabled;
    const canRecord=p=>!signedIn || (p.from===trip.access.memberId && trip.members.some(m=>m.id===p.to && m.linked && !m.archived));
    let list = pending
      .map(
        (p, i) =>
          '<div class="transfer"><div class="transfer-line">' +
          pair(p.from, p.to) +
          "<strong>" +
          money(p.amount) +
          '</strong></div><div class="transfer-line"><span class="pending-tag">Due</span>' + (canRecord(p) ? '<button class="chip" data-action="settle" data-index="' +
          i +
          '">' +
          icon("check") +
          "Record payment</button>" :
          signedIn && p.from===trip.access.memberId ? "<small>Receiver needs a linked Google account</small>" : "")+"</div></div>",
      )
      .slice(0, full ? undefined : 3);
    let body = pending.length
      ? '<div class="pending-list">' + list.join("") + "</div>"
      : remoteView?.awaitingReceipt ? '<div class="empty"><p>Payments are awaiting receiver confirmation. See activity history.</p></div>' :
        '<div class="empty complete"><strong>' +
        icon("check") +
        (trip.expenses.length ? "All expenses settled" : "No repayments yet") +
        "</strong><p>" +
        (trip.expenses.length
          ? "Every member’s balance is zero."
          : "Repayments appear after expenses are added.") +
        "</p></div>";
    return (
      '<section class="panel">' +
      heading(
        "Settlements",
        "move",
        '<span class="meta-count">' + pending.length + " open</span>",
      ) +
      body +
      (signedIn && canManage() && pending.length && !trip.access.memberId ?
        '<p class="help">Link your Google account to your own entry under Manage members to record payments.</p>' : "")+
      (!full
        ? '<div class="card-bottom"><a class="link-btn" href="#settlements">View settlements &amp; history</a></div>'
        : "") +
      "</section>"
    );
  }
  function balances(s) {
    const body = s.rows
      .map(
        (r, i) =>
          '<tr><td><span class="person">' +
          avatar(r, i) +
          esc(r.name) +
          '</span></td><td class="numeric">' +
          money(r.paid) +
          '</td><td class="numeric">' +
          money(r.share) +
          '</td>' + (remote ? '<td class="numeric">' + ([r.repaid ? "Paid "+money(r.repaid) : "", r.received ? "Received "+money(r.received) : ""].filter(Boolean).join(" / ") || "—") + '</td>' : "") + '<td class="numeric ' +
          (r.balance > 0 ? "positive" : r.balance < 0 ? "negative" : "") +
          '">' +
          (r.balance > 0 ? "+" : "") +
          money(r.balance) +
          "</td></tr>",
      )
      .join("");
    return (
      '<section class="panel balance-panel">' +
      heading(
        "Member balances",
        "group",
        btn("members", "Members", "outline"),
      ) +
      (body
        ? '<table class="balances"><thead><tr><th>Member</th><th class="numeric">Paid</th><th class="numeric">Share</th>' + (remote ? '<th class="numeric">Repayment</th>' : "") + '<th class="numeric">Balance</th></tr></thead><tbody>' +
          body +
          '</tbody></table><p class="balance-note">Positive balances receive money. Negative balances owe money.</p>'
        : '<div class="empty"><p>Add your first member to open the balance sheet.</p></div>') +
      "</section>"
    );
  }
  const radarColors = {
    Food: "#c5842a",
    Travel: "#2f6b74",
    Accommodation: "#1c4233",
    Shopping: "#8b4b75",
    Entertainment: "#5c5f9b",
    OTT: "#156a65",
    Other: "#7f7965",
  };
  const radarBadgeClass = (status) =>
    status === "High Risk" ? "risk-high" : status === "Moderate Risk" ? "risk-moderate" : "risk-healthy";
  function categoryDonut(categoryStats) {
    const items = categoryStats.items;
    const total = categoryStats.totalPaise;
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    const arcs = total > 0
      ? items
          .filter((c) => c.totalPaise > 0)
          .map((c) => {
            const length = (c.totalPaise / total) * circumference;
            const seg =
              '<circle class="radar-donut-seg" cx="70" cy="70" r="' + radius + '" fill="none" stroke="' +
              radarColors[c.category] + '" stroke-width="18" stroke-dasharray="' +
              length.toFixed(2) + " " + circumference.toFixed(2) + '" stroke-dashoffset="' +
              (-offset).toFixed(2) + '"><title>' + esc(c.category) + ": " + money(c.totalPaise) + " (" + c.percentage + "%)</title></circle>";
            offset += length;
            return seg;
          })
          .join("")
      : "";
    return '<div class="radar-donut-wrap">' +
      '<svg class="radar-donut" viewBox="0 0 140 140" role="img" aria-label="Category spending distribution">' +
      '<circle cx="70" cy="70" r="' + radius + '" fill="none" stroke="#e4e7d9" stroke-width="18"></circle>' +
      arcs +
      '<text x="70" y="65" text-anchor="middle" class="radar-donut-label">Total</text>' +
      '<text x="70" y="83" text-anchor="middle" class="radar-donut-total">' + esc(money(total)) + '</text>' +
      '</svg>' +
      '<ul class="radar-cat-list">' +
      items.map((c) =>
        '<li><span class="radar-cat-name"><span class="radar-dot" style="background:' + radarColors[c.category] + '"></span>' +
        esc(c.category) + '</span><span class="radar-cat-val"><strong>' + money(c.totalPaise) + '</strong> <small>' +
        c.percentage + '%</small></span></li>'
      ).join("") +
      '</ul></div>';
  }
  function radarSection(s) {
    const data = remoteHealth && remoteHealth.groupId === trip.id
      ? remoteHealth
      : Radar.analyze(trip, { summary: s });
    const { budget: b, categories: cats, unusual, contributions, prediction, health } = data;
    const pctText = b.configured ? (b.percentage > 100 && Math.round(b.percentage * 100) / 100 === 100 ? ">100" : pct.format(b.percentage)) + "%" : "Not set";
    const thresholdNote = !b.configured
      ? "Set a trip budget to activate 75%, 90%, and 100% alerts."
      : b.status === "exceeded"
        ? "Alert (100%+): Budget exceeded by " + money(-b.remaining) + "."
        : b.status === "full"
          ? "Alert (100%): Budget limit reached."
          : b.status === "critical"
            ? "Alert (90%+): Critical — " + pctText + " of budget used."
            : b.status === "approaching"
              ? "Alert (75%+): Approaching limit — " + pctText + " of budget used."
              : "Healthy pace — " + pctText + " of budget used.";
    const maxPaid = contributions.items.reduce((m, x) => Math.max(m, x.paidPaise), 0);
    return '<section class="radar-section" aria-label="Financial Health Radar">' +
      '<div class="radar-section-head"><div><div class="eyebrow">' + icon("radar") +
      ' Group analytics</div><h2>Financial Health Radar</h2></div>' +
      '<div class="radar-head-actions"><span class="health-pill ' + radarBadgeClass(health.status) + '">' +
      esc(health.status) + '</span>' + btn("radar-duration", "Trip duration", "outline", "clock") + '</div></div>' +
      '<div class="row layout">' +
      '<div class="col-12 col-lg-7"><section class="panel radar-card radar-status-card">' +
      heading("Health status &amp; recommendations", "radar", '<span class="health-pill ' + radarBadgeClass(health.status) + '">' + esc(health.status) + '</span>') +
      '<div class="radar-card-body">' +
      '<div class="radar-subblock"><h3>Why this status</h3><ul class="radar-list">' +
      health.reasons.map((r) => '<li>' + esc(r) + '</li>').join("") + '</ul></div>' +
      '<div class="radar-subblock"><h3>Smart recommendations</h3><ul class="radar-recs">' +
      health.recommendations.map((r) => '<li>' + esc(r) + '</li>').join("") + '</ul></div>' +
      '</div></section></div>' +
      '<div class="col-12 col-lg-5"><section class="panel radar-card">' +
      heading("Estimated final trip cost", "clock", '<span class="meta-count">Estimate</span>') +
      '<div class="radar-card-body">' +
      '<div class="radar-forecast-main"><strong>' + money(prediction.estimatedFinalPaise) + '</strong>' +
      '<span class="radar-forecast-tag">Projected estimate (' + prediction.elapsedDays + ' of ' + prediction.totalDays + ' days' +
      (prediction.durationConfigured ? '' : ' · default 7d') + ')</span></div>' +
      '<dl class="radar-mini-grid"><div><dt>Daily pace</dt><dd>' + money(prediction.dailyAveragePaise) + '/day</dd></div>' +
      '<div><dt>Current net spend</dt><dd>' + money(b.spent) + '</dd></div></dl>' +
      (prediction.exceedsBudget
        ? '<p class="radar-alert warn">' + icon("alert") + '<span>Estimated final cost exceeds your ' + money(b.limit) + ' budget by <strong>' + money(prediction.projectedOverrunPaise) + '</strong>.</span></p>'
        : b.configured
          ? '<p class="radar-alert ok">Projected total stays within your ' + money(b.limit) + ' budget.</p>'
          : '<p class="help">Set a trip budget and trip duration for budget overrun forecasts.</p>') +
      '</div></section></div>' +
      '<div class="col-12"><section class="panel radar-card">' +
      heading("Budget health", "wallet", btn("budget-edit", b.configured ? "Edit budget" : "Set budget", "outline")) +
      '<div class="radar-card-body">' +
      '<dl class="budget-values radar-budget-grid">' +
      '<div><dt>Total budget</dt><dd>' + (b.configured ? money(b.limit) : "Not set") + '</dd></div>' +
      '<div><dt>Total spent</dt><dd>' + money(b.spent) + '</dd></div>' +
      '<div><dt>Remaining</dt><dd>' + (b.configured ? (b.remaining < 0 ? "Over by " + money(-b.remaining) : money(b.remaining)) : "—") + '</dd></div>' +
      '<div><dt>Utilization</dt><dd>' + pctText + '</dd></div>' +
      '</dl>' +
      '<div class="budget-track radar-progress-track ' + b.status + '" role="progressbar" aria-label="Radar budget utilization" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + b.visualPercentage + '">' +
      '<span data-width="' + b.visualPercentage + '" style="width:0%"></span></div>' +
      '<p class="budget-message">' + esc(thresholdNote) + '</p>' +
      '</div></section></div>' +
      '<div class="col-12 col-lg-6"><section class="panel radar-card">' +
      heading("Category-wise spending", "other", cats.highest ? '<span class="meta-count">Top: ' + esc(cats.highest.category) + ' (' + cats.highest.percentage + '%)</span>' : "") +
      '<div class="radar-card-body">' + categoryDonut(cats) + '</div></section></div>' +
      '<div class="col-12 col-lg-6"><section class="panel radar-card">' +
      heading("Member contributions (paid)", "group", contributions.highest ? '<span class="meta-count">Top: ' + esc(contributions.highest.name) + ' (' + contributions.highest.percentage + '%)</span>' : "") +
      '<div class="radar-card-body">' +
      (contributions.items.length
        ? '<ul class="radar-contrib-list">' + contributions.items.map((m) =>
            '<li><div class="radar-contrib-head"><span>' + esc(m.name) + '</span><span><strong>' + money(m.paidPaise) + '</strong> <small>(' + m.percentage + '%)</small></span></div>' +
            '<div class="radar-contrib-bar"><span style="width:' + (maxPaid > 0 ? Math.round((m.paidPaise / maxPaid) * 100) : 0) + '%"></span></div></li>'
          ).join("") + '</ul><p class="help radar-note">Shows amounts paid upfront for group expenses (separate from net balances owed).</p>'
        : '<p class="help">Add members and expenses to track individual paid contributions.</p>') +
      '</div></section></div>' +
      '<div class="col-12"><section class="panel radar-card">' +
      heading("Unusual spending detection", "alert", '<span class="meta-count">' + unusual.length + ' alert' + (unusual.length === 1 ? "" : "s") + '</span>') +
      '<div class="radar-card-body">' +
      (unusual.length
        ? '<ul class="radar-unusual-list">' + unusual.map((u) =>
            '<li class="radar-alert warn">' + icon("alert") + '<div><strong>' + esc(u.description) + ' · ' + esc(u.category) + ' · ' + money(u.amountPaise) +
            '</strong><span>' + esc(u.reason) + '</span></div></li>'
          ).join("") + '</ul>'
        : '<p class="radar-alert ok">No unusual category spending spikes detected across current expenses.</p>') +
      '</div></section></div>' +
      '</div></section>';
  }
  function radarDurationForm() {
    modal("Trip duration (for estimates)",
      '<form id="radar-duration-form" class="fields" novalidate>' +
      '<p class="help">Set your trip start date and planned duration to refine the estimated final trip cost.</p>' +
      '<div class="two"><label>Trip start date<input type="date" name="startDate" value="' + esc(trip.startDate || "") + '"></label>' +
      '<label>Total trip days<input type="number" name="durationDays" min="1" max="365" placeholder="e.g. 7" value="' + esc(trip.durationDays ?? "") + '"></label></div>' +
      actions("Save duration") + '</form>');
  }
  function render() {
    const view = ["expenses", "settlements", "radar"].includes(location.hash.slice(1))
      ? location.hash.slice(1)
      : "overview";
    document.querySelectorAll("nav a").forEach((a) => {
      if (a.hash === "#" + view) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    const s = remoteView?.summary || Ledger.summary(trip);
    pending = remoteView?.pending || Ledger.settlements(s.rows);
    const pageHeader = (title) =>
      '<div class="page-head"><div><div class="eyebrow">' +
      icon("mountain") +
      esc(trip.title) +
      "</div><h1>" +
      title +
      "</h1></div></div>";
    if (view === "overview")
      dashboard.innerHTML =
        hero() +
        stats(s) + budgetPanel(s) +
        '<div class="board"><div class="row layout"><div class="col-12 col-lg-7">' +
        expenseTable(trip.expenses.slice(-4)) +
        '</div><div class="col-12 col-lg-5">' +
        transfers() +
        "</div></div></div>" +
        balances(s) +
        radarSection(s);
    if (view === "radar")
      dashboard.innerHTML =
        pageHeader("Financial Health Radar") +
        radarSection(s);
    if (view === "expenses")
      dashboard.innerHTML =
        pageHeader("Trip expenses") +
        '<div class="filter-bar" aria-label="Filter by category">' +
        ["All", ...Ledger.categories.filter((c) => !["Accommodation", "Entertainment"].includes(c))]
          .map(
            (c) =>
              '<button class="chip" data-action="filter" data-category="' +
              c +
              '" aria-pressed="' +
              (filter === c) +
              '">' +
              c +
              "</button>",
          )
          .join("") +
        "</div>" +
        expenseTable(
          trip.expenses.filter(
            (e) => filter === "All" || e.category === filter,
          ),
          true,
        ) + subscriptionPanel();
    if (view === "settlements")
      dashboard.innerHTML =
        pageHeader("Settle the trip") +
        '<div class="row layout"><div class="col-12 col-lg-6">' +
        transfers(true) +
        '</div><div class="col-12 col-lg-6">' +
        tx.history() +
        "</div></div>" +
        balances(s);
    if (s.unverifiedExpenses) dashboard.insertAdjacentHTML("afterbegin", '<p class="notice" role="status">Some older receipts lack reliable original shares. Their spending is counted, but balances are incomplete and new repayments are disabled.</p>');
    dashboard.querySelectorAll(".budget-track span").forEach((bar) => {
      requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = bar.dataset.width + "%"; }));
    });
    $("#save-status").textContent = remote ? "Saved in MongoDB" : corrupt
      ? "Saved trip needs attention"
      : canStore
        ? "Saved on this device"
        : "Session only";
    document.title = "TrailTab · " + trip.title;
  }
  window.addEventListener("hashchange", () => {
    if(!trip) return;
    render();
    window.scrollTo(0, 0);
  });
  function modal(title, body) {
    clearProofPreview();
    $("#dialog-body").innerHTML =
      '<div class="form-head"><h2 id="dialog-title" class="compact-title">' +
      esc(title) +
      '</h2><button class="icon-button" aria-label="Close dialog" data-action="close">' +
      icon("close") +
      '</button></div><div class="modal-content">' +
      body +
      '<p class="error dialog-more" id="error" role="alert" hidden></p></div>';
    if (!dialog.open) dialog.showModal();
    (
      dialog.querySelector("input:not([type=radio]), select") ||
      dialog.querySelector(".form-head button")
    )?.focus();
  }
  function showError(message) {
    if (!dialog.open) {
      notify(message);
      return;
    }
    const el = $("#error");
    el.textContent = message;
    el.hidden = false;
    el.scrollIntoView({ block: "nearest" });
  }
  const actions = (label, action = "") =>
    '<div class="form-actions">' +
    btn("close", "Cancel", "outline") +
    (action
      ? btn(action, label)
      : '<button class="btn pine" type="submit">' + label + "</button>") +
    "</div>";
  function members() {
    modal(
      "Trip members",
      '<div class="member-list">' +
        trip.members
          .map(
            (m, i) =>
              '<span class="person member-pill">' +
              avatar(m, i) +
              esc(m.name) + (m.archived ? " (archived)" : "") +
              '<button type="button" class="link-btn" data-action="member-archive" data-id="' + esc(m.id) + '">' + (m.archived ? "Restore" : "Archive") + "</button>" +
              (trip.access?.signInEnabled && !m.archived ? '<button type="button" class="link-btn" data-action="link-account" data-id="'+esc(m.id)+'">'+ (m.linked ? "Edit Google access" : "Link Google account")+"</button>" : "")+"</span>",
          )
          .join("") +
        '</div><form id="member-form" class="fields" novalidate><label>Member name<input name="name" placeholder="e.g. Ananya" maxlength="40" required></label><p class="help">Archived members are excluded from new expenses. Earlier shares and payment history stay with the original group.</p><div class="form-actions">' +
        btn("close", "Done", "outline") +
        '<button type="submit" class="btn pine">Add member</button></div></form>',
    );
  }
  let proofUrl;
  function clearProofPreview() {
    if(proofUrl) URL.revokeObjectURL(proofUrl);
    proofUrl=undefined;
  }
  dialog.addEventListener("close",clearProofPreview);
  function proofAction(kind,record) {
    if(!remote) return "";
    const payer=kind==="expense" ? record.payer : record.from;
    if(!record.hasProof && !canManage() && trip.access?.memberId!==payer) return "";
    return '<button type="button" class="btn outline" data-action="proof" data-kind="'+kind+
      '" data-id="'+esc(record.id)+'">'+(record.hasProof ? "View screenshot" : "Attach screenshot")+"</button>";
  }
  async function openProof(kind,id) {
    const record=(kind==="expense" ? trip.expenses : trip.payments).find(entry=>entry.id===id);
    if(!record) throw Error("This transaction is no longer available.");
    const payer=kind==="expense" ? record.payer : record.from;
    const groupId=trip.id;
    const canUpload=canManage() || trip.access?.memberId===payer;
    modal("Transaction screenshot",
      (record.hasProof ? '<img id="proof-preview" class="proof-preview" alt="Transaction screenshot" hidden>' : "")+
      (canUpload ? '<form id="proof-form" class="fields" data-kind="'+kind+'" data-id="'+esc(id)+'">'+
        '<label>Screenshot (PNG, JPEG or WebP, up to 2 MB)<input name="image" type="file" accept="image/png,image/jpeg,image/webp" required></label>'+
        actions(record.hasProof ? "Replace screenshot" : "Upload screenshot")+"</form>" : btn("close","Done","outline")));
    const preview=$("#proof-preview");
    if(preview) {
      const image=await TrailAPI.readProof(groupId,kind,id);
      if(!preview.isConnected || !dialog.open) return;
      proofUrl=URL.createObjectURL(image);
      preview.src=proofUrl;
      preview.hidden=false;
    }
  }
  let editExpenseId = null, expenseDraft = null, openedReceipt = null, fxQuote=null;
  const editTarget = () => trip.expenses.find((e) => e.id === editExpenseId);
  const expenseMembers = () => editTarget()
    ? editTarget().shares.map((s) => trip.members.find((m) => m.id === s.member))
    : trip.members.filter((m) => !m.archived);
  async function saveExpense(input, confirmed = false) {
    const existing = editTarget();
    const converted=expenseInBase(input,confirmed ? expenseDraft.quote : fxQuote);
    const draft = Ledger.buildExpense({...trip,payerId:existing?.payer,members:expenseMembers()}, converted, Boolean(existing));
    const signal = Insights.detect(trip, draft, {excludeId:editExpenseId});
    if (!confirmed && (signal.duplicate || signal.high)) {
      expenseDraft = {...input,quote:fxQuote};
      const line = (label,e) => '<div><dt>'+label+'</dt><dd><strong>'+esc(e.description)+
        '</strong><small>'+esc(e.category)+' · '+esc(name(e.payer))+' · '+money(e.total)+
        (e.createdAt ? ' · '+esc(new Date(e.createdAt).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})) : "")+'</small></dd></div>';
      modal("Expense Detective",
        (signal.duplicate ? "<p>This expense looks similar to an existing expense. Are you sure you want to continue?</p>" : "")+
        (signal.high ? "<p>This expense is significantly higher than your usual spending in this category.</p>" : "")+
        '<dl class="detail-list expense-comparison">'+(signal.duplicate ? line("Existing expense",signal.duplicate) : "")+
        line("New entry",draft)+(signal.high ? '<div><dt>Category average</dt><dd>'+money(Math.round(signal.average))+'</dd></div>' : "") +
        '</dl><div class="form-actions">'+btn("close","Cancel","outline")+btn("expense-revise","Edit Expense","outline")+btn("expense-continue","Add Anyway")+'</div>');
      return;
    }
    await commit((t) => {
      const saved=Ledger.saveExpense(t,converted,editExpenseId);
      if(converted.fxInput) saved.fxInput=converted.fxInput;
    });
    expenseDraft = null; editExpenseId = null; filter = "All";
    render(); dialog.close();
    notify(existing ? "Expense updated." : "Expense added to the ledger.");
  }
  function expense(id = null,draft = null) {
    editExpenseId = id;
    if (!draft) expenseDraft = null;
    const existing = editTarget();
    fxQuote=draft?.quote ?? existing?.fx ?? null;
    if (id && (!existing || existing.unverifiedShares || Ledger.activeRefunds(trip).some((f) => f.expenseId === id)))
      throw Error("This receipt cannot be edited while it has active refunds or missing original shares.");
    const participants = expenseMembers();
    if (!participants.length) {
      members();
      showError("Add a member before entering an expense.");
      return;
    }
    modal(
      existing ? "Edit expense" : "Add expense",
      '<form id="expense-form" class="fields" novalidate><label>Description<input name="description" maxlength="80" placeholder="e.g. Tea garden lunch" required></label>'+
        (remote ? '<label>Receipt currency<select name="currency">'+TrailCurrency.codes.map(code=>'<option'+(code===baseCurrency() ? " selected" : "")+'>'+code+'</option>').join("")+'</select></label><p id="exchange-note" class="help" role="status" hidden></p>' : "")+
        '<div class="two"><label>Base amount <span id="amount-currency">('+currencyLabel()+')</span><input name="amount" inputmode="decimal" placeholder="0.00"></label><label>Tax / tip (%)<input name="rate" inputmode="decimal" placeholder="0" value="0"></label></div><div class="two"><label>Paid by<select name="payer">' +
        (remote ? trip.members.filter(m=>!m.archived || m.id===existing?.payer) : participants)
          .map(
            (m) =>
              '<option value="' + esc(m.id) + '">' + esc(m.name) + "</option>",
          )
          .join("") +
        '</select></label><label>Category<select name="category">' +
        Ledger.categories.filter(c=>!["Accommodation","Entertainment"].includes(c) && (!remote || !["Transport","Activities"].includes(c))).map((c) => "<option>" + c + "</option>").join("") +
        '</select></label></div>' + (remote && !existing ? '<fieldset class="fieldset"><legend class="field-label">Participants</legend>' + participants.map(m=>'<label><input type="checkbox" name="participantIds" value="'+esc(m.id)+'" checked> '+esc(m.name)+'</label>').join("") + '</fieldset>' : "") + '<fieldset class="fieldset"><legend class="field-label">Split type</legend><div class="choice">' +
        ["Equal", "Custom", "Percentage"]
          .map(
            (t, i) =>
              '<label><input type="radio" name="type" value="' +
              t +
              '" ' +
              (!i ? "checked" : "") +
              "><span>" +
              t +
              " split</span></label>",
          )
          .join("") +
        '</div></fieldset><div id="custom-fields" hidden><p id="split-help" class="help">Enter each member’s share before tax or tip.</p><div class="custom-grid">' +
        participants
          .map(
            (m) =>
              "<label>" +
              esc(m.name) +
              ' <input data-member="' +
              esc(m.id) +
              '" inputmode="decimal" value="0"></label>',
          )
          .join("") +
        '</div><div id="custom-total" class="receipt-line"></div></div><div class="details-total"><span>Total with tax / tip</span><strong id="preview-total">'+money(0)+'</strong></div>' +
        actions("Save expense") +
        "</form>",
    );
    const f = $("#expense-form");
    const values = draft || (existing && {
      description:existing.description,amount:decimalText(existing.fx?.amountMinor ?? existing.base),
      currency:existing.fx?.from ?? baseCurrency(),rate:decimalText(existing.rate),
      payer:existing.payer,category:existing.category,type:existing.type,
      custom:Object.fromEntries(existing.shares.map((s) => [s.member,decimalText(existing.type === "Percentage" ? s.weight ?? 0 : s.base)])),
    });
    if (values) {
      if (values.participantIds) f.querySelectorAll('[name=participantIds]').forEach(el=>{el.checked=values.participantIds.includes(el.value);});
      for (const field of ["description","amount","rate","payer","category","type"]) f.elements[field].value = values[field];
      if(f.elements.currency) f.elements.currency.value=values.currency ?? baseCurrency();
      f.querySelectorAll("[data-member]").forEach((el)=>{el.value=values.custom?.[el.dataset.member] ?? "0";});
      updatePreview();
    }
  }
  function expenseInBase(input,quote) {
    if(!input.currency || input.currency===baseCurrency()) return input;
    if(quote?.from!==input.currency || quote.to!==baseCurrency()) throw Error("Wait for the exchange rate before saving.");
    const amount=TrailCurrency.convert(Ledger.decimal(input.amount),quote.rate);
    return {...input,amount:decimalText(amount),fxInput:{currency:input.currency,amount:input.amount,rate:quote.rate}};
  }
  async function updateExchange(form) {
    const from=form.elements.currency.value,to=baseCurrency();
    const historical=editTarget()?.fx;
    fxQuote=historical?.from===from ? historical : null;
    updatePreview();
    if(from===to || fxQuote) return;
    try {
      const quote=await TrailAPI.request("/exchange-rate?"+new URLSearchParams({from,to}));
      if(!form.isConnected || form.elements.currency.value!==from) return;
      fxQuote=quote;
      updatePreview();
    } catch(error) {
      if(!form.isConnected || form.elements.currency.value!==from) return;
      $("#exchange-note").textContent=error.message;
    }
  }
  function inputExpense() {
    const form = $("#expense-form");
    const input = Object.fromEntries(new FormData(form));
    if (form.querySelector('[name=participantIds]')) input.participantIds = new FormData(form).getAll("participantIds");
    input.custom = Object.fromEntries(
      [...form.querySelectorAll("[data-member]")].map((el) => [
        el.dataset.member,
        el.value,
      ]),
    );
    return input;
  }
  function updatePreview() {
    const existing = editTarget();
    const input = inputExpense();
    $("#amount-currency").textContent="("+(input.currency ?? currencyLabel())+")";
    const exchange=$("#exchange-note");
    if(exchange) {
      exchange.hidden=input.currency===baseCurrency();
      exchange.textContent=fxQuote?.from===input.currency ?
        "1 "+fxQuote.from+" = "+fxQuote.rate+" "+fxQuote.to+" · "+fxQuote.date :
        "Loading exchange rate…";
    }
    $("#custom-fields").hidden = input.type === "Equal";
    $("#split-help").textContent = input.type === "Percentage" ? "Enter each member’s percentage. Shares must total 100%." : "Enter each member’s share in "+baseCurrency()+" before tax or tip. Enter 0 for anyone sitting out.";
    try {
      const e = Ledger.buildExpense({...trip,payerId:existing?.payer,members:expenseMembers()}, {
        ...expenseInBase(input,fxQuote),
        type: "Equal",
        description: "Preview",
      }, Boolean(editTarget()));
      $("#preview-total").textContent = money(e.total);
    } catch {
      $("#preview-total").textContent = input.amount ? "—" : money(0);
    }
    if (input.type !== "Equal") {
      try {
        const defined = Object.values(input.custom).reduce(
          (n, x) => n + Ledger.decimal(x || "0"),
          0,
        );
        const base = input.type==="Percentage" ? 0 : Ledger.decimal(expenseInBase(input,fxQuote).amount || "0");
        $("#custom-total").textContent =
          input.type === "Percentage" ? "Assigned " + pct.format(defined/100) + "% of 100%" : "Assigned " + money(defined) + " of " + money(base);
      } catch {
        $("#custom-total").textContent =
          "Use positive amounts or zero, with up to two decimal places.";
      }
    }
  }
  function receipt(e) {
    if (!e) throw Error('This expense is no longer available.');
    openedReceipt = e.id;
    const locked = Ledger.activeRefunds(trip).some((f) => f.expenseId === e.id);
    const rows = [
      ["Paid by", esc(name(e.payer))],
      ["Category", esc(e.category)],
      ["Split type", e.type],
      ...(e.category==="OTT" && e.date ? [["Billing date",esc(e.date)]] : []),
      ["Base amount", money(e.base)],
      ...(e.fx ? [["Original amount",money(e.fx.amountMinor,e.fx.from)],
        ["Exchange rate",esc("1 "+e.fx.from+" = "+e.fx.rate+" "+e.fx.to+" · "+e.fx.date)]] : []),
      ["Tax / tip (" + e.rate / 100 + "%)", money(e.surcharge)],
    ];
    const details = (entries) =>
      '<dl class="detail-list">' +
      entries
        .map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>")
        .join("") +
      "</dl>";
    modal(
      e.description,
      '<div class="details-total"><span>Receipt total</span><strong>' +
        money(e.total) +
        "</strong></div>" +
        details(rows) +
        '<h3 class="field-label receipt-shares">Individual shares</h3>' +
        (e.unverifiedShares ? '<p class="help">Original shares are unknown. This receipt cannot be edited or refunded.</p>' : details(e.shares.map((s) => [esc(name(s.member)), money(s.amount)]))) +
        '<div class="form-actions">' +
        btn("close", "Done", "outline") +
        proofAction("expense",e) +
        (remote && canManage() && e.category==="OTT" && !e.recurringSourceId && !e.unverifiedShares
          ? subscriptionButton("Configure billing","subscription-edit",e.id) : "")+
        (canManage() && !locked && !e.unverifiedShares ? btn("expense-edit","Edit expense","outline") : "") +
        (canManage() && locked ? '<p class="help">Reverse active refunds before editing or deleting.</p>' : "") +
        (canManage() && !locked ? btn("expense-delete","Delete expense","outline") : "") + (canManage() ? tx.receiptActions(e) : "") +
        "</div>",
    );
  }
  const subscriptionPath=id=>TrailAPI.group(trip.id)+"/subscriptions/"+encodeURIComponent(id);
  const subscriptionButton=(label,action,id)=>'<button type="button" class="btn outline" data-action="'+action+
    '" data-id="'+esc(id)+'">'+label+"</button>";
  function subscriptionPanel() {
    if(!trip.subscriptions?.length) return "";
    const today=new Date().toISOString().slice(0,10);
    const cards=trip.subscriptions.map(plan=>{
      const receipt=trip.expenses.find(e=>e.id===plan.id);
      if(!receipt) return "";
      const due=plan.nextDate<=today;
      return '<article class="transfer"><div class="transfer-line"><strong>'+esc(receipt.description)+
        "</strong><span>"+money(receipt.total)+"</span></div><small>"+esc(plan.cadence)+
        " · "+(plan.paused ? "Paused" : due ? "Bill due" : "Next bill")+" · "+esc(plan.nextDate)+"</small>"+
        (canManage() ? '<div class="card-bottom">'+subscriptionButton("Edit schedule","subscription-edit",plan.id)+
          subscriptionButton(plan.paused ? "Resume" : "Pause","subscription-toggle",plan.id)+
          (!plan.paused && due ? subscriptionButton("Record bill","subscription-record",plan.id) : "")+
          "</div>" : "")+"</article>";
    }).join("");
    return '<section class="panel subscriptions">'+heading("OTT subscriptions","ott")+
      '<div class="pending-list">'+cards+"</div></section>";
  }
  function editSubscription(id) {
    const plan=trip.subscriptions.find(entry=>entry.id===id);
    modal("OTT billing schedule",'<form class="fields" id="subscription-form" data-id="'+esc(id)+'">'+
      '<label>Billing interval<select name="cadence"><option value="monthly">Monthly</option><option value="yearly"'+
      (plan?.cadence==="yearly" ? " selected" : "")+'>Yearly</option></select></label>'+
      '<label>Next billing date<input type="date" name="nextDate" required value="'+esc(plan?.nextDate)+'"></label>'+
      actions("Save schedule")+"</form>");
  }
  function settings() {
    modal(
      "Trip settings",
      '<div class="tools-list">' +
        '<form id="trip-switch-form" class="fields"><label>Saved trips<select name="tripId">' +
        book.trips.map((t) => '<option value="' + esc(t.id) + '"' + (t.id === trip.id ? " selected" : "") + ">" + esc(t.title) + "</option>").join("") +
        '</select></label><button class="btn outline" type="submit">Open trip</button></form>' +
        (remote ? btn("remote-import","Import browser trips","outline","book") + btn("remote-report","Expense report","outline","wallet") : "") +
        (canManage() ? btn("budget-edit", "Trip budget", "outline", "wallet") +
        btn("members", "Manage members", "outline", "group") : "") +
        btn("new-form", "Start an empty trip", "outline", "flag") +
        btn("restore-form", "Restore challenge sample", "outline", "reset") +
        "</div>",
    );
  }
  async function recordSentPayment(payment) {
    const groupId=trip.id;
    await TrailAPI.request("/payments","POST",{
      ...payment,groupId,amount:decimalText(payment.amount),
    });
    await loadRemote(groupId);
    dialog.close();
    notify("Payment recorded. Waiting for the receiver.");
  }
  const tx = TrailTransactions({getTrip:()=>trip,commit,modal,close:()=>dialog.close(),notify,showError,btn,actions,heading,icon,money,esc,name,pair,proofAction,canManage,currencyLabel,recordSentPayment});
  document.addEventListener("click", async (event) => {
    const b = event.target.closest("[data-action]");
    if (!b) return;
    try {
      if (await tx.handleClick(b)) return;
      switch (b.dataset.action) {
        case "close":
          dialog.close();
          break;
        case "remote-report": {
          const report=await TrailAPI.request("/reports/expenses?groupId="+encodeURIComponent(trip.id));
          const rows=(items,key)=>items.map(x=>'<p>'+esc(x[key] || x.memberId)+': <strong>'+money(x.totalPaise)+'</strong></p>').join("") || "<p>No expenses yet.</p>";
          modal("Expense report",'<div class="fields"><h3>Paid by member</h3>'+rows(report.paidByMember,"member")+
            '<h3>Spending by category</h3>'+rows(report.byCategory,"category")+'</div>');
          break;
        }
        case "remote-import":
          if (!remote) break;
          try {
            const raw = localStorage.getItem(storageKey);
            if (!raw) { notify("No saved browser trips at this address."); break; }
            const out = await TrailAPI.request("/import","POST",JSON.parse(raw));
            await loadRemote(out.activeGroupId); dialog.close();
            notify(out.imported + " imported; " + out.skipped + " already saved.");
          } catch (error) { notify(error.message); }
          break;
        case "tools":
          settings();
          break;
        case "members":
          members();
          break;
        case "expense":
          expense();
          break;
        case "filter":
          filter = b.dataset.category;
          render();
          break;
        case "receipt":
          receipt(trip.expenses.find((e) => e.id === b.dataset.id));
          break;
        case "proof":
          await openProof(b.dataset.kind,b.dataset.id);
          break;
        case "mark-received": {
          b.disabled=true;
          try {
            const groupId=trip.id;
            await TrailAPI.request(TrailAPI.group(groupId)+"/payments/"+encodeURIComponent(b.dataset.id)+"/receive","POST");
            await loadRemote(groupId);
            notify("Payment marked as received. Balances updated.");
          } finally { b.disabled=false; }
          break;
        }
        case "subscription-edit":
          editSubscription(b.dataset.id);
          break;
        case "subscription-toggle": {
          const plan=trip.subscriptions.find(entry=>entry.id===b.dataset.id);
          if(!plan) throw Error("This schedule is no longer available.");
          await TrailAPI.request(subscriptionPath(plan.id),"PUT",{paused:!plan.paused});
          await loadRemote(trip.id);
          notify(plan.paused ? "Subscription resumed." : "Subscription paused.");
          break;
        }
        case "subscription-record": {
          const plan=trip.subscriptions.find(entry=>entry.id===b.dataset.id);
          if(!plan) throw Error("This schedule is no longer available.");
          b.disabled=true;
          try {
            await TrailAPI.request(subscriptionPath(plan.id)+"/bills","POST",{date:plan.nextDate});
            await loadRemote(trip.id);
            notify("Subscription bill recorded.");
          } finally { b.disabled=false; }
          break;
        }
        case "link-account": {
          const member=trip.members.find(m=>m.id===b.dataset.id);
          if(!member) throw Error("This member is no longer available.");
          modal("Google access for "+member.name,'<form class="fields" id="link-account-form" data-id="'+esc(member.id)+'">'+
            '<label>Google email<input name="email" type="email" maxlength="254" value="'+esc(member.accountEmail)+'"></label>'+
            '<p class="help">This account can open the trip after signing in. Clear the address to remove access.</p>'+
            actions("Save access")+"</form>");
          break;
        }
        case "member-archive": {
          const member = trip.members.find((m)=>m.id===b.dataset.id);
          if (!member) throw Error("This member is no longer available.");
          const archive = !member.archived;
          await commit((t)=>{t.members.find((m)=>m.id===member.id).archived=archive;});
          members();
          notify(archive ? "Member archived. Their transaction history was kept." : "Member restored.");
          break;
        }
        case "expense-edit": expense(openedReceipt); break;
        case "expense-delete":
          modal("Delete this expense?", "<p>Only the expense is removed. Actual payments and reversed refunds stay in history.</p>" + actions("Delete expense","expense-delete-confirm"));
          break;
        case "expense-delete-confirm":
          await commit((t)=>{Ledger.deleteExpense(t,openedReceipt);}); dialog.close(); notify("Expense deleted."); break;
        case "expense-revise": expense(editExpenseId,expenseDraft); break;
        case "expense-continue":
          if (expenseDraft) await saveExpense(expenseDraft,true);
          break;
        case "budget-edit": budgetForm(); break;
        case "radar-duration": radarDurationForm(); break;
        case "budget-remove":
          modal("Remove the trip budget?", "<p>Expenses, refunds and payments stay unchanged.</p>" + actions("Remove budget","budget-remove-confirm"));
          break;
        case "budget-remove-confirm":
          await commit((t)=>{t.budget=null;}); dialog.close(); notify("Trip budget removed."); break;
        case "settle":
          tx.openPayment(pending[Number(b.dataset.index)]);
          break;
        case "new-form":
          modal(
            "Start an empty trip",
            '<form id="trip-form" class="fields" novalidate><p class="help">Your current trip stays saved. Switch between trips in Trip settings.</p><label>Trip name<input name="title" maxlength="60" placeholder="e.g. Coorg weekend" required></label>' +
              (remote ? '<label>Trip currency<select name="currency">'+TrailCurrency.codes.map(code=>"<option>"+code+"</option>").join("")+"</select></label>" : "")+
              actions("Create trip") +
              "</form>",
          );
          break;
        case "restore-form":
          modal(
            "Restore the sample trip?",
            (corrupt ? "<p>This replaces unreadable local data with the challenge sample.</p>" : "<p>This opens a new sample with four original expenses. Your current trip stays saved.</p>") +
              actions("Restore sample", "restore"),
          );
          break;
        case "restore":
          await createTrip(Ledger.sample(), true);
          dialog.close();
          notify("Challenge sample restored.");
          break;
      }
    } catch (error) {
      showError(error.message);
    }
  });
  document.addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    try {
      if (await tx.handleSubmit(f)) return;
      if(f.id==="subscription-form") {
        await TrailAPI.request(subscriptionPath(f.dataset.id),"PUT",{cadence:f.elements.cadence.value,nextDate:f.elements.nextDate.value});
        await loadRemote(trip.id);
        location.hash="expenses";
        dialog.close();
        notify("Billing schedule saved.");
      }
      if(f.id==="link-account-form") {
        await TrailAPI.request(TrailAPI.group(trip.id)+"/members/"+encodeURIComponent(f.dataset.id)+"/account","PUT",{email:f.elements.email.value});
        await loadRemote(trip.id);
        members();
        notify("Trip access updated.");
      }
      if(f.id==="proof-form") {
        const file=f.elements.image.files[0];
        if(!file || file.size>2*1024*1024) throw Error("Choose a screenshot up to 2 MB.");
        const {kind,id}=f.dataset;
        await TrailAPI.uploadProof(trip.id,kind,id,file);
        await loadRemote(trip.id);
        await openProof(kind,id);
        notify("Screenshot saved.");
      }
      if (f.id === "trip-switch-form") {
        await commitBook((next) => { next.activeTripId = f.elements.tripId.value; });
        filter = "All";
        location.hash = "overview";
        render();
        dialog.close();
      }
      if (f.id === "budget-form") {
        const amount = Insights.validateBudget(Ledger.decimal(f.elements.amount.value,"Budget"));
        await commit((t)=>{t.budget=amount;}); dialog.close(); notify("Trip budget saved.");
      }
      if (f.id === "radar-duration-form") {
        const startRaw = f.elements.startDate.value.trim();
        const daysRaw = f.elements.durationDays.value.trim();
        const startDate = startRaw || null;
        if (startDate && (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isFinite(Date.parse(startDate)))) {
          throw Error("Enter a valid trip start date.");
        }
        const durationDays = daysRaw ? Number(daysRaw) : null;
        if (durationDays !== null && (!Number.isSafeInteger(durationDays) || durationDays < 1 || durationDays > 365)) {
          throw Error("Trip duration must be a whole number from 1 to 365 days.");
        }
        await commit((t) => { t.startDate = startDate; t.durationDays = durationDays; });
        dialog.close();
        notify("Trip duration updated.");
      }
      if (f.id === "member-form") {
        const n = f.elements.name.value;
        await commit((t) => {
          Ledger.addMember(t, n);
        });
        members();
        notify(Ledger.clean(n) + " added to the trip.");
      }
      if (f.id === "expense-form") await saveExpense(inputExpense());
      if (f.id === "trip-form") {
        const title = f.elements.title.value;
        const newTrip=Ledger.newTrip(title);
        if(f.elements.currency) newTrip.baseCurrency=f.elements.currency.value;
        await createTrip(newTrip);
        dialog.close();
        members();
        notify("Trip created. Add the people travelling with you.");
      }
    } catch (error) {
      showError(error.message);
    }
  });
  dialog.addEventListener("input", () => {
    if ($("#expense-form")) updatePreview();
    tx.handleInput();
  });
  dialog.addEventListener("change", (event) => {
    if ($("#expense-form")) {
      if(event.target.name==="currency") void updateExchange($("#expense-form"));
      else updatePreview();
    }
    tx.handleInput();
  });
  function showLedgerNavigation() {
    $("nav[aria-label='Trip navigation']").hidden=false;
    $("[data-action='tools']").hidden=false;
  }
  for(const [selector,action] of [["#sign-in",TrailAuth.signIn],["#sign-out",TrailAuth.signOut]]) {
    const button=$(selector);
    button.addEventListener("click",async ()=>{
      button.disabled=true;
      try {
        await action();
      } catch(error) {
        storageWarning(error.message);
        button.disabled=false;
      }
    });
  }
  (async () => {
    const mode = await TrailAPI.mode();
    if(mode === "static") { initLocal(); showLedgerNavigation(); render(); return; }
    try {
      const config=await TrailAPI.request("/auth/config");
      if(config) {
        const session=await TrailAuth.connect(config);
        if(!session.signedIn) {
          $("#sign-in-panel").hidden=false;
          if(session.failed) storageWarning("Google sign-in did not finish. Try again.");
          return;
        }
        $("#sign-out").hidden=false;
      }
    } catch(error) {
      storageWarning(error.message);
      return;
    }
    remote = true;
    selectBook({version:2,activeTripId:"empty",trips:[{...Ledger.newTrip("No trips"),id:"empty"}]});
    if(mode !== "online") {storageWarning("MongoDB is not connected. Configure .env and restart TrailTab."); return;}
    try {
      await loadRemote();
      showLedgerNavigation();
    } catch(error) {
      storageWarning(error.message);
    }
  })();
})();
