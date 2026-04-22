const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const low = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Database setup ────────────────────────────────────────────────────────────
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const adapter = new FileSync(path.join(dataDir, 'db.json'));
const db = low(adapter);

db.defaults({
  clients: [],
  jobs: [],
  invoices: [],
  estimates: [],
}).write();

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ── Generic CRUD factory ──────────────────────────────────────────────────────
function crudRoutes(resource) {
  // GET all
  app.get(`/api/${resource}`, (req, res) => {
    res.json(db.get(resource).value());
  });

  // GET one
  app.get(`/api/${resource}/:id`, (req, res) => {
    const item = db.get(resource).find({ id: req.params.id }).value();
    if (!item) return res.status(404).json({ error: 'Not found' });
    res.json(item);
  });

  // POST create
  app.post(`/api/${resource}`, (req, res) => {
    const item = { id: uuidv4(), createdAt: new Date().toISOString(), ...req.body };
    db.get(resource).push(item).write();
    res.status(201).json(item);
  });

  // PUT update
  app.put(`/api/${resource}/:id`, (req, res) => {
    const exists = db.get(resource).find({ id: req.params.id }).value();
    if (!exists) return res.status(404).json({ error: 'Not found' });
    db.get(resource).find({ id: req.params.id }).assign({ ...req.body, updatedAt: new Date().toISOString() }).write();
    res.json(db.get(resource).find({ id: req.params.id }).value());
  });

  // DELETE
  app.delete(`/api/${resource}/:id`, (req, res) => {
    db.get(resource).remove({ id: req.params.id }).write();
    res.json({ ok: true });
  });
}

crudRoutes('clients');
crudRoutes('jobs');
crudRoutes('invoices');
crudRoutes('estimates');

// ── Stats endpoint ────────────────────────────────────────────────────────────
app.get('/api/stats', (req, res) => {
  const invoices = db.get('invoices').value();
  const jobs = db.get('jobs').value();
  const clients = db.get('clients').value();
  const estimates = db.get('estimates').value();
  res.json({
    revenue: invoices.filter(i => i.status === 'paid').reduce((s, i) => s + Number(i.total || 0), 0),
    outstanding: invoices.filter(i => ['sent','overdue'].includes(i.status)).reduce((s, i) => s + Number(i.total || 0), 0),
    activeJobs: jobs.filter(j => ['scheduled','in-progress'].includes(j.status)).length,
    totalClients: clients.length,
    totalEstimates: estimates.length,
    recentJobs: [...jobs].sort((a,b) => (b.date||'').localeCompare(a.date||'')).slice(0, 5),
  });
});

// ── Catch-all → serve React app ───────────────────────────────────────────────
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🌲 OG Land & Tree Co. Field Manager`);
  console.log(`   Running at http://localhost:${PORT}`);
  console.log(`   Data saved to: ${path.join(dataDir, 'db.json')}\n`);
});
