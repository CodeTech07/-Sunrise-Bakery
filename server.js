const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || 'change-this-secret-in-production';
const DB_FILE = path.join(__dirname, 'data.json');

// ---------- tiny JSON "database" ----------
const load = () => { try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return { users: [], messages: [] }; } };
const save = (d) => fs.writeFileSync(DB_FILE, JSON.stringify(d, null, 2));
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, createdAt: u.createdAt });

app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- helpers ----------
const hits = new Map(); // simple rate limit: 10 attempts / 15 min / IP
function limiter(req, res, next) {
  const now = Date.now(), k = req.ip, h = (hits.get(k) || []).filter(t => now - t < 9e5);
  if (h.length >= 10) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  h.push(now); hits.set(k, h); next();
}
function setCookie(res, u) {
  const token = jwt.sign({ id: u.id }, SECRET, { expiresIn: '7d' });
  res.cookie('token', token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 864e5 });
}
function auth(req, res, next) {
  try {
    const p = jwt.verify(req.cookies.token, SECRET);
    const u = load().users.find(x => x.id === p.id);
    if (!u) throw new Error();
    req.user = u; next();
  } catch { res.status(401).json({ error: 'Please log in.' }); }
}
const adminOnly = (req, res, next) => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only.' });

// ---------- auth routes ----------
app.post('/api/signup', limiter, async (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 80);
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter your name and a valid email.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  const db = load();
  if (db.users.some(u => u.email === email)) return res.status(409).json({ error: 'That email is already registered.' });
  const user = {
    id: crypto.randomUUID(), name, email,
    password: await bcrypt.hash(password, 10),
    role: db.users.length === 0 ? 'admin' : 'user', // first signup becomes admin
    createdAt: Date.now()
  };
  db.users.push(user); save(db);
  setCookie(res, user);
  res.json(publicUser(user));
});

app.post('/api/login', limiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const user = load().users.find(u => u.email === email);
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.password)))
    return res.status(401).json({ error: 'Wrong email or password.' });
  setCookie(res, user);
  res.json(publicUser(user));
});

app.post('/api/logout', (req, res) => { res.clearCookie('token'); res.json({ ok: true }); });
app.get('/api/me', auth, (req, res) => res.json(publicUser(req.user)));

// ---------- public contact form ----------
app.post('/api/contact', limiter, (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 80);
  const email = String(req.body.email || '').trim().slice(0, 120);
  const message = String(req.body.message || '').trim().slice(0, 2000);
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || !message) return res.status(400).json({ error: 'Fill in all fields with a valid email.' });
  const db = load();
  db.messages.unshift({ id: crypto.randomUUID(), name, email, message, createdAt: Date.now() });
  save(db);
  res.json({ ok: true });
});

// ---------- admin routes ----------
app.get('/api/admin/users', auth, adminOnly, (req, res) => res.json(load().users.map(publicUser)));

app.patch('/api/admin/users/:id', auth, adminOnly, (req, res) => {
  const db = load(), u = db.users.find(x => x.id === req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found.' });
  if (u.id === req.user.id) return res.status(400).json({ error: "You can't change your own role." });
  if (!['admin', 'user'].includes(req.body.role)) return res.status(400).json({ error: 'Invalid role.' });
  u.role = req.body.role; save(db); res.json(publicUser(u));
});

app.delete('/api/admin/users/:id', auth, adminOnly, (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ error: "You can't delete yourself." });
  const db = load(); db.users = db.users.filter(u => u.id !== req.params.id); save(db); res.json({ ok: true });
});

app.get('/api/admin/messages', auth, adminOnly, (req, res) => res.json(load().messages));

app.delete('/api/admin/messages/:id', auth, adminOnly, (req, res) => {
  const db = load(); db.messages = db.messages.filter(m => m.id !== req.params.id); save(db); res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Site running at http://localhost:${PORT}`));
