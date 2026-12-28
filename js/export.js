/*
 * Madam Notes - dışa aktarma: TXT ve PDF (bağımlılıksız, çevrimdışı).
 * PDF sayfaları tuvale çizilip kayıpsız görüntü olarak gömülür; böylece Türkçe harfler, semboller ve çizimler her cihazda aynı görünür.
 */
const Exporter = (function () {
    "use strict";

    const PW = 595.28, PH = 841.89, M = 48, DPI = 200; // A4 (pt)
    const CW = PW - 2 * M;
    // Açık tema renkleri: koyu temada da kâğıt beyaz çıkar
    const COLORS = { ink: "#0b2a3c", blue: "#0089c4", red: "#e5484d", green: "#1fa957", line: "#cfe7f3" };
    const BODY = "Inter, 'Segoe UI', system-ui, sans-serif", HEAD = "Sora, 'Segoe UI', sans-serif";

    /* ---------------- TXT ---------------- */
    function noteText(n, title, settings) {
        const ink = Ink.toText(n, settings).trim();
        return [n.title.trim() ? title : "", n.text.trimEnd(), ink].filter((s) => s.trim()).join("\n\n");
    }
    function txt(notes, titleOf, settings) {
        const parts = notes.map((n) => noteText(n, titleOf(n), settings)).filter(Boolean);
        if (!parts.length) return null;
        // BOM: eski Windows programları Türkçe harfleri doğru açsın
        return new Blob(["\uFEFF" + parts.join("\n\n" + "-".repeat(40) + "\n\n").replace(/\n/g, "\r\n") + "\r\n"], { type: "text/plain;charset=utf-8" });
    }

    /* ---------------- Sayfa düzeni ---------------- */
    function wrap(g, line, width) {
        const out = [];
        let cur = "";
        for (const part of line.replace(/\t/g, "    ").match(/\s+|\S+/g) || [""]) {
            if (g.measureText(cur + part).width <= width) { cur += part; continue; }
            if (/^\s+$/.test(part)) { out.push(cur); cur = ""; continue; }
            if (cur.trim()) { out.push(cur.trimEnd()); cur = ""; }
            // Satıra sığmayan uzun kelime (ör. bağlantı) harften bölünür
            for (const ch of part) {
                if (cur && g.measureText(cur + ch).width > width) { out.push(cur); cur = ""; }
                cur += ch;
            }
        }
        out.push(cur);
        return out;
    }

    /** Bir notu sayfalara çizer; dolan her sayfa için `emit(canvas)` çağrılır. */
    async function layout(n, title, emit) {
        let canvas, g, y;
        const open = () => {
            canvas = document.createElement("canvas");
            canvas.width = Math.round((PW * DPI) / 72); canvas.height = Math.round((PH * DPI) / 72);
            g = canvas.getContext("2d", { willReadFrequently: true });
            g.scale(DPI / 72, DPI / 72);
            g.fillStyle = "#fff"; g.fillRect(0, 0, PW, PH);
            g.textBaseline = "alphabetic";
            y = M;
        };
        const next = async () => { await emit(canvas); open(); };
        async function write(text, size, font, color, leading) {
            g.font = font;
            const rows = text.split("\n").flatMap((l) => wrap(g, l, CW));
            for (const row of rows) {
                if (y + size * leading > PH - M) await next();
                g.font = font; g.fillStyle = color;
                g.fillText(row, M, y + size);
                y += size * leading;
            }
        }
        open();
        await write(title, 20, `700 20px ${HEAD}`, COLORS.ink, 1.3);
        y += 10;
        const size = n.size * 0.75;
        if (n.text.trim()) { await write(n.text.trimEnd(), size, `400 ${size}px ${BODY}`, COLORS.ink, 1.6); y += 14; }

        const ext = Ink.extent(n);
        if (ext) {
            const k = CW / ext.width, end = ext.y1 + 20;
            let top = Math.max(0, ext.y0 - 20);
            if (PH - M - y < Math.min(180, (end - top) * k)) await next();
            while (top < end) {
                const room = (PH - M - y) / k;
                let cut = Math.min(end, top + room);
                if (cut < end) {
                    // Sayfa sonu bir yazının ya da çizginin ortasından geçmesin
                    for (let moved = true; moved;) {
                        const hit = ext.boxes.find((b) => b.y0 < cut && b.y1 > cut && b.y0 > top + room * 0.3);
                        moved = !!hit;
                        if (hit) cut = hit.y0 - 1;
                    }
                }
                g.save();
                g.beginPath(); g.rect(M, y, CW, (cut - top) * k); g.clip();
                g.translate(M, y - top * k); g.scale(k, k);
                Ink.paint(g, n, COLORS, ext.width, cut);
                g.restore();
                y += (cut - top) * k;
                top = cut;
                if (top < end) await next();
            }
        }
        await emit(canvas);
    }

    /* ---------------- PDF yazıcı ---------------- */
    async function deflateRgb(canvas) {
        const px = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        const rgb = new Uint8Array((px.length / 4) * 3);
        for (let i = 0, j = 0; i < px.length; i += 4) { rgb[j++] = px[i]; rgb[j++] = px[i + 1]; rgb[j++] = px[i + 2]; }
        const stream = new Blob([rgb]).stream().pipeThrough(new CompressionStream("deflate"));
        return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    const hexText = (s) => "<FEFF" + Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("") + ">";

    async function pdf(notes, titleOf) {
        const fonts = [`700 20px ${HEAD}`, `400 16px ${BODY}`, `500 16px ${BODY}`];
        await Promise.all(fonts.map((f) => document.fonts.load(f, "ağıİş").catch(() => { /* sistem yazı tipi */ })));

        const chunks = [], offsets = [];
        let pos = 0;
        const enc = new TextEncoder();
        const push = (d) => { const b = typeof d === "string" ? enc.encode(d) : d; chunks.push(b); pos += b.length; };
        const obj = (id, ...body) => { offsets[id] = pos; push(`${id} 0 obj\n`); body.forEach(push); push("\nendobj\n"); };

        push("%PDF-1.4\n");
        push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
        const pages = [];
        let id = 4; // 1: katalog, 2: sayfa ağacı, 3: bilgi
        for (const n of notes) {
            await layout(n, titleOf(n), async (canvas) => {
                const data = await deflateRgb(canvas), draw = `q ${PW} 0 0 ${PH} 0 0 cm /I Do Q`;
                const img = id++, content = id++, page = id++;
                obj(img, `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${data.length} >>\nstream\n`, data, "\nendstream");
                obj(content, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
                obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /I ${img} 0 R >> >> /Contents ${content} 0 R >>`);
                pages.push(page);
                canvas.width = canvas.height = 0; // Uzun notlarda belleği hemen bırak
            });
        }
        obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
        obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((p) => p + " 0 R").join(" ")}] >>`);
        obj(3, `<< /Title ${hexText(notes.length === 1 ? titleOf(notes[0]) : "Madam Notes")} /Producer (Madam Notes) >>`);
        const xref = pos;
        push(`xref\n0 ${id}\n0000000000 65535 f \n` + offsets.slice(1).map((o) => String(o).padStart(10, "0") + " 00000 n \n").join(""));
        push(`trailer\n<< /Size ${id} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
        return new Blob(chunks, { type: "application/pdf" });
    }

    function download(blob, name) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    const fileName = (title) => title.replace(/[\\/:*?"<>|\x00-\x1f]+/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 80) || "not";

    return { txt, pdf, download, fileName };
})();
