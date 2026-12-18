import express from 'express';
import multer from 'multer';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { PDFParse } from 'pdf-parse';
import { z } from 'zod';
import { answer, findIntent, intents, empty, categories, frequencies } from './finance.mjs';

const db = new DatabaseSync(process.env.NEMO_DB || 'nemo.sqlite');
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS accounts (email TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, workspace TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, email TEXT NOT NULL REFERENCES accounts(email) ON DELETE CASCADE, expires INTEGER NOT NULL);`);
const digest = value => createHash('sha256').update(value).digest('hex');
const app = express();
const attemptCounts = new Map();
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && /^(http:\/\/(localhost|127\.0\.0\.1):\d+)$/.test(origin)) res.set('Access-Control-Allow-Origin', origin);
  if (origin && origin === process.env.NEMO_WEB_ORIGIN) res.set('Access-Control-Allow-Origin', origin);
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '1mb' }));
const credentials = z.object({ email: z.email().max(254), password: z.string().min(8).max(128), name: z.string().trim().max(80).optional() });
app.get('/health', (_, res) => res.json({ ok: true }));
app.post('/auth/:action', (req, res) => {
  const action = req.params.action;
  if (!['signup', 'login'].includes(action)) return res.sendStatus(404);
  const now = Date.now();
  for (const [ip, attempt] of attemptCounts) if (attempt.until <= now) attemptCounts.delete(ip);
  const limit = attemptCounts.get(req.ip) ?? { count: 0, until: now + 60000 };
  if (++limit.count > 15) return res.status(429).json({ error: 'Too many attempts. Try again in one minute.' });
  attemptCounts.set(req.ip, limit);
  const parsed = credentials.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email and at least eight password characters.' });
  const { password, name } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const account = db.prepare('SELECT * FROM accounts WHERE email=?').get(email);
  if (action === 'signup') {
    if (!name) return res.status(400).json({ error: 'Enter your name.' });
    if (account) return res.status(409).json({ error: 'This email already has an account.' });
    const salt = randomBytes(16).toString('hex');
    const data = empty();
    data.profile.name = name;
    db.prepare('INSERT INTO accounts VALUES (?,?,?,?)').run(email, salt, scryptSync(password, salt, 64).toString('hex'), JSON.stringify(data));
  } else {
    const candidate = scryptSync(password, account?.salt ?? 'nemo-missing-account', 64);
    if (!account || !timingSafeEqual(Buffer.from(account.hash, 'hex'), candidate)) return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires < ?').run(now);
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token), email, now + 30 * 86400000);
  res.json({ token, email });
});
app.use((req, res, next) => {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
  const session = token && db.prepare('SELECT email FROM sessions WHERE token=? AND expires>?').get(digest(token), Date.now());
  if (!session) return res.status(401).json({ error: 'Please log in again.' });
  req.email = session.email;
  req.tokenHash = digest(token);
  next();
});
const amount = z.number().nonnegative().max(1e10);
const label = z.string().trim().max(180);
const id = z.string().min(1).max(80);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => {
  const parsed = new Date(v + 'T00:00:00Z');
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === v;
});
const row = z.object({ id, type: z.enum(['income', 'expense']), category: label.min(1), description: label, amount });
const message = z.object({ role: z.enum(['user','assistant']), text: z.string().min(1).max(2000), intent: z.enum(intents).optional() });
const workspace = z.object({
  configured: z.boolean(),
  profile: z.object({ name: label.min(1), age: label, employment: label, occupation: label, objective: label, challenge: label, savings: amount, debt: amount, repayment: amount, commitments: amount }),
  entries: z.array(row.extend({ date })).max(3000),
  plans: z.array(row.extend({ frequency: z.enum(frequencies) })).max(100),
  budgets: z.object({ total: amount, categories: z.partialRecord(z.enum(categories), amount) }),
  goals: z.array(z.object({ id, name: label.min(1), target: amount.positive(), saved: amount })).max(100),
  chats: z.array(z.object({ id, messages: z.array(message).max(200) })).max(50),
  prefs: z.object({ Budget: z.boolean(), Savings: z.boolean(), Summary: z.boolean(), Spending: z.boolean() }),
});
const load = email => JSON.parse(db.prepare('SELECT workspace FROM accounts WHERE email=?').get(email).workspace);
const save = (email, data) => db.prepare('UPDATE accounts SET workspace=? WHERE email=?').run(JSON.stringify(data), email);
app.get('/workspace', (req,res) => res.json({ data: load(req.email), email: req.email }));
app.put('/workspace', (req,res) => {
  const parsed = workspace.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Check ' + parsed.error.issues[0].path.join(' · ') + ' and try again.' });
  save(req.email, parsed.data);
  res.json(parsed.data);
});
app.post('/logout', (req,res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(req.tokenHash);
  res.json({ ok: true });
});
app.delete('/account', (req,res) => {
  db.prepare('DELETE FROM accounts WHERE email=?').run(req.email);
  res.json({ ok: true });
});
const model = process.env.NEMO_OLLAMA_MODEL;
const modelUrl = process.env.NEMO_OLLAMA_URL || 'http://127.0.0.1:11434';
async function inferIntent(text) {
  if (!model) return undefined;
  try {
    const response = await fetch(new URL('/api/chat',modelUrl),{
      method:'POST',
      signal:AbortSignal.timeout(12000),
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        model, stream:false, format:'json', options:{temperature:0},
        messages:[
          {role:'system',content:'Classify the latest finance question. Return JSON with one key, intent, whose value is one of ' + intents.join(', ') + ', or unknown. Use unknown if ambiguous. Balance means recorded cash flow, spend means purchase affordability, top means biggest spending category, and reduction means cutting costs. Do not answer the question.'},
          {role:'user',content:text.replace(/\d[\d,.]*/g,'[amount]')},
        ],
      }),
    });
    if (!response.ok) return undefined;
    const output = await response.json();
    const result = JSON.parse(output.message.content).intent;
    return intents.includes(result) ? result : undefined;
  } catch {
    return undefined;
  }
}
app.post('/chat', async (req,res) => {
  const parsed = z.object({ id, text: z.string().trim().min(1).max(1000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a question of up to 1,000 characters.' });
  const { id: thread, text } = parsed.data;
  let data = load(req.email);
  let chat = data.chats.find(c => c.id === thread);
  const existing = !!chat;
  let kind = findIntent(text, chat?.messages || []);
  if (!kind && model) {
    kind = await inferIntent(text);
    const valid = db.prepare('SELECT 1 FROM sessions WHERE token=? AND expires>?').get(req.tokenHash, Date.now());
    if (!valid) return res.status(401).json({ error: 'Please log in again.' });
    data = load(req.email);
    chat = data.chats.find(c => c.id === thread);
    if (existing && !chat) return res.status(409).json({ error: 'This conversation was deleted.' });
    kind = findIntent(text, chat?.messages || []) ?? kind;
  }
  if (!chat) {
    if (data.chats.length >= 50) return res.status(400).json({ error: 'Delete an older chat before starting a new one.' });
    chat = { id: thread, messages: [] };
    data.chats.unshift(chat);
  }
  const reply = answer(text, chat.messages, data, kind);
  chat.messages = [...chat.messages.slice(-198), { role:'user', text, ...(kind && {intent:kind}) }, { role:'assistant', text: reply }];
  save(req.email, data);
  res.json(data);
});
const classify = description => {
  const rules = [['Housing', /rent|housing/i], ['Groceries', /grocery|grocer|supermarket|bigbasket/i], ['Transportation', /uber|ola\b|fuel|metro/i], ['Utilities', /electric|water bill|internet/i], ['Shopping', /amazon|flipkart|shopping/i], ['Entertainment', /cinema|movie/i], ['Subscriptions', /netflix|spotify|subscription/i], ['Healthcare', /pharmacy|hospital|clinic/i]];
  return rules.find(([, pattern]) => pattern.test(description))?.[0] || 'Other';
};
app.post('/statement', multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } }).single('statement'), async (req,res) => {
  if (!req.file || req.file.buffer.subarray(0,5).toString() !== '%PDF-') return res.status(400).json({ error: 'Choose a PDF bank statement.' });
  const parser = new PDFParse({ data: req.file.buffer });
  try {
    const { text } = await parser.getText();
    const rows = [];
    for (const line of text.split(/\r?\n/)) {
      const match = line.trim().match(/^(\d{4}-\d{2}-\d{2}|\d{2}[\/\-]\d{2}[\/\-]\d{4})\s+(.+?)\s+(?:INR\s*|₹\s*)?([+-]?\d[\d,]*\.\d{2})\s*(CR|DR|CREDIT|DEBIT)?\s*(?:\s+\d[\d,]*\.\d{2})?$/i);
      if (!match) continue;
      const [, raw, description, rawAmount, flag] = match;
      const normalized = /^\d{4}-/.test(raw) ? raw : raw.split(/[\/\-]/).reverse().join('-');
      if (!date.safeParse(normalized).success || (!flag && !/^[+-]/.test(rawAmount))) continue;
      const type = /^(CR|CREDIT)$/i.test(flag || '') || (!flag && rawAmount.startsWith('+')) ? 'income' : 'expense';
      const amount = Math.abs(Number(rawAmount.replaceAll(',', '')));
      if (amount > 0 && amount <= 1e10) rows.push({ id: randomBytes(12).toString('hex'), type, date: normalized, description: description.slice(0,180), category: type === 'income' ? 'Bank credit' : classify(description), amount });
      if (rows.length >= 500) break;
    }
    const preview = await parser.getScreenshot({ partial: [1], desiredWidth: 520, imageDataUrl: true, imageBuffer: false }).then(result => result.pages[0]?.dataUrl).catch(() => undefined);
    res.json({ rows, preview, warning: rows.length ? undefined : 'No supported rows found. Try a text PDF with dates, amounts and CR/DR or +/− markers, or add entries manually.' });
  } catch {
    res.status(422).json({ error: 'This PDF could not be read. Try an unlocked text PDF.' });
  } finally {
    await parser.destroy().catch(() => {});
  }
});
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  res.status(error instanceof multer.MulterError || error.status === 400 ? 400 : 500).json({ error: error instanceof multer.MulterError ? 'Select one PDF under 8 MB.' : 'The request could not be processed.' });
});
app.listen(Number(process.env.PORT || 4100), '0.0.0.0', () => console.log('Nemo API ready'));
