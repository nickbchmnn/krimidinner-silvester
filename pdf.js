/* Requisiten als A4-PDF: rendert HTML im Browser zu Bildern und packt sie in ein PDF. Alles passiert auf dem Gerät. */
(function () {
  "use strict";
  const W = 595.28, H = 841.89, M = 34;   // A4 und Rand in pt
  const PX = 0.75, GAP = 14, SCALE = 3;   // 1 CSS-px = 0.75 pt, Abstand, Auflösung (ca. 290 dpi)
  const wait = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]).catch(() => {});

  // Kleiner PDF-Schreiber. pages: [[{ jpg, pw, ph, x, y, w, h }]], y von oben gemessen
  function writePdf(pages) {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0, n = 2;
    const put = (d) => { const u = typeof d === "string" ? enc.encode(d) : d; parts.push(u); len += u.length; };
    const obj = (id, dict, stream) => {
      offs[id] = len; put(`${id} 0 obj\n${dict}\n`);
      if (stream) { put("stream\n"); put(stream); put("\nendstream\n"); }
      put("endobj\n");
    };
    put("%PDF-1.4\n"); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
    const kids = [];
    pages.forEach((items) => {
      let ops = "", res = "";
      items.forEach((it, i) => {
        const id = ++n;
        obj(id, `<< /Type /XObject /Subtype /Image /Width ${it.pw} /Height ${it.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${it.jpg.length} >>`, it.jpg);
        res += `/I${i} ${id} 0 R `;
        ops += `q ${it.w.toFixed(2)} 0 0 ${it.h.toFixed(2)} ${it.x.toFixed(2)} ${(H - it.y - it.h).toFixed(2)} cm /I${i} Do Q\n`;
      });
      const c = ++n, p = ++n, stream = enc.encode(ops);
      obj(c, `<< /Length ${stream.length} >>`, stream);
      obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << ${res}>> >> /Contents ${c} 0 R >>`);
      kids.push(`${p} 0 R`);
    });
    obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    obj(2, `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`);
    const xref = len;
    put(`xref\n0 ${n + 1}\n0000000000 65535 f \n`);
    for (let i = 1; i <= n; i++) put(String(offs[i]).padStart(10, "0") + " 00000 n \n");
    put(`trailer\n<< /Size ${n + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: "application/pdf" });
  }

  const toJpg = (cv) => new Promise((ok, no) => cv.toBlob((b) => {
    if (!b) return no(new Error("Bild leer"));
    const r = new FileReader(); r.onload = () => ok(new Uint8Array(r.result)); r.onerror = no; r.readAsArrayBuffer(b);
  }, "image/jpeg", 0.92));

  // blocks: HTML-Stücke, die nie über einen Seitenumbruch laufen
  async function makePdf(blocks) {
    const box = document.createElement("div");
    box.className = "pdfbox";
    box.innerHTML = blocks.map((b) => `<div class="pp">${b}</div>`).join("");
    document.body.appendChild(box);
    try {
      if (document.fonts) await wait(document.fonts.load('20px "Caveat"'), 3000);
      const pages = [[]]; let y = M;
      for (const el of box.children) {
        const cv = await window.html2canvas(el, {
          scale: SCALE, backgroundColor: "#ffffff", logging: false, windowWidth: 1000, scrollX: 0, scrollY: 0,
          ignoreElements: (e) => e.id === "app" || e.classList.contains("modal")
        });
        const it = { jpg: await toJpg(cv), pw: cv.width, ph: cv.height };
        const f = Math.min(PX / SCALE, (W - 2 * M) / cv.width, (H - 2 * M) / cv.height);
        it.w = cv.width * f; it.h = cv.height * f; it.x = (W - it.w) / 2;
        cv.width = cv.height = 0; // Speicher auf Handys sofort freigeben
        if (y > M && y + it.h > H - M) { pages.push([]); y = M; }
        it.y = y; y += it.h + GAP;
        pages[pages.length - 1].push(it);
      }
      return writePdf(pages);
    } finally { box.remove(); }
  }

  window.makePdf = makePdf;
})();
