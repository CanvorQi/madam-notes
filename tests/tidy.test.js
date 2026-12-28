// Run: node --test tests/tidy.test.js
const test = require("node:test");
const assert = require("node:assert");
const Tidy = require("../js/tidy.js");

const CASES = {
    // calculation
    "12+5=": "12 + 5 = 17",
    "10-3*2=": "10 − 3 × 2 = 4",
    "toplam: 1.250,50+100=": "Toplam: 1.250,50 + 100 = 1350,5",
    "(2+3)^2=": "(2 + 3)² = 25",
    "sqrt(16)+1=": "√16 + 1 = 5",
    "10/4=": "10/4 = 2,5",
    "-2^2=": "−2² = −4",
    "5/0=": "5/0=",
    "0,1+0,2=": "0,1 + 0,2 = 0,3",
    "200*%18=": "200 × %18 = 36",
    "250000*2=": "250.000 × 2 = 500.000",
    // symbols
    "a -> b": "a → b",
    "x<=5": "x ≤ 5",
    "x<-3": "x<-3",
    "x=-3": "x = −3",
    "2x+3=7": "2x + 3 = 7",
    "x^2+y^2=r^2": "x² + y² = r²",
    "Çevre 2*pi*r": "Çevre 2 × π*r",
    "su H2O formülü": "Su H₂O formülü",
    "3x4 matris": "3 × 4 matris",
    "adres 0x12": "Adres 0x12",
    "hava 25 derece C": "Hava 25 °C",
    // numbers
    "5kg elma": "5 kg elma",
    "8gb ram": "8 GB ram",
    "fiyat 1000000tl": "Fiyat 1.000.000 TL",
    "nüfus 85000000": "Nüfus 85.000.000",
    "numara 261312039": "Numara 261312039",
    "tel 05321234567": "Tel 0532 123 45 67",
    "sınav 3/5/2026": "Sınav 03.05.2026",
    "saat 9.30 ders": "Saat 09:30 ders",
    "50% indirim": "%50 indirim",
    "2024-2025 dönemi": "2024-2025 dönemi",
    // writing
    "ilk cümle.ikinci cümle": "İlk cümle. İkinci cümle",
    "evet. hayır. belki": "Evet. Hayır. Belki",
    "herkez birşeyi biliyor yada bilmiyor": "Herkes bir şeyi biliyor ya da bilmiyor",
    "3. sınıf ve 4. sınıf": "3. sınıf ve 4. sınıf",
    "elma, armut vb. meyveler": "Elma, armut vb. meyveler",
    "merhaba ,nasılsın ?iyi": "Merhaba, nasılsın? İyi",
    "elma,armut": "Elma, armut",
    "- süt al": "• Süt al",
    "[ ] ödev yap": "☐ Ödev yap",
    "[x] ödev yap": "☑ Ödev yap",
    "1) giriş": "1. Giriş",
    // untouched
    "https://a.com/x?a=1&b=2": "https://a.com/x?a=1&b=2",
    "app.js dosyası": "app.js dosyası",
    "`a->b` kodu": "`a->b` kodu",
    "ali@mail.com": "ali@mail.com",
    "C++ dili": "C++ dili",
    "B+ aldım": "B+ aldım",
    "f(x) = 3": "f(x) = 3",
    "iPhone aldım": "iPhone aldım",
    "": "",
};

for (const [input, expected] of Object.entries(CASES)) {
    test(JSON.stringify(input), () => {
        const out = Tidy.run(input);
        assert.strictEqual(out, expected);
        assert.strictEqual(Tidy.run(out), out, "must be idempotent");
    });
}

test("disabled rules leave text alone", () => {
    const off = { symbols: false, numbers: false, calc: false, writing: false };
    assert.strictEqual(Tidy.run("a  ->  b 12+5=", off), "a  ->  b 12+5=");
});
