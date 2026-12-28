// Run: node --test tests/recognizer.test.js   (VERBOSE=1 prints every misread line)
// Writes lines with distorted glyphs (slant, wobble, uneven size/spacing) and measures character accuracy.
const test = require("node:test");
const assert = require("node:assert");
const R = require("../js/recognizer.js");

const MARKS = {
    "i": ["ı", [[1, 22]]], "İ": ["I", [[1, -18]]], "ö": ["o", [[10, 22], [32, 22]]], "ü": ["u", [[10, 22], [32, 22]]],
    "ğ": ["g", [[8, 24, 20, 32, 34, 24]]], "ç": ["c", [[24, 108, 20, 124]]], "ş": ["s", [[18, 108, 14, 124]]],
    "Ö": ["O", [[26, -18], [54, -18]]], "Ü": ["U", [[18, -18], [40, -18]]], "Ç": ["C", [[34, 108, 28, 126]]], "Ş": ["S", [[28, 108, 22, 126]]],
    "!": [null, [[2, 98]], [[2, 0, 2, 72]]], ".": [null, [[2, 98]]], ",": [null, [[6, 92, 0, 114]]], ":": [null, [[2, 55], [2, 98]]],
    "-": [null, [[0, 58, 40, 58]]], "÷": [null, [[24, 32], [24, 84]], [[0, 58, 48, 58]]],
};
const SUP = { "²": "2", "³": "3", "ⁿ": "n" };

function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
const toPoints = (a) => { const o = []; for (let i = 0; i < a.length; i += 2) o.push({ x: a[i], y: a[i + 1] }); return o.length > 1 ? o : [o[0], { x: o[0].x + 3, y: o[0].y + 3 }]; };

function glyph(ch, r) {
    const pick = (c) => { const v = R._templates[c]; return v[Math.floor(r() * v.length)].split("|").map(R._parseStroke); };
    if (SUP[ch]) return pick(SUP[ch]).map((s) => s.map((p) => ({ x: p.x * 0.5, y: p.y * 0.5 - 22 })));
    if (MARKS[ch]) return [...(MARKS[ch][0] ? pick(MARKS[ch][0]) : []), ...(MARKS[ch][2] || []).map(toPoints), ...MARKS[ch][1].map(toPoints)];
    return pick(ch);
}

function write(text, seed, noise, scale = 0.7) {
    const r = rng(seed), n = () => (r() - 0.5) * 2;
    const slant = n() * 0.18 * noise, out = [];
    let x = 50;
    for (const ch of text) {
        if (ch === " ") { x += 45 + r() * 15; continue; }
        const g = glyph(ch, r), b = R.bbox(g);
        const sx = 1 + n() * 0.15 * noise, sy = 1 + n() * 0.1 * noise, dy = n() * 5 * noise, rot = n() * 0.08 * noise;
        const phase = r() * 6, amp = 3 * noise;
        g.forEach((s) => out.push(s.map((p) => {
            let px = (p.x - b.x0) * sx, py = 100 + (p.y - 100) * sy;
            px += amp * Math.sin(py / 22 + phase) - slant * (py - 100) - rot * (py - 100);
            py += amp * Math.cos(px / 18 + phase) + dy;
            return { x: (x + px + n() * 0.6 * noise) * scale, y: (100 + py + n() * 0.6 * noise) * scale };
        })));
        x += b.w * sx + 13 + r() * 7;
    }
    return out;
}

function edits(a, b) {
    const d = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) {
        let prev = d[0]; d[0] = i;
        for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
    }
    return d[b.length];
}

const LINES = ["12+5=17", "3x+7=22", "2024", "x²+y²=25", "48÷6=8", "a≤b", "100-36=64", "merhaba", "yarın sınav var", "kitap oku", "Ders notu", "süt ve ekmek", "çok güzel", "ağaç", "Ankara", "fizik ödevi", "5 kg elma", "saat 14:30", "Toplam: 360", "nasılsın?", "su ver", "evet, geldim."];

function accuracy(noise) {
    let bad = 0, total = 0;
    LINES.forEach((line, i) => {
        for (let k = 1; k <= 6; k++) {
            const got = R.recognize(write(line, i * 100 + k * 7919, noise)).map((l) => l.text).join(" ");
            const e = edits(got, line);
            bad += e; total += line.length;
            if (e && process.env.VERBOSE) console.log(`${noise}  ${line}  =>  ${got}`);
        }
    });
    return 1 - bad / total;
}

for (const [noise, min] of [[0.3, 0.97], [1, 0.9]]) {
    test(`line accuracy at noise ${noise}`, (t) => {
        const a = accuracy(noise);
        t.diagnostic(`accuracy ${(a * 100).toFixed(1)}%`);
        assert.ok(a >= min, `accuracy ${a}`);
    });
}

test("separate lines come out in reading order", () => {
    const a = write("12+5", 3, 0.3), b = write("elma", 4, 0.3).map((s) => s.map((p) => ({ x: p.x, y: p.y + 140 })));
    assert.deepStrictEqual(R.recognize([...b, ...a]).map((l) => l.text), ["12+5", "elma"]);
});

test("root covering its content", () => {
    const root = [{ x: 0, y: 60 }, { x: 10, y: 52 }, { x: 24, y: 100 }, { x: 44, y: -8 }, { x: 170, y: -8 }];
    const inside = write("16", 5, 0.2, 1).map((s) => s.map((p) => ({ x: p.x + 5, y: p.y - 100 })));
    assert.strictEqual(R.recognize([root, ...inside]).map((l) => l.text).join(), "√16");
});

test("empty and degenerate input", () => {
    assert.deepStrictEqual(R.recognize([]), []);
    assert.doesNotThrow(() => R.recognize([[{ x: 5, y: 5 }]]));
});

test("learning stores and caps samples", () => {
    R.setSamples({});
    for (let i = 0; i < 12; i++) assert.ok(R.learn("ü", write("ü", i + 1, 0.5)));
    assert.strictEqual(R.getSamples()["u"].length, 8);
    R.setSamples({});
});
