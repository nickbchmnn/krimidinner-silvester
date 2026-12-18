/* Mitternacht im Belvédère – Krimidinner-App (statisch, ohne Server) */
(function () {
  "use strict";
  const K = "Seegarten-2026-Abschlag";

  // ---------- Kodierung (Spoiler-Schutz, kein echter Kopierschutz) ----------
  function xorBytes(u) { for (let i = 0; i < u.length; i++) u[i] ^= K.charCodeAt(i % K.length); return u; }
  function b64ToBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function bytesToB64(u) { let s = ""; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }
  function encodeGame(obj) {
    const u = xorBytes(new TextEncoder().encode(JSON.stringify(obj)));
    return bytesToB64(u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodeGame(code) {
    try {
      let b = code.replace(/-/g, "+").replace(/_/g, "/");
      while (b.length % 4) b += "=";
      const obj = JSON.parse(new TextDecoder().decode(xorBytes(b64ToBytes(b))));
      if (!obj || !Array.isArray(obj.p)) return null;
      return obj;
    } catch (e) { return null; }
  }
  if (!window.STORY && window.__D) {
    new Function(new TextDecoder().decode(xorBytes(b64ToBytes(window.__D))))();
  }
  const S = window.STORY;

  // ---------- Hilfsfunktionen ----------
  const $ = (sel, el) => (el || document).querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---------- Kontext & Templates ----------
  function makeCtx(game, meRole) {
    const ctx = { present: new Set(), g: {}, player: {}, me: meRole || null };
    (game ? game.p : []).forEach(([n, r, g]) => { ctx.present.add(r); ctx.g[r] = g; ctx.player[r] = n; });
    return ctx;
  }
  function variant(k, ctx) {
    if (k === "me") k = ctx.me;
    const r = S.roles[k]; if (!r) return null;
    return r[ctx.g[k] || "f"];
  }
  function gender(k, ctx) { if (k === "me") k = ctx.me; return ctx.g[k] || "f"; }
  function tpl(s, ctx) {
    if (!s) return "";
    s = s.replace(/\[\[(!?)(\w+):([\s\S]*?)\]\]/g, (m, neg, k, body) => {
      const has = ctx.present.has(k);
      return (neg ? !has : has) ? body.replace(/^ /, "") : "";
    });
    s = s.replace(/\{(\w+)\|([^|{}]*)\|([^|{}]*)\}/g, (m, k, a, b) => (gender(k, ctx) === "m" ? a : b));
    s = s.replace(/\{(\w+)(?:\.(\w+))?\}/g, (m, k, f) => {
      const v = variant(k, ctx); if (!v) return m;
      return esc(v[f || "name"] || "");
    });
    return s;
  }

  // ---------- Mini-Markdown ----------
  function inline(s) {
    return s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  }
  function table(rows) {
    const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    const body = rows.filter((r) => !/^\|[\s\-|]+\|$/.test(r));
    const head = cells(body.shift());
    return '<div class="tablewrap"><table><thead><tr>' + head.map((c) => "<th>" + inline(c) + "</th>").join("") +
      "</tr></thead><tbody>" + body.map((r) => "<tr>" + cells(r).map((c) => "<td>" + inline(c) + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
  }
  const LIST = /^\s*([-*]|\d+\.) /;
  function md(src) {
    const lines = src.replace(/\r/g, "").split("\n");
    const out = []; let i = 0;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }
      if (/^\s*---\s*$/.test(l)) { out.push("<hr>"); i++; continue; }
      let m = l.match(/^(#{1,4}) (.*)/);
      if (m) { const lv = Math.min(m[1].length + 1, 4); out.push(`<h${lv}>${inline(m[2])}</h${lv}>`); i++; continue; }
      if (/^>/.test(l)) {
        const buf = []; while (i < lines.length && /^>/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, "")); i++; }
        out.push("<blockquote>" + md(buf.join("\n")) + "</blockquote>"); continue;
      }
      if (/^\|/.test(l)) {
        const rows = []; while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
        out.push(table(rows)); continue;
      }
      if (LIST.test(l)) {
        const ordered = /^\s*\d+\./.test(l);
        const items = [];
        while (i < lines.length && lines[i].trim() && (LIST.test(lines[i]) || /^\s+\S/.test(lines[i]))) {
          const ln = lines[i];
          if (/^\S/.test(ln)) items.push({ t: ln.replace(/^([-*]|\d+\.) /, ""), sub: [] });
          else if (items.length) {
            const t = ln.trim();
            if (/^[-*] /.test(t)) items[items.length - 1].sub.push(t.slice(2));
            else items[items.length - 1].t += " " + t;
          }
          i++;
        }
        const tag = ordered ? "ol" : "ul";
        out.push(`<${tag}>` + items.map((it) => "<li>" + inline(it.t) +
          (it.sub.length ? "<ul>" + it.sub.map((s) => "<li>" + inline(s) + "</li>").join("") + "</ul>" : "") + "</li>").join("") + `</${tag}>`);
        continue;
      }
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^(>|\||#{1,4} |\s*---\s*$)/.test(lines[i]) && !LIST.test(lines[i])) { buf.push(lines[i]); i++; }
      out.push("<p>" + inline(buf.join(" ")) + "</p>");
    }
    return out.join("\n");
  }
  const render = (s, ctx) => md(tpl(s, ctx));

  // ---------- Router ----------
  const app = $("#app");
  function parseHash() {
    const h = location.hash.replace(/^#/, "");
    if (h === "setup") return { view: "setup" };
    if (h === "about") return { view: "about" };
    const q = new URLSearchParams(h);
    if (q.get("g")) return { view: q.get("v") || "game", code: q.get("g") };
    return { view: "home" };
  }
  function go(hash) { if (location.hash === "#" + hash) route(); else location.hash = hash; }
  window.addEventListener("hashchange", route);

  function route() {
    window.scrollTo(0, 0);
    const r = parseHash();
    if (r.view === "setup") return viewSetup();
    if (r.view === "home") return viewHome();
    const game = decodeGame(r.code);
    if (!game) return viewError("Dieser Spiel-Link ist ungültig oder unvollständig. Bitte den ganzen Link nochmals kopieren.");
    if (r.view === "host") return viewHost(game, r.code);
    if (r.view === "narrator") return viewNarrator(game, r.code);
    return viewGame(game, r.code);
  }

  function shell(inner, opts) {
    opts = opts || {};
    app.innerHTML = `<header class="top"><a href="#" class="brand" data-home><span class="logo">⛳</span> <span>${esc(S.title)}</span></a>${opts.right || ""}</header><main>${inner}</main>
    <footer class="foot">Golf &amp; Country Club Seegarten · Ein Krimidinner · Alle Figuren und Firmen sind frei erfunden.</footer>`;
    const h = $("[data-home]"); if (h && opts.homeHref) h.setAttribute("href", opts.homeHref);
  }

  // ---------- Startseite ----------
  function viewHome() {
    const last = store.get("lastGame", null);
    shell(`
      <section class="hero">
        <div class="crest">⛳</div>
        <p class="kicker">Golf &amp; Country Club Seegarten · Silvester 2026</p>
        <h1>${esc(S.title)}</h1>
        <p class="sub">${esc(S.subtitle)}</p>
        <p class="lead">${esc(S.lead)}</p>
      </section>
      <section class="card">
        <h2>Gastgeber</h2>
        <p>Paare und Gäste eintragen, Rollen verteilen lassen, Link an alle schicken.</p>
        <button class="btn gold" data-go="setup">Neues Spiel erstellen</button>
        ${last ? `<button class="btn ghost" data-last>Zum letzten Spiel</button>` : ""}
      </section>
      <section class="card">
        <h2>Mitspielende</h2>
        <p>Du hast einen Link bekommen? Öffne ihn, tipp deinen Namen ein und erfahre deine Rolle.</p>
      </section>
      <section class="card">
        <h2>So läuft der Abend</h2>
        ${md(`- 7–11 Personen (zwei Paare, ein Single, weitere Gäste), ca. 3 Stunden, perfekt zu einem 3-Gang-Menü.
- Alle kennen ihre Rolle vorab: Geheimnisse, Lügen, Lästereien, Outfit-Tipps und Requisiten zum Ausdrucken.
- Ein **Prolog** und **3 Akte** – mit jedem Akt kommen neue Beweise, Enthüllungen und Aufgaben.
- Dazu **Nebenmissionen** für alle – und im **Finale** wird angeklagt, abgestimmt und aufgelöst. Rechtzeitig vor Mitternacht! 🍾`)}
      </section>`);
    app.querySelector("[data-go]").onclick = () => go("setup");
    const l = app.querySelector("[data-last]"); if (l) l.onclick = () => go("g=" + last + "&v=host");
  }

  function viewError(msg) {
    shell(`<section class="card"><h2>Hoppla</h2><p>${esc(msg)}</p><a class="btn" href="#">Zur Startseite</a></section>`);
  }

  // ---------- Setup (Gastgeber) ----------
  const MAX_OTHERS = S.others.length;
  function viewSetup() {
    const blank = (g) => ({ n: "", g: g });
    let draft = store.get("setupDraft2", null);
    if (!draft || !draft.c1) draft = { c1: [blank("f"), blank("m")], c2: [blank("f"), blank("m")], single: blank("m"), others: Array.from({ length: MAX_OTHERS }, () => blank("m")) };
    const save = () => store.set("setupDraft2", draft);
    const row = (path, r, label, ph) => `
        <div class="row">
          <span class="num">${label}</span>
          <input type="text" placeholder="${ph}" value="${esc(r.n)}" data-p="${path}" class="nm" maxlength="30" autocomplete="off">
          <div class="seg" data-p="${path}">
            <button type="button" class="${r.g === "m" ? "on" : ""}" data-g="m" title="Figur als Mann">Mann</button>
            <button type="button" class="${r.g === "f" ? "on" : ""}" data-g="f" title="Figur als Frau">Frau</button>
          </div>
        </div>`;
    shell(`
      <section class="card">
        <h1>Neues Spiel</h1>
        <p>Bei jeder Person wählst du, ob ihre Figur als <b>Mann</b> oder <b>Frau</b> gespielt wird – Namen und Texte passen sich an.</p>
        <div id="rows"></div>
        <p class="err" id="err"></p>
        <button class="btn gold" id="create">Spiel erstellen & Link erzeugen</button>
      </section>
      <section class="card muted">
        <h3>Gut zu wissen</h3>
        ${md(`- **Paare** spielen auch im Spiel ein Paar. Welches Paar welche Rollen bekommt, entscheidet der Zufall.
- Der **Single** bekommt die Rolle der Person, die den ganzen Abend auf Partnersuche ist.
- **Weitere Gäste:** mindestens 2, höchstens ${MAX_OTHERS}. Je mehr, desto mehr Zusatzrollen – die Story passt sich an.
- Alles wird zufällig verteilt – auch du weisst nicht, wer der Täter ist. Nichts wird auf einem Server gespeichert; die Zuteilung steckt verschlüsselt im Link.`)}
      </section>`);

    const get = (p) => { const [a, b] = p.split("."); return b === undefined ? draft[a] : draft[a][+b]; };
    function drawRows() {
      $("#rows").innerHTML =
        `<h3 class="grp">Paar 1</h3>` + row("c1.0", draft.c1[0], "♥", "Name") + row("c1.1", draft.c1[1], "♥", "Name Partner/in") +
        `<h3 class="grp">Paar 2</h3>` + row("c2.0", draft.c2[0], "♥", "Name") + row("c2.1", draft.c2[1], "♥", "Name Partner/in") +
        `<h3 class="grp">Single auf Partnersuche</h3>` + row("single", draft.single, "★", "Name") +
        `<h3 class="grp">Weitere Gäste</h3>` + draft.others.map((r, i) => row("others." + i, r, i + 1, i < 2 ? "Name" : "Name (optional)")).join("");
      app.querySelectorAll(".nm").forEach((el) => el.addEventListener("input", (e) => { get(e.target.dataset.p).n = e.target.value; save(); }));
      app.querySelectorAll(".seg button").forEach((b) => b.onclick = () => { get(b.parentNode.dataset.p).g = b.dataset.g; save(); drawRows(); });
    }
    drawRows();

    $("#create").onclick = () => {
      const err = $("#err"); err.textContent = "";
      const clean = (r) => ({ n: r.n.trim(), g: r.g });
      const c1 = draft.c1.map(clean), c2 = draft.c2.map(clean), single = clean(draft.single);
      const others = draft.others.map(clean).filter((r) => r.n);
      if (c1.some((r) => !r.n) || c2.some((r) => !r.n)) return (err.textContent = "Bitte beide Paare vollständig eintragen.");
      if (!single.n) return (err.textContent = "Bitte den Single eintragen.");
      if (others.length < 2) return (err.textContent = "Es braucht mindestens 2 weitere Gäste (insgesamt mindestens 7).");
      const all = [...c1, ...c2, single, ...others];
      const names = all.map((p) => norm(p.n));
      if (new Set(names).size !== names.length) return (err.textContent = "Zwei Personen haben den gleichen Namen – bitte unterscheiden (z.B. „Lisa M.“ und „Lisa K.“).");
      const p = [];
      const coupleRoles = shuffle(S.couples);
      [c1, c2].forEach((c, i) => { const rs = shuffle(coupleRoles[i]); c.forEach((r, j) => p.push([r.n, rs[j], r.g])); });
      p.push([single.n, S.single, single.g]);
      const oRoles = shuffle(S.others.slice(0, others.length));
      others.forEach((r, i) => p.push([r.n, oRoles[i], r.g]));
      const code = encodeGame({ v: 2, p: p });
      store.set("lastGame", code);
      go("g=" + code + "&v=host");
    };
  }

  function gameUrl(code) { return location.href.split("#")[0] + "#g=" + code; }

  // ---------- Gastgeber-Übersicht ----------
  function viewHost(game, code) {
    const url = gameUrl(code);
    const invite = `⛳ Einladung: Krimidinner an Silvester!\n\n„${S.title}“ – Silvesternacht im Golf & Country Club Seegarten. Champagner, Austern, gegenseitige Verachtung. Und um 21:55 liegt der Clubpräsident tot im Trophäenraum.\n\nÖffne diesen Link, tipp deinen Namen ein und lies deine Rolle (geheim halten!):\n${url}\n\nBitte komm im passenden Outfit deiner Rolle und druck deine Requisiten aus. 🍾`;
    shell(`
      <section class="card">
        <h1>Spiel erstellt ✨</h1>
        <p>Schick diesen Link an alle Mitspielenden (z.B. in die WhatsApp-Gruppe). Jede Person tippt ihren Namen ein und sieht nur ihre eigene Rolle.</p>
        <div class="linkbox"><input readonly value="${esc(url)}" id="url"><button class="btn small" id="copy">Kopieren</button></div>
        <div class="btnrow">
          ${navigator.share ? `<button class="btn gold" id="share">Teilen …</button>` : ""}
          <a class="btn" href="https://wa.me/?text=${encodeURIComponent(invite)}" target="_blank" rel="noopener">Per WhatsApp senden</a>
        </div>
        <details><summary>Einladungstext anzeigen</summary><textarea readonly rows="9" id="inv">${esc(invite)}</textarea><button class="btn small" id="copyinv">Text kopieren</button></details>
      </section>
      <section class="card">
        <h2>Mitspielende (${game.p.length})</h2>
        <ul class="plist">${game.p.map((p) => `<li>${esc(p[0])}</li>`).join("")}</ul>
        <div class="btnrow">
          <a class="btn" href="#g=${code}">Selbst mitspielen → meine Rolle</a>
          <a class="btn" href="#g=${code}&v=narrator">Erzähler-Modus</a>
        </div>
      </section>
      <section class="card muted">
        <h3>Zuteilung ansehen</h3>
        <p>Nur nötig, falls etwas schiefgeht. <b>Achtung: verrät, wer der Täter ist!</b></p>
        <button class="btn ghost small" id="reveal">Zuteilung anzeigen</button>
        <div id="assign"></div>
      </section>
      <section class="card">${render(S.hostGuide, makeCtx(game))}</section>`);
    $("#copy").onclick = () => copy(url, $("#copy"));
    $("#copyinv").onclick = () => copy(invite, $("#copyinv"));
    const sh = $("#share"); if (sh) sh.onclick = () => navigator.share({ title: S.title, text: invite }).catch(() => {});
    $("#reveal").onclick = () => {
      if (!confirm("Wirklich anzeigen? Danach weisst du, wer der Mörder ist.")) return;
      const ctx = makeCtx(game);
      $("#assign").innerHTML = "<ul class='plist'>" + game.p.map(([n, r]) => `<li><b>${esc(n)}</b> → ${tpl("{" + r + "}", ctx)} (${tpl("{" + r + ".job}", ctx)})${S.roles[r].murderer ? " 🔪" : ""}</li>`).join("") + "</ul>";
      $("#reveal").remove();
    };
  }
  function copy(text, btn) {
    const done = () => { const t = btn.textContent; btn.textContent = "Kopiert ✓"; setTimeout(() => (btn.textContent = t), 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) { const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} ta.remove(); }

  // ---------- Spiel (Spieler) ----------
  function viewGame(game, code) {
    const meKey = "me:" + code;
    const myName = store.get(meKey, null);
    const entry = myName ? game.p.find((p) => norm(p[0]) === norm(myName)) : null;
    if (!entry) return viewLogin(game, code);
    viewPlayer(game, code, entry);
  }

  function viewLogin(game, code) {
    shell(`
      <section class="hero small">
        <div class="crest">⛳</div>
        <h1>${esc(S.title)}</h1>
        <p class="sub">${esc(S.subtitle)}</p>
      </section>
      <section class="card">
        <h2>Wer bist du?</h2>
        <p>Tipp deinen Namen ein, so wie ihn der Gastgeber eingetragen hat.</p>
        <form id="login"><input type="text" id="name" placeholder="Dein Name" autocomplete="off" autofocus><button class="btn gold">Meine Rolle anzeigen</button></form>
        <p class="err" id="err"></p>
        <p class="hint">Bitte nur den eigenen Namen eingeben – Ehrensache! 🤞</p>
      </section>
      <section class="card muted">
        <div class="btnrow"><a class="btn ghost small" href="#g=${code}&v=narrator">Erzähler-Modus</a></div>
      </section>`);
    $("#login").onsubmit = (e) => {
      e.preventDefault();
      const v = $("#name").value;
      const entry = game.p.find((p) => norm(p[0]) === norm(v));
      if (!entry) {
        const close = game.p.filter((p) => norm(p[0]).startsWith(norm(v).slice(0, 2)) && norm(v).length >= 2);
        $("#err").textContent = "Diesen Namen gibt es in diesem Spiel nicht." + (close.length === 1 ? ` Meinst du „${close[0][0]}“?` : " Schreibweise prüfen oder beim Gastgeber nachfragen.");
        return;
      }
      store.set("me:" + code, entry[0]);
      viewPlayer(game, code, entry);
    };
  }

  const ACTS = [["a1", "Akt 1"], ["a2", "Akt 2"], ["a3", "Akt 3"], ["fin", "Finale"]];

  function viewPlayer(game, code, entry) {
    const [pname, rkey] = entry;
    const role = S.roles[rkey];
    const ctx = makeCtx(game, rkey);
    const unlockKey = "unlock:" + code + ":" + norm(pname);
    const unlocked = new Set(store.get(unlockKey, []));
    const tabs = [["role", "Rolle"]].concat(ACTS).concat([["prep", "Kostüm & Requisiten"], ["guests", "Gäste"], ["rules", "Regeln"]]);
    let current = store.get("tab:" + code, "role");
    if (!tabs.some((t) => t[0] === current)) current = "role";

    shell(`
      <div class="cover" id="cover"><div><div class="crest">⛳</div><p>Geheime Rollenkarte von</p><h2>${esc(pname)}</h2><button class="btn gold" id="open">Antippen zum Öffnen</button><p class="hint">Achte darauf, dass niemand mitliest.</p></div></div>
      <section class="rolehead">
        <p class="small">Gespielt von ${esc(pname)}</p>
        <h1>${tpl("{me.name}", ctx)}</h1>
        <p class="job">${tpl("{me.job}", ctx)}</p>
      </section>
      <nav class="tabs" id="tabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${k === current ? "on" : ""}">${(ACTS.some((a) => a[0] === k) && !unlocked.has(k)) ? "🔒 " : ""}${l}</button>`).join("")}</nav>
      <section class="card content" id="content"></section>
      <div class="btnrow center"><button class="btn ghost small" id="hide">🙈 Verstecken</button><a class="btn ghost small" href="#g=${code}&v=narrator">Erzähler-Modus</a><button class="btn ghost small" id="logout">Anderer Name</button></div>
    `, { homeHref: "#g=" + code });

    const cover = $("#cover");
    $("#open").onclick = () => cover.classList.add("gone");
    $("#hide").onclick = () => { cover.classList.remove("gone"); window.scrollTo(0, 0); };
    $("#logout").onclick = () => { if (confirm("Abmelden und einen anderen Namen eingeben?")) { store.del("me:" + code); viewLogin(game, code); } };

    function drawTab() {
      store.set("tab:" + code, current);
      app.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === current));
      const c = $("#content");
      const isAct = ACTS.find((a) => a[0] === current);
      if (isAct && !unlocked.has(current)) {
        c.innerHTML = `<div class="locked"><div class="big">🔒</div><h2>${isAct[1]}</h2><p>Öffne diesen Teil erst, wenn der Erzähler sagt: <em>„Öffnet jetzt ${isAct[1]}.“</em></p><button class="btn gold" id="unlock">${isAct[1]} öffnen</button></div>`;
        $("#unlock").onclick = () => {
          if (!confirm(`Hat der Erzähler ${isAct[1]} freigegeben?`)) return;
          unlocked.add(current); store.set(unlockKey, [...unlocked]);
          const b = app.querySelector(`#tabs button[data-t="${current}"]`); if (b) b.textContent = isAct[1];
          drawTab();
        };
        return;
      }
      if (isAct) {
        c.innerHTML = `<h2>${isAct[1]} – deine Aufgaben</h2>` + render(role.acts[current], ctx) +
          `<p class="hint">Den Erzähltext zu diesem Akt liest der Erzähler vor.</p>`;
        return;
      }
      if (current === "role") {
        c.innerHTML = render(role.intro, ctx) + (role.snob ? "<hr><h3>Worüber du lästerst</h3>" + render(role.snob, ctx) : "") + "<hr>" + render(role.secrets, ctx) + "<hr>" + render(role.timeline, ctx) + "<hr>" + render(role.know, ctx) + (role.side ? "<hr><div class=\"side\">" + render(role.side, ctx) + "</div>" : "") +
          `<hr><p class="hint">Deine Aufgaben für den Abend findest du in den Reitern <b>Akt 1–3</b> und <b>Finale</b> – öffne sie erst, wenn der Erzähler es sagt.</p>`;
      } else if (current === "prep") {
        c.innerHTML = `<h2>Kostüm</h2>` + render(role.costume, ctx) +
          `<h2>Requisiten</h2><p>Druck diese Dokumente aus und bring sie mit. ${tpl(role.propNote || "", ctx)}</p>` +
          `<div class="props">${role.props.map((id) => `<figure><figcaption>${esc(S.props[id].title)}</figcaption>${tpl(S.props[id].html, ctx)}</figure>`).join("")}</div>` +
          `<button class="btn gold" id="print">🖨️ Requisiten drucken</button>`;
        $("#print").onclick = () => printProps(role.props, ctx);
      } else if (current === "guests") {
        c.innerHTML = guestList(game, ctx);
      } else if (current === "rules") {
        c.innerHTML = render(S.rules, ctx);
      }
    }
    app.querySelectorAll("#tabs button").forEach((b) => b.onclick = () => { current = b.dataset.t; drawTab(); b.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); });
    drawTab();
  }

  function guestList(game, ctx) {
    const order = S.roleOrder.filter((k) => ctx.present.has(k));
    return `<h2>Die Gästeliste</h2><p>Das wissen alle voneinander. In dieser Reihenfolge stellt ihr euch in Akt 1 vor.</p>
      <div class="victim">${render(S.victim, ctx)}</div>
      <ol class="guests">${order.map((k) => `<li><div class="gname">${tpl("{" + k + "}", ctx)} <span class="gjob">${tpl("{" + k + ".job}", ctx)}</span></div>
        <div class="gby">gespielt von ${esc(ctx.player[k])}</div><div class="gpub">${render(S.roles[k].pub, ctx)}</div></li>`).join("")}</ol>`;
  }

  // ---------- Erzähler ----------
  function viewNarrator(game, code) {
    const ctx = makeCtx(game);
    const N = S.narrator;
    const solKey = "sol:" + code;
    const nprop = (id) => `<figure class="props"><figcaption>Requisit: ${esc(S.props[id].title)}</figcaption>${tpl(S.props[id].html, ctx)}</figure><button class="btn small" data-print="${id}">🖨️ Drucken</button>`;
    const sec = (id, title, body, open) => `<details class="nsec" ${open ? "open" : ""} id="${id}"><summary>${title}</summary><div class="nbody">${body}</div></details>`;
    shell(`
      <section class="rolehead narr"><p class="small">Für die Person, die vorliest</p><h1>Erzähler-Modus</h1><p class="job">Spoilerfrei – bis auf die gesperrte Auflösung</p></section>
      <section class="card">
        ${sec("n0", "📖 So funktioniert's", render(N.howto, ctx), true)}
        ${sec("n1", "⏱️ Ablauf des Abends", render(N.schedule, ctx))}
        ${sec("n2", "🎭 Prolog", render(N.prolog, ctx))}
        ${sec("n3", "🔎 Akt 1 – Bogey im Trophäenraum", render(N.a1, ctx) + nprop("chat"))}
        ${sec("n4", "⌚ Akt 2 – Das Herz lügt nicht", render(N.a2, ctx) + nprop("health"))}
        ${sec("n5", "📜 Akt 3 – Luftschlösser", render(N.a3, ctx) + nprop("redekarte"))}
        ${sec("n6", "🍾 Finale – Mitternacht naht", render(N.fin, ctx))}
        ${sec("n7", "👥 Gästeliste", guestList(game, ctx))}
        ${sec("n8", "📏 Regeln", render(S.rules, ctx))}
      </section>
      <section class="card solution" id="sol"></section>
      <div class="btnrow center"><a class="btn ghost small" href="#g=${code}">← Zu meiner Rolle</a></div>
    `, { homeHref: "#g=" + code });
    app.querySelectorAll("[data-print]").forEach((b) => b.onclick = () => printProps([b.dataset.print], ctx));
    function drawSol() {
      const el = $("#sol");
      if (store.get(solKey, false)) {
        el.innerHTML = render(N.solution, ctx) + `<button class="btn ghost small" id="relock">Wieder sperren</button>`;
        $("#relock").onclick = () => { store.del(solKey); drawSol(); };
      } else {
        el.innerHTML = `<div class="locked"><div class="big">🔒</div><h2>Die Auflösung</h2><p>Erst öffnen, wenn <b>alle abgestimmt</b> haben und die Person mit den meisten Stimmen ihre letzten Worte gesprochen hat.</p><input type="text" id="solin" placeholder='Zum Öffnen „AUFLÖSEN“ eintippen' autocomplete="off"><button class="btn gold" id="solbtn">Auflösung öffnen</button></div>`;
        $("#solbtn").onclick = () => {
          if (norm($("#solin").value) !== norm("AUFLÖSEN") && norm($("#solin").value) !== "aufloesen") { $("#solin").focus(); return; }
          store.set(solKey, true); drawSol();
        };
      }
    }
    drawSol();
  }

  // ---------- Drucken ----------
  function printProps(ids, ctx) {
    const p = $("#print");
    p.innerHTML = ids.map((id) => `<div class="pp"><h3>${esc(S.props[id].title)}</h3>${tpl(S.props[id].html, ctx)}</div>`).join("");
    document.body.classList.add("printing");
    setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove("printing"), 500); }, 100);
  }

  route();
})();
