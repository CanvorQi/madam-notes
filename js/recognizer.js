/*
 * Madam Notes - el yazısı tanıyıcı (çevrimdışı, bağımlılıksız).
 * Çizgiler → satır → kelime → karakter. Karakterler nokta bulutu + çizgi yönü karşılaştırmasıyla şablonlara eşlenir;
 * çizim sırası ve yönü önemsizdir. Aynı kelime hem "yazı" hem "işlem" olarak denenir, tutarlı olan seçilir (0/o, 1/l, 5/s...).
 * Kullanıcının düzelttiği karakterler örnek olarak öğrenilir (Recognizer.learn).
 *
 * Şablon çerçevesi: büyük harf üstü y=0, taban çizgisi y=100, küçük harf üstü y=45.
 * Biçim: "x,y x,y|x,y x,y" → "|" yeni çizgi, baştaki "~" yumuşak eğri, "!" keskin köşe.
 */
const Recognizer = (function () {
    "use strict";

    /* ---------------- Şablonlar ---------------- */
    const T = {
        "0": ["~30,0 8,18 0,50 8,82 30,100 52,82 60,50 52,18 30,0", "~22,0 5,18 0,50 5,82 22,100 39,82 44,50 39,18 22,0"],
        "1": ["0,28 28,0! 28,100", "0,0 0,100", "0,28 25,0! 25,100|0,100 50,100", "12,0 0,100"],
        "2": ["~2,25 12,6 30,0 50,8 55,28 44,52 0,100! 30,100 60,100", "~2,22 14,4 34,0 52,12 50,36 30,66 6,92 14,86 34,94 60,98"],
        "3": ["~3,14 25,0 48,10 48,32 20,46! 48,56 54,78 32,100 0,88", "~2,0 48,0! 22,38! 48,52 52,80 28,100 0,88"],
        "4": ["34,0 0,66 62,66|42,36 42,100", "42,0 0,66 62,66|42,0 42,100", "6,0 0,50 50,50|46,0 46,100", "~0,66 60,66! 42,66! 42,0! 0,66|42,60 42,100"],
        "5": ["~50,0 10,0! 6,42! 30,36 52,52 50,82 26,100 0,90", "~10,0 6,42! 30,36 52,52 50,82 26,100 0,90|10,0 54,0"],
        "6": ["~42,0 16,24 2,60 10,92 32,100 50,82 42,58 20,56 4,72", "~30,0 6,34 0,72 14,98 36,96 46,76 34,58 12,62 2,76", "~26,0 4,40 0,74 14,98 34,94 42,76 32,60 10,62 0,76"],
        "7": ["0,0 56,0! 18,100", "0,0 56,0! 18,100|10,50 50,50", "0,14 0,0 56,0! 22,100"],
        "8": ["~46,14 24,0 6,14 12,36 40,56 50,80 28,100 4,82 12,58 40,38 46,14", "~26,0 8,12 10,34 26,46 44,34 44,12 26,0|~26,46 2,62 4,90 26,100 50,90 50,62 26,46", "~44,10 22,2 8,18 22,42 44,68 34,98 10,98 2,78 20,50 44,10"],
        "9": ["~48,22 26,0 4,16 8,44 32,50 48,24! 46,60 38,100", "~48,22 26,0 4,16 8,44 32,50 48,24! 48,70 34,98 6,92", "~44,18 22,0 2,20 12,46 36,42 46,16! 46,100"],

        "a": ["~42,54 22,45 3,58 2,84 18,100 40,84 42,50! 42,86 50,100", "~4,56 22,45 38,56 38,98! 38,74 14,72 2,88 18,100 38,86", "~40,48 14,46 0,72 14,98 34,90 40,48|40,45 42,100"],
        "b": ["~2,0 2,100! 2,62 22,46 42,62 40,90 18,100 2,88", "2,0 2,100|~2,60 24,46 42,66 34,96 2,96"],
        "c": ["~40,55 24,45 6,55 0,74 8,94 26,100 42,90"],
        "d": ["~42,58 22,45 3,58 2,84 18,100 40,84 42,60! 42,0! 42,100", "~42,56 20,45 0,72 16,100 42,88|42,0 42,100"],
        "e": ["~2,74 42,70 36,50 18,45 2,62 4,90 24,100 42,90", "~4,78 30,66 34,50 16,46 2,70 10,96 38,94"],
        "f": ["~40,8 26,0 16,16 16,100|0,46 34,46", "~38,6 24,2 18,20 16,130|0,50 34,50", "~46,10 32,0 20,18 20,100|2,46 40,44"],
        "g": ["~42,56 22,45 3,58 2,82 18,96 40,82 42,50! 42,112 26,134 2,124", "~40,52 14,46 0,70 14,94 38,84|~42,46 42,114 24,134 2,122"],
        "h": ["~2,0 2,100! 2,66 20,46 38,58 38,100", "2,0 2,100|~2,64 20,46 38,58 38,100", "~2,0 2,100! 2,66 20,48 36,60 36,92 48,98", "~4,0 0,100! 4,72 24,56 34,66 32,100"],
        "ı": ["2,45 2,100", "~0,45 2,86 14,100"],
        "j": ["~20,45 20,112 10,132 0,124", "20,45 20,130"],
        "k": ["2,0 2,100|34,46 4,74 36,100", "2,0 2,100|34,46 4,74|12,68 36,100", "2,0 2,100! 2,74 34,46! 10,70 36,100"],
        "l": ["2,0 2,100", "~2,0 2,84 14,100", "~2,90 20,40 16,2 6,20 6,84 20,100"],
        "m": ["~2,45 2,100! 2,62 16,46 30,58 30,100! 30,62 44,46 58,58 58,100", "~0,100 2,46! 28,62 30,100! 32,60 56,50 60,100", "~2,45 2,100! 2,62 16,46 28,60 28,100! 28,62 44,46 56,58 56,92 68,98", "2,45 2,100|~2,62 16,46 30,58 30,100! 30,62 44,46 58,58 58,100"],
        "n": ["~2,45 2,100! 2,62 20,46 38,58 38,100", "2,45 2,100|~2,62 20,46 38,58 38,100", "~0,50 6,46 8,100! 10,62 26,46 38,60 38,92 50,98", "~2,45 2,100! 4,60 24,45 32,60 32,100"],
        "o": ["~22,45 4,55 0,73 6,92 22,100 38,92 44,73 40,55 22,45"],
        "p": ["~2,45 2,134! 2,62 22,46 42,62 40,88 18,98 2,86", "2,45 2,134|~2,58 24,45 42,68 30,98 2,90"],
        "q": ["~42,56 22,45 3,58 2,82 18,96 40,82 42,50! 42,134", "~42,56 22,45 3,58 2,82 18,96 40,82 42,50! 42,130 56,120"],
        "r": ["~2,45 2,100! 2,66 14,50 32,48", "2,45 2,100|~2,66 14,50 32,48"],
        "s": ["~34,52 18,45 4,54 12,69 30,77 36,90 18,100 0,92"],
        "t": ["18,8 18,100|0,45 36,45", "~18,8 18,88 28,100 40,92|0,45 38,45", "18,20 18,100|0,50 36,50", "~16,12 14,80 22,100 38,94|2,42 36,40"],
        "u": ["~2,45 2,84 16,100 34,88 38,45! 38,100", "~2,45 2,82 20,100 38,82 38,45", "~2,45 2,84 14,100 30,88 38,45! 38,88 50,100"],
        "v": ["0,45 20,100! 40,45"],
        "w": ["0,45 14,100! 30,52! 46,100! 60,45", "~2,45 4,90 18,98 30,80! 34,96 52,96 58,45"],
        "x": ["0,45 40,100|40,45 0,100"],
        "y": ["0,45 20,96|42,45 8,134", "~2,45 4,80 18,94 38,82 40,45! 40,112 24,134 2,124", "0,45 20,94! 42,45! 8,134"],
        "z": ["0,45 38,45! 0,100! 40,100", "~2,48 38,46! 2,98! 42,98", "0,45 38,45! 0,100! 40,100|8,72 32,72"],

        "A": ["30,0 0,100|30,0 60,100|12,64 48,64", "0,100 30,0! 60,100|12,64 48,64"],
        "B": ["~2,0 2,100! 2,0! 36,6 38,38 4,48! 46,58 46,92 2,100", "2,0 2,100|~2,0 36,6 38,38 4,48! 46,58 46,92 2,100"],
        "C": ["~60,16 36,0 10,14 0,50 10,86 36,100 62,84"],
        "D": ["2,0 2,100|~2,0 36,6 56,34 56,66 36,94 2,100", "~2,0 2,100! 36,94 56,66 56,34 36,6 2,0"],
        "E": ["2,0 2,100|2,0 48,0|2,48 40,48|2,100 48,100", "48,0 2,0! 2,100! 48,100|2,48 40,48", "~46,8 20,0 6,22 28,46! 2,62 6,94 48,92"],
        "F": ["2,0 2,100|2,0 48,0|2,46 40,46", "48,0 2,0! 2,100|2,46 40,46"],
        "G": ["~58,16 34,0 8,14 0,50 10,88 36,100 58,86 58,56! 34,56", "~58,16 34,0 8,14 0,50 10,88 36,100 58,86|34,56 58,56 58,100"],
        "H": ["2,0 2,100|52,0 52,100|2,50 52,50"],
        "I": ["2,0 2,100", "20,0 20,100|0,0 40,0|0,100 40,100"],
        "J": ["~36,0 36,76 22,100 0,86", "~36,0 36,76 22,100 0,86|14,0 56,0"],
        "K": ["2,0 2,100|46,0 4,56 50,100", "2,0 2,100|46,0 4,56|16,44 50,100"],
        "L": ["2,0 2,100! 46,100"],
        "M": ["2,100 2,0! 34,62! 66,0! 66,100", "2,100 10,0! 34,70! 58,0! 66,100", "2,0 2,100|2,0 34,62! 66,0! 66,100"],
        "N": ["2,100 2,0! 50,100! 50,0", "2,0 2,100|2,0 50,100! 50,0"],
        "O": ["~40,0 12,14 0,50 12,86 40,100 68,86 80,50 68,14 40,0"],
        "P": ["2,0 2,100|~2,0 38,4 46,28 34,50 2,54", "~2,100 2,0! 38,4 46,28 34,50 2,54"],
        "Q": ["~36,0 10,14 0,50 10,86 36,100 62,86 72,50 62,14 36,0|46,74 76,106"],
        "R": ["2,0 2,100|~2,0 38,4 44,28 32,48 2,52! 50,100", "~2,100 2,0! 38,4 44,28 32,48 2,52! 50,100"],
        "S": ["~50,14 28,0 6,14 12,38 40,54 52,78 28,100 0,86"],
        "T": ["0,0 60,0|30,0 30,100"],
        "U": ["~2,0 2,66 12,94 28,100 44,94 54,66 54,0"],
        "V": ["0,0 28,100! 56,0"],
        "W": ["0,0 18,100! 38,20! 58,100! 76,0"],
        "X": ["0,0 54,100|54,0 0,100"],
        "Y": ["0,0 28,48! 56,0|28,48 28,100", "0,0 28,48|56,0 10,100", "0,0 28,48! 56,0! 16,100"],
        "Z": ["0,0 54,0! 0,100! 56,100", "0,0 54,0! 0,100! 56,100|12,50 44,50"],

        "+": ["0,55 50,55|25,30 25,80"],
        "=": ["0,45 50,45|0,68 50,68"],
        "×": ["4,38 44,82|44,38 4,82"],
        "/": ["40,0 0,100"],
        "(": ["~20,-4 4,22 0,52 4,82 20,108"],
        ")": ["~0,-4 16,22 20,52 16,82 0,108"],
        "[": ["22,-2 0,-2! 0,106! 22,106"],
        "]": ["0,-2 22,-2! 22,106! 0,106"],
        "<": ["46,28 0,56! 46,84"],
        ">": ["0,28 46,56! 0,84"],
        "≤": ["46,14 0,40! 46,66|0,88 46,88"],
        "≥": ["0,14 46,40! 0,66|0,88 46,88"],
        "≠": ["0,45 50,45|0,68 50,68|38,24 12,90"],
        "≈": ["~0,48 14,38 34,50 50,40|~0,72 14,62 34,74 50,64"],
        "±": ["0,45 50,45|25,20 25,70|0,88 50,88"],
        "→": ["0,55 70,55|50,36 70,55! 50,74", "0,55 70,55! 50,36|70,55 50,74"],
        "√": ["0,58 12,52! 26,100! 48,0! 90,0"],
        "∫": ["~40,0 28,-6 20,14 20,86 12,112 0,104"],
        "∞": ["~40,60 18,42 0,60 18,78 40,60 62,42 80,60 62,78 40,60"],
        "π": ["0,45 54,45|14,45 12,100|40,45 42,100", "~0,52 10,45 54,45|14,45 10,100|40,45 42,100"],
        "Σ": ["50,0 0,0! 30,50! 0,100! 52,100"],
        "%": ["~12,0 0,12 12,26 24,12 12,0|~52,74 40,86 52,100 64,86 52,74|56,0 8,100"],
        "?": ["~2,20 18,0 40,8 40,30 22,48 20,72"],
        "&": ["~54,100 14,28 26,0 38,18 4,70 18,100 40,88 52,60"],
        "ç": ["~40,55 24,45 6,55 0,74 8,94 24,100! 30,114 16,126"],
        "ş": ["~34,52 18,45 4,54 12,69 30,77 36,90 18,100! 26,114 12,126"],
    };

    const MATH_LETTERS = new Set("abcdefhkmnprtuvwxyzABCFNPRVX");
    const DIGITS = new Set("0123456789");
    const OPS = new Set("+=×/()[]<>≤≥≠≈±→√∫∞πΣ%");
    const TEXT_MARKS = new Set("()/?&+%");
    const isLetter = (c) => /\p{L}/u.test(c) && c !== "π" && c !== "Σ";
    const SUP_OK = new Set("0123456789nxi+");

    // Üste/alta gelen küçük işaretler: nokta(lar), breve, çengel
    const ABOVE = { "ı": "i", "l": "i", "I": "İ", "1": "i", "j": "j", "o": "ö", "u": "ü", "v": "ü", "g": "ğ", "q": "ğ", "9": "ğ", "O": "Ö", "0": "ö", "U": "Ü", "G": "Ğ", "a": "â" };
    const BELOW = { "c": "ç", "s": "ş", "C": "Ç", "S": "Ş", "(": "ç", "5": "ş" };
    const BASE = { "i": "ı", "İ": "I", "ö": "o", "ü": "u", "ğ": "g", "Ö": "O", "Ü": "U", "Ğ": "G", "â": "a", "ç": "c", "ş": "s", "Ç": "C", "Ş": "S", "!": "l" };

    /* ---------------- Geometri ---------------- */
    const N = 40;

    function bbox(strokes) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const s of strokes) for (const p of s) {
            if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
            if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
        }
        return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    }
    const union = (a, b) => {
        const x0 = Math.min(a.x0, b.x0), y0 = Math.min(a.y0, b.y0), x1 = Math.max(a.x1, b.x1), y1 = Math.max(a.y1, b.y1);
        return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    };

    function pathLength(s) {
        let l = 0;
        for (let i = 1; i < s.length; i++) l += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
        return l;
    }

    function resample(s, n) {
        const total = pathLength(s);
        if (s.length < 2 || total === 0) return Array.from({ length: n }, () => ({ x: s[0].x, y: s[0].y }));
        const out = [];
        let i = 1, acc = 0;
        for (let k = 0; k < n; k++) {
            const d = (total * k) / (n - 1);
            let seg = Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
            while (i < s.length - 1 && acc + seg < d) { acc += seg; i++; seg = Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y); }
            const t = seg ? Math.min(1, (d - acc) / seg) : 0;
            out.push({ x: s[i - 1].x + (s[i].x - s[i - 1].x) * t, y: s[i - 1].y + (s[i].y - s[i - 1].y) * t });
        }
        return out;
    }

    /** Çizgileri konum/boyuttan bağımsız, yön bilgili nokta bulutuna çevirir. */
    function toCloud(strokes) {
        const b = bbox(strokes);
        const lens = strokes.map(pathLength);
        const total = lens.reduce((a, c) => a + c, 0) || 1;
        const sx = Math.max(b.w, 0.35 * b.h, 1e-6), sy = Math.max(b.h, 0.35 * b.w, 1e-6);
        const pts = [];
        strokes.forEach((s, k) => {
            const r = resample(s, Math.max(3, Math.round((N * lens[k]) / total)));
            r.forEach((p, i) => {
                const a = r[Math.max(0, i - 1)], c = r[Math.min(r.length - 1, i + 1)];
                const ang = 2 * Math.atan2((c.y - a.y) / sy, (c.x - a.x) / sx);
                pts.push((p.x - b.cx) / sx, (p.y - b.cy) / sy, Math.cos(ang), Math.sin(ang));
            });
        });
        return { pts, ratio: Math.log((b.w + 0.12 * b.h + 1e-6) / (b.h + 0.12 * b.w + 1e-6)) };
    }

    const DIR = 0.022;
    const colMin = new Float64Array(1024);
    /** İki yönlü en yakın nokta uzaklığı (çiftler tek geçişte hesaplanır). */
    function distance(a, b) {
        const A = a.pts, B = b.pts, n = A.length, m = B.length;
        for (let j = 0; j < m; j += 4) colMin[j >> 2] = Infinity;
        let p = 0, q = 0;
        for (let i = 0; i < n; i += 4) {
            const x = A[i], y = A[i + 1], c = A[i + 2], s = A[i + 3];
            let best = Infinity;
            for (let j = 0; j < m; j += 4) {
                const dx = x - B[j], dy = y - B[j + 1];
                let d = dx * dx + dy * dy;
                if (d >= best && d >= colMin[j >> 2]) continue;
                const dc = c - B[j + 2], ds = s - B[j + 3];
                d += DIR * (dc * dc + ds * ds);
                if (d < best) best = d;
                if (d < colMin[j >> 2]) colMin[j >> 2] = d;
            }
            p += Math.sqrt(best);
        }
        for (let j = 0; j < m; j += 4) q += Math.sqrt(colMin[j >> 2]);
        p = (p * 4) / n; q = (q * 4) / m;
        return 0.7 * Math.max(p, q) + 0.3 * Math.min(p, q) + 0.05 * Math.min(1.5, Math.abs(a.ratio - b.ratio));
    }
    /* ---------------- Şablonları hazırla ---------------- */
    function parseStroke(src) {
        const smooth = src.startsWith("~");
        const raw = src.replace("~", "").trim().split(/\s+/).map((t) => {
            const [x, y] = t.replace("!", "").split(",").map(Number);
            return { x, y, corner: t.endsWith("!") };
        });
        if (!smooth) return raw;
        const out = [];
        for (let i = 0; i < raw.length - 1; i++) {
            const p1 = raw[i], p2 = raw[i + 1];
            const p0 = p1.corner || !i ? p1 : raw[i - 1], p3 = p2.corner || i + 2 >= raw.length ? p2 : raw[i + 2];
            for (let k = 0; k < 8; k++) {
                const t = k / 8, t2 = t * t, t3 = t2 * t;
                const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
                out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
            }
        }
        out.push(raw[raw.length - 1]);
        return out;
    }

    const templates = [];
    const frame = {};
    for (const [ch, variants] of Object.entries(T)) {
        variants.forEach((v, i) => {
            const strokes = v.split("|").map(parseStroke);
            const b = bbox(strokes);
            if (!i) frame[ch] = { top: b.y0 / 100, bottom: b.y1 / 100 };
            templates.push({ ch, cloud: toCloud(strokes) });
        });
    }

    /* ---------------- Öğrenilen örnekler ---------------- */
    const MAX_SAMPLES = 8;
    let samples = {};
    let learned = [];
    function setSamples(obj) {
        samples = obj && typeof obj === "object" ? obj : {};
        learned = [];
        for (const [ch, list] of Object.entries(samples)) {
            if (!frame[ch] || !Array.isArray(list)) continue;
            list.forEach((c) => { if (c && Array.isArray(c.pts) && c.pts.length && c.pts.length <= 1024 && c.pts.length % 4 === 0 && c.pts.concat(c.ratio).every(Number.isFinite)) learned.push({ ch, cloud: c }); });
        }
    }
    const canLearn = (ch) => !!frame[BASE[ch] || ch];

    /** Çizgileri `ch` karakterinin örneği olarak öğrenir. Başarılıysa true. */
    function learn(ch, strokes) {
        const base = BASE[ch] || ch;
        if (!frame[base] || !strokes.length) return false;
        let body = strokes;
        if (BASE[ch] || ch === "j" || ch === "?") {
            const parts = splitMarks(strokes, bbox(strokes).h);
            // Çengel/nokta gövdeye bitişik yazıldıysa gövde harfi olarak öğretme
            if ((parts.above.length || parts.below.length)) body = parts.body;
            else if (frame[ch]) return store(ch, strokes);
            else if (ch !== "j" && ch !== "?") return false;
        }
        return store(base, body);
    }
    function store(ch, strokes) {
        const c = toCloud(strokes);
        const list = (samples[ch] = samples[ch] || []);
        list.push({ pts: c.pts.map((v) => Math.round(v * 1000) / 1000), ratio: Math.round(c.ratio * 1000) / 1000 });
        if (list.length > MAX_SAMPLES) list.shift();
        setSamples(samples);
        return true;
    }

    /** Her karakter için en iyi şekil uzaklığı. */
    function match(cloud) {
        const best = {};
        for (const t of templates) {
            if (Math.abs(cloud.ratio - t.cloud.ratio) > 1.3 && best[t.ch] !== undefined) continue;
            const d = distance(cloud, t.cloud);
            if (!(best[t.ch] <= d)) best[t.ch] = d;
        }
        for (const t of learned) {
            // Örnek yalnızca gerçekten benziyorsa öne geçsin: az sayıda öğretilen harf, öğretilmemişleri ezmesin
            const raw = distance(cloud, t.cloud), d = raw + Math.max(0, raw - 0.07);
            if (!(best[t.ch] <= d)) best[t.ch] = d;
        }
        return best;
    }

    /* ---------------- Karakter adayları ---------------- */
    /** Gövdenin tamamen üstünde/altında kalan küçük çizgileri ayırır. */
    function splitMarks(strokes, H) {
        const boxes = strokes.map((s) => bbox([s]));
        const tallest = boxes.reduce((m, b) => (b.h > m.h ? b : m), boxes[0]);
        const small = boxes.map((b) => Math.max(b.w, b.h) < 0.36 * H || (tallest.h > 0.3 * H && b.h < 0.3 * H && b.w < 0.75 * H && b.y1 < tallest.y0 - 0.02 * H && b.h < 0.5 * tallest.h));
        const body = strokes.filter((s, i) => !small[i]);
        if (!body.length || body.length === strokes.length) return { body: strokes, above: [], below: [] };
        const bb = bbox(body), above = [], below = [];
        strokes.forEach((s, i) => {
            if (!small[i]) return;
            if (boxes[i].cy < bb.y0 && boxes[i].y1 < bb.y0 + 0.1 * H) above.push(s);
            else if (boxes[i].cy > bb.y1 && boxes[i].y0 > bb.y1 - 0.1 * H) below.push(s);
            else body.push(s);
        });
        return { body, above, below };
    }

    /**
     * Bir çizgi grubunun adayları: [{ ch, d, top, bottom }] — d şekil uzaklığı, top/bottom beklenen konum (satır yüksekliği cinsinden).
     */
    function candidates(strokes, H) {
        const b = bbox(strokes), out = [];
        const big = Math.max(b.w, b.h);
        const add = (ch, d, top, bottom) => out.push({ ch, d, top, bottom });

        // Yalnızca noktalardan oluşan gruplar
        if (strokes.every((s) => { const q = bbox([s]); return Math.max(q.w, q.h) < 0.17 * H; })) {
            if (strokes.length === 1) {
                add(".", 0.02, 0.95, 1.02);
                add(",", 0.05, 0.92, 1.12);
                add("'", 0.07, 0, 0.15);
                add("·", 0.06, 0.5, 0.58);
            } else if (strokes.length === 2) {
                if (b.h > b.w) { add(":", 0.02, 0.5, 1); add(";", 0.06, 0.5, 1.12); }
                else add("\"", 0.06, 0, 0.15);
            } else add("…", 0.03, 0.95, 1.02);
            return out;
        }
        if (strokes.length === 1) {
            if (big < 0.42 * H && b.h > b.w * 0.8) {
                add(",", 0.04, 0.88, 1.15);
                add("'", 0.05, 0, 0.28);
            }
            if (b.h < 0.3 * b.w + 0.03 * H && b.w > 0.17 * H) add("-", 0.02 + 0.1 * (b.h / b.w), 0.55, 0.6);
        }

        const { body, above, below } = splitMarks(strokes, H);
        const bb = bbox(body);
        const pos = (c) => frame[c];
        if (above.length && below.length) {
            if (bb.h < 0.35 * bb.w) { add("÷", 0.03, 0.3, 0.8); return out; }
        }
        const shapes = match(toCloud(body));
        if (above.length || below.length) {
            const map = above.length ? ABOVE : BELOW;
            for (const [base, ch] of Object.entries(map)) {
                const p = pos(BASE[ch] || base);
                // Gövdesi asıl harf olmayan eşleşmeler (0→ö gibi) yalnızca yedek adaydır
                add(ch, shapes[base] + (BASE[ch] === base || ch === base ? 0 : 0.03), p.top, p.bottom);
            }
            if (below.length === 1) {
                add("!", shapes["l"] + 0.005, 0, 0.72);
                add("?", shapes["?"], 0, 0.72);
            }
            // İşaretin rastlantı olduğu olasılık
            const whole = match(toCloud(strokes));
            for (const ch in whole) add(ch, whole[ch] + 0.03, pos(ch).top, pos(ch).bottom);
            return dedupe(out);
        }
        for (const ch in shapes) add(ch, shapes[ch] + (ch === "?" ? 0.05 : 0), pos(ch).top, pos(ch).bottom);
        return out;
    }
    function dedupe(list) {
        const best = {};
        list.forEach((c) => { if (!best[c.ch] || best[c.ch].d > c.d) best[c.ch] = c; });
        return Object.values(best);
    }

    /** Kelime türüne göre aday cezası; null → bu türde kullanılamaz. */
    function classCost(ch, mode, first) {
        if (".,:'\"…;-".includes(ch)) return ch === "'" || ch === "\"" ? 0.05 : 0;
        if (mode === "math") {
            if (DIGITS.has(ch)) return 0;
            if (OPS.has(ch) || ch === "÷" || ch === "·") return ch === "/" ? 0.045 : "×[]∫Σ".includes(ch) ? 0.02 : 0.002;
            if (ch === "!") return 0.05;
            if (MATH_LETTERS.has(ch)) return ch === "z" ? 0.05 : "xyabnt".includes(ch) ? 0.012 : ch === ch.toLowerCase() ? 0.03 : 0.045;
            return null;
        }
        if (isLetter(ch)) return ("qwxQWXâ".includes(ch) ? 0.03 : 0) + (!first && ch !== ch.toLocaleLowerCase("tr") ? 0.02 : 0);
        if (ch === "!" || ch === "?") return 0;
        if (TEXT_MARKS.has(ch)) return 0.06;
        if (DIGITS.has(ch)) return ch === "1" || ch === "0" ? 0.08 : 0.05;
        return null;
    }

    /* ---------------- Satır ve kelime ayırma ---------------- */
    const quantile = (arr, q) => { const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

    function splitLines(items) {
        const H = quantile(items.map((i) => i.b.h), 0.75) || 1;
        const big = items.filter((i) => i.b.h >= 0.6 * H).sort((a, b) => a.b.cy - b.b.cy);
        const small = items.filter((i) => i.b.h < 0.6 * H);
        if (!big.length) return [items];
        const lines = [];
        big.forEach((it) => {
            let best = null, score = 0.35;
            lines.forEach((l) => {
                const o = (Math.min(l.y1, it.b.y1) - Math.max(l.y0, it.b.y0)) / Math.min(it.b.h, l.y1 - l.y0);
                if (o > score) { score = o; best = l; }
            });
            if (!best) lines.push({ items: [it], y0: it.b.y0, y1: it.b.y1 });
            else {
                best.items.push(it);
                // Tek bir uzun çizgi satır aralığını şişirmesin diye ortanca kullan
                best.y0 = quantile(best.items.map((i) => i.b.y0), 0.3);
                best.y1 = quantile(best.items.map((i) => i.b.y1), 0.7);
            }
        });
        small.forEach((it) => {
            let best = lines[0], score = Infinity;
            lines.forEach((l) => {
                const gapY = Math.max(0, l.y0 - it.b.cy, it.b.cy - l.y1);
                const gapX = Math.min(...l.items.map((o) => Math.max(0, o.b.x0 - it.b.x1, it.b.x0 - o.b.x1)));
                // Alttaki satırın üst işaretleri (i, ü, ğ) daha sık
                const d = gapY * (it.b.cy > l.y1 ? 1.5 : 1) + gapX * 0.3;
                if (d < score) { score = d; best = l; }
            });
            best.items.push(it);
        });
        return lines.sort((a, b) => a.y0 - b.y0).map((l) => l.items);
    }

    /** Çatısı uzun kök işareti: içindeki sayılarla birleşmesin diye önceden ayrılır. Dönen değer çatının başladığı x. */
    function rootCorner(it, all) {
        const s = it.s, b = it.b;
        const last = s[s.length - 1], first = s[0];
        if (last.y > b.y0 + 0.3 * b.h || first.y < b.y0 + 0.25 * b.h || first.x > b.x0 + 0.25 * b.w) return null;
        const low = s.reduce((m, p, i) => (p.y > s[m].y ? i : m), 0);
        const corner = s.findIndex((p, i) => i > low && p.y < b.y0 + 0.25 * b.h);
        if (corner < 0 || last.x - s[corner].x < 0.35 * b.w) return null;
        const inside = all.some((o) => o !== it && o.b.cx > s[corner].x && o.b.cx < b.x1 + 0.1 * b.h && o.b.cy > b.y0);
        return inside ? s[corner].x : null;
    }

    function toBlobs(items, H) {
        const blobs = [];
        items.forEach((it) => {
            const corner = rootCorner(it, items);
            if (corner !== null) { it.root = { from: corner, to: it.b.x1 }; blobs.push({ items: [it], b: Object.assign({}, it.b, { x1: corner, w: corner - it.b.x0 }), root: it.root }); }
        });
        const isDot = (it) => Math.max(it.b.w, it.b.h) < 0.25 * H;
        const rest = items.filter((it) => !it.root).sort((a, b) => isDot(a) - isDot(b) || a.b.x0 - b.b.x0);
        rest.forEach((it) => {
            if (isDot(it)) {
                // Üst nokta (i, ü, ö): kaymış olsa da altındaki en yakın harfe bağla
                const under = blobs.filter((bl) => !bl.root && bl.b.h > 0.3 * H && it.b.y1 < bl.b.y0 && Math.max(bl.b.x0 - it.b.x1, it.b.x0 - bl.b.x1) < 0.16 * H);
                if (under.length) {
                    const far = (bl) => Math.abs(bl.b.cx - it.b.cx) - 0.25 * bl.b.w;
                    const bl = under.reduce((m, o) => (far(o) < far(m) ? o : m));
                    bl.dots = (bl.dots || []).concat(it);
                    return;
                }
            }
            const hit = blobs.filter((bl) => {
                if (bl.root) return false;
                const ov = Math.min(bl.b.x1, it.b.x1) - Math.max(bl.b.x0, it.b.x0);
                const minW = Math.min(bl.b.w, it.b.w);
                if (minW < 0.12 * H) {
                    const thin = bl.b.w < it.b.w ? bl.b : it.b, wide = thin === bl.b ? it.b : bl.b;
                    const pad = Math.max(0, 0.1 * H - wide.w / 2);
                    return thin.cx > wide.x0 - pad + 0.12 * wide.w && thin.cx < wide.x1 + pad - 0.12 * wide.w;
                }
                return ov > 0.5 * minW;
            });
            if (!hit.length) { blobs.push({ items: [it], b: it.b }); return; }
            const keep = hit[0];
            keep.items.push(it); keep.b = union(keep.b, it.b);
            hit.slice(1).forEach((h) => { keep.items.push(...h.items); keep.b = union(keep.b, h.b); blobs.splice(blobs.indexOf(h), 1); });
        });
        // Noktalar en son eklenir: ikinci noktayı ararken harfin asıl kutusu kullanılsın
        blobs.forEach((bl) => bl.items.push(...(bl.dots || [])));
        blobs.sort((a, b) => a.b.x0 - b.b.x0);
        // İki çizgili harflerde (D, b, p) gövde çizgisi sonra sıralanabilir: boşluk en sağ kenardan ölçülür
        blobs.forEach((bl, i) => { bl.right = Math.max(bl.b.x1, i ? blobs[i - 1].right : -Infinity); });
        return blobs;
    }

    const gapOf = (a, b) => b.b.x0 - a.right;

    function splitBy(blobs, limit) {
        const out = [[]];
        blobs.forEach((bl, i) => {
            if (i && gapOf(blobs[i - 1], bl) > limit) out.push([]);
            out[out.length - 1].push(bl);
        });
        return out;
    }

    /* ---------------- Kelime çözümleme ---------------- */
    function decodeWord(blobs, mode, geo, cache, H) {
        const n = blobs.length;
        const best = [{ cost: 0, prev: -1, pick: null }];
        for (let j = 1; j <= n; j++) {
            best[j] = { cost: Infinity };
            for (let k = 1; k <= 3 && j - k >= 0; k++) {
                const from = j - k;
                if (!isFinite(best[from].cost)) continue;
                const part = blobs.slice(from, j);
                if (k > 1 && part.some((p) => p.root)) continue;
                let merge = 0;
                for (let i = 1; i < k; i++) merge += Math.max(0, gapOf(part[i - 1], part[i])) / H;
                if (merge > 0.3 * (k - 1)) continue;
                const pick = choose(part, mode, geo, cache, H, from === 0);
                if (!pick) continue;
                let cost = best[from].cost + (pick.cost + 0.35 * merge) * k + (k > 1 ? 0.01 : 0);
                // Birbirine değen iki parça büyük olasılıkla tek karakterdir
                if (from > 0 && gapOf(blobs[from - 1], blobs[from]) < 0.02 * H && !blobs[from - 1].root) cost += 0.1;
                if (cost < best[j].cost) best[j] = { cost, prev: from, pick };
            }
        }
        if (!isFinite(best[n].cost)) return null;
        const chars = [];
        for (let j = n; j > 0; j = best[j].prev) chars.unshift(best[j].pick);
        return { cost: best[n].cost / n, chars };
    }

    function choose(part, mode, geo, cache, H, first) {
        const items = part.flatMap((p) => p.items);
        const key = items.map((i) => i.i).sort((a, b) => a - b).join();
        let c = cache.get(key);
        if (!c) {
            c = { b: bbox(items.map((i) => i.s)), list: part[0].root ? [{ ch: "√", d: 0.01, top: 0, bottom: 1 }] : candidates(items.map((i) => i.s), H) };
            // Üst/alt işaretler konum hesabını bozmasın: gövde kutusu
            const m = splitMarks(items.map((i) => i.s), H);
            if (m.above.length || m.below.length) c.b = bbox(m.body);
            cache.set(key, c);
        }
        const size = geo.base - geo.top;
        const top = (c.b.y0 - geo.top) / size, bottom = (c.b.y1 - geo.top) / size;
        const scored = [];
        for (const cand of c.list) {
            const cc = classCost(cand.ch, mode, first);
            if (cc === null) continue;
            const fit = 0.13 * (Math.min(0.8, Math.abs(top - cand.top)) + Math.min(0.8, Math.abs(bottom - cand.bottom)));
            scored.push({ ch: cand.ch, cost: cand.d + cc + (part[0].root ? 0 : fit), sup: false });
            if (mode === "math" && !first && SUP_OK.has(cand.ch) && bottom < 0.66 && bottom - top < 0.72 && top < 0.35) {
                scored.push({ ch: cand.ch, cost: cand.d + cc + 0.03, sup: true });
            }
        }
        if (!scored.length) return null;
        scored.sort((a, b) => a.cost - b.cost);
        const alts = [];
        scored.forEach((s) => { if (alts.length < 8 && !alts.includes(s.ch)) alts.push(s.ch); });
        return { ch: scored[0].ch, sup: scored[0].sup, cost: scored[0].cost, alts, strokes: items.map((i) => i.i), b: c.b, root: part[0].root || null };
    }

    function decodeRun(blobs, H, base) {
        const gaps = blobs.slice(1).map((bl, i) => gapOf(blobs[i], bl)).filter((g) => g > 0);
        const med = gaps.length > 2 ? quantile(gaps, 0.4) : 0;
        const words = splitBy(blobs, med ? Math.min(0.62 * H, Math.max(0.3 * H, 2.2 * med)) : 0.45 * H);
        const cache = new Map();
        // Satırda hiç uzun harf yoksa yükseklik küçük harf yüksekliğidir (ör. "su ver")
        const options = [H, H / 0.55].map((size) => {
            const geo = { top: base - size, base };
            const res = words.map((w) => ({ math: decodeWord(w, "math", geo, cache, H), text: decodeWord(w, "text", geo, cache, H), n: w.length }));
            let bias = 0;
            res.forEach((r) => { if (r.math && r.text) bias += Math.max(-1, Math.min(1, (r.text.cost - r.math.cost) / 0.02)) * r.n; else bias += r.math ? r.n : -r.n; });
            const lean = Math.sign(bias) * 0.012;
            const picks = res.map((r) => {
                if (!r.math || !r.text) return r.math || r.text;
                return r.math.cost - lean <= r.text.cost + lean ? r.math : r.text;
            });
            if (picks.some((p) => !p)) return null;
            const total = picks.reduce((a, p, i) => a + p.cost * res[i].n, 0) / blobs.length;
            return { picks, total, size };
        }).filter(Boolean);
        if (!options.length) return null;
        const win = options.length > 1 && options[1].total < options[0].total - 0.004 ? options[1] : options[0];
        const chars = [];
        win.picks.forEach((p, wi) => p.chars.forEach((c, ci) => {
            c.space = wi > 0 && ci === 0;
            chars.push(c);
        }));
        fixNeighbours(chars);
        return { chars, cost: win.total, size: win.size };
    }

    function fixNeighbours(chars) {
        chars.forEach((c, i) => {
            const prev = chars[i - 1], next = chars[i + 1];
            const num = (o) => o && (DIGITS.has(o.ch) || o.ch === ")" || o.ch === "(");
            if ((c.ch === "x" || c.ch === "X") && !c.sup && num(prev) && num(next) && !next.sup) c.ch = "×";
            if (c.ch === "·" && !(num(prev) && num(next))) c.ch = ".";
        });
    }

    /* ---------------- Metne dökme ---------------- */
    const SUPMAP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "n": "ⁿ", "x": "ˣ", "i": "ⁱ", "+": "⁺" };
    function compose(chars) {
        let out = "", close = -1;
        chars.forEach((c, i) => {
            if (c.space) out += " ";
            out += c.sup ? SUPMAP[c.ch] || c.ch : c.ch;
            if (c.ch === "√" && c.root) {
                const inside = chars.slice(i + 1).filter((o) => o.b.cx < c.root.to + 0.15 * c.b.h);
                if (inside.length && !inside.every((o) => DIGITS.has(o.ch)) && inside.length > 1) { out += "("; close = i + inside.length; }
            }
            if (i === close) out += ")";
        });
        return out;
    }

    /**
     * strokes: [[{x,y}, ...], ...]
     * → [{ text, chars:[{ ch, alts, strokes:[index], space, sup }], strokes:[index], x0, x1, base, size, cost }]
     */
    function recognize(strokes) {
        const items = strokes.map((s, i) => ({ s, i, b: bbox([s]) })).filter((it) => it.s.length);
        if (!items.length) return [];
        const out = [];
        splitLines(items).forEach((line) => {
            const tall = line.map((i) => i.b.h).filter((h, _, a) => h > 0.4 * Math.max(...a));
            const maxW = Math.max(...line.map((i) => i.b.w));
            // Yalnızca "-" veya "." varsa satır yüksekliğini genişlikten tahmin et
            const H = Math.max(quantile(tall, 0.7), maxW > 6 * Math.max(...tall) ? maxW * 1.6 : 0, 12);
            const blobs = toBlobs(line, H);
            const bottoms = blobs.filter((bl) => bl.b.h > 0.4 * H).map((bl) => bl.b.y1);
            const base = bottoms.length ? quantile(bottoms, 0.45) : quantile(blobs.map((bl) => bl.b.y1), 0.5) + 0.4 * H;
            splitBy(blobs, 1.9 * H).forEach((run) => {
                const r = decodeRun(run, H, base);
                if (!r) return;
                out.push({
                    text: compose(r.chars), chars: r.chars, cost: r.cost, base, size: r.size,
                    strokes: r.chars.flatMap((c) => c.strokes),
                    x0: Math.min(...run.map((bl) => bl.b.x0)), x1: Math.max(...run.map((bl) => (bl.root ? bl.root.to : bl.b.x1))),
                });
            });
        });
        return out;
    }

    return { recognize, compose, learn, canLearn, setSamples, getSamples: () => samples, bbox, _templates: T, _parseStroke: parseStroke, _match: (s) => match(toCloud(s)) };
})();
if (typeof module !== "undefined") module.exports = Recognizer;
