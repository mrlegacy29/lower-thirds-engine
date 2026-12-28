/* Makes the tutorial (Help, Tutorial) out of tools/tutorial/: one page with everything in it, so it works offline.

     node tools/build-tutorial.js                 overlays/tutorial/index.html, the one in the app
     node tools/build-tutorial.js --page <file>   the same as a page of its own, for a browser (letters from Google Fonts)

   The verses come from the app's own King James Bible, the letters from lt.html. test/tutorial_test.js fails when the
   page in overlays/ isn't what this makes: change tools/tutorial/, never the page. */
"use strict";
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = path.join(__dirname, ".."), SRC = path.join(__dirname, "tutorial"), OUT = path.join(ROOT, "overlays", "tutorial", "index.html");
const read = (f) => fs.readFileSync(path.join(SRC, f), "utf8").replace(/\r\n/g, "\n");

const BOOKS = { Genesis: "GEN", Joshua: "JOS", Psalm: "PSA", Proverbs: "PRO", Isaiah: "ISA", Jeremiah: "JER", Matthew: "MAT", John: "JHN", Romans: "ROM", "1 Corinthians": "1CO", "2 Corinthians": "2CO", Galatians: "GAL", Ephesians: "EPH", Philippians: "PHP", Hebrews: "HEB", James: "JAS", "1 Peter": "1PE", "1 John": "1JN" };
const VERSES = "Genesis 1:1|Joshua 1:9|Psalm 23:1|Psalm 46:1|Psalm 46:10|Psalm 100:1|Proverbs 3:5|Isaiah 40:31|Jeremiah 29:11|Matthew 11:28|John 1:1|John 3:16|John 14:6|Romans 5:8|Romans 8:28|1 Corinthians 13:4|2 Corinthians 5:17|Galatians 5:22|Ephesians 2:8|Philippians 4:6|Philippians 4:13|Hebrews 11:1|James 1:2|1 Peter 5:7|1 John 4:8|1 John 1:9".split("|");
function verses() {
  const b = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, "looks", "bibles", "kjv.json.gz"))).toString("utf8")).books, out = {};
  VERSES.forEach((r) => {
    const m = /^(.+) (\d+):(\d+)$/.exec(r), code = BOOKS[m[1]], k = b[code] ? code : Object.keys(b).find((q) => q.toUpperCase().startsWith(code)), t = k && b[k][m[2] - 1][m[3] - 1];
    if (!t) throw new Error("no such verse: " + r);
    out[r] = String(t).replace(/[[\]\u00b6]/g, "").replace(/\s+/g, " ").trim();
  });
  return out;
}
const picture = (n) => "data:image/webp;base64," + fs.readFileSync(path.join(SRC, "pictures", (n === "frame" ? "frame-baseline-navy--gold" : n) + ".webp")).toString("base64");
const ascii = (s) => s.replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
// the app's own letters: Archivo is inside lt.html, Lora is one of the fonts the app serves
function letters() {
  const m = /@font-face\{font-family:"LTE Archivo";[\s\S]*?\}/.exec(fs.readFileSync(path.join(ROOT, "lt.html"), "utf8"));
  if (!m) throw new Error("LTE Archivo is no longer in lt.html");
  return "<style>\n" + m[0].replace(/\r?\n\s*/g, "") + '\n@font-face{font-family:Lora;font-weight:400 700;font-display:swap;src:url(/fonts/lora.400-700.woff2) format("woff2")}\n</style>\n';
}
const WEB = '<meta name="claude:search" content="Hands-on tutorial for Lower Thirds Engine, the graphics app for church services. A practice copy of the Shows and Builder pages with guided lessons: putting slides on air, F1 and F2, scriptures, templates, Take to air, lighting cues, ProPresenter and OBS. Also what not to do, features to try, and a service day checklist.">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@400..800&family=Lora:wght@500&display=swap">\n';

function make(o) {
  const data = read("data.js").replace("{/*VERSES*/}", () => ascii(JSON.stringify(verses(), null, 1))).replace(/\{\{([\w-]+)\}\}/g, (_m, n) => picture(n));
  let js = read("app.js").replace("{\n", () => '{\n"use strict";\n'); const i = js.indexOf("const D=document");
  js = js.slice(0, i) + data + js.slice(i) + read("coach.js") + read("pages.js");
  new (require("vm").Script)(js, { filename: "tutorial" });      // a mistake in it stops here, not in the app
  return '<!DOCTYPE html>\n<html lang="en" data-theme="dark">\n<head>\n<meta charset="utf-8">\n<title>Lower Thirds Engine tutorial</title>\n<meta name="viewport" content="width=device-width,initial-scale=1">\n' +
    (o && o.page ? WEB : letters()) + "<style>\n" + read("style.css") + "</style>\n</head>\n<body>\n" + read("body.html") + "<script>\n" + js + "</script>\n</body>\n</html>\n";
}
module.exports = { make, OUT };
if (require.main === module) {
  const at = process.argv.indexOf("--page"), page = at > 0, f = page ? path.resolve(process.argv[at + 1] || "tutorial.html") : OUT, t = make({ page });
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); console.log(f + ", " + Math.round(t.length / 1024) + " KB");
}
