/*
 * Madam Notes - düzenleme motoru: yazılmış metindeki sembolleri, sayıları ve yazımı düzeltir.
 * Tidy.run(metin, { symbols, numbers, calc, writing }) → düzenlenmiş metin. Tüm kurallar varsayılan olarak açıktır.
 * Kurallar temkinlidir: emin olunamayan sayı (öğrenci no, posta kodu...) ve bağlantı/kod parçalarına dokunulmaz.
 */
const Tidy = (function () {
    "use strict";

    const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "+": "⁺", "n": "ⁿ", "x": "ˣ", "i": "ⁱ" };
    const UNSUP = Object.fromEntries(Object.entries(SUP).map(([k, v]) => [v, k]));
    const SUPS = Object.values(SUP).join("");
    const SUB = "₀₁₂₃₄₅₆₇₈₉";

    const upper = (s) => s.toLocaleUpperCase("tr");
    const toSup = (s) => [...s].map((c) => SUP[c] || c).join("");

    /* ---------------- Dokunulmayacak parçalar ---------------- */
    const PROTECT = new RegExp([
        "`[^`]*`",
        "https?:\\/\\/\\S+",
        "[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+",
        "[A-Za-z]:\\\\\\S*",
        "(?<![\\wçğıöşü])[\\w-]+(?:\\.[\\w-]+)*\\.(?:com|net|org|edu|gov|io|dev|app|tr|txt|pdf|docx?|xlsx?|pptx?|png|jpe?g|svg|zip|html?|css|js|json|py|java|cpp|cs|md|exe)(?![\\wçğıöşü])(?:\\/\\S*)?",
    ].join("|"), "giu");

    /* ---------------- Hesap: "12 + 5 =" → 17 ---------------- */
    function toNumber(s) {
        if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return parseFloat(s.replace(/\./g, "").replace(",", "."));
        if (/^\d+([.,]\d+)?$/.test(s)) return parseFloat(s.replace(",", "."));
        return NaN;
    }

    function group(intPart) { return intPart.replace(/\B(?=(\d{3})+$)/g, "."); }

    function formatNumber(v) {
        const r = Number(v.toPrecision(10));
        if (!isFinite(r) || Math.abs(r) >= 1e15 || (r !== 0 && Math.abs(r) < 1e-6)) return null;
        const [i, d] = r.toFixed(10).replace(/0+$/, "").split(".");
        const neg = i.startsWith("-");
        const digits = neg ? i.slice(1) : i;
        return (neg ? "−" : "") + (digits.length >= 5 ? group(digits) : digits) + (d ? "," + d : "");
    }

    /** İfadeyi hesaplar; geçersizse null. eval kullanmaz. */
    function evaluate(src) {
        const s = src.replace(new RegExp(`[${SUPS}]+`, "g"), (m) => "^(" + [...m].map((c) => UNSUP[c]).join("") + ")")
            .replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "(3.141592653589793)");
        const tokens = s.match(/\d+(?:[.,]\d+)*|[-+*/^()%√]|\S/g) || [];
        let p = 0;
        const fail = () => { throw new Error("ifade"); };
        function sum() {
            let v = product();
            while (tokens[p] === "+" || tokens[p] === "-") v = tokens[p++] === "+" ? v + product() : v - product();
            return v;
        }
        function product() {
            let v = unary();
            for (;;) {
                if (tokens[p] === "*") { p++; v *= unary(); }
                else if (tokens[p] === "/") { p++; v /= unary(); }
                else if (tokens[p] === "(" || tokens[p] === "√") v *= power();
                else return v;
            }
        }
        function unary() {
            if (tokens[p] === "-") { p++; return -unary(); }
            if (tokens[p] === "+") { p++; return unary(); }
            return power();
        }
        function power() {
            const base = atom();
            if (tokens[p] === "^") { p++; return Math.pow(base, unary()); }
            return base;
        }
        function atom() {
            const t = tokens[p++];
            if (t === "(") { const v = sum(); if (tokens[p++] !== ")") fail(); return v; }
            if (t === "√") return Math.sqrt(atom());
            if (t === "%") return atom() / 100;
            // Pi yerine konan uzun ondalık sayı binlik kuralına takılmasın
            const v = t === "3.141592653589793" ? Math.PI : t === undefined ? NaN : toNumber(t);
            if (isNaN(v)) fail();
            if (tokens[p] === "%") { p++; return v / 100; }
            return v;
        }
        try {
            const v = sum();
            return p === tokens.length && isFinite(v) ? v : null;
        } catch (e) { return null; }
    }

    /* ---------------- Semboller ---------------- */
    const FORMULAS = ["H2O", "H2O2", "CO2", "O2", "O3", "N2", "H2", "H2SO4", "HNO3", "NH3", "CH4", "CaCO3", "Na2CO3", "NaHCO3", "C6H12O6", "SO2", "SO3", "NO2", "Fe2O3", "Al2O3"];
    const FORMULA_RE = new RegExp(`(?<![\\p{L}\\d])(${FORMULAS.sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\d])`, "gu");

    function symbols(s) {
        s = s.replace(/<->/g, "↔").replace(/<=>/g, "⇔").replace(/->/g, "→").replace(/<-(?![\d-])/g, "←").replace(/=>/g, "⇒")
            .replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/!=/g, "≠").replace(/~=/g, "≈").replace(/\+\/?-(?=\s?[\d(])/g, "±")
            .replace(/(?<!\.)\.\.\.(?!\.)/g, "…");
        s = s.replace(/(?<![\p{L}])(?:sqrt|karekök)\s?\(([^()]+)\)/giu, (m, a) => (/^(\d+([.,]\d+)?|\p{L})$/u.test(a.trim()) ? "√" + a.trim() : `√(${a.trim()})`));
        s = s.replace(/(?<=[\p{L}\d)\]])\^(?:\(([-+]?[\dnxi]+)\)|\{([-+]?[\dnxi]+)\}|(-?\d+|[nxi])(?![\p{L}\d]))/gu, (m, a, b, c) => toSup(a || b || c));
        // Pi: yalnızca bir sayının/işlemin yanındaysa
        s = s.replace(/(?<=\d\s?|[*×·/=+(√]\s?)pi(?![\p{L}])|(?<![\p{L}])pi(?=\s?[*×·/^²])/giu, "π");
        s = s.replace(/(\d)(\s?)[xX]\2(?=\d)/g, (m, d, sp, i, all) => (d === "0" && !/\d/.test(all[i - 1] || "") ? m : `${d} × `));
        s = s.replace(/(?<=\d)\s*\*\s*(?=[\p{L}\d(√π%])|(?<=[)\d²³π])\s*\*\s*(?=[\d(√])/gu, " × ");
        s = s.replace(/(?<=\d)\s*derece(?:\s+[cC])?(?![\p{L}])/gu, (m) => (/c$/i.test(m) ? " °C" : "°"));
        return s.replace(FORMULA_RE, (m) => m.replace(/\d/g, (d) => SUB[d]));
    }

    /* ---------------- Sayılar ---------------- */
    const UNITS = { kg: "kg", gr: "gr", mg: "mg", km: "km", m: "m", cm: "cm", mm: "mm", lt: "lt", ml: "ml", sn: "sn", dk: "dk", ms: "ms", gb: "GB", mb: "MB", tb: "TB", kb: "KB", tl: "TL", usd: "USD", eur: "EUR", kw: "kW", kwh: "kWh", hz: "Hz", khz: "kHz", mhz: "MHz", ghz: "GHz" };
    const UNIT_RE = new RegExp(`(?<![\\p{L}\\d])(\\d+(?:[.,]\\d+)*)\\s?(${Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\d(])`, "giu");
    const COUNTED = "TL|USD|EUR|lira|dolar|euro|kişi|adet|tane|km|kg|gr|mg|m|cm|mm|lt|ml|KB|MB|GB|TB|₺|€|\\$";

    function numbers(s, math) {
        // Telefon
        s = s.replace(/(?<![\d.,])(\+90|0)[\s-]?\(?(5\d{2})\)?[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})(?![\d.,]\d|\d)/g, (m, p, a, b, c, d) => (p === "0" ? "0" + a : "+90 " + a) + ` ${b} ${c} ${d}`);
        // Tarih (gün.ay.yıl)
        s = s.replace(/(?<![\d./-])(\d{1,2})([./-])(\d{1,2})\2(\d{4})(?![\d/-])/g, (m, d, sep, mo, y) =>
            (+d >= 1 && +d <= 31 && +mo >= 1 && +mo <= 12 ? `${d.padStart(2, "0")}.${mo.padStart(2, "0")}.${y}` : m));
        // Saat
        s = s.replace(/(saat(?:i|leri|ler)?\s+)(\d{1,2})[.:](\d{2})(?![\d.:])/giu, (m, a, h, mi) => (+h < 24 && +mi < 60 ? `${a}${h.padStart(2, "0")}:${mi}` : m));
        // Birim ve yüzde
        s = s.replace(UNIT_RE, (m, n, u) => {
            const key = u.toLowerCase();
            // Harf büyüklüğü anlam taşır: "5M" metre değildir
            return key.length === 1 && u !== key ? m : `${n} ${UNITS[key]}`;
        });
        s = s.replace(/(?<![\d.,%])(\d+(?:[.,]\d+)?)\s?%(?!\s?[\d(])/g, "%$1");
        // Binlik ayırma: yalnızca miktar olduğu belli olan sayılar
        s = s.replace(new RegExp(`(?<![\\d.,\\p{L}+])([1-9]\\d{4,11})(?![\\d\\p{L}]|[.,]\\d{3})(?=(\\s?(?:${COUNTED})(?![\\p{L}]))?)`, "gu"), (m, n, unit) =>
            (unit || math || /000$/.test(n) ? group(n) : m));
        return s;
    }

    /* ---------------- İşlem aralıkları ---------------- */
    const FUNCS = /(?<![\p{L}])(?:sin|cos|tan|cot|log|ln|lim|pi|sqrt|karekök)(?![\p{L}])/giu;
    function isMath(s) {
        return /[+=×÷*/√^≤≥≠≈±<>−]/.test(s) && /[\d\p{L}]/u.test(s) && !/\p{L}{2,}/u.test(s.replace(FUNCS, ""));
    }

    const LEFT = `(?<=(?:[\\d)\\]%π°${SUPS}${SUB}]|(?<![\\p{L}])\\p{L}))`;
    const RIGHT = "(?=[\\d(√π%]|\\p{L}(?![\\p{L}]))";
    function spacing(s, math) {
        s = s.replace(new RegExp(`${LEFT}(\\s*)([+=×÷≤≥≠≈±])(\\s*)${RIGHT}`, "gu"), (m, a, op, b) => (math || !a === !b ? ` ${op} ` : m));
        s = s.replace(new RegExp(`${LEFT}\\s*([=≤≥≠≈])\\s*(?=[-−]\\s?[\\d\\p{L}(])`, "gu"), " $1 ");
        // Kısa çizgi tarih/aralık da olabilir: yalnızca satırın işlem olduğu kesinse eksi yap
        if (math && !/\d-\d+-\d/.test(s)) s = s.replace(new RegExp(`${LEFT}\\s*[-−]\\s*${RIGHT}`, "gu"), " − ").replace(/(^|[=(×÷+≤≥≠≈±]\s?)-(?=[\d\p{L}(])/gu, "$1−");
        return s;
    }

    function calculate(s) {
        const m = s.match(/^((?:.*:\s*)?)([^:=]*\d[^:=]*?)\s*=\s*$/u);
        if (!m || !new RegExp(`[-−+×÷*/^√%${SUPS}]`).test(m[2])) return s;
        const v = evaluate(m[2].trim());
        const out = v === null ? null : formatNumber(v);
        return out === null ? s : `${m[1]}${m[2].trim()} = ${out}`;
    }

    /* ---------------- Yazım ---------------- */
    // Sonuna ek alabilenler (birşeyi → bir şeyi)
    const STEMS = { "hiçbirşey": "hiçbir şey", "birşey": "bir şey", "herşey": "her şey", "herkez": "herkes", "süpriz": "sürpriz", "orjinal": "orijinal", "laboratuar": "laboratuvar", "şöför": "şoför", "ünvan": "unvan", "yanlız": "yalnız", "yalnış": "yanlış", "klavuz": "kılavuz", "insiyatif": "inisiyatif", "entellektüel": "entelektüel", "muhattap": "muhatap" };
    const WORDS = { "yada": "ya da", "şuan": "şu an", "tabiki": "tabii ki", "tabi ki": "tabii ki", "hergün": "her gün", "herzaman": "her zaman", "birsürü": "bir sürü", "hiç bir": "hiçbir", "bir çok": "birçok", "bir kaç": "birkaç", "pekçok": "pek çok", "arasıra": "ara sıra", "peşpeşe": "peş peşe", "ard arda": "art arda", "çünki": "çünkü", "malesef": "maalesef", "aferim": "aferin", "meyva": "meyve", "bugünki": "bugünkü", "egsoz": "egzoz" };
    const typoRe = (o, tail) => new RegExp(`(?<![\\p{L}])(${Object.keys(o).join("|")})${tail}`, "giu");
    const STEM_RE = typoRe(STEMS, "(?=\\p{L}*)");
    const WORD_RE = typoRe(WORDS, "(?![\\p{L}])");
    const ABBR = new Set(["vb", "vs", "vd", "örn", "bkz", "dr", "prof", "doç", "av", "sn", "no", "s", "yy", "çev", "mad", "cad", "sok", "mah", "tel", "ör", "yrd", "öğr", "gör", "yak"]);

    function fixTypos(s) {
        const fix = (o) => (m) => {
            const r = o[m.toLocaleLowerCase("tr").replace(/\s+/g, " ")];
            return !r ? m : m[0] === m[0].toLocaleLowerCase("tr") ? r : upper(r[0]) + r.slice(1);
        };
        return s.replace(STEM_RE, fix(STEMS)).replace(WORD_RE, fix(WORDS));
    }

    function writing(s, math) {
        s = s.replace(/(\S)[ \t]{2,}/g, "$1 ").replace(/\s+$/, "");
        s = s.replace(/(?<=\S) +([,;!?]+(?=\s|$|\p{L})|[.:](?=\s|$))/gu, "$1");
        s = s.replace(/(?<=[\p{L}\d)])([,;])(?=\p{L})/gu, "$1 ").replace(/(?<=\p{L})([!?])(?=\p{L})/gu, "$1 ");
        s = s.replace(/(?<=\p{Ll}{2})\.(?=\p{L}{2,}(?![\p{L}(.]))/gu, ". ");
        if (math) return s;
        s = fixTypos(s);
        s = s.replace(/^(\s*(?:[•☐☑]\s+)?["“(]?)(\p{Ll})(\p{L}*)(?=(\s*[=(])?)/u, (m, pre, c, rest, eq) =>
            (eq || /\p{Lu}/u.test(rest) || (!rest && c !== "o") ? m : pre + upper(c) + rest));
        return s.replace(/([\p{L}\d]+|[)"”])([.!?]+)(\s+)(\p{Ll})(?=(\p{L}*))/gu, (m, w, p, sp, c, rest) => {
            const dot = /^\.+$/.test(p);
            if (dot && (/^\d+$/.test(w) || ABBR.has(w.toLocaleLowerCase("tr")))) return m;
            return /\p{Lu}/u.test(rest) ? m : w + p + sp + upper(c);
        });
    }

    function lists(s) {
        return s.replace(/^(\s*)(?:[-*•]\s+)?\[\s?\]\s*(?=\S)/, "$1☐ ").replace(/^(\s*)(?:[-*•]\s+)?\[[xX✓]\]\s*(?=\S)/, "$1☑ ")
            .replace(/^(\s*)[-*]\s+(?=\p{L})/u, "$1• ").replace(/^(\s*)(\d{1,2})\)\s*(\p{L})/u, (m, a, n, c) => `${a}${n}. ${upper(c)}`);
    }

    function line(src, o) {
        const kept = [];
        let s = src.replace(/[\uE000-\uF8FF]/g, "").replace(PROTECT, (m) => { kept.push(m); return String.fromCharCode(0xE000 + kept.length - 1); });
        if (o.writing) s = lists(s);
        if (o.symbols) s = symbols(s);
        const math = isMath(s);
        if (o.numbers) s = numbers(s, math);
        if (o.symbols) s = spacing(s, math);
        if (o.calc) s = calculate(s);
        if (o.writing) s = writing(s, math);
        return s.replace(/[\uE000-\uF8FF]/g, (c) => kept[c.charCodeAt(0) - 0xE000]);
    }

    function run(text, opts) {
        const o = Object.assign({ symbols: true, numbers: true, calc: true, writing: true }, opts);
        const out = text.split("\n").map((l) => line(l, o)).join("\n");
        return o.writing ? out.replace(/\n{4,}/g, "\n\n\n") : out;
    }

    return { run, evaluate, toSup };
})();
if (typeof module !== "undefined") module.exports = Tidy;
