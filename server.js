#!/usr/bin/env node
/*
 * Test Lab Tracker – self-hosted server.
 * Zero dependencies: runs on Node.js 12 or newer (18+ recommended).
 *
 *   node server.js                         start the app (default http://0.0.0.0:8080)
 *   node server.js --create-engineer-accounts
 *                                          create a login for every engineer in Setup that has none,
 *                                          writes temporary passwords to data/initial-passwords.csv
 *   node server.js --reset-admin           give the "admin" account a new temporary password
 *   node server.js --import <file.json>    one-time import of day entries ([{eng,date,rows}])
 *
 * Environment: PORT (8080), HOST (0.0.0.0), DATA_DIR (./data),
 *              TLS_CERT / TLS_KEY (paths to PEM files → serves HTTPS), SESSION_HOURS (12)
 */
"use strict";
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const ROOT = __dirname;
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
const DB_FILE = path.join(DATA_DIR, "db.json");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const PUBLIC_DIR = path.join(ROOT, "public");
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";
const SESSION_MS = Number(process.env.SESSION_HOURS || 12) * 3600e3;
const TLS = process.env.TLS_CERT && process.env.TLS_KEY;

/* ------------------------------------------------------------------ storage */
fs.mkdirSync(BACKUP_DIR, { recursive: true });
let db;
function loadDb() {
  if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } else {
    const seedCfg = path.join(ROOT, "seed", "config.json");
    db = {
      version: 1,
      config: fs.existsSync(seedCfg) ? JSON.parse(fs.readFileSync(seedCfg, "utf8")) : { planStart: mondayOf(today()), hrsPerDay: 8, engineers: [], categories: [], activities: [], npGroups: [], projects: [] },
      users: [],
      days: {},
    };
  }
  db.users = db.users || []; db.days = db.days || {}; db.version = db.version || 1;
}
let saveTimer = null;
function save(now = false) {
  db.version++;
  clearTimeout(saveTimer);
  const write = () => {
    const tmp = DB_FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);              // atomic replace
    dailyBackup();
  };
  if (now) write(); else saveTimer = setTimeout(write, 150);
}
function dailyBackup() {
  const f = path.join(BACKUP_DIR, `db-${today()}.json`);
  if (!fs.existsSync(f)) {
    fs.copyFileSync(DB_FILE, f);
    const old = fs.readdirSync(BACKUP_DIR).filter(n => /^db-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
    for (const n of old.slice(0, Math.max(0, old.length - 60))) fs.unlinkSync(path.join(BACKUP_DIR, n));   // keep 60 days
  }
}

/* ------------------------------------------------------------------ helpers */
function today() { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; }
function mondayOf(s) { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); }
const isDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T00:00:00Z"));
const str = (v, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = v => (v === null || v === "" || v === undefined ? null : (Number.isFinite(+v) && +v >= 0 && +v < 100000 ? Math.round(+v * 100) / 100 : null));
function tempPassword() { const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return Array.from(crypto.randomBytes(10), b => a[b % a.length]).join(""); }
function hashPassword(pw, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 }).toString("hex");
  return { salt, hash };
}
function checkPassword(user, pw) {
  const { hash } = hashPassword(pw, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(user.hash, "hex"));
}
function passwordProblem(pw) {
  if (typeof pw !== "string" || pw.length < 8) return "Use at least 8 characters.";
  if (pw.length > 200) return "That password is too long.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "Use both letters and numbers.";
  return null;
}
const publicUser = u => ({ id: u.id, username: u.username, name: u.name || u.engineer || u.username, engineer: u.engineer || "", role: u.role, active: u.active !== false, mustChange: !!u.mustChange, lastLogin: u.lastLogin || null, createdAt: u.createdAt });
function makeUser({ username, name, engineer, role, password, mustChange = true }) {
  const { salt, hash } = hashPassword(password);
  return { id: "u" + crypto.randomBytes(6).toString("hex"), username, name: name || engineer || username, engineer: engineer || "", role, salt, hash, mustChange, active: true, createdAt: new Date().toISOString() };
}
const validUsername = u => typeof u === "string" && /^[a-z0-9._-]{3,32}$/.test(u);
const findUser = username => db.users.find(u => u.username === String(username || "").toLowerCase());

/* ------------------------------------------------------------------ CLI */
loadDb();
const argv = process.argv.slice(2);
const PID_FILE = path.join(DATA_DIR, "server.pid");
const serverRunning = () => { try { const pid = +fs.readFileSync(PID_FILE, "utf8"); if (!pid || pid === process.pid) return false; process.kill(pid, 0); return true; } catch (e) { return false; } };
if (argv.length) {
  if (serverRunning()) { console.log("The tracker server is running. Stop it first, run this command, then start it again."); process.exit(1); }
  if (argv[0] === "--reset-admin") {
    let a = findUser("admin"); const pw = tempPassword();
    if (!a) { a = makeUser({ username: "admin", name: "Administrator", role: "admin", password: pw }); db.users.push(a); }
    else Object.assign(a, hashPassword(pw), { mustChange: true, active: true, role: "admin" });
    save(true); console.log(`admin password reset. Temporary password: ${pw}\n(The admin must change it at first login.)`); process.exit(0);
  }
  if (argv[0] === "--create-engineer-accounts") {
    const lines = ["Engineer,Username,Temporary password"];
    for (const eng of db.config.engineers || []) {
      if (db.users.some(u => u.engineer === eng)) continue;
      let base = eng.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "") || "user", un = base, i = 2;
      while (findUser(un)) un = base + i++;
      const pw = tempPassword(); db.users.push(makeUser({ username: un, engineer: eng, role: "engineer", password: pw })); lines.push(`${eng},${un},${pw}`);
    }
    save(true);
    const out = path.join(DATA_DIR, "initial-passwords.csv"); fs.writeFileSync(out, lines.join("\n") + "\n", { mode: 0o600 });
    console.log(`${lines.length - 1} account(s) created. Usernames and temporary passwords: ${out}\nHand them out, then delete that file.`); process.exit(0);
  }
  if (argv[0] === "--import" && argv[1]) {
    const items = JSON.parse(fs.readFileSync(path.resolve(argv[1]), "utf8")); let n = 0, skipped = 0;
    for (const it of items) {
      if (!isDate(it.date) || !it.eng) continue;
      const key = `${it.eng}|${it.date}`;
      if (db.days[key] && !argv.includes("--overwrite")) { skipped++; continue; }
      db.days[key] = { date: it.date, eng: it.eng, rows: cleanRows(it.rows), by: "import", at: new Date().toISOString() }; n++;
    }
    save(true); console.log(`Imported ${n} day(s); skipped ${skipped} that already existed (use --overwrite to replace).`); process.exit(0);
  }
  console.log("Unknown option. See the comment at the top of server.js."); process.exit(1);
}
if (!db.users.some(u => u.role === "admin")) {
  const pw = tempPassword();
  db.users.push(makeUser({ username: "admin", name: "Administrator", role: "admin", password: pw }));
  save(true);
  const f = path.join(DATA_DIR, "INITIAL_ADMIN_PASSWORD.txt");
  fs.writeFileSync(f, `Username: admin\nTemporary password: ${pw}\nYou will be asked to change it at first login. Delete this file afterwards.\n`, { mode: 0o600 });
  console.log(`\nFirst run: created the "admin" account. Temporary password: ${pw}\n(also saved in ${f})\n`);
}
if (!fs.existsSync(DB_FILE)) save(true);

/* ------------------------------------------------------------------ sessions & rate limits */
const sessions = new Map();           // token -> {uid, exp}
const fails = new Map();              // key -> {n, until}
function newSession(uid) { const t = crypto.randomBytes(32).toString("hex"); sessions.set(t, { uid, exp: Date.now() + SESSION_MS }); return t; }
function cookieOf(req, name) { const m = (req.headers.cookie || "").split(/;\s*/).find(c => c.startsWith(name + "=")); return m ? decodeURIComponent(m.slice(name.length + 1)) : null; }
function currentUser(req) {
  const t = cookieOf(req, "ltsid"); if (!t) return null;
  const s = sessions.get(t); if (!s || s.exp < Date.now()) { sessions.delete(t); return null; }
  const u = db.users.find(x => x.id === s.uid && x.active !== false); if (!u) { sessions.delete(t); return null; }
  s.exp = Date.now() + SESSION_MS; return { user: u, token: t };
}
function endSessionsFor(uid, except) { for (const [t, s] of sessions) if (s.uid === uid && t !== except) sessions.delete(t); }
setInterval(() => { const now = Date.now(); for (const [t, s] of sessions) if (s.exp < now) sessions.delete(t); for (const [k, f] of fails) if (f.until < now && f.n === 0) fails.delete(k); }, 600e3).unref();

/* ------------------------------------------------------------------ validation of day entries */
function cleanRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.slice(0, 60).map(r => ({
    id: str(r.id, 20) || crypto.randomBytes(4).toString("hex"),
    type: r.type === "N" ? "N" : "P",
    proj: str(r.proj, 120), act: str(r.act, 160),
    ph: num(r.ph), ah: num(r.ah), pq: num(r.pq), aq: num(r.aq),
    rem: str(r.rem, 1000),
  })).filter(r => r.proj && r.act);
}
function cleanConfig(c) {
  const arr = (a, f) => (Array.isArray(a) ? a.map(f).filter(Boolean) : []);
  const cats = arr(c.categories, x => str(x, 80));
  return {
    planStart: isDate(c.planStart) ? mondayOf(c.planStart) : mondayOf(today()),
    hrsPerDay: Number.isFinite(+c.hrsPerDay) && +c.hrsPerDay > 0 && +c.hrsPerDay <= 24 ? +c.hrsPerDay : 8,
    engineers: [...new Set(arr(c.engineers, x => str(x, 60)))],
    categories: [...new Set(cats)],
    activities: arr(c.activities, a => a && str(a.name, 160) ? { name: str(a.name, 160), cats: arr(a.cats, x => (cats.includes(x) ? x : null)), unit: ["TCs", "Clauses"].includes(a.unit) ? a.unit : "" } : null),
    npGroups: arr(c.npGroups, g => g && str(g.name, 80) ? { name: str(g.name, 80), acts: arr(g.acts, x => str(x, 160)) } : null),
    projects: arr(c.projects, p => p && str(p.name, 120) ? {
      name: str(p.name, 120), cat: str(p.cat, 80), active: p.active !== false, scope: str(p.scope, 500), qty: num(p.qty), unit: str(p.unit, 20),
      effort: num(p.effort), best: num(p.best), avg: num(p.avg), worst: num(p.worst), dep: str(p.dep, 500), start: isDate(p.start) ? p.start : "", end: isDate(p.end) ? p.end : "",
    } : null),
  };
}

/* ------------------------------------------------------------------ http plumbing */
const SEC_HEADERS = {
  "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
function send(res, status, body, extra = {}) {
  const isObj = typeof body !== "string" && !Buffer.isBuffer(body);
  res.writeHead(status, { ...SEC_HEADERS, "Cache-Control": "no-store", "Content-Type": isObj ? "application/json; charset=utf-8" : "text/plain; charset=utf-8", ...extra });
  res.end(isObj ? JSON.stringify(body) : body);
}
const err = (res, status, message) => send(res, status, { error: message });
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > 2e6) { reject(Object.assign(new Error("too large"), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); } catch (e) { reject(Object.assign(new Error("bad json"), { status: 400 })); } });
    req.on("error", reject);
  });
}
function setCookie(res, token, maxAgeSec) {
  return `ltsid=${token}; Path=/; HttpOnly; SameSite=Strict${TLS ? "; Secure" : ""}; Max-Age=${maxAgeSec}`;
}
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/") p = "/index.html";
  const f = path.normalize(path.join(PUBLIC_DIR, p));
  if (!f.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, "Not found");
  res.writeHead(200, { ...SEC_HEADERS, "Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-cache" });
  fs.createReadStream(f).pipe(res);
}

/* ------------------------------------------------------------------ API */
async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  // Every state-changing call must come from the app itself (custom header + SameSite=Strict cookie).
  if (m !== "GET" && req.headers["x-lab-tracker"] !== "1") return err(res, 403, "Request blocked.");

  if (p === "/api/login" && m === "POST") {
    const b = await readJson(req); const un = String(b.username || "").toLowerCase().trim();
    const key = un + "|" + (req.socket.remoteAddress || "");
    const f = fails.get(key);
    if (f && f.until > Date.now()) return err(res, 429, `Too many attempts. Try again in ${Math.ceil((f.until - Date.now()) / 60000)} min.`);
    const u = findUser(un);
    if (!u || u.active === false || !checkPassword(u, String(b.password || ""))) {
      const n = ((f && f.n) || 0) + 1; fails.set(key, { n: n >= 5 ? 0 : n, until: n >= 5 ? Date.now() + 5 * 60e3 : 0 });
      await new Promise(r => setTimeout(r, 400));
      return err(res, 401, "Wrong username or password.");
    }
    fails.delete(key); u.lastLogin = new Date().toISOString(); save();
    const t = newSession(u.id);
    return send(res, 200, { user: publicUser(u) }, { "Set-Cookie": setCookie(res, t, Math.floor(SESSION_MS / 1000)) });
  }
  if (p === "/healthz") return send(res, 200, { ok: true });

  const cur = currentUser(req);
  if (!cur) return err(res, 401, "Please sign in.");
  const me = cur.user, isAdmin = me.role === "admin";

  if (p === "/api/logout" && m === "POST") { sessions.delete(cur.token); return send(res, 200, { ok: true }, { "Set-Cookie": setCookie(res, "", 0) }); }
  if (p === "/api/me" && m === "GET") return send(res, 200, { user: publicUser(me) });
  if (p === "/api/password" && m === "POST") {
    const b = await readJson(req);
    if (!checkPassword(me, String(b.current || ""))) return err(res, 400, "Your current password is wrong.");
    const prob = passwordProblem(b.next); if (prob) return err(res, 400, prob);
    if (b.next === b.current) return err(res, 400, "Choose a password different from the current one.");
    Object.assign(me, hashPassword(b.next), { mustChange: false }); save();
    endSessionsFor(me.id, cur.token);
    return send(res, 200, { user: publicUser(me) });
  }
  if (me.mustChange) return err(res, 403, "Change your temporary password first.");

  if (p === "/api/sync" && m === "GET") {
    const v = Number(url.searchParams.get("v") || 0);
    if (v === db.version) return send(res, 200, { version: db.version, same: true });
    const from = isDate(url.searchParams.get("from")) ? url.searchParams.get("from") : "0000-00-00";
    const days = Object.values(db.days).filter(d => d.date >= from);
    return send(res, 200, { version: db.version, config: db.config, days, me: publicUser(me) });
  }
  if (p === "/api/config" && m === "PUT") {
    if (!isAdmin) return err(res, 403, "Only an admin can change the setup.");
    const b = await readJson(req); db.config = cleanConfig(b.config || {}); save();
    return send(res, 200, { version: db.version, config: db.config });
  }
  let mm;
  if ((mm = p.match(/^\/api\/days\/([^/]+)\/(\d{4}-\d{2}-\d{2})$/)) && m === "PUT") {
    const eng = decodeURIComponent(mm[1]), date = mm[2];
    if (!isDate(date)) return err(res, 400, "Bad date.");
    if (!(db.config.engineers || []).includes(eng)) return err(res, 400, "Unknown engineer.");
    if (!isAdmin && me.engineer !== eng) return err(res, 403, "You can only change your own entries.");
    const b = await readJson(req); const rows = cleanRows(b.rows); const key = `${eng}|${date}`;
    if (rows.length) db.days[key] = { date, eng, rows, by: me.username, at: new Date().toISOString() };
    else delete db.days[key];
    save(); return send(res, 200, { version: db.version, day: db.days[key] || { date, eng, rows: [] } });
  }
  // ---- user administration (admin only)
  if (p.startsWith("/api/users")) {
    if (!isAdmin) return err(res, 403, "Only an admin can manage accounts.");
    if (p === "/api/users" && m === "GET") return send(res, 200, { users: db.users.map(publicUser) });
    if (p === "/api/users" && m === "POST") {
      const b = await readJson(req); const un = String(b.username || "").toLowerCase().trim();
      if (!validUsername(un)) return err(res, 400, "Usernames are 3–32 characters: lowercase letters, numbers, dot, dash or underscore.");
      if (findUser(un)) return err(res, 400, "That username is taken.");
      const role = b.role === "admin" ? "admin" : "engineer";
      const eng = str(b.engineer, 60);
      if (eng && !(db.config.engineers || []).includes(eng)) return err(res, 400, "Pick an engineer from the Setup list.");
      if (role === "engineer" && !eng) return err(res, 400, "An engineer account must be linked to an engineer.");
      if (eng && db.users.some(u => u.engineer === eng && u.active !== false)) return err(res, 400, `${eng} already has an active account.`);
      const pw = tempPassword(); const u = makeUser({ username: un, name: str(b.name, 60) || eng || un, engineer: eng, role, password: pw });
      db.users.push(u); save(); return send(res, 200, { user: publicUser(u), tempPassword: pw });
    }
    if ((mm = p.match(/^\/api\/users\/([a-z0-9]+)(\/reset)?$/))) {
      const u = db.users.find(x => x.id === mm[1]); if (!u) return err(res, 404, "No such account.");
      const otherActiveAdmins = db.users.filter(x => x.id !== u.id && x.role === "admin" && x.active !== false).length;
      if (mm[2] && m === "POST") {
        const pw = tempPassword(); Object.assign(u, hashPassword(pw), { mustChange: true }); endSessionsFor(u.id); save();
        return send(res, 200, { user: publicUser(u), tempPassword: pw });
      }
      if (!mm[2] && m === "PATCH") {
        const b = await readJson(req);
        if ("role" in b) { const r = b.role === "admin" ? "admin" : "engineer"; if (r !== "admin" && u.role === "admin" && !otherActiveAdmins) return err(res, 400, "Keep at least one active admin."); u.role = r; }
        if ("active" in b) { const a = !!b.active; if (!a && u.role === "admin" && !otherActiveAdmins) return err(res, 400, "Keep at least one active admin."); u.active = a; if (!a) endSessionsFor(u.id); }
        if ("engineer" in b) {
          const eng = str(b.engineer, 60);
          if (eng && !(db.config.engineers || []).includes(eng)) return err(res, 400, "Pick an engineer from the Setup list.");
          if (eng && db.users.some(x => x.id !== u.id && x.engineer === eng && x.active !== false)) return err(res, 400, `${eng} already has an active account.`);
          if (!eng && u.role === "engineer") return err(res, 400, "An engineer account must be linked to an engineer.");
          u.engineer = eng;
        }
        if ("name" in b) u.name = str(b.name, 60) || u.name;
        save(); return send(res, 200, { user: publicUser(u) });
      }
    }
  }
  return err(res, 404, "Not found.");
}

const handler = async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/") || url.pathname === "/healthz") return await api(req, res, url);
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Method not allowed");
    return serveStatic(req, res);
  } catch (e) {
    if (e.status) return err(res, e.status, e.status === 413 ? "Request too large." : "Bad request.");
    console.error(e); return err(res, 500, "Something went wrong on the server.");
  }
};
const server = TLS ? https.createServer({ cert: fs.readFileSync(process.env.TLS_CERT), key: fs.readFileSync(process.env.TLS_KEY) }, handler) : http.createServer(handler);
server.listen(PORT, HOST, () => { fs.writeFileSync(PID_FILE, String(process.pid)); console.log(`Test Lab Tracker running on ${TLS ? "https" : "http"}://${HOST}:${PORT}  (data: ${DATA_DIR})`); });
const shutdown = () => { try { if (saveTimer) { clearTimeout(saveTimer); fs.writeFileSync(DB_FILE + ".tmp", JSON.stringify(db)); fs.renameSync(DB_FILE + ".tmp", DB_FILE); } } finally { try { fs.unlinkSync(PID_FILE); } catch (e) {} process.exit(0); } };
process.on("SIGINT", shutdown); process.on("SIGTERM", shutdown);
