// Local static server for Madam Notes (no packages). Run: node serve.js [--no-open]
// Keep the port fixed: the browser stores notes per address, so another port would show an empty app.
const http = require("http"), fs = require("fs"), path = require("path"), { exec } = require("child_process");

const PORT = 8321, ROOT = __dirname, URL_ = `http://localhost:${PORT}/`;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const openBrowser = () => { if (!process.argv.includes("--no-open")) exec(`start "" "${URL_}"`); };

const server = http.createServer((req, res) => {
    let file;
    try { file = path.join(ROOT, decodeURIComponent(req.url.split("?")[0])); } catch (e) { res.writeHead(400).end(); return; }
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    if (file.endsWith(path.sep)) file = path.join(file, "index.html");
    fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404).end("404"); return; }
        const type = MIME[path.extname(file)] || "application/octet-stream";
        res.writeHead(200, { "Content-Type": /text|json/.test(type) ? type + "; charset=utf-8" : type, "Cache-Control": "no-cache" });
        res.end(data);
    });
});

server.on("error", (e) => {
    if (e.code !== "EADDRINUSE") { console.error(e.message); process.exit(1); }
    // Port busy: open the browser only if it is really our app
    http.get(URL_, (r) => {
        let body = "";
        r.on("data", (d) => (body += d)).on("end", () => {
            if (body.includes("<title>Madam Notes</title>")) { console.log("Madam Notes zaten calisiyor."); openBrowser(); }
            else { console.error(`${PORT} portunu baska bir program kullaniyor.`); process.exitCode = 1; }
        });
    }).on("error", () => { console.error(`${PORT} portu kullanilamiyor.`); process.exitCode = 1; });
});
server.listen(PORT, "localhost", () => {
    console.log(`Madam Notes calisiyor: ${URL_}\nKapatmak icin bu pencereyi kapat.`);
    openBrowser();
});
