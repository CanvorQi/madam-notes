/*
 * Madam Notes - uygulama kabuğu: yönlendirme (hash), sayfalar, not düzenleyici, tema, PWA.
 * Sayfalar: #/  ·  #/yeni  ·  #/not/:id  ·  #/ogret  ·  #/ayarlar
 */
(function () {
    "use strict";

    const view = document.getElementById("view");
    const $ = (sel, root) => (root || view).querySelector(sel);
    const $$ = (sel, root) => [...(root || view).querySelectorAll(sel)];

    const settings = Object.assign({ smart: true, symbols: true, numbers: true, calc: true, writing: true }, Store.prefs.get("settings", {}));
    const saveSettings = () => Store.prefs.set("settings", settings);
    Recognizer.setSamples(Store.prefs.get("samples", {}));

    function esc(s) {
        return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    function toast(msg, action, fn) {
        const t = document.getElementById("toast");
        t.textContent = msg;
        if (action) {
            const b = document.createElement("button");
            b.type = "button"; b.textContent = action;
            b.addEventListener("click", () => { t.classList.remove("show"); fn(); });
            t.appendChild(b);
        }
        t.classList.toggle("has-action", !!action);
        t.classList.add("show");
        clearTimeout(toast._t);
        toast._t = setTimeout(() => t.classList.remove("show"), action ? 6000 : 2400);
    }

    const saveFailed = () => toast("Kaydedilemedi! Tarayıcı depolaması dolu ya da kapalı olabilir.");
    const noteTitle = (n) => n.title.trim() || (n.text.trim().split("\n")[0] || (n.items[0] && n.items[0].text) || "Adsız not").slice(0, 80);
    const noteWords = (n) => [n.title, n.text, ...n.items.map((i) => i.text)].join("\n");

    function formatDate(ts) {
        const d = new Date(ts), now = new Date();
        if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString("tr", { hour: "2-digit", minute: "2-digit" });
        return d.toLocaleDateString("tr", { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
    }

    /* ---------------- Notlar ---------------- */
    let search = "";

    function pageHome() {
        return `<div class="page-head notes-head"><div><h1>Notlar</h1><p id="noteCount"></p></div><a class="btn" href="#/yeni">＋ Yeni not</a></div>
            <input class="text-input search" type="search" placeholder="Notlarda ara" aria-label="Notlarda ara" value="${esc(search)}">
            <div id="noteList"></div>`;
    }

    function bindHome() {
        const input = $(".search");
        input.addEventListener("input", () => { search = input.value; renderList(); });
        renderList();
    }

    function renderList() {
        const all = Store.all(), q = search.trim().toLocaleLowerCase("tr");
        const found = q ? all.filter((n) => noteWords(n).toLocaleLowerCase("tr").includes(q)) : all;
        const box = $("#noteList");
        $("#noteCount").textContent = all.length ? `${all.length} not` : "";
        $(".search").hidden = !all.length;
        if (!found.length) {
            box.innerHTML = all.length ? `<div class="card empty-note">“${esc(search.trim())}” ile eşleşen not yok.</div>`
                : `<div class="card empty-note"><h2>İlk notunu yaz</h2><p>Klavyeyle ya da kalemle yaz. Akıllı mod sayıları, yazıları ve sembolleri tanıyıp düzgün hâle getirir.</p><a class="btn" href="#/yeni">＋ Yeni not</a></div>`;
            return;
        }
        box.innerHTML = `<div class="note-grid">${found.map((n) => {
            const title = noteTitle(n);
            const body = (n.title.trim() ? n.text : n.text.trim().split("\n").slice(1).join("\n")).trim().slice(0, 220);
            const ink = n.strokes.length || n.items.length;
            return `<article class="note-card" data-id="${esc(n.id)}">
                <a class="note-link" href="#/not/${esc(n.id)}"><h2>${esc(title)}</h2>
                ${body ? `<p>${esc(body)}</p>` : ""}${ink ? `<canvas class="note-ink" aria-hidden="true"></canvas>` : ""}</a>
                <div class="note-foot"><span>${formatDate(n.updated)}</span>
                <button type="button" class="icon-btn${n.pinned ? " on" : ""}" data-pin aria-pressed="${n.pinned}" title="${n.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}" aria-label="Sabitle">📌</button>
                <button type="button" class="icon-btn" data-del title="Sil" aria-label="Notu sil">🗑️</button></div></article>`;
        }).join("")}</div>`;
        $$(".note-card", box).forEach((card) => {
            const n = Store.get(card.dataset.id);
            const c = $("canvas", card);
            if (c) Ink.preview(c, n);
            $("[data-pin]", card).addEventListener("click", () => { n.pinned = !n.pinned; Store.save(n).catch(saveFailed); renderList(); });
            $("[data-del]", card).addEventListener("click", () => removeNote(n));
        });
    }

    function removeNote(n) {
        Store.remove(n.id).catch(saveFailed);
        if ($("#noteList")) renderList(); else location.hash = "#/";
        toast("Not silindi", "Geri al", () => { Store.save(n).catch(saveFailed); if ($("#noteList")) renderList(); });
    }

    /* ---------------- Not düzenleyici ---------------- */
    let leave = null; // Açık sayfadan çıkarken çalışır

    const COLORS = [["ink", "Siyah"], ["blue", "Mavi"], ["red", "Kırmızı"], ["green", "Yeşil"]];

    function pageNote(n) {
        return `<div class="editor">
            <div class="grip left" data-grip title="Sürükleyerek genişlet"></div><div class="grip right" data-grip title="Sürükleyerek genişlet"></div>
            <div class="editor-top">
                <a class="icon-btn" href="#/" title="Notlara dön" aria-label="Notlara dön">←</a>
                <input class="title-input" placeholder="Başlık" aria-label="Not başlığı" maxlength="200" value="${esc(n.title)}">
                <span class="save-state" id="saveState" role="status"></span>
                <button type="button" class="icon-btn wide-btn" id="wide" title="Not alanını genişlet / daralt" aria-label="Not alanını genişlet veya daralt">↔️</button>
                <button type="button" class="icon-btn" id="export" title="TXT veya PDF olarak indir" aria-label="Dışa aktar">📤</button>
                <button type="button" class="icon-btn" data-del title="Notu sil" aria-label="Notu sil">🗑️</button>
            </div>
            <div class="editor-bar">
                <div class="seg" role="tablist">
                    <button type="button" role="tab" data-tab="text">⌨️ Yazı</button>
                    <button type="button" role="tab" data-tab="ink">✍️ El yazısı</button>
                </div>
                <label class="switch" title="Sayıları, yazıları ve sembolleri yazarken tanıyıp düzeltir"><input type="checkbox" id="smart" ${settings.smart ? "checked" : ""}><i></i><span>✨ Akıllı mod</span></label>
            </div>
            <section class="card pane" data-pane="text">
                <div class="tools">
                    <button type="button" class="btn small" id="tidy">✨ Düzenle</button>
                    <button type="button" class="btn ghost small" id="copy">Kopyala</button>
                    <div class="tool-group" role="group" aria-label="Yazı boyutu">
                        <button type="button" class="tool" id="smaller" title="Yazıyı küçült" aria-label="Yazıyı küçült">A−</button>
                        <output class="size-value" id="sizeValue"></output>
                        <button type="button" class="tool" id="bigger" title="Yazıyı büyüt" aria-label="Yazıyı büyüt">A+</button>
                    </div>
                    <span class="muted hint" id="textHint"></span>
                </div>
                <textarea class="note-text" id="text" placeholder="Yazmaya başla…" aria-label="Not metni" spellcheck="true">${esc(n.text)}</textarea>
            </section>
            <section class="card pane" data-pane="ink">
                <div class="tools ink-tools">
                    <div class="tool-group">
                        <button type="button" class="tool" data-tool="pen" title="Kalem">✏️<span>Kalem</span></button>
                        <button type="button" class="tool" data-tool="erase" title="Silgi">🧽<span>Silgi</span></button>
                        <button type="button" class="tool" data-tool="select" title="Kare içine al: taşı, büyüt, küçült; yazıya dokun: düzelt">👆<span>Seç</span></button>
                    </div>
                    <div class="tool-group" id="selTools" hidden>
                        <button type="button" class="tool" id="selSmaller" title="Seçileni küçült" aria-label="Seçileni küçült">➖</button>
                        <button type="button" class="tool" id="selBigger" title="Seçileni büyüt" aria-label="Seçileni büyüt">➕</button>
                        <button type="button" class="tool" id="selDelete" title="Seçileni sil (Delete)" aria-label="Seçileni sil">🗑️</button>
                    </div>
                    <div class="tool-group">${COLORS.map(([c, l]) => `<button type="button" class="swatch" data-color="${c}" title="${l}" aria-label="${l}"><i class="c-${c}"></i></button>`).join("")}</div>
                    <div class="tool-group">${[[3, "İnce"], [4.5, "Orta"], [8, "Kalın"]].map(([w, l]) => `<button type="button" class="swatch" data-width="${w}" title="${l}" aria-label="${l}"><i class="dot" style="width:${w * 1.6}px;height:${w * 1.6}px"></i></button>`).join("")}</div>
                    <div class="tool-group">
                        <button type="button" class="tool" id="undo" title="Geri al (Ctrl+Z)" aria-label="Geri al">↩️</button>
                        <button type="button" class="tool" id="redo" title="Yinele (Ctrl+Y)" aria-label="Yinele">↪️</button>
                    </div>
                    <select class="paper" id="paper" aria-label="Kâğıt türü"><option value="lines">Çizgili</option><option value="grid">Kareli</option><option value="blank">Düz</option></select>
                    <div class="tool-group end">
                        <button type="button" class="btn small" id="inkTidy">✨ Düzgün yaz</button>
                        <button type="button" class="btn ghost small" id="inkToText">Metne aktar</button>
                        <button type="button" class="btn ghost small" id="inkClear">Temizle</button>
                    </div>
                </div>
                <p class="muted hint" id="inkHint"></p>
                <div class="ink-host" id="ink"></div>
            </section></div>`;
    }

    function bindNote(n) {
        let timer = null, dirty = false, ink = null, gone = false;
        const status = $("#saveState");
        function flush() {
            clearTimeout(timer);
            if (!dirty || gone) return;
            dirty = false;
            Store.save(n).then(() => { status.textContent = "Kaydedildi"; }).catch(() => { dirty = true; status.textContent = "Kaydedilemedi"; saveFailed(); });
        }
        function touch() {
            n.updated = Date.now(); dirty = true;
            status.textContent = "Kaydediliyor…";
            clearTimeout(timer);
            timer = setTimeout(flush, 400);
        }

        const title = $(".title-input"), text = $("#text");
        title.addEventListener("input", () => { n.title = title.value; touch(); });
        title.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing && n.tab === "text") { e.preventDefault(); text.focus(); } });
        $("[data-del]").addEventListener("click", () => { gone = true; clearTimeout(timer); removeNote(n); });

        /* ---- Yazı ---- */
        const grow = () => {
            const y = window.scrollY;
            text.style.height = "auto"; text.style.height = text.scrollHeight + 4 + "px";
            window.scrollTo(0, y);
        };
        function showSize() {
            text.style.fontSize = n.size + "px";
            $("#sizeValue").textContent = n.size;
            $("#smaller").disabled = n.size <= Store.SIZE.min;
            $("#bigger").disabled = n.size >= Store.SIZE.max;
        }
        const resizeText = (d) => {
            n.size = Math.min(Store.SIZE.max, Math.max(Store.SIZE.min, n.size + d));
            Store.prefs.set("textSize", n.size);
            showSize(); grow(); touch();
        };
        $("#smaller").addEventListener("click", () => resizeText(-1));
        $("#bigger").addEventListener("click", () => resizeText(1));
        showSize();

        /* ---- Genişlik (masaüstü) ve dışa aktarma ---- */
        const NORMAL = 880, FULL = 10000;
        let width = Store.prefs.get("noteWidth", NORMAL);
        const showWidth = () => { view.style.maxWidth = width + "px"; $("#wide").setAttribute("aria-pressed", width > NORMAL); grow(); };
        const setWidth = (w) => { width = w; Store.prefs.set("noteWidth", w); showWidth(); };
        $("#wide").addEventListener("click", () => setWidth(width > NORMAL ? NORMAL : FULL));
        $$("[data-grip]").forEach((h) => {
            h.addEventListener("pointerdown", (e) => { if (e.button === 0) { e.preventDefault(); h.setPointerCapture(e.pointerId); } });
            h.addEventListener("pointermove", (e) => {
                if (!h.hasPointerCapture(e.pointerId)) return;
                // Not ortalı durduğundan genişlik, imlecin ortaya uzaklığının iki katıdır
                const box = view.getBoundingClientRect(), max = view.parentElement.clientWidth - 48;
                const w = Math.round(2 * Math.abs(e.clientX - (box.left + box.width / 2)));
                width = w >= max - 8 ? FULL : Math.max(600, w);
                showWidth();
            });
            h.addEventListener("lostpointercapture", () => Store.prefs.set("noteWidth", width));
            h.addEventListener("dblclick", () => setWidth(NORMAL));
        });
        showWidth();
        $("#export").addEventListener("click", () => exportDialog(n));

        /** Tarayıcının geri al geçmişini koruyarak bir aralığı değiştirir. */
        let editing = false;
        function replaceRange(from, to, value) {
            editing = true;
            text.focus({ preventScroll: true });
            text.setSelectionRange(from, to);
            const ok = value ? document.execCommand("insertText", false, value) : from === to || document.execCommand("delete");
            if (!ok) text.setRangeText(value, from, to, "end");
            editing = false;
            n.text = text.value; grow(); touch();
        }
        text.addEventListener("input", (e) => {
            if (editing) return;
            n.text = text.value; grow(); touch();
            if (settings.smart && e.inputType === "insertLineBreak") lineDone();
        });
        /** Enter'a basınca biten satırı düzenler ve listeyi sürdürür. */
        function lineDone() {
            const caret = text.selectionStart, end = caret - 1;
            const start = text.value.lastIndexOf("\n", end - 1) + 1;
            const line = text.value.slice(start, end);
            const mark = line.match(/^(\s*)(•|☐|☑|(\d{1,3})\.)(\s+|$)/);
            if (mark && !line.slice(mark[0].length).trim()) { replaceRange(start, caret, ""); return; }
            const fixed = Tidy.run(line, settings);
            const m = fixed.match(/^(\s*)(•|☐|☑|(\d{1,3})\.)\s+\S/);
            const next = m ? m[1] + (m[3] ? +m[3] + 1 + "." : m[2] === "☑" ? "☐" : m[2]) + " " : "";
            if (fixed !== line || next) replaceRange(start, caret, fixed + "\n" + next);
        }
        text.addEventListener("click", () => {
            const i = text.selectionStart;
            if (i !== text.selectionEnd) return;
            const at = [i, i - 1].find((k) => /[☐☑]/.test(text.value[k] || "") && !text.value.slice(text.value.lastIndexOf("\n", k - 1) + 1, k).trim());
            if (at !== undefined) { replaceRange(at, at + 1, text.value[at] === "☐" ? "☑" : "☐"); text.setSelectionRange(at + 2, at + 2); }
        });
        $("#tidy").addEventListener("click", () => {
            const sel = text.selectionStart !== text.selectionEnd;
            const from = sel ? text.value.lastIndexOf("\n", text.selectionStart - 1) + 1 : 0;
            const nl = text.value.indexOf("\n", text.selectionEnd);
            const to = sel && nl >= 0 ? nl : text.value.length;
            const before = text.value, part = before.slice(from, to), fixed = Tidy.run(part, settings);
            if (fixed === part) { toast(part.trim() ? "Her şey zaten düzgün 👍" : "Önce bir şeyler yaz"); return; }
            const a = part.split("\n"), b = fixed.split("\n");
            const count = a.length === b.length ? a.filter((l, i) => l !== b[i]).length : 0;
            replaceRange(from, to, fixed);
            toast(count ? `${count} satır düzenlendi` : "Metin düzenlendi", "Geri al", () => { if (text.isConnected) replaceRange(0, text.value.length, before); });
        });
        $("#copy").addEventListener("click", () => navigator.clipboard.writeText(text.value).then(() => toast("Kopyalandı"), () => toast("Kopyalanamadı")));

        /* ---- El yazısı ---- */
        function mountInk() {
            ink = Ink.mount($("#ink"), n, {
                change: touch, message: toast, settings: () => settings,
                history: (u, r) => { $("#undo").disabled = !u; $("#redo").disabled = !r; },
                edit: (item, apply) => editItem(item, apply),
                selection: (on) => $$("#selTools button").forEach((b) => { b.disabled = !on; }),
            });
            $("#undo").disabled = $("#redo").disabled = true;
            $$("#selTools button").forEach((b) => { b.disabled = true; });
            ink.state.width = 4.5;
            syncTools();
        }
        function syncTools() {
            $$("[data-tool]").forEach((b) => b.classList.toggle("on", b.dataset.tool === ink.state.tool));
            $$("[data-color]").forEach((b) => b.classList.toggle("on", b.dataset.color === ink.state.color));
            $$("[data-width]").forEach((b) => b.classList.toggle("on", +b.dataset.width === ink.state.width));
            $("#ink").dataset.tool = ink.state.tool;
            $("#selTools").hidden = ink.state.tool !== "select";
            if (ink.state.tool !== "select") ink.deselect();
            hints();
        }
        $$("[data-tool]").forEach((b) => b.addEventListener("click", () => { ink.state.tool = b.dataset.tool; syncTools(); }));
        $$("[data-color]").forEach((b) => b.addEventListener("click", () => { ink.state.color = b.dataset.color; ink.state.tool = "pen"; syncTools(); }));
        $$("[data-width]").forEach((b) => b.addEventListener("click", () => { ink.state.width = +b.dataset.width; ink.state.tool = "pen"; syncTools(); }));
        $("#selSmaller").addEventListener("click", () => ink.scaleBy(1 / 1.2));
        $("#selBigger").addEventListener("click", () => ink.scaleBy(1.2));
        $("#selDelete").addEventListener("click", () => ink.removeSelected());
        $("#undo").addEventListener("click", () => ink.undo());
        $("#redo").addEventListener("click", () => ink.redo());
        $("#inkTidy").addEventListener("click", () => ink.tidyAll());
        $("#inkClear").addEventListener("click", () => {
            if (!n.strokes.length && !n.items.length) return;
            ink.clear(); toast("Sayfa temizlendi", "Geri al", () => { if (text.isConnected) ink.undo(); });
        });
        $("#paper").value = n.paper;
        $("#paper").addEventListener("change", (e) => { n.paper = e.target.value; Store.prefs.set("paper", n.paper); touch(); ink.refresh(); });
        $("#inkToText").addEventListener("click", () => {
            const out = Ink.toText(n, settings).trim();
            if (!out) { toast("Aktarılacak yazı bulunamadı"); return; }
            showTab("text");
            replaceRange(text.value.length, text.value.length, (n.text.trim() ? "\n" : "") + Tidy.run(out, settings));
            toast("El yazısı metne aktarıldı");
        });

        /* ---- Sekmeler ve akıllı mod ---- */
        function showTab(tab) {
            n.tab = tab; Store.prefs.set("lastTab", tab);
            $$("[data-tab]").forEach((b) => { b.classList.toggle("on", b.dataset.tab === tab); b.setAttribute("aria-selected", b.dataset.tab === tab); });
            $$("[data-pane]").forEach((p) => { p.hidden = p.dataset.pane !== tab; });
            if (tab === "text") grow();
            else if (!ink) mountInk();
            else ink.refresh();
        }
        function hints() {
            $("#textHint").textContent = settings.smart ? "Enter’a basınca satır düzenlenir. “12+5=” yazarsan hesaplanır." : "";
            $("#inkHint").textContent = ink && ink.state.tool === "select" ? "Boş yerden sürükleyip kare içine al. Köşelerden çekerek büyüt/küçült, içinden tutup taşı. Düzgün yazıya dokunursan düzeltirsin."
                : settings.smart ? "Harfleri ayrı ayrı yaz, kısa bir süre bekle: düzgün yazıya dönüşür. Yanlış olanı 👆 Seç ile düzelt; yazını öğrenir."
                : "Akıllı mod kapalı: çizim olduğu gibi kalır. İstediğinde “Düzgün yaz”a bas.";
        }
        $$("[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
        $("#smart").addEventListener("change", (e) => { settings.smart = e.target.checked; saveSettings(); if (ink && !settings.smart) ink.smartOff(); hints(); });
        hints();
        showTab(n.tab);
        if (Store.isEmpty(n) && n.tab === "text") text.focus();

        const onKey = (e) => {
            if (n.tab !== "ink" || !ink || e.target.closest("input, textarea, select, dialog")) return;
            if (ink.hasSelection() && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); ink.removeSelected(); return; }
            if (e.key === "Escape") { ink.deselect(); return; }
            if (!(e.ctrlKey || e.metaKey)) return;
            const key = e.key.toLowerCase();
            if (key === "z" && !e.shiftKey) { e.preventDefault(); ink.undo(); }
            else if (key === "y" || (key === "z" && e.shiftKey)) { e.preventDefault(); ink.redo(); }
        };
        const onHide = () => { if (document.visibilityState === "hidden") flush(); };
        const onTheme = () => { if (ink && n.tab === "ink") ink.refresh(); };
        document.addEventListener("keydown", onKey);
        document.addEventListener("visibilitychange", onHide);
        window.addEventListener("pagehide", flush);
        document.addEventListener("themechange", onTheme);
        window.addEventListener("resize", grow);
        leave = () => {
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("visibilitychange", onHide);
            window.removeEventListener("pagehide", flush);
            document.removeEventListener("themechange", onTheme);
            window.removeEventListener("resize", grow);
            if (ink) ink.destroy();
            if (gone) return;
            if (Store.isEmpty(n)) { gone = true; clearTimeout(timer); Store.remove(n.id).catch(() => { /* boş not */ }); } else flush();
        };
    }

    /* ---------------- Dışa aktarma ---------------- */
    function exportDialog(n) {
        if (Store.isEmpty(n)) { toast("Not boş, önce bir şeyler yaz"); return; }
        const dlg = document.getElementById("dialog");
        dlg.innerHTML = `<form method="dialog"><h2>Notu indir</h2>
            <div class="export-row"><button type="button" class="export-opt" data-format="pdf"><b>📕 PDF</b><small>Yazı ve çizimler, A4 sayfa</small></button>
            <button type="button" class="export-opt" data-format="txt"><b>📄 TXT</b><small>Yalnızca metin; el yazısı metne çevrilir</small></button></div>
            <div class="dlg-actions"><button class="btn ghost small" value="cancel">Vazgeç</button></div></form>`;
        dlg.onclick = (e) => {
            const b = e.target.closest("[data-format]");
            if (e.target === dlg || b) dlg.close();
            if (b) exportNotes([n], b.dataset.format, noteTitle(n));
        };
        dlg.showModal();
    }
    async function exportNotes(notes, format, name) {
        notes = notes.filter((n) => !Store.isEmpty(n));
        if (!notes.length) { toast("İndirilecek not yok"); return; }
        try {
            if (format === "pdf") toast("PDF hazırlanıyor…");
            const blob = format === "pdf" ? await Exporter.pdf(notes, noteTitle) : Exporter.txt(notes, noteTitle, settings);
            if (!blob) { toast("Metne çevrilecek yazı yok. Çizimler için PDF seç."); return; }
            Exporter.download(blob, `${Exporter.fileName(name)}.${format}`);
            toast(`${format.toUpperCase()} indirildi`);
        } catch (e) {
            console.error(e);
            toast("Dosya oluşturulamadı");
        }
    }

    /* ---------------- Düzgün yazıyı düzeltme penceresi ---------------- */
    function editItem(item, apply) {
        const dlg = document.getElementById("dialog");
        const chars = item.chars.map((c) => Object.assign({}, c));
        let open = -1;
        const auto = Ink.itemText(chars, settings);
        dlg.innerHTML = `<form method="dialog"><h2>Yazıyı düzelt</h2>
            <input class="text-input" id="itemText" aria-label="Metin" autocomplete="off">
            ${chars.length ? `<p class="muted">Yanlış okunan karaktere dokunup doğrusunu seç; yazın öğrenilir.</p><div class="char-row"></div><div class="alt-row" hidden></div>` : ""}
            <div class="dlg-actions"><button type="button" class="btn ghost small" data-a="remove">Sil</button>
            ${item.strokes.length ? `<button type="button" class="btn ghost small" data-a="revert">El yazısına döndür</button>` : ""}
            <button class="btn ghost small" value="cancel">Vazgeç</button><button type="button" class="btn small" data-a="save" autofocus>Kaydet</button></div></form>`;
        const input = $("#itemText", dlg);
        input.value = item.text;
        const changedChars = new Map();

        function renderChars() {
            const row = $(".char-row", dlg);
            if (!row) return;
            row.innerHTML = chars.map((c, i) => `${c.space ? "<span class=\"gap\"></span>" : ""}<button type="button" class="char${i === open ? " on" : ""}" data-i="${i}">${c.sup ? `<sup>${esc(c.ch)}</sup>` : esc(c.ch)}</button>`).join("");
            $$(".char", row).forEach((b) => b.addEventListener("click", () => { open = open === +b.dataset.i ? -1 : +b.dataset.i; renderChars(); }));
            const alt = $(".alt-row", dlg);
            alt.hidden = open < 0;
            if (open < 0) return;
            alt.innerHTML = chars[open].alts.filter((a) => a !== chars[open].ch).map((a) => `<button type="button" class="chip">${esc(a)}</button>`).join("") + `<input class="text-input one" maxlength="2" placeholder="Başka" aria-label="Başka karakter" autocomplete="off">`;
            $$(".chip", alt).forEach((b) => b.addEventListener("click", () => setChar(b.textContent)));
            $(".one", alt).addEventListener("input", (e) => { const v = e.target.value.trim(); if (v && !e.isComposing) setChar([...v][0]); });
        }
        function setChar(ch) {
            chars[open].ch = ch;
            changedChars.set(open, ch);
            open = -1;
            input.value = Ink.itemText(chars, settings);
            renderChars();
        }
        function save() {
            const text = input.value.trim();
            if (!text) { apply.remove(); return; }
            let learned = 0;
            changedChars.forEach((ch, i) => { if (Recognizer.learn(ch, chars[i].strokes.map((k) => Ink.points(item.strokes[k])))) learned++; });
            if (learned) { Store.prefs.set("samples", Recognizer.getSamples()); toast("Düzeltildi, yazını öğrendim ✨"); }
            // Elle yazılan metin sonradan otomatik okumayla ezilmesin
            const edited = item.edited || changedChars.size > 0 || text !== auto;
            if (text !== item.text || changedChars.size) apply.save(Object.assign({}, item, { text, chars, edited }));
        }
        dlg.onclick = (e) => {
            if (e.target === dlg) { dlg.close(); return; }
            const a = e.target.closest("[data-a]");
            if (!a) return;
            dlg.close();
            if (a.dataset.a === "save") save(); else apply[a.dataset.a]();
        };
        input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); dlg.close(); save(); } });
        renderChars();
        dlg.showModal();
    }

    /* ---------------- Yazımı öğret ---------------- */
    const TEACH = [["Sayılar", "0123456789"], ["Küçük harfler", "abcçdefgğhıijklmnoöprsştuüvyz"], ["Büyük harfler", "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ"], ["Semboller", "+=×/()<>≤≥≠≈±→√∫∞πΣ%?xqw"]];
    const BASE_OF = { "ç": "c", "ğ": "g", "i": "ı", "ö": "o", "ş": "s", "ü": "u", "Ç": "C", "Ğ": "G", "İ": "I", "Ö": "O", "Ş": "S", "Ü": "U" };
    const sampleCount = (ch) => { const s = Recognizer.getSamples(); return Math.max((s[ch] || []).length, BASE_OF[ch] ? (s[BASE_OF[ch]] || []).length : 0); };

    function pageTeach() {
        return `<div class="page-head"><h1>Yazımı öğret</h1><p>Her karakteri kendi yazınla 2-3 kez yaz. Tanıma senin yazına göre gelişir; veriler yalnızca bu cihazda kalır.</p></div>
            <div class="teach">
                <div class="card teach-pad"><div class="teach-target">Yaz: <b id="target"></b></div>
                    <canvas id="pad" width="600" height="600" aria-label="Örnek yazma alanı"></canvas>
                    <div class="ex-actions"><button type="button" class="btn small" id="padSave">Kaydet ve ilerle</button><button type="button" class="btn ghost small" id="padClear">Temizle</button><button type="button" class="btn ghost small" id="padSkip">Atla</button></div></div>
                <div class="card" id="teachList"></div>
            </div>`;
    }

    function bindTeach(query) {
        const all = [...TEACH.map(([, s]) => s).join("")];
        let target = all.includes(query.get("h")) ? query.get("h") : all.find((c) => !sampleCount(c)) || all[0];
        const pad = $("#pad"), g = pad.getContext("2d");
        let strokes = [], cur = null;
        function drawPad() {
            const cs = getComputedStyle(document.documentElement);
            g.clearRect(0, 0, 600, 600);
            g.strokeStyle = cs.getPropertyValue("--plot-grid-major"); g.lineWidth = 2;
            [150, 300, 430].forEach((y) => { g.beginPath(); g.moveTo(30, y); g.lineTo(570, y); g.stroke(); });
            g.strokeStyle = cs.getPropertyValue("--ink"); g.lineCap = g.lineJoin = "round";
            strokes.concat(cur ? [cur] : []).forEach((s) => Ink.drawStroke(g, { p: s, w: 12 }));
        }
        function list() {
            $("#target").textContent = target;
            $("#teachList").innerHTML = TEACH.map(([name, set]) => `<h2 class="section-title">${name}</h2><div class="teach-grid">${[...set].map((c) => {
                const n = sampleCount(c);
                return `<button type="button" class="char${c === target ? " on" : ""}${n ? " known" : ""}" data-ch="${esc(c)}" title="${n} örnek">${esc(c)}</button>`;
            }).join("")}</div>`).join("") + `<button type="button" class="btn ghost small" id="forget">Öğrenilenleri sil</button>`;
            $$("[data-ch]").forEach((b) => b.addEventListener("click", () => { target = b.dataset.ch; reset(); list(); }));
            $("#forget").addEventListener("click", () => {
                const old = Recognizer.getSamples();
                if (!Object.keys(old).length) { toast("Öğrenilmiş örnek yok"); return; }
                Recognizer.setSamples({}); Store.prefs.set("samples", {}); list();
                toast("Öğrenilenler silindi", "Geri al", () => { Recognizer.setSamples(old); Store.prefs.set("samples", old); if ($("#teachList")) list(); });
            });
        }
        const reset = () => { strokes = []; cur = null; drawPad(); };
        const next = () => { target = all[(all.indexOf(target) + 1) % all.length]; reset(); list(); };
        const at = (e) => { const r = pad.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 600, ((e.clientY - r.top) / r.height) * 600]; };
        pad.addEventListener("pointerdown", (e) => { if (e.button !== 0 || cur) return; e.preventDefault(); pad.setPointerCapture(e.pointerId); cur = at(e); drawPad(); });
        pad.addEventListener("pointermove", (e) => { if (cur) { cur.push(...at(e)); drawPad(); } });
        const up = () => { if (cur) { strokes.push(cur); cur = null; drawPad(); } };
        pad.addEventListener("pointerup", up);
        pad.addEventListener("pointercancel", () => { cur = null; drawPad(); });
        $("#padClear").addEventListener("click", reset);
        $("#padSkip").addEventListener("click", next);
        $("#padSave").addEventListener("click", () => {
            if (!strokes.length) { toast("Önce karakteri yaz"); return; }
            if (!Recognizer.learn(target, strokes.map((p) => Ink.points({ p })))) { toast("Noktayı/işareti harften ayrı çizip tekrar dene"); return; }
            if (!Store.prefs.set("samples", Recognizer.getSamples())) { saveFailed(); return; }
            next();
        });
        document.addEventListener("themechange", drawPad);
        leave = () => document.removeEventListener("themechange", drawPad);
        list(); drawPad();
    }

    /* ---------------- Ayarlar ---------------- */
    const RULES = [
        ["symbols", "Semboller", "x^2 → x²,  <= → ≤,  3x4 → 3 × 4,  H2O → H₂O"],
        ["numbers", "Sayılar", "5kg → 5 kg,  1000000 → 1.000.000,  50% → %50"],
        ["calc", "Hesaplama", "12+5= → 12 + 5 = 17"],
        ["writing", "Yazım", "Büyük harf, noktalama, listeler ve sık yapılan yanlışlar: herkez → herkes"],
    ];

    function pageSettings() {
        return `<div class="page-head"><h1>Ayarlar</h1></div>
            <div class="card"><h2 class="section-title">Akıllı mod neleri düzenlesin?</h2>
                ${RULES.map(([k, t, d]) => `<label class="switch row"><span><b>${t}</b><small>${esc(d)}</small></span><input type="checkbox" data-rule="${k}" ${settings[k] ? "checked" : ""}><i></i></label>`).join("")}</div>
            <div class="card"><h2 class="section-title">Tüm notları indir</h2>
                <p class="muted">Tek bir notu indirmek için notu açıp 📤 düğmesine bas.</p>
                <div class="ex-actions"><button type="button" class="btn small" data-all="pdf">PDF indir</button><button type="button" class="btn ghost small" data-all="txt">TXT indir</button></div></div>
            <div class="card"><h2 class="section-title">Yedek</h2>
                <p class="muted">Notlar yalnızca bu tarayıcıda saklanır. Tarayıcı verilerini silersen kaybolur; ara sıra yedek al.</p>
                <div class="ex-actions"><button type="button" class="btn small" id="export">Yedek indir</button><button type="button" class="btn ghost small" id="import">Yedekten yükle</button></div>
                <input type="file" id="file" accept="application/json,.json" hidden></div>`;
    }

    function bindSettings() {
        $$("[data-rule]").forEach((c) => c.addEventListener("change", () => { settings[c.dataset.rule] = c.checked; saveSettings(); }));
        const dated = () => "madam-notes-" + new Date().toLocaleDateString("sv");
        $$("[data-all]").forEach((b) => b.addEventListener("click", async () => { b.disabled = true; await exportNotes(Store.all(), b.dataset.all, dated()); b.disabled = false; }));
        $("#export").addEventListener("click", () => Exporter.download(new Blob([Store.exportAll(Recognizer.getSamples())], { type: "application/json" }), dated() + ".json"));
        const file = $("#file");
        $("#import").addEventListener("click", () => file.click());
        file.addEventListener("change", async () => {
            if (!file.files[0]) return;
            try {
                const r = await Store.importAll(await file.files[0].text());
                // Bu cihazda öğretilen karakterler korunur, eksikler yedekten gelir
                if (r.samples) { Recognizer.setSamples(Object.assign({}, r.samples, Recognizer.getSamples())); Store.prefs.set("samples", Recognizer.getSamples()); }
                toast(`${r.count} not yüklendi`);
            } catch (e) { toast("Bu dosya geçerli bir Madam Notes yedeği değil"); }
            file.value = "";
        });
    }

    /* ---------------- Yönlendirme ---------------- */
    function route() {
        const [path, qs] = (location.hash || "#/").slice(1).split("?");
        const parts = path.split("/").filter(Boolean), page = parts[0] || "home";
        if (page === "yeni") { location.replace("#/not/" + Store.create().id); return; }
        if (leave) { leave(); leave = null; }
        document.getElementById("dialog").close();
        const note = page === "not" ? Store.get(parts[1]) : null;
        let html, after = null, name = "";
        if (page === "home") { html = pageHome(); after = bindHome; }
        else if (note) { html = pageNote(note); after = () => bindNote(note); name = noteTitle(note); }
        else if (page === "ogret") { html = pageTeach(); after = () => bindTeach(new URLSearchParams(qs || "")); name = "Yazımı öğret"; }
        else if (page === "ayarlar") { html = pageSettings(); after = bindSettings; name = "Ayarlar"; }
        else html = `<div class="card empty-note"><h2>Not bulunamadı</h2><p>Bu not silinmiş ya da başka bir cihazda olabilir.</p><a class="btn" href="#/">Notlara dön</a></div>`;

        view.style.maxWidth = "";
        view.innerHTML = html;
        if (after) after();
        window.scrollTo(0, 0);
        const key = page === "not" ? "home" : page;
        document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === key));
        document.title = name ? `${name} · Madam Notes` : "Madam Notes";
    }

    /* ---------------- Tema ---------------- */
    function applyThemeIcons() {
        const dark = document.documentElement.getAttribute("data-theme") === "dark";
        document.querySelectorAll("[data-theme-toggle]").forEach((b) => (b.textContent = dark ? "☀️" : "🌙"));
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute("content", dark ? "#182530" : "#00aff0");
    }
    document.querySelectorAll("[data-theme-toggle]").forEach((b) => b.addEventListener("click", () => {
        const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", next);
        try { localStorage.setItem("madamnt_theme", next); } catch (e) { /* yok say */ }
        applyThemeIcons();
        document.dispatchEvent(new Event("themechange"));
    }));

    /* ---------------- PWA: service worker + yükleme ---------------- */
    let installEvt = null;
    const syncInstall = () => document.querySelectorAll("[data-install]").forEach((b) => { b.hidden = !installEvt; });
    document.querySelectorAll("[data-install]").forEach((b) => b.addEventListener("click", async () => {
        if (!installEvt) return;
        installEvt.prompt();
        try { await installEvt.userChoice; } catch (e) { /* yok say */ }
        installEvt = null; syncInstall();
    }));
    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; syncInstall(); });
    window.addEventListener("appinstalled", () => { installEvt = null; syncInstall(); toast("Uygulama yüklendi 🎉"); });
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
        window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => { /* çevrimdışı destek olmadan devam */ }));
    }

    applyThemeIcons();
    Store.open().catch(() => toast("Depolama açılamadı: notlar kaydedilmeyecek!")).then(() => {
        window.addEventListener("hashchange", route);
        route();
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { /* isteğe bağlı */ });
    });
})();
