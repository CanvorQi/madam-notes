/*
 * Madam Notes - depolama. Notlar IndexedDB'de (çizimler localStorage sınırına sığmaz), ayarlar localStorage'da (madamnt_*).
 */
const Store = (function () {
    "use strict";

    const notes = new Map();
    let db = null;

    const prefs = {
        get(k, d) { try { const v = localStorage.getItem("madamnt_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
        set(k, v) { try { localStorage.setItem("madamnt_" + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    };

    const done = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });

    async function open() {
        const req = indexedDB.open("madam-notes", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("notes", { keyPath: "id" });
        db = await done(req);
        db.onversionchange = () => db.close();
        (await done(db.transaction("notes").objectStore("notes").getAll())).forEach((n) => { const c = clean(n); if (c) notes.set(c.id, c); });
    }

    function write(fn) {
        return new Promise((ok, no) => {
            if (!db) { no(new Error("db")); return; }
            const tx = db.transaction("notes", "readwrite");
            fn(tx.objectStore("notes"));
            tx.oncomplete = () => ok();
            tx.onerror = tx.onabort = () => no(tx.error);
        });
    }

    const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const num = (v, d) => (Number.isFinite(v) ? v : d);
    const str = (v) => (typeof v === "string" ? v : "");
    const SIZE = { min: 12, max: 40, normal: 17 }; // Yazı boyu (px)
    const COLORS = ["ink", "blue", "red", "green"];

    function cleanStroke(s) {
        if (!s || !Array.isArray(s.p) || s.p.length < 2 || s.p.length % 2 || !s.p.every(Number.isFinite)) return null;
        return { id: str(s.id) || newId(), p: s.p, c: COLORS.includes(s.c) ? s.c : "ink", w: num(s.w, 4) };
    }
    const list = (v, fn) => (Array.isArray(v) ? v.map(fn).filter(Boolean) : []);
    function cleanItem(i) {
        if (!i || typeof i.text !== "string" || !Number.isFinite(i.x) || !Number.isFinite(i.y)) return null;
        const strokes = list(i.strokes, cleanStroke);
        const chars = list(i.chars, (c) => (c && typeof c.ch === "string" && c.b && Array.isArray(c.strokes) && c.strokes.every((k) => strokes[k])
            ? Object.assign({}, c, { alts: list(c.alts, (a) => str(a)) }) : null));
        return { id: str(i.id) || newId(), x: i.x, y: i.y, size: num(i.size, 40), text: i.text, c: COLORS.includes(i.c) ? i.c : "ink", edited: !!i.edited, strokes, chars };
    }
    /** Yedekten ya da eski sürümden gelen notu güvenli biçime getirir. */
    function clean(n) {
        if (!n || typeof n.id !== "string" || !/^[a-z0-9]{4,40}$/i.test(n.id)) return null;
        return {
            id: n.id, title: str(n.title), text: str(n.text), pinned: !!n.pinned, tab: n.tab === "ink" ? "ink" : "text",
            paper: ["lines", "grid", "blank"].includes(n.paper) ? n.paper : "lines",
            size: Math.min(SIZE.max, Math.max(SIZE.min, num(n.size, SIZE.normal))),
            strokes: list(n.strokes, cleanStroke), items: list(n.items, cleanItem),
            created: num(n.created, Date.now()), updated: num(n.updated, Date.now()),
        };
    }

    function create() {
        const now = Date.now();
        const n = clean({ id: newId(), created: now, updated: now, tab: prefs.get("lastTab", "text"), paper: prefs.get("paper", "lines"), size: prefs.get("textSize", SIZE.normal) });
        notes.set(n.id, n);
        return n;
    }
    const save = (n) => { notes.set(n.id, n); return write((s) => s.put(n)); };
    const remove = (id) => { notes.delete(id); return write((s) => s.delete(id)); };
    const isEmpty = (n) => !n.title.trim() && !n.text.trim() && !n.strokes.length && !n.items.length;
    const all = () => [...notes.values()].sort((a, b) => b.pinned - a.pinned || b.updated - a.updated);

    function exportAll(samples) {
        return JSON.stringify({ app: "madam-notes", version: 1, date: new Date().toISOString(), notes: all(), samples });
    }
    /** Yedeği ekler; aynı not varsa daha yeni olan kalır. */
    async function importAll(json) {
        const data = JSON.parse(json);
        if (!data || data.app !== "madam-notes" || !Array.isArray(data.notes)) throw new Error("format");
        const incoming = data.notes.map(clean).filter((n) => n && !(notes.has(n.id) && notes.get(n.id).updated >= n.updated));
        await write((s) => incoming.forEach((n) => s.put(n)));
        incoming.forEach((n) => notes.set(n.id, n));
        return { count: incoming.length, samples: data.samples };
    }

    return { SIZE, open, prefs, newId, create, save, remove, isEmpty, all, get: (id) => notes.get(id), exportAll, importAll };
})();
