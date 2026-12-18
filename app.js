/* Letzter Abschlag – Krimidinner-App für einen Abend (statisch + ntfy.sh für Live-Steuerung & Push) */
(function () {
  "use strict";
  const K = "Seegarten-2026-Abschlag";

  // ---------- Spieldaten entschlüsseln (Spoiler-Schutz, kein echter Kopierschutz) ----------
  function xorBytes(u) { for (let i = 0; i < u.length; i++) u[i] ^= K.charCodeAt(i % K.length); return u; }
  function b64ToBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  if (!window.STORY && window.__D) new Function(new TextDecoder().decode(xorBytes(b64ToBytes(window.__D))))();
  const S = window.STORY;

  // ---------- Hilfsfunktionen ----------
  const $ = (sel, el) => (el || document).querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
  const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const P = /[?&]test\b/.test(location.search) ? "la26test:" : "la26:"; // localStorage-Präfix

  // ---------- Kontext & Templates ----------
  const ROSTER = S.roster;
  function makeCtx(meRole) {
    const ctx = { present: new Set(), g: {}, player: {}, me: meRole || null };
    ROSTER.forEach(([n, r, g]) => { ctx.present.add(r); ctx.g[r] = g; ctx.player[r] = n; });
    return ctx;
  }
  function variant(k, ctx) { if (k === "me") k = ctx.me; const r = S.roles[k]; return r ? r[ctx.g[k] || "f"] : null; }
  function gender(k, ctx) { if (k === "me") k = ctx.me; return ctx.g[k] || "f"; }
  function tpl(s, ctx) {
    if (!s) return "";
    s = s.replace(/\[\[(!?)(\w+):([\s\S]*?)\]\]/g, (m, neg, k, body) => { const has = ctx.present.has(k); return (neg ? !has : has) ? body.replace(/^ /, "") : ""; });
    s = s.replace(/\{(\w+)\|([^|{}]*)\|([^|{}]*)\}/g, (m, k, a, b) => (gender(k, ctx) === "m" ? a : b));
    s = s.replace(/\{(\w+)(?:\.(\w+))?\}/g, (m, k, f) => { const v = variant(k, ctx); return v ? esc(v[f || "name"] || "") : m; });
    return s;
  }
  const plain = (s, ctx) => tpl(s, ctx).replace(/\*\*([^*]+)\*\*/g, "$1").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

  // ---------- Mini-Markdown ----------
  function inline(s) { return s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*\n]+)\*/g, "<em>$1</em>"); }
  function table(rows) {
    const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    const body = rows.filter((r) => !/^\|[\s\-|]+\|$/.test(r));
    const head = cells(body.shift());
    return '<div class="tablewrap"><table><thead><tr>' + head.map((c) => "<th>" + inline(c) + "</th>").join("") + "</tr></thead><tbody>" +
      body.map((r) => "<tr>" + cells(r).map((c) => "<td>" + inline(c) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
  }
  const LIST = /^\s*([-*]|\d+\.) /;
  function md(src) {
    const lines = src.replace(/\r/g, "").split("\n"); const out = []; let i = 0;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }
      if (/^\s*---\s*$/.test(l)) { out.push("<hr>"); i++; continue; }
      const m = l.match(/^(#{1,4}) (.*)/);
      if (m) { const lv = Math.min(m[1].length + 1, 4); out.push(`<h${lv}>${inline(m[2])}</h${lv}>`); i++; continue; }
      if (/^>/.test(l)) { const buf = []; while (i < lines.length && /^>/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; } out.push("<blockquote>" + md(buf.join("\n")) + "</blockquote>"); continue; }
      if (/^\|/.test(l)) { const rows = []; while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; } out.push(table(rows)); continue; }
      if (LIST.test(l)) {
        const ordered = /^\s*\d+\./.test(l); const items = [];
        while (i < lines.length && lines[i].trim() && (LIST.test(lines[i]) || /^\s+\S/.test(lines[i]))) {
          const ln = lines[i];
          if (/^\S/.test(ln)) items.push({ t: ln.replace(/^([-*]|\d+\.) /, ""), sub: [] });
          else if (items.length) { const t = ln.trim(); if (/^[-*] /.test(t)) items[items.length - 1].sub.push(t.slice(2)); else items[items.length - 1].t += " " + t; }
          i++;
        }
        const tag = ordered ? "ol" : "ul";
        out.push(`<${tag}>` + items.map((it) => "<li>" + inline(it.t) + (it.sub.length ? "<ul>" + it.sub.map((s) => "<li>" + inline(s) + "</li>").join("") + "</ul>" : "") + "</li>").join("") + `</${tag}>`);
        continue;
      }
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^(>|\||#{1,4} |\s*---\s*$)/.test(lines[i]) && !LIST.test(lines[i])) { buf.push(lines[i]); i++; }
      out.push("<p>" + inline(buf.join(" ")) + "</p>");
    }
    return out.join("\n");
  }
  const render = (s, ctx) => md(tpl(s, ctx));

  // ---------- Live-Steuerung über ntfy.sh ----------
  const ACTS = ["a1", "a2", "a3", "fin", "sol"];
  const actIdx = (a) => ACTS.indexOf(a); // -1 = noch nicht gestartet
  const BASE = S.ntfyBase + (/[?&]test\b/.test(location.search) ? "-test" : ""); // ?test = eigener Testkanal
  const STATE_TOPIC = BASE + "-state";
  const topicOf = (name) => BASE + "-" + slug(name);
  const live = { act: store.get(P + "act", "0"), ok: null, inbox: [], seen: new Set(store.get(P + "seen", [])), es: [] };

  async function publish(topic, title, message, extra) {
    const o = Object.assign({ title, message, priority: 4, click: location.href.split("#")[0] }, extra || {});
    if (Array.isArray(o.tags)) o.tags = o.tags.join(",");
    const q = Object.keys(o).map((k) => k + "=" + encodeURIComponent(o[k])).join("&");
    const r = await fetch(`${S.ntfyServer}/${topic}/publish?${q}`, { cache: "no-store" });
    if (!r.ok) throw new Error("ntfy " + r.status);
  }
  async function poll(topic) {
    const r = await fetch(`${S.ntfyServer}/${topic}/json?poll=1&since=all`, { cache: "no-store" });
    if (!r.ok) throw new Error("ntfy " + r.status);
    return (await r.text()).split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter((m) => m && m.event === "message");
  }
  function subscribe(topic, onMsg, since) {
    try {
      const es = new EventSource(`${S.ntfyServer}/${topic}/sse?since=${since || "all"}`);
      es.onmessage = (e) => { try { const m = JSON.parse(e.data); if (m.event === "message") onMsg(m); } catch (x) {} };
      live.es.push(es);
    } catch (e) {}
  }
  function stateFrom(msgs) {
    let st = null;
    msgs.forEach((m) => { if (/^STATE:/.test(m.message || "")) st = m.message.slice(6); });
    return st;
  }
  function setAct(a, fromLive) {
    if (a === null || a === undefined) return;
    const changed = a !== live.act;
    live.act = a; store.set(P + "act", a);
    if (changed && fromLive) {
      if (actIdx(a) >= 0) { alertUser(); if (ui.current !== "lead") ui.current = a; }
    }
    if (ui.redraw) ui.redraw();
  }

  // Ton & Vibration
  let audioCtx = null;
  function unlockAudio() { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === "suspended") audioCtx.resume(); } catch (e) {} }
  document.addEventListener("pointerdown", unlockAudio, { once: false, passive: true });
  function alertUser() {
    try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
    try {
      if (!audioCtx) return;
      [0, 0.18].forEach((t, i) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.frequency.value = i ? 1046 : 784; o.type = "sine";
        g.gain.setValueAtTime(0.0001, audioCtx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + t + 0.35);
        o.connect(g).connect(audioCtx.destination); o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.4);
      });
    } catch (e) {}
  }
  function toast(title, text) {
    const t = document.createElement("div"); t.className = "toast";
    t.innerHTML = `<b>${esc(title || "")}</b><div>${esc(text || "")}</div>`;
    t.onclick = () => t.remove(); document.body.appendChild(t);
    setTimeout(() => t.classList.add("in"), 20); setTimeout(() => { t.classList.remove("in"); setTimeout(() => t.remove(), 400); }, 9000);
  }

  async function startLive(name) {
    live.es.forEach((e) => e.close()); live.es = [];
    let sinceS = "all";
    try {
      const sm = await poll(STATE_TOPIC);
      setAct(stateFrom(sm) || "0", false); live.ok = true; // leerer Kanal (ntfy speichert 12 h) = noch nicht gestartet
      if (sm.length) sinceS = sm[sm.length - 1].id;
    } catch (e) { live.ok = false; }
    subscribe(STATE_TOPIC, (m) => { const st = stateFrom([m]); if (st !== null) setAct(st, true); }, sinceS);
    if (name) {
      const mine = topicOf(name);
      let sinceM = "all";
      try { const pm = await poll(mine); live.inbox = pm.filter((m) => !(m.tags || []).includes("act")); if (pm.length) sinceM = pm[pm.length - 1].id; } catch (e) {}
      subscribe(mine, (m) => {
        if ((m.tags || []).includes("act")) return; // Akt-Wechsel kommt über den State-Kanal
        if (live.inbox.some((x) => x.id === m.id)) return;
        live.inbox.push(m); alertUser(); toast(m.title, m.message);
        if (ui.redraw) ui.redraw();
      }, sinceM);
      if (ui.redraw) ui.redraw();
    }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && ui.me) startLive(ui.me[0]); });

  // ---------- App ----------
  const app = $("#app");
  const ui = { me: null, current: store.get(P + "tab", "role"), redraw: null };

  function shell(inner) {
    app.innerHTML = `<header class="top"><span class="brand"><span class="logo">⛳</span> ${esc(S.title)}</span></header><main>${inner}</main>
    <footer class="foot">Golf &amp; Country Club Seegarten · Silvester 2026 · Alle Figuren und Firmen sind frei erfunden.</footer>`;
  }

  function start() {
    const myName = store.get(P + "me", null);
    const entry = myName && ROSTER.find((p) => norm(p[0]) === norm(myName));
    if (!entry) return viewLogin();
    ui.me = entry;
    viewPlayer();
    startLive(entry[0]);
    if (!store.get(P + "welcomed", false)) showWelcome();
  }

  // ---------- Anmeldung ----------
  function viewLogin() {
    ui.redraw = null;
    shell(`
      <section class="hero">
        <div class="crest">⛳</div>
        <p class="kicker">Golf &amp; Country Club Seegarten · Silvester 2026</p>
        <h1>${esc(S.title)}</h1>
        <p class="sub">${esc(S.subtitle)}</p>
        <p class="lead">${esc(S.lead)}</p>
      </section>
      <section class="card">
        <h2>Einchecken</h2>
        <p>Tipp deinen Vornamen ein. Du erfährst sofort, wer du heute Nacht bist.</p>
        <form id="login"><input type="text" id="name" placeholder="Dein Vorname" autocomplete="off" autocapitalize="words"><button class="btn gold">Einchecken</button></form>
        <p class="err" id="err"></p>
      </section>`);
    $("#login").onsubmit = (e) => {
      e.preventDefault();
      const v = $("#name").value;
      const entry = ROSTER.find((p) => norm(p[0]) === norm(v)) || ROSTER.find((p) => norm(p[0]).split(" ")[0] === norm(v).split(" ")[0]);
      if (!norm(v)) return;
      if (!entry) { $("#err").textContent = "Diesen Namen finden wir nicht auf der Gästeliste. Prüf die Schreibweise – oder melde dich bei Nick."; return; }
      store.set(P + "me", entry[0]);
      store.del(P + "welcomed");
      ui.current = "role";
      start();
    };
  }

  // ---------- Willkommensfenster ----------
  function showWelcome() {
    const [pname, rkey] = ui.me; const role = S.roles[rkey]; const ctx = makeCtx(rkey);
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div class="sheet">
      <div class="crest">⛳</div>
      <p class="kicker">Willkommen im Seegarten, ${esc(pname)}</p>
      <p class="small">Heute Nacht bist du</p>
      <h1>${tpl("{me.name}", ctx)}</h1>
      <p class="job">${tpl("{me.job}", ctx)}</p>
      <div class="pub">${render(role.pub, ctx)}</div>
      <h3>So siehst du aus</h3>${render(role.costume, ctx)}
      <h3>Das bringst du mit</h3>
      <ul class="bring">${(S.bring[rkey] || []).map((b) => `<li>${inline(tpl(b, ctx))}</li>`).join("")}</ul>
      <p class="hint">Alles Weitere – deine Geheimnisse, deine Lügen und was du über die anderen weisst – findest du gleich in deiner Rolle. Zeig sie niemandem!</p>
      <div class="btnrow center"><button class="btn" id="wprint">🖨️ Requisiten drucken</button><button class="btn gold" id="wok">Verstanden – zu meiner Rolle</button></div>
    </div>`;
    document.body.appendChild(m);
    $("#wprint", m).onclick = () => printProps(role.props, ctx);
    $("#wok", m).onclick = () => { store.set(P + "welcomed", true); m.remove(); window.scrollTo(0, 0); };
  }

  // ---------- Hauptansicht ----------
  function viewPlayer() {
    const [pname, rkey] = ui.me;
    const role = S.roles[rkey];
    const ctx = makeCtx(rkey);
    const isMaster = norm(pname) === norm(S.master);

    shell(`
      <div class="cover gone" id="cover"><div><div class="crest">⛳</div><p>Geheime Rollenkarte von</p><h2>${esc(pname)}</h2><button class="btn gold" id="open">Antippen zum Öffnen</button></div></div>
      <section class="rolehead">
        <p class="small">${esc(pname)}${isMaster ? " · Spielleitung" : ""}</p>
        <h1>${tpl("{me.name}", ctx)}</h1>
        <p class="job">${tpl("{me.job}", ctx)}</p>
      </section>
      <div id="status"></div>
      <nav class="tabs" id="tabs"></nav>
      <section class="card content" id="content"></section>
      <div class="btnrow center"><button class="btn ghost small" id="hide">🙈 Verstecken</button><button class="btn ghost small" id="logout">Abmelden</button></div>`);

    $("#open").onclick = () => $("#cover").classList.add("gone");
    $("#hide").onclick = () => { $("#cover").classList.remove("gone"); window.scrollTo(0, 0); };
    $("#logout").onclick = () => { if (confirm("Abmelden? (Nur nötig, wenn du dich vertippt hast.)")) { store.del(P + "me"); store.del(P + "welcomed"); live.es.forEach((e) => e.close()); viewLogin(); } };

    function tabs() {
      const ai = actIdx(live.act);
      const t = [];
      if (isMaster) t.push(["lead", "🎬 Spielleitung"]);
      t.push(["role", "Meine Rolle"], ["look", "Outfit & Mitbringen"]);
      ACTS.forEach((a, i) => { if (i <= ai) t.push([a, a === "sol" ? "Auflösung" : S.actTitles[a].split(" – ")[0]]); });
      const unread = live.inbox.filter((m) => !live.seen.has(m.id)).length;
      t.push(["msg", "Nachrichten" + (unread ? ` (${unread})` : "")], ["guests", "Gäste"], ["rules", "Regeln"]);
      return t;
    }

    function drawStatus() {
      const ai = actIdx(live.act);
      const pushOk = store.get(P + "pushok", false);
      let h = "";
      if (ai < 0) h = `<div class="status wait"><b>Das Spiel hat noch nicht begonnen.</b> Nick startet es am Abend – du bekommst dann eine Nachricht. Bis dahin: Rolle lesen, Outfit planen, Requisiten drucken.</div>`;
      else h = `<div class="status on"><span class="dot"></span> Jetzt läuft: <b>${esc(S.actTitles[live.act])}</b>${live.act !== "sol" ? ` <button class="linkbtn" data-goto="${live.act}">Aufgaben ansehen →</button>` : ""}</div>`;
      if (live.ok === false) h += `<div class="status warn">Keine Verbindung zur Spielsteuerung. <button class="linkbtn" id="retry">Nochmals versuchen</button></div>`;
      if (!pushOk) h += `<div class="status push">🔔 <b>Push-Nachrichten noch nicht eingerichtet.</b> <button class="linkbtn" data-goto="msg">Jetzt einrichten →</button></div>`;
      $("#status").innerHTML = h;
      app.querySelectorAll("[data-goto]").forEach((b) => b.onclick = () => { ui.current = b.dataset.goto; draw(); });
      const r = $("#retry"); if (r) r.onclick = () => startLive(pname);
    }

    function draw() {
      const list = tabs();
      if (!list.some((t) => t[0] === ui.current)) ui.current = "role";
      store.set(P + "tab", ui.current);
      $("#tabs").innerHTML = list.map(([k, l]) => `<button data-t="${k}" class="${k === ui.current ? "on" : ""}">${l}</button>`).join("");
      app.querySelectorAll("#tabs button").forEach((b) => b.onclick = () => { ui.current = b.dataset.t; draw(); b.scrollIntoView && b.scrollIntoView({ inline: "center", block: "nearest" }); });
      drawStatus();
      const c = $("#content");
      const k = ui.current;
      if (k === "lead") return drawLead(c);
      if (ACTS.includes(k)) {
        if (k === "sol") { c.innerHTML = render(S.narrator.solution, ctx); return; }
        c.innerHTML = `<p class="kicker">${esc(S.actTitles[k])}</p><h2>Deine Aufgaben</h2>` + render(role.acts[k], ctx) + `<p class="hint">Den Erzähltext liest Nick vor.</p>`;
        return;
      }
      if (k === "role") {
        c.innerHTML = render(role.intro, ctx) + (role.snob ? "<hr><h3>Worüber du lästerst</h3>" + render(role.snob, ctx) : "") +
          "<hr>" + render(role.secrets, ctx) + "<hr>" + render(role.timeline, ctx) + "<hr>" + render(role.know, ctx) +
          (role.side ? `<hr><div class="side">${render(role.side, ctx)}</div>` : "") +
          `<hr><p class="hint">Deine Aufgaben für die einzelnen Akte erscheinen hier als neue Reiter, sobald Nick den Akt startet.</p>`;
      } else if (k === "look") {
        c.innerHTML = `<h2>So siehst du aus</h2>` + render(role.costume, ctx) +
          `<h2>Das bringst du mit</h2><ul class="bring">${(S.bring[rkey] || []).map((b) => `<li>${inline(tpl(b, ctx))}</li>`).join("")}</ul>` +
          `<h2>Requisiten zum Ausdrucken</h2><p>${tpl(role.propNote || "", ctx)}</p>` +
          `<div class="props">${role.props.map((id) => `<figure><figcaption>${esc(S.props[id].title)}</figcaption>${tpl(S.props[id].html, ctx)}</figure>`).join("")}</div>` +
          `<div class="btnrow"><button class="btn gold" id="print">🖨️ Requisiten drucken</button><button class="btn" id="rewelcome">Willkommensfenster nochmals zeigen</button></div>`;
        $("#print").onclick = () => printProps(role.props, ctx);
        $("#rewelcome").onclick = showWelcome;
      } else if (k === "msg") {
        drawMessages(c);
      } else if (k === "guests") {
        c.innerHTML = guestList(ctx);
      } else if (k === "rules") {
        c.innerHTML = render(S.rules, ctx);
      }
    }

    function drawMessages(c) {
      const mine = topicOf(pname);
      const pushOk = store.get(P + "pushok", false);
      const msgs = live.inbox.slice().reverse();
      msgs.forEach((m) => live.seen.add(m.id)); store.set(P + "seen", [...live.seen]);
      c.innerHTML = `<h2>Geheime Nachrichten</h2>` +
        (msgs.length ? msgs.map((m) => `<div class="msg"><div class="mt">${esc(m.title || "")}<span>${new Date(m.time * 1000).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" })}</span></div><div>${esc(m.message || "")}</div></div>`).join("")
          : `<p class="hint">Noch keine Nachrichten. Während des Abends kann Nick dir hier (und per Push) geheime Anweisungen schicken.</p>`) +
        `<hr><details ${pushOk ? "" : "open"} class="pushsetup"><summary>🔔 Push-Nachrichten einrichten${pushOk ? " ✓" : ""}</summary>
          <p>Damit dein Handy auch in der Tasche klingelt, wenn es weitergeht:</p>
          <ol>
            <li>Lade die kostenlose App <b>ntfy</b>: <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener">iPhone</a> · <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener">Android</a></li>
            <li>Öffne ntfy, erlaube Mitteilungen und tippe auf <b>+</b> (Thema abonnieren).</li>
            <li>Füge diesen Themennamen ein (Server: ntfy.sh, so lassen):<div class="linkbox"><input readonly value="${esc(mine)}" id="topic"><button class="btn small" id="copyt">Kopieren</button></div></li>
            <li>Tippe hier auf <b>Test-Push</b>. Kommt die Nachricht an, bist du bereit.</li>
          </ol>
          <div class="btnrow"><button class="btn" id="testpush">Test-Push senden</button><button class="btn gold" id="pushdone">Hat geklappt ✓</button></div>
          <p class="hint">Ohne App funktioniert es auch: Solange diese Seite offen ist, schaltet sie automatisch um und macht einen Ton.</p>
        </details>`;
      $("#copyt").onclick = () => copy(mine, $("#copyt"));
      $("#testpush").onclick = async (e) => {
        const b = e.target; b.disabled = true;
        try { await publish(mine, "⛳ Test erfolgreich", "Push funktioniert. Wir sehen uns im Seegarten!", { tags: ["test"] }); b.textContent = "Gesendet ✓"; }
        catch (x) { b.textContent = "Fehler – Internet?"; }
        setTimeout(() => { b.disabled = false; b.textContent = "Test-Push senden"; }, 3000);
      };
      $("#pushdone").onclick = () => { store.set(P + "pushok", true); draw(); };
      drawStatus();
    }

    // ---------- Spielleitung (nur Nick) ----------
    function drawLead(c) {
      const N = S.narrator; const nctx = makeCtx(null);
      const ai = actIdx(live.act);
      const next = ai + 1 < ACTS.length ? ACTS[ai + 1] : null;
      const nextLabel = { a1: "▶ Spiel starten", a2: "▶ Akt 2 starten", a3: "▶ Akt 3 starten", fin: "▶ Finale starten", sol: "🔓 Auflösung freigeben" }[next];
      const sent = new Set(store.get(P + "sentEvents", []));
      const nprop = (id) => `<figure class="props"><figcaption>Requisit: ${esc(S.props[id].title)}</figcaption>${tpl(S.props[id].html, nctx)}</figure><button class="btn small" data-print="${id}">🖨️ Drucken</button>`;
      const sec = (title, body, open) => `<details class="nsec" ${open ? "open" : ""}><summary>${title}</summary><div class="nbody">${body}</div></details>`;
      const readFor = { a1: N.prolog + "\n\n---\n\n" + N.a1, a2: N.a2, a3: N.a3, fin: N.fin, sol: N.solution };
      const props = { a1: "chat", a2: "health", a3: "redekarte" };
      const events = S.events.filter((e) => e.to.some((r) => makeCtx().present.has(r)));
      const who = (e) => e.to.filter((r) => nctx.present.has(r)).map((r) => nctx.player[r]).join(" & ");

      c.innerHTML = `
        <h2>Spielleitung</h2>
        <div class="lead-state">Status: <b>${ai < 0 ? "Noch nicht gestartet" : esc(S.actTitles[live.act])}</b></div>
        ${next ? `<button class="btn gold big" id="advance">${nextLabel}</button>` : `<p>Alles freigegeben. Prost Neujahr! 🍾</p>`}
        <p class="hint">Alle Handys bekommen eine Push-Nachricht und schalten automatisch um.</p>
        <div id="leadmsg" class="err"></div>

        <h3>Jetzt vorlesen</h3>
        ${ai < 0 ? `<p class="hint">Sobald du startest, erscheinen hier Prolog und Erzähltext von Akt 1.</p>` :
          `<div class="readbox">${live.act === "sol" ? render(N.solution, nctx) : render(readFor[live.act], nctx) + (props[live.act] ? nprop(props[live.act]) : "")}</div>`}

        <h3>Geheime Ereignisse</h3>
        <p class="hint">Löst eine Push-Nachricht an einzelne Spieler aus. Du siehst nur, <b>wer</b> sie bekommt – nicht, was drinsteht.</p>
        <div class="events">${events.map((e) => `<div class="ev ${sent.has(e.id) ? "done" : ""}"><div><b>${esc(e.label)}</b><br><small>${esc(S.actTitles[e.act].split(" – ")[0])} · an ${esc(who(e))}</small></div><button class="btn small ${sent.has(e.id) ? "ghost" : ""}" data-ev="${e.id}">${sent.has(e.id) ? "Nochmals" : "Senden"}</button></div>`).join("")}</div>

        <h3>Eigene Nachricht</h3>
        <div class="who">${ROSTER.map(([n]) => `<label><input type="checkbox" value="${esc(n)}" class="rcpt"> ${esc(n)}</label>`).join("")}</div>
        <div class="btnrow"><button class="btn small ghost" id="selall">Alle auswählen</button></div>
        <textarea id="ctext" rows="3" placeholder="z.B. Alle an den Tisch – das Dessert ist da!"></textarea>
        <button class="btn" id="csend">Nachricht senden</button>

        <h3>Vorbereitung & Ablauf</h3>
        ${sec("📖 So funktioniert die Spielleitung", render(N.howto, nctx))}
        ${sec("⏱️ Ablauf des Abends", render(N.schedule, nctx))}
        ${sec("✅ Checkliste", render(S.hostGuide, nctx))}
        ${sec("📚 Alle Erzähltexte im Voraus", sec("Prolog", render(N.prolog, nctx)) + sec(S.actTitles.a1, render(N.a1, nctx) + nprop("chat")) + sec(S.actTitles.a2, render(N.a2, nctx) + nprop("health")) + sec(S.actTitles.a3, render(N.a3, nctx) + nprop("redekarte")) + sec(S.actTitles.fin, render(N.fin, nctx)))}
        ${sec("👥 Gästeliste", guestList(nctx))}
        <div class="btnrow" style="margin-top:14px"><button class="btn small ghost" id="reset">Spiel zurücksetzen</button></div>`;

      const msg = (t) => { $("#leadmsg").textContent = t; };
      app.querySelectorAll("[data-print]").forEach((b) => b.onclick = () => printProps([b.dataset.print], nctx));
      const adv = $("#advance");
      if (adv) adv.onclick = async () => {
        if (!confirm(`${nextLabel.replace(/^\S+ /, "")}? Alle bekommen jetzt eine Nachricht.`)) return;
        adv.disabled = true; msg("");
        try {
          await publish(STATE_TOPIC, "state", "STATE:" + next, { priority: 1 });
          const title = next === "sol" ? "🔓 Die Auflösung" : next === "a1" ? "⛳ Das Spiel beginnt!" : "⛳ " + S.actTitles[next];
          const text = next === "sol" ? "Die Auflösung ist freigegeben. Du kannst sie in der App nachlesen." : next === "a1" ? "Etwas Schreckliches ist passiert … Alle an den Tisch! In der App ist Akt 1 freigeschaltet." : "Alle zurück an den Tisch! Neue Aufgaben warten in der App.";
          await Promise.all(ROSTER.map(([n]) => publish(topicOf(n), title, text, { tags: ["act"] }).catch(() => {})));
          setAct(next, false);
        } catch (e) { msg("Senden fehlgeschlagen – Internetverbindung prüfen."); adv.disabled = false; }
      };
      app.querySelectorAll("[data-ev]").forEach((b) => b.onclick = async () => {
        const e = S.events.find((x) => x.id === b.dataset.ev);
        if (!confirm(`„${e.label}“ an ${who(e)} senden?`)) return;
        b.disabled = true;
        try {
          await Promise.all(e.to.filter((r) => nctx.present.has(r)).map((r) => publish(topicOf(nctx.player[r]), e.title, plain(e.text, makeCtx(r)), { tags: ["secret"] })));
          sent.add(e.id); store.set(P + "sentEvents", [...sent]); drawLead(c);
        } catch (x) { msg("Senden fehlgeschlagen – Internetverbindung prüfen."); b.disabled = false; }
      });
      $("#selall").onclick = () => app.querySelectorAll(".rcpt").forEach((x) => x.checked = true);
      $("#csend").onclick = async () => {
        const to = [...app.querySelectorAll(".rcpt:checked")].map((x) => x.value); const text = $("#ctext").value.trim();
        if (!to.length || !text) return msg("Bitte Empfänger auswählen und Text eingeben.");
        $("#csend").disabled = true;
        try { await Promise.all(to.map((n) => publish(topicOf(n), "📣 Nachricht von der Spielleitung", text, { tags: ["custom"] }))); $("#ctext").value = ""; msg(""); $("#csend").textContent = "Gesendet ✓"; }
        catch (x) { msg("Senden fehlgeschlagen – Internetverbindung prüfen."); }
        setTimeout(() => { $("#csend").disabled = false; $("#csend").textContent = "Nachricht senden"; }, 2000);
      };
      $("#reset").onclick = async () => {
        if (!confirm("Spiel zurücksetzen? Alle Akte werden wieder gesperrt.")) return;
        try { await publish(STATE_TOPIC, "state", "STATE:0", { priority: 1 }); store.del(P + "sentEvents"); setAct("0", false); } catch (e) { msg("Zurücksetzen fehlgeschlagen."); }
      };
    }

    ui.redraw = draw;
    draw();
  }

  function guestList(ctx) {
    const order = S.roleOrder.filter((k) => ctx.present.has(k));
    return `<h2>Die Gästeliste</h2><p>Das wissen alle voneinander.</p>
      <div class="victim">${render(S.victim, ctx)}</div>
      <ol class="guests">${order.map((k) => `<li><div class="gname">${tpl("{" + k + "}", ctx)} <span class="gjob">${tpl("{" + k + ".job}", ctx)}</span></div>
        <div class="gby">gespielt von ${esc(ctx.player[k])}</div><div class="gpub">${render(S.roles[k].pub, ctx)}</div></li>`).join("")}</ol>`;
  }

  function copy(text, btn) {
    const done = () => { const t = btn.textContent; btn.textContent = "Kopiert ✓"; setTimeout(() => (btn.textContent = t), 1500); };
    const fb = () => { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} ta.remove(); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, fb); else fb();
  }

  function printProps(ids, ctx) {
    const p = $("#print");
    p.innerHTML = ids.map((id) => `<div class="pp"><h3>${esc(S.props[id].title)}</h3>${tpl(S.props[id].html, ctx)}</div>`).join("");
    document.body.classList.add("printing");
    setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove("printing"), 500); }, 100);
  }

  start();
})();
