# Madam Notes

Sayıları, yazıları ve sembolleri tanıyıp düzgün hâle getiren not uygulaması (PWA). Diğer Madam uygulamalarıyla aynı kabuğu kullanır.
Kurulum veya derleme adımı yoktur; saf HTML/CSS/JS'dir. Notlar yalnızca tarayıcıda saklanır, hiçbir yere gönderilmez.

- **Yazı:** Klavyeyle not. Akıllı mod, Enter'a basınca satırı düzenler: `12+5=` → `12 + 5 = 17`, `x^2` → `x²`, `5kg` → `5 kg`, `herkez` → `Herkes`.
- **El yazısı:** Kalem, parmak veya fareyle not. Akıllı mod, kısa bir duraklamadan sonra yazıyı tanıyıp düzgün yazıya çevirir. **Seç** aracıyla kare içine alınanlar taşınır, büyütülür, küçültülür.
- **Yazımı öğret:** Tanıma, örnek verdikçe ve yanlışları düzelttikçe kullanıcının yazısına uyum sağlar.

## Yerelde çalıştırma

Windows'ta `Madam Notes.bat` dosyasına çift tıkla (Node.js gerekir). Ya da:

```bash
node serve.js
# tarayıcıda: http://localhost:8321
```

Notlar adrese bağlı saklanır; port değişirse eski notlar görünmez.

(Service worker `file://` üzerinden çalışmaz; bir sunucuyla aç.)

## Dosya yapısı

| Dosya | Görevi |
|---|---|
| `index.html` | Uygulama kabuğu (sol menü, mobil üst/alt menü) |
| `css/style.css` | Tasarım (açık/koyu tema) |
| `js/tidy.js` | Metin düzenleme motoru: semboller, sayılar, hesaplama, yazım |
| `js/recognizer.js` | El yazısı tanıyıcı: satır/kelime/karakter ayırma, şablon eşleştirme, öğrenme |
| `js/ink.js` | El yazısı tuvali: kalem, silgi, seçme, geri al, akıllı mod |
| `js/store.js` | Notlar (IndexedDB), ayarlar (localStorage), yedekleme |
| `js/export.js` | TXT ve PDF olarak indirme |
| `js/app.js` | Yönlendirme, sayfalar, not düzenleyici |
| `tests/` | Düzenleme ve tanıma testleri |
| `sw.js`, `manifest.json`, `icons/` | PWA |

## Test

```bash
node --test
```

## Bilinen sınırlar

- El yazısında harfler ayrı yazılmalıdır; bitişik (el yazısı) harfler okunmaz.
- Kesirler (alt alta) ve matrisler tanınmaz; `a/b` biçiminde yazılmalıdır.

Ayarlar `madamnt_*` anahtarlarıyla, önbellek `madam-nt-*` adıyla saklanır; diğer Madam uygulamalarıyla aynı alan adında yayınlansa da karışmaz.
Dosyaları değiştirdikten sonra `sw.js` içindeki `CACHE_NAME` sürümünü artır.
