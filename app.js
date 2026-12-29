/* Letzter Abschlag – Krimidinner-App für einen Abend (rein statisch, Phasen öffnen sich mit dem Code der Spielleitung) */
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

  // ---------- Phasen: jede ist mit ihrem eigenen Code verschlüsselt, den nur die Spielleitung sieht ----------
  const ACTS = ["a1", "a2", "a3", "fin", "sol"];
  const actIdx = (a) => ACTS.indexOf(a); // -1 = noch nicht gestartet
  const V = window.__P;
  const live = { act: "0", codes: null }; // codes: nur bei der Spielleitung, nach Eingabe der PIN
  const bytesToB64 = (u) => btoa(String.fromCharCode(...u));
  async function keyFrom(code) { // Code oder PIN -> Schlüssel (Gross-/Kleinschreibung und Leerzeichen egal)
    const raw = new TextEncoder().encode(norm(code).replace(/[^a-z0-9]/g, ""));
    const k = await crypto.subtle.importKey("raw", raw, "PBKDF2", false, ["deriveBits"]);
    return bytesToB64(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: b64ToBytes(V.salt), iterations: V.it }, k, 256)));
  }
  async function decrypt(key, box) { // null = falscher Schlüssel
    try {
      const u = b64ToBytes(box); const k = await crypto.subtle.importKey("raw", b64ToBytes(key), "AES-GCM", false, ["decrypt"]);
      return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(0, 12) }, k, u.slice(12))));
    } catch (e) { return null; }
  }
  // Öffnet Phase a samt allen früheren (jede Phase enthält den Schlüssel der vorherigen).
  async function openPhase(a, key) {
    const got = [];
    for (let i = actIdx(a), k = key; i >= 0; i--) { const d = await decrypt(k, V.p[ACTS[i]]); if (!d) return false; got.push([ACTS[i], d]); k = d.prev; }
    got.forEach(([id, d]) => {
      for (const r in d.acts) S.roles[r].acts[id] = d.acts[r];
      S.events = S.events.filter((e) => e.act !== id).concat(d.events);
      Object.assign(S.narrator, d.narrator); Object.assign(S.props, d.props);
    });
    live.act = a; store.set(P + "open", { a, key });
    return true;
  }
  async function tryCode(code) { // passt der Code zu einer noch geschlossenen Phase?
    const key = await keyFrom(code);
    for (const a of ACTS.slice(actIdx(live.act) + 1)) if (await openPhase(a, key)) return a;
    return null;
  }
  async function restore() { // nach dem Neuladen wieder öffnen
    const o = store.get(P + "open", null); live.act = "0"; live.codes = null;
    if (o && actIdx(o.a) >= 0) await openPhase(o.a, o.key);
    const m = store.get(P + "lead", null); if (m) live.codes = await decrypt(m, V.m);
  }
  const lockAll = () => { store.del(P + "open"); live.act = "0"; };

  function toast(title, text) {
    const t = document.createElement("div"); t.className = "toast";
    t.innerHTML = `<b>${esc(title || "")}</b><div>${esc(text || "")}</div>`;
    t.onclick = () => t.remove(); document.body.appendChild(t);
    setTimeout(() => t.classList.add("in"), 20); setTimeout(() => { t.classList.remove("in"); setTimeout(() => t.remove(), 400); }, 9000);
  }

  // ---------- App ----------
  const app = $("#app");
  const ui = { me: null, current: store.get(P + "tab", "role"), redraw: null };

  // Golf-Wappen: Green mit Loch, Fahne und Ball
  const CREST = `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><clipPath id="cc"><circle cx="32" cy="32" r="32"/></clipPath></defs><g clip-path="url(#cc)"><rect width="64" height="64" fill="#0f3d2e"/><path d="M-4 40 L68 30 L68 36 L-4 46Z M-4 52 L68 42 L68 48 L-4 58Z" fill="#17553f"/><ellipse cx="33" cy="47" rx="23" ry="8" fill="#2e7d4f"/><ellipse cx="37" cy="47" rx="3.4" ry="1.4" fill="#06231a"/><line x1="37" y1="47" x2="37" y2="13" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M37.6 13.5 L53 18.5 L37.6 23.5Z" fill="#d6b26a"/><circle cx="22" cy="45.5" r="3.4" fill="#fff"/><circle cx="21" cy="44.6" r=".5" fill="#ccc"/><circle cx="23" cy="45" r=".5" fill="#ccc"/><circle cx="22" cy="46.8" r=".5" fill="#ccc"/></g></svg>`;

  function shell(inner) {
    app.innerHTML = `<header class="top"><span class="brand"><span class="logo">${CREST}</span> ${esc(S.title)}</span></header><main>${inner}</main>
    <footer class="foot">Golf &amp; Country Club Seegarten · Silvester 2026 · Alle Figuren und Firmen sind frei erfunden.</footer>`;
  }

  async function start() {
    const myName = store.get(P + "me", null);
    const entry = myName && ROSTER.find((p) => norm(p[0]) === norm(myName));
    if (!entry) return viewLogin();
    ui.me = entry;
    await restore();
    viewPlayer();
    if (!store.get(P + "welcomed", false)) showWelcome();
  }

  // ---------- Anmeldung ----------
  function viewLogin() {
    ui.redraw = null;
    shell(`
      <section class="hero">
        <div class="crest">${CREST}</div>
        <p class="kicker">Golf &amp; Country Club Seegarten · Silvester 2026</p>
        <h1>${esc(S.title)}</h1>
        <p class="sub">${esc(S.subtitle)}</p>
        <p class="lead">${esc(S.lead)}</p>
      </section>
      <section class="card">
        <p class="kicker">Clubhaus · Empfang</p><h2>Einchecken</h2>
        <p>Tipp deinen Vornamen ein. Du erfährst sofort, wer du am Silvesterabend bist.</p>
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
      <div class="crest">${CREST}</div>
      <p class="kicker">Willkommen im Seegarten, ${esc(pname)}</p>
      <p class="small">Am Silvesterabend bist du</p>
      <h1>${tpl("{me.name}", ctx)}</h1>
      <p class="job">${tpl("{me.job}", ctx)}</p>
      <div class="readcare">📖 <b>Lies alles sorgfältig durch</b> – jedes Detail kann wichtig werden.</div>
      <div class="pub">${render(role.pub, ctx)}</div>
      <h3>So siehst du aus</h3>${render(role.costume, ctx)}
      <h3>Das bringst du mit</h3>
      <ul class="bring">${(S.bring[rkey] || []).map((b) => `<li>${inline(tpl(b, ctx))}</li>`).join("")}</ul>
      <p class="hint">Alles Weitere – deine Geheimnisse, deine Lügen und was du über die anderen weisst – findest du gleich in deiner Rolle. Zeig sie niemandem!</p>
      <div class="btnrow center"><button class="btn" id="wprint">🖨️ Requisiten als PDF</button><button class="btn gold" id="wok">Verstanden – zu meiner Rolle</button></div>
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
      <div class="cover gone" id="cover"><div><div class="crest">${CREST}</div><p class="kicker">Scorecard · streng geheim</p><p>Geheime Rollenkarte von</p><h2>${esc(pname)}</h2><button class="btn gold" id="open">Antippen zum Öffnen</button></div></div>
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
    $("#logout").onclick = () => { if (confirm("Abmelden? (Nur nötig, wenn du dich vertippt hast.)")) { store.del(P + "me"); store.del(P + "welcomed"); store.del(P + "lead"); lockAll(); viewLogin(); } };

    function tabs() {
      const ai = actIdx(live.act);
      const t = [];
      if (isMaster) t.push(["lead", "🎬 Spielleitung"]);
      t.push(["role", "Meine Rolle"], ["look", "Outfit & Mitbringen"]);
      ACTS.forEach((a, i) => { if (i <= ai) t.push([a, a === "sol" ? "Auflösung" : S.actTitles[a].split(" – ")[0]]); });
      t.push(["guests", "Startliste"], ["rules", "Platzregeln"]);
      return t;
    }

    function drawStatus() {
      const ai = actIdx(live.act);
      let h = "";
      if (ai < 0) h = `<div class="status wait"><b>Noch nicht gestartet.</b> ${isMaster ? "Du startest am Abend im Reiter «Spielleitung»." : "Nick startet am Abend und sagt dann den Code für Akt 1 an."}</div>`;
      else h = `<div class="status on"><span class="dot"></span> Jetzt läuft: <b>${esc(S.actTitles[live.act])}</b>${live.act !== "sol" ? ` <button class="linkbtn" data-goto="${live.act}">Aufgaben ansehen →</button>` : ""}</div>`;
      if (!isMaster && ai < ACTS.length - 1) h += `<form class="codebox" id="codeform"><label for="code">Code von Nick</label><div class="coderow"><input type="text" id="code" placeholder="z.B. Golf 12" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn gold">Öffnen</button></div><p class="err" id="codeerr" role="alert"></p></form>`;
      $("#status").innerHTML = h;
      app.querySelectorAll("[data-goto]").forEach((b) => b.onclick = () => { ui.current = b.dataset.goto; draw(); });
      const f = $("#codeform");
      if (f) f.onsubmit = async (e) => {
        e.preventDefault();
        const v = $("#code").value, btn = $("button", f), err = $("#codeerr"); if (!norm(v)) return;
        btn.disabled = true; err.textContent = "";
        let a = null, broken = false; try { a = await tryCode(v); } catch (x) { broken = true; }
        if (a) { ui.current = a; draw(); toast("⛳ " + S.actTitles[a], a === "sol" ? "Die Auflösung ist offen." : "Deine neuen Aufgaben sind da."); return; }
        btn.disabled = false; err.textContent = broken ? "Dieser Browser kann den Code nicht prüfen. Öffne die Seite bitte in Safari oder Chrome." : "Dieser Code öffnet nichts Neues. Prüf die Schreibweise oder frag Nick.";
      };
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
        c.innerHTML = `<p class="kicker">${esc(S.actTitles[k])}</p><h2>Deine Aufgaben</h2><div class="readcare">📖 Erst <b>ganz durchlesen</b>, dann loslegen.</div>` + render(role.acts[k], ctx) +
          S.events.filter((e) => e.act === k && e.to.includes(rkey)).map((e) => `<div class="surprise"><p class="kicker">🤫 Überraschung – nur für dich</p><h3>${esc(e.title)}</h3>${render(e.text, ctx)}<p class="small">Mach das irgendwann während dieses Akts – unauffällig, ohne den Text zu zeigen.</p></div>`).join("") +
          `<p class="hint">Den Erzähltext liest Nick vor.</p>`;
        return;
      }
      if (k === "role") {
        const box = (cls, icon, title, sub, body) => `<div class="win ${cls}"><div class="win-h"><span class="win-i">${icon}</span><div><b>${title}</b><small>${sub}</small></div></div>${body}</div>`;
        const part = (t, x) => x ? `<h4>${t}</h4>${render(x, ctx)}` : "";
        const bad = role.murderer || role.accomplice;
        c.innerHTML =
          box("pubwin", "👀", "Das dürfen alle wissen", "Erzähl es ruhig – das steht auch auf der Startliste.",
            render(role.pub, ctx) + part("So trittst du auf", role.snob)) +
          box("secwin", "🤫", "Nur für dich – behalte es für dich", "Lies alles genau, am besten mehrmals. Zeig es niemandem.",
            render(role.intro, ctx) +
            part(bad ? "Die Wahrheit" : "Deine Geheimnisse", role.secrets) +
            part(bad ? "Deine Version & Gefahren" : "Dein Abend – was wirklich war", role.timeline) +
            part(bad ? "Womit du ablenkst" : "Was du über andere weisst", role.know) +
            part("🎯 Nebenmission", role.side)) +
          `<p class="hint">Deine Aufgaben pro Akt erscheinen als neue Reiter, sobald du den Code eingibst, den Nick ansagt.</p>`;
      } else if (k === "look") {
        c.innerHTML = `<h2>So siehst du aus</h2>` + render(role.costume, ctx) +
          `<h2>Das bringst du mit</h2><ul class="bring">${(S.bring[rkey] || []).map((b) => `<li>${inline(tpl(b, ctx))}</li>`).join("")}</ul>` +
          `<h2>Requisiten zum Ausdrucken</h2><p>${tpl(role.propNote || "", ctx)}</p>` +
          `<div class="props">${role.props.map((id) => `<figure><figcaption>${esc(S.props[id].title)}</figcaption>${tpl(S.props[id].html, ctx)}</figure>`).join("")}</div>` +
          `<div class="btnrow"><button class="btn gold" id="print">🖨️ Requisiten als PDF</button><button class="btn" id="rewelcome">Willkommensfenster nochmals zeigen</button></div>`;
        $("#print").onclick = () => printProps(role.props, ctx);
        $("#rewelcome").onclick = showWelcome;
      } else if (k === "guests") {
        c.innerHTML = guestList(ctx);
      } else if (k === "rules") {
        c.innerHTML = render(S.rules, ctx);
      }
    }

    // ---------- Spielleitung (nur Nick) ----------
    function drawLead(c) {
      if (!live.codes) return drawPin(c);
      const N = S.narrator; const nctx = makeCtx(null);
      const ai = actIdx(live.act);
      const next = ai + 1 < ACTS.length ? ACTS[ai + 1] : null;
      const nextLabel = { a1: "⛳ Abschlag – Spiel starten", a2: "⛳ Akt 2 starten", a3: "⛳ Akt 3 starten", fin: "⛳ Finale starten", sol: "🔓 Auflösung freigeben" }[next];
      const nprop = (id) => `<figure class="props"><figcaption>Requisit: ${esc(S.props[id].title)}</figcaption>${tpl(S.props[id].html, nctx)}</figure><button class="btn small" data-print="${id}">🖨️ Als PDF</button>`;
      const sec = (title, body, open) => `<details class="nsec" ${open ? "open" : ""}><summary>${title}</summary><div class="nbody">${body}</div></details>`;
      const readFor = { a1: N.prolog + "\n\n---\n\n" + N.a1, a2: N.a2, a3: N.a3, fin: N.fin, sol: N.solution };
      const props = { a1: "chat", a2: "health", a3: "redekarte" };

      c.innerHTML = `
        <h2>Spielleitung</h2>
        <div class="lead-state">Status: <b>${ai < 0 ? "Noch nicht gestartet" : esc(S.actTitles[live.act])}</b></div>
        ${next ? `<button class="btn gold big" id="advance">${nextLabel}</button>` : `<p>Alles freigegeben. Prost Neujahr! 🍾</p>`}
        ${ai < 0 ? `<p class="hint">Nach dem Start siehst du hier den Code, den du allen ansagst.</p>` : `<div class="codeshow"><small>Code für ${esc(S.actTitles[live.act].split(" – ")[0])} – sag ihn laut an</small><b>${esc(live.codes[live.act])}</b><small>Er öffnet auch alle früheren Akte.</small></div>`}
        <div id="leadmsg" class="err"></div>

        <h3>Jetzt vorlesen</h3>
        ${ai < 0 ? `<p class="hint">Sobald du startest, erscheinen hier Prolog und Erzähltext von Akt 1.</p>` :
          `<div class="readbox">${live.act === "sol" ? render(N.solution, nctx) : render(readFor[live.act], nctx) + (props[live.act] ? nprop(props[live.act]) : "")}</div>`}

        <h3>Vorbereitung & Ablauf</h3>
        ${sec("📖 So funktioniert die Spielleitung", render(N.howto, nctx))}
        ${sec("⏱️ Ablauf des Abends", render(N.schedule, nctx))}
        ${sec("✅ Checkliste", render(S.hostGuide, nctx))}
        ${sec("👥 Gästeliste", guestList(nctx))}
        <div class="btnrow" style="margin-top:14px"><button class="btn small ghost" id="reset">Spiel zurücksetzen</button></div>`;

      const msg = (t) => { $("#leadmsg").textContent = t; };
      app.querySelectorAll("[data-print]").forEach((b) => b.onclick = () => printProps([b.dataset.print], nctx));
      const adv = $("#advance");
      if (adv) adv.onclick = async () => {
        if (!confirm(`${nextLabel.replace(/^\S+ /, "")}? Danach siehst du den Code zum Ansagen.`)) return;
        adv.disabled = true; msg("");
        let ok = false; try { ok = await openPhase(next, await keyFrom(live.codes[next])); } catch (e) {}
        if (ok) { draw(); window.scrollTo(0, 0); } else { msg("Das hat nicht geklappt. Lade die Seite neu und versuch es nochmals."); adv.disabled = false; }
      };
      $("#reset").onclick = () => {
        if (!confirm("Spiel zurücksetzen? Das gilt nur für dieses Handy. Wer schon einen Code eingegeben hat, sperrt sein Handy mit «Abmelden» wieder.")) return;
        lockAll(); draw();
      };
    }

    function drawPin(c) {
      c.innerHTML = `<h2>Spielleitung</h2><p>Gib einmal deine PIN ein. Danach merkt sich dieses Handy die Spielleitung.</p>
        <form class="codebox" id="pinform"><label for="pin">PIN der Spielleitung</label><div class="coderow"><input type="text" id="pin" inputmode="numeric" autocomplete="off"><button class="btn gold">Weiter</button></div><p class="err" id="pinerr" role="alert"></p></form>`;
      $("#pinform").onsubmit = async (e) => {
        e.preventDefault();
        const btn = $("#pinform button"); btn.disabled = true; $("#pinerr").textContent = "";
        let key = null; try { key = await keyFrom($("#pin").value); live.codes = await decrypt(key, V.m); } catch (x) {}
        if (live.codes) { store.set(P + "lead", key); draw(); } else { btn.disabled = false; $("#pinerr").textContent = "Diese PIN stimmt nicht."; }
      };
    }

    ui.redraw = draw;
    draw();
  }

  function guestList(ctx) {
    const order = S.roleOrder.filter((k) => ctx.present.has(k));
    return `<h2>Die Startliste</h2><p>Das wissen alle voneinander.</p>
      <div class="victim">${render(S.victim, ctx)}</div>
      <ol class="guests">${order.map((k) => `<li><div class="gname">${tpl("{" + k + "}", ctx)} <span class="gjob">${tpl("{" + k + ".job}", ctx)}</span></div>
        <div class="gby">gespielt von ${esc(ctx.player[k])}</div><div class="gpub">${render(S.roles[k].pub, ctx)}</div></li>`).join("")}</ol>`;
  }

  function copy(text, btn) {
    const done = () => { const t = btn.textContent; btn.textContent = "Kopiert ✓"; setTimeout(() => (btn.textContent = t), 1500); };
    const fb = () => { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} ta.remove(); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, fb); else fb();
  }

  // ---------- Requisiten als A4-PDF ----------
  const loadJs = (src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.appendChild(s); });
  async function printProps(ids, ctx) {
    const name = "Letzter-Abschlag-Requisiten.pdf";
    const m = document.createElement("div"); m.className = "modal"; let url = null;
    const close = `<button class="btn" id="pdfclose">Schliessen</button>`;
    const show = (html) => { m.innerHTML = `<div class="sheet pdfsheet">${html}</div>`; $("#pdfclose", m).onclick = () => { m.remove(); if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); }; };
    show(`<h2>Dein PDF wird erstellt …</h2><p>Das dauert ein paar Sekunden.</p><div class="btnrow center">${close}</div>`);
    document.body.appendChild(m);
    try {
      if (!window.html2canvas) await loadJs("html2canvas.min.js?v=1.4.1");
      if (!window.makePdf) await loadJs("pdf.js?v=10");
      const blob = await window.makePdf(ids.map((id) => `<h3>${esc(S.props[id].title)}</h3>${tpl(S.props[id].html, ctx)}`));
      if (!m.isConnected) return;
      const file = new File([blob], name, { type: "application/pdf" });
      const share = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      const save = !(share && navigator.standalone); // iPhone-App vom Home-Bildschirm: nur über das Teilen-Menü zuverlässig
      url = URL.createObjectURL(blob);
      show(`<h2>Dein PDF ist bereit</h2><p>Format A4, zum Speichern und Ausdrucken.</p><div class="btnrow center">
        ${save ? `<a class="btn gold" id="pdfsave" href="${url}" download="${name}">⬇️ PDF herunterladen</a>` : ""}
        ${share ? `<button class="btn${save ? "" : " gold"}" id="pdfshare">📤 ${save ? "Teilen oder drucken" : "Speichern oder drucken"}</button>` : ""}${close}</div>
        <p class="hint" id="pdfhint">Passiert nichts? Öffne die Seite direkt in Safari oder Chrome.</p>`);
      if (share) $("#pdfshare", m).onclick = () => navigator.share({ files: [file] }).catch((e) => { if (e.name !== "AbortError") $("#pdfhint", m).textContent = "Das Teilen hat nicht geklappt. Öffne die Seite direkt in Safari oder Chrome."; });
    } catch (e) {
      if (m.isConnected) show(`<h2>Das hat nicht geklappt</h2><p>Prüf deine Internetverbindung und versuch es nochmals.</p><div class="btnrow center"><button class="btn gold" id="pdfretry">Nochmals versuchen</button>${close}</div>`), $("#pdfretry", m).onclick = () => { m.remove(); printProps(ids, ctx); };
    }
  }

  start();
})();
