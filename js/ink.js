/*
 * Madam Notes - el yazısı tuvali: kalem, silgi, seçme/taşıma, geri al ve akıllı mod (yazılanı düzgün yazıya çevirme).
 * Koordinatlar en az 1000 birim genişlikte sanal bir sayfadadır. Geniş ekranda sayfa yana doğru uzar (çizim büyümez, yer açılır);
 * dar ekranda sayfanın tamamı sığacak kadar küçültülür.
 */
const Ink = (function () {
    "use strict";

    const PAGE_W = 1000, BASE_K = 0.834, MIN_H = 1100, MAX_H = 6000, LINE = 60;
    const CAP = 0.727; // Inter'de büyük harf yüksekliği / yazı boyu
    const MAX_COST = 0.17; // Bundan kötü eşleşen yazı çizim sayılır, dokunulmaz
    const PAUSE = 1100;

    const font = (size) => `500 ${size}px Inter, 'Segoe UI', system-ui, sans-serif`;
    const points = (s) => { const o = []; for (let i = 0; i < s.p.length; i += 2) o.push({ x: s.p[i], y: s.p[i + 1] }); return o; };
    const boxOf = (strokes) => Recognizer.bbox(strokes.map(points));
    const measure = document.createElement("canvas").getContext("2d");
    const textWidth = (it) => { measure.font = font(it.size); return measure.measureText(it.text).width; };
    const itemBox = (it) => ({ x0: it.x, x1: it.x + textWidth(it), y0: it.y - it.size * CAP * 1.1, y1: it.y + it.size * 0.25 });

    function palette() {
        const cs = getComputedStyle(document.documentElement);
        const v = (n) => cs.getPropertyValue(n).trim();
        return { ink: v("--ink"), blue: v("--blue-deep"), red: v("--red"), green: v("--green"), line: v("--plot-grid-major") };
    }

    function drawStroke(g, s) {
        const p = s.p;
        g.lineWidth = s.w;
        g.beginPath();
        g.moveTo(p[0], p[1]);
        if (p.length <= 2) g.lineTo(p[0] + 0.1, p[1]);
        for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
        if (p.length > 2) g.lineTo(p[p.length - 2], p[p.length - 1]);
        g.stroke();
    }

    function draw(g, note, colors) {
        g.lineCap = g.lineJoin = "round";
        note.strokes.forEach((s) => { g.strokeStyle = colors[s.c]; drawStroke(g, s); });
        g.textBaseline = "alphabetic";
        note.items.forEach((it) => { g.fillStyle = colors[it.c]; g.font = font(it.size); g.fillText(it.text, it.x, it.y); });
    }

    function drawPaper(g, paper, W, h, color) {
        if (paper === "blank") return;
        g.strokeStyle = color; g.lineWidth = 1;
        g.beginPath();
        const step = paper === "grid" ? 40 : LINE;
        for (let y = step; y < h; y += step) { g.moveTo(0, y); g.lineTo(W, y); }
        if (paper === "grid") for (let x = step; x < W; x += step) { g.moveTo(x, 0); g.lineTo(x, h); }
        g.stroke();
    }

    /** İçeriğin kapladığı alan; boşsa null. */
    function extent(note) {
        const boxes = note.strokes.map((s) => boxOf([s])).concat(note.items.map(itemBox));
        if (!boxes.length) return null;
        return {
            boxes, y0: Math.min(...boxes.map((b) => b.y0)), y1: Math.max(...boxes.map((b) => b.y1)),
            width: Math.max(PAGE_W, Math.ceil(Math.max(...boxes.map((b) => b.x1)))),
        };
    }
    function paint(g, note, colors, w, h) { drawPaper(g, note.paper, w, h, colors.line); draw(g, note, colors); }

    /** Liste kartındaki küçük önizleme. */
    function preview(canvas, note) {
        const ext = extent(note);
        if (!ext) return;
        const top = Math.max(0, ext.y0 - 20);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.clientWidth || 240, h = canvas.clientHeight || 90;
        canvas.width = w * dpr; canvas.height = h * dpr;
        const g = canvas.getContext("2d"), k = (w * dpr) / ext.width;
        g.setTransform(k, 0, 0, k, 0, -top * k);
        draw(g, note, palette());
    }

    const tidyOpts = (st) => ({ symbols: st.symbols, numbers: st.numbers, calc: st.calc, writing: false });
    const itemText = (chars, st) => Tidy.run(Recognizer.compose(chars), tidyOpts(st));

    /** Çizgileri düzgün yazı öğelerine çevirir. Tanınmayanlar `rest` içinde kalır. */
    function convert(strokes, st, near) {
        const items = [], used = new Set();
        const usable = strokes.filter((s) => { const b = boxOf([s]); return !(b.w > 260 && b.h > 260); });
        Recognizer.recognize(usable.map(points)).forEach((run) => {
            if (run.cost > MAX_COST) return;
            const own = run.strokes.map((i) => usable[i]);
            const index = new Map(run.strokes.map((i, k) => [i, k]));
            const chars = run.chars.map((c) => ({ ch: c.ch, alts: c.alts, sup: c.sup, space: c.space, b: c.b, root: c.root, strokes: c.strokes.map((i) => index.get(i)) }));
            const it = { id: Store.newId(), x: Math.round(run.x0), y: Math.round(run.base), size: Math.round(Math.max(22, run.size / CAP)), text: itemText(chars, st), c: own[0].c, edited: false, strokes: own, chars };
            // Aynı satırdaki düzgün yazıyla hizala
            const mate = (near || []).concat(items).find((o) => Math.abs(o.y - it.y) < 0.4 * o.size && Math.abs(o.size - it.size) < 0.45 * o.size);
            if (mate) { it.y = mate.y; it.size = mate.size; }
            // Özgün yazıdan çok daha geniş olmasın (hesap sonucu gibi eklenen kısım hariç)
            measure.font = font(it.size);
            const w = measure.measureText(Recognizer.compose(chars)).width, room = (run.x1 - run.x0) * 1.15 + 12;
            if (!mate && w > room) it.size = Math.round(it.size * Math.max(0.65, room / w));
            own.forEach((s) => used.add(s));
            items.push(it);
        });
        return { items, rest: strokes.filter((s) => !used.has(s)) };
    }

    /** Sayfadaki her şeyi okuma sırasıyla metne döker. */
    function toText(note, st) {
        const parts = note.items.concat(convert(note.strokes, st, note.items).items).sort((a, b) => a.y - b.y);
        const lines = [];
        parts.forEach((it) => {
            const last = lines[lines.length - 1];
            if (last && it.y - last.y < 0.5 * Math.max(it.size, last.size)) last.items.push(it);
            else lines.push({ y: it.y, size: it.size, items: [it] });
        });
        return lines.map((l) => l.items.sort((a, b) => a.x - b.x).map((i) => i.text).join(" ")).join("\n");
    }

    /**
     * Tuvali `host` içine kurar.
     * cb: { change(), history(canUndo, canRedo), selection(hasSelection), edit(item, apply), message(text), settings() }
     */
    function mount(host, note, cb) {
        const canvas = document.createElement("canvas");
        canvas.className = "ink-canvas";
        canvas.setAttribute("aria-label", "El yazısı alanı");
        host.appendChild(canvas);
        const g = canvas.getContext("2d");
        const state = { tool: "pen", color: "ink", width: 4 };
        let W = PAGE_W, hostW = 0, k = 1, dpr = 1, height = MIN_H, colors = palette();
        let undo = [], redo = [], pending = new Set(), timer = null;
        let cur = null, drag = null, penSeen = false;
        let sel = null; // Seçili çizgi ve yazıların kimlikleri (Set)
        const touches = new Map();

        /* ---------- Çizim ---------- */
        function contentHeight() {
            let y = 0;
            note.strokes.forEach((s) => { for (let i = 1; i < s.p.length; i += 2) if (s.p[i] > y) y = s.p[i]; });
            note.items.forEach((it) => { y = Math.max(y, it.y); });
            return Math.min(MAX_H, Math.max(MIN_H, Math.ceil((y + 450) / 300) * 300));
        }
        function pageWidth() {
            const ext = extent(note);
            return Math.max(PAGE_W, hostW / BASE_K, ext ? ext.width : 0);
        }
        function resize() {
            const w = host.clientWidth;
            if (!w) return;
            hostW = w; W = pageWidth();
            k = w / W; height = contentHeight();
            // Çok geniş/uzun sayfada tuval tarayıcı sınırını aşmasın
            dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(40e6 / (w * height * k)));
            canvas.style.height = height * k + "px";
            canvas.width = Math.round(w * dpr); canvas.height = Math.round(height * k * dpr);
            render();
        }
        function render() {
            g.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
            g.clearRect(0, 0, W, height);
            paint(g, note, colors, W, height);
            if (cur) { g.strokeStyle = colors[cur.c]; drawStroke(g, cur); }
            const b = drag && drag.mode === "marquee" ? drag.rect : selBox();
            if (!b) return;
            g.strokeStyle = g.fillStyle = colors.blue;
            g.lineWidth = 1.5 / k;
            g.setLineDash([6 / k, 5 / k]);
            g.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
            g.setLineDash([]);
            if (drag && drag.mode === "marquee") return;
            corners(b).forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 6 / k, 0, 7); g.fill(); });
        }

        /* ---------- Seçim: kare içine alma, taşıma, boyutlandırma ---------- */
        const PAD = 12;
        const corners = (b) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
        const inside = (b, p) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;
        function selBox() {
            if (!sel) return null;
            const all = note.items.filter((i) => sel.has(i.id)).map(itemBox);
            const strokes = note.strokes.filter((s) => sel.has(s.id));
            if (strokes.length) all.push(boxOf(strokes));
            if (!all.length) return null;
            return {
                x0: Math.min(...all.map((b) => b.x0)) - PAD, y0: Math.min(...all.map((b) => b.y0)) - PAD,
                x1: Math.max(...all.map((b) => b.x1)) + PAD, y1: Math.max(...all.map((b) => b.y1)) + PAD,
            };
        }
        function select(ids) {
            sel = ids && ids.length ? new Set(ids) : null;
            cb.selection(!!sel);
            render();
        }
        /** Kare içinde kalanlar: ortası karenin içinde olan çizgi ve yazılar. */
        function pickInside(r) {
            const mid = (b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
            return note.strokes.filter((s) => inside(r, mid(boxOf([s])))).concat(note.items.filter((i) => inside(r, mid(itemBox(i))))).map((o) => o.id);
        }
        /** Seçimi (ox, oy) noktasına göre f kat ölçekler, sonra (dx, dy) kadar taşır. */
        function transformed(from, f, ox, oy, dx, dy) {
            const X = (v) => ox + (v - ox) * f + dx, Y = (v) => oy + (v - oy) * f + dy;
            const stroke = (s) => Object.assign({}, s, { w: Math.max(1, s.w * f), p: s.p.map((v, i) => Math.round((i % 2 ? Y(v) : X(v)) * 10) / 10) });
            // Yazı, özgün çizgileriyle birlikte dönüşür (geri çevirme ve yeniden okuma doğru yerde kalsın)
            const item = (it) => Object.assign({}, it, {
                x: X(it.x), y: Y(it.y), size: it.size * f, strokes: it.strokes.map(stroke),
                chars: it.chars.map((c) => Object.assign({}, c, {
                    b: Object.assign({}, c.b, { x0: X(c.b.x0), x1: X(c.b.x1), cx: X(c.b.cx), y0: Y(c.b.y0), y1: Y(c.b.y1), cy: Y(c.b.cy), w: c.b.w * f, h: c.b.h * f }),
                    root: c.root ? { from: X(c.root.from), to: X(c.root.to) } : null,
                })),
            });
            return { strokes: from.strokes.map((s) => (sel.has(s.id) ? stroke(s) : s)), items: from.items.map((i) => (sel.has(i.id) ? item(i) : i)) };
        }
        /** Seçim sayfadan taşmasın, okunmayacak kadar da küçülmesin. */
        function limitScale(f, b, ox, oy) {
            let max = 8;
            if (b.x1 > ox) max = Math.min(max, (W - ox) / (b.x1 - ox));
            if (b.x0 < ox) max = Math.min(max, ox / (ox - b.x0));
            if (b.y1 > oy) max = Math.min(max, (MAX_H - oy) / (b.y1 - oy));
            if (b.y0 < oy) max = Math.min(max, oy / (oy - b.y0));
            const sizes = note.items.filter((i) => sel.has(i.id)).map((i) => 12 / i.size);
            const min = Math.min(1, Math.max(28 / Math.max(b.x1 - b.x0, b.y1 - b.y0), ...sizes));
            return Math.max(min, Math.min(Math.max(1, max), f));
        }
        function scaleBy(f) {
            const b = selBox();
            if (!b) return;
            const r = limitScale(f, b, b.x0, b.y0);
            if (Math.abs(r - 1) < 0.005) { cb.message(f > 1 ? "Sayfaya daha büyük sığmıyor" : "Daha fazla küçülmez"); return; }
            const next = transformed(note, r, b.x0, b.y0, 0, 0);
            commit(() => restore(next));
        }
        function removeSelected() {
            if (!selBox()) return;
            const ids = sel;
            select(null);
            commit(() => { note.strokes = note.strokes.filter((s) => !ids.has(s.id)); note.items = note.items.filter((i) => !ids.has(i.id)); });
        }

        /* ---------- Geçmiş ---------- */
        const snap = () => ({ strokes: note.strokes, items: note.items });
        function restore(s) { note.strokes = s.strokes; note.items = s.items; }
        function commit(fn) {
            undo.push(snap());
            if (undo.length > 100) undo.shift();
            redo = [];
            fn();
            changed();
        }
        function changed() {
            cb.change();
            cb.history(undo.length > 0, redo.length > 0);
            if (contentHeight() !== height || pageWidth() !== W) resize(); else render();
        }
        function step(from, to) {
            if (!from.length) return;
            stopTimer(); pending.clear();
            to.push(snap());
            restore(from.pop());
            if (sel && !selBox()) select(null);
            changed();
        }

        /* ---------- Akıllı mod ---------- */
        function stopTimer() { clearTimeout(timer); timer = null; }
        function schedule() { stopTimer(); if (pending.size) timer = setTimeout(smart, PAUSE); }
        function smart() {
            const fresh = note.strokes.filter((s) => pending.has(s.id));
            pending.clear();
            if (!fresh.length) return;
            const b = boxOf(fresh);
            // Aynı satırda hemen yanındaki kelimeyle birlikte yeniden oku: bağlam doğruluğu artırır
            const mates = note.items.filter((it) => {
                if (it.edited || !it.strokes.length) return false;
                const q = boxOf(it.strokes), reach = 1.3 * it.size;
                return b.cy > it.y - it.size * 1.3 && b.cy < it.y + it.size * 0.45 && b.x0 < q.x1 + reach && b.x1 > q.x0 - reach;
            });
            const others = note.items.filter((it) => !mates.includes(it));
            let res = convert(mates.flatMap((m) => m.strokes).concat(fresh), cb.settings(), others);
            let keep = others;
            // Eski kelimenin bir parçası bile okunamadıysa ona dokunma
            if (mates.length && res.rest.some((s) => mates.some((m) => m.strokes.includes(s)))) { keep = note.items; res = convert(fresh, cb.settings(), note.items); }
            if (!res.items.length) return;
            const gone = new Set(res.items.flatMap((i) => i.strokes));
            // Seçili çizgiler yazıya dönüşürse seçim yeni yazıda sürsün
            if (sel) res.items.forEach((i) => { if (i.strokes.some((s) => sel.has(s.id)) || mates.some((m) => sel.has(m.id) && m.strokes.some((s) => i.strokes.includes(s)))) sel.add(i.id); });
            commit(() => { note.strokes = note.strokes.filter((s) => !gone.has(s)); note.items = keep.concat(res.items); });
        }
        function tidyAll() {
            select(null);
            stopTimer(); pending.clear();
            if (!note.strokes.length) { cb.message("Çevrilecek el yazısı yok"); return; }
            const res = convert(note.strokes, cb.settings(), note.items);
            if (!res.items.length) { cb.message("Yazı tanınamadı. Harfleri ayrı ayrı yazmayı dene."); return; }
            commit(() => { note.strokes = res.rest; note.items = note.items.concat(res.items); });
        }

        /* ---------- Etkileşim ---------- */
        const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
        const hitItem = (p) => [...note.items].reverse().find((it) => { const b = itemBox(it); return p.x > b.x0 - 12 && p.x < b.x1 + 12 && p.y > b.y0 - 8 && p.y < b.y1 + 8; });

        function eraseAt(p) {
            const R2 = 14 * 14;
            const hit = (s) => {
                for (let i = 0; i < s.p.length; i += 2) {
                    const j = Math.min(i + 2, s.p.length - 2), ax = s.p[i], ay = s.p[i + 1], bx = s.p[j] - ax, by = s.p[j + 1] - ay;
                    const t = Math.max(0, Math.min(1, ((p.x - ax) * bx + (p.y - ay) * by) / (bx * bx + by * by || 1)));
                    if ((ax + bx * t - p.x) ** 2 + (ay + by * t - p.y) ** 2 < R2) return true;
                }
                return false;
            };
            const strokes = note.strokes.filter((s) => !hit(s)), it = hitItem(p);
            if (strokes.length === note.strokes.length && !it) return;
            if (!drag.saved) { undo.push(snap()); redo = []; drag.saved = true; }
            note.strokes = strokes;
            if (it) note.items = note.items.filter((o) => o !== it);
            render();
        }

        function cancelCurrent() {
            if (drag && drag.saved) changed();
            else if (drag && drag.base) restore(drag.base);
            cur = null; drag = null; render();
        }

        canvas.addEventListener("pointerdown", (e) => {
            if (e.pointerType === "pen") penSeen = true;
            if (e.pointerType === "touch") {
                touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
                // Kalem kullanan için parmak/avuç yalnızca kaydırır; parmakla yazarken iki parmak kaydırır
                if (penSeen || touches.size > 1) { if (cur || drag) cancelCurrent(); return; }
            }
            if (e.button !== 0 || cur || drag) return;
            e.preventDefault();
            canvas.setPointerCapture(e.pointerId);
            stopTimer();
            const p = pos(e);
            if (state.tool === "pen") { cur = { id: Store.newId(), p: [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10], c: state.color, w: state.width }; cur.pid = e.pointerId; render(); }
            else if (state.tool === "erase") { drag = { pid: e.pointerId, erase: true }; eraseAt(p); }
            else {
                const b = selBox(), it = hitItem(p), base = { pid: e.pointerId, from: p, item: it, base: snap(), box: b };
                const c = b ? corners(b).findIndex(([x, y]) => Math.hypot(p.x - x, p.y - y) * k < (e.pointerType === "mouse" ? 14 : 24)) : -1;
                if (c >= 0) drag = Object.assign(base, { mode: "scale", anchor: corners(b)[(c + 2) % 4], corner: corners(b)[c] });
                else if (b && inside(b, p)) drag = Object.assign(base, { mode: "move" });
                else if (it) drag = Object.assign(base, { mode: "move", box: null });
                else { select(null); drag = { pid: e.pointerId, mode: "marquee", from: p, rect: { x0: p.x, y0: p.y, x1: p.x, y1: p.y } }; }
            }
        });

        canvas.addEventListener("pointermove", (e) => {
            const t = touches.get(e.pointerId);
            if (t && (penSeen || touches.size > 1)) {
                window.scrollBy(0, (t.y - e.clientY) / touches.size);
                t.x = e.clientX; t.y = e.clientY;
                return;
            }
            if (cur && cur.pid === e.pointerId) {
                const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
                (evs.length ? evs : [e]).forEach((ev) => {
                    const p = pos(ev), n = cur.p.length;
                    p.x = Math.max(0, Math.min(W, p.x));
                    if (Math.hypot(p.x - cur.p[n - 2], p.y - cur.p[n - 1]) < 1.5) return;
                    cur.p.push(Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10);
                    // Yalnızca son parçayı çiz: uzun sayfalarda da akıcı kalsın
                    g.strokeStyle = colors[cur.c]; g.lineWidth = cur.w; g.lineCap = "round";
                    g.beginPath(); g.moveTo(cur.p[n - 2], cur.p[n - 1]); g.lineTo(cur.p[n], cur.p[n + 1]); g.stroke();
                });
            } else if (drag && drag.pid === e.pointerId) {
                const p = pos(e);
                if (drag.erase) { eraseAt(p); return; }
                const d = drag;
                if (d.mode === "marquee") {
                    d.rect = { x0: Math.min(d.from.x, p.x), y0: Math.min(d.from.y, p.y), x1: Math.max(d.from.x, p.x), y1: Math.max(d.from.y, p.y) };
                    render();
                    return;
                }
                let dx = p.x - d.from.x, dy = p.y - d.from.y;
                if (!d.active && Math.hypot(dx, dy) * k < 6) return;
                if (!d.active) {
                    d.active = true;
                    if (!d.box) { select([d.item.id]); d.box = selBox(); }
                }
                const b = d.box;
                if (d.mode === "scale") {
                    // Tutulan köşenin köşegen üzerindeki izdüşümü: en-boy oranı korunur
                    const [ax, ay] = d.anchor, vx = d.corner[0] - ax, vy = d.corner[1] - ay;
                    restore(d.base);
                    const f = limitScale(1 + (dx * vx + dy * vy) / (vx * vx + vy * vy), b, ax, ay);
                    restore(transformed(d.base, f, ax, ay, 0, 0));
                } else {
                    dx = Math.max(Math.min(0, -b.x0), Math.min(Math.max(0, W - b.x1), dx));
                    dy = Math.max(Math.min(0, -b.y0), Math.min(Math.max(0, MAX_H - b.y1), dy));
                    restore(transformed(d.base, 1, 0, 0, dx, dy));
                }
                render();
            }
        });

        function end(e) {
            touches.delete(e.pointerId);
            if (cur && cur.pid === e.pointerId) {
                const s = cur; cur = null; delete s.pid;
                commit(() => { note.strokes = note.strokes.concat(s); });
                if (cb.settings().smart) { pending.add(s.id); schedule(); }
            } else if (drag && drag.pid === e.pointerId) {
                const d = drag; drag = null;
                if (d.erase) { if (d.saved) changed(); }
                else if (d.mode === "marquee") select(pickInside(d.rect));
                else if (d.active) { const next = snap(); restore(d.base); commit(() => restore(next)); }
                else if (d.mode === "move") { if (d.item) openEditor(d.item); else select(null); }
                if (pending.size) schedule();
            }
        }
        canvas.addEventListener("pointerup", end);
        canvas.addEventListener("pointercancel", (e) => {
            touches.delete(e.pointerId);
            if ((cur && cur.pid === e.pointerId) || (drag && drag.pid === e.pointerId)) cancelCurrent();
        });

        function openEditor(it) {
            select(null);
            cb.edit(it, {
                save: (next) => commit(() => { note.items = note.items.map((o) => (o === it ? next : o)); }),
                remove: () => commit(() => { note.items = note.items.filter((o) => o !== it); }),
                revert: () => commit(() => { note.items = note.items.filter((o) => o !== it); note.strokes = note.strokes.concat(it.strokes); }),
            });
        }

        const ro = new ResizeObserver(() => { if (host.clientWidth !== hostW) resize(); });
        ro.observe(host);
        resize();
        if (document.fonts && document.fonts.load) document.fonts.load(font(40)).then(() => render()).catch(() => { /* sistem yazı tipi */ });

        return {
            state,
            undo: () => step(undo, redo),
            redo: () => step(redo, undo),
            tidyAll,
            scaleBy, removeSelected,
            deselect: () => { if (sel) select(null); },
            hasSelection: () => !!selBox(),
            clear: () => { select(null); if (note.strokes.length || note.items.length) commit(() => { note.strokes = []; note.items = []; }); },
            refresh: () => { colors = palette(); resize(); },
            smartOff: () => { stopTimer(); pending.clear(); },
            destroy: () => { stopTimer(); ro.disconnect(); },
        };
    }

    return { mount, preview, extent, paint, toText, itemText, points, drawStroke };
})();
