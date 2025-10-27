// server.js
const express = require('express');
const path = require('path');
const fs = require('fs');
const session = require('express-session');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const TASKS_FILE = path.join(DATA_DIR, 'tasks.json');

// view engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: false })); // parse form bodies

// session
app.use(session({
  secret: 'replace-with-your-own-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 } // 1 hour
}));

// ensure data dir and files exist
function ensureDataFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
  if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]', 'utf8');
  if (!fs.existsSync(TASKS_FILE)) fs.writeFileSync(TASKS_FILE, '[]', 'utf8');
}
ensureDataFiles();

function readJSON(file) {
  try {
    const txt = fs.readFileSync(file, 'utf8') || '[]';
    return JSON.parse(txt);
  } catch (err) {
    console.error('Error reading', file, err);
    return [];
  }
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

// auth middleware
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  res.redirect('/login');
}

// routes
app.get('/', (req, res) => res.redirect('/dashboard'));

app.get('/signup', (req, res) => res.render('signup', { error: null }));
app.post('/signup', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.render('signup', { error: 'Provide username & password' });

  const users = readJSON(USERS_FILE);
  if (users.find(u => u.username === username)) {
    return res.render('signup', { error: 'Username already exists' });
  }

  const id = users.length ? Math.max(...users.map(u => u.id)) + 1 : 1;
  const hashed = bcrypt.hashSync(password, 10);
  users.push({ id, username, password: hashed });
  writeJSON(USERS_FILE, users);

  // create session
  req.session.userId = id;
  req.session.username = username;
  res.redirect('/dashboard');
});

app.get('/login', (req, res) => res.render('login', { error: null }));
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  const users = readJSON(USERS_FILE);
  const user = users.find(u => u.username === username);
  if (!user) return res.render('login', { error: 'Invalid credentials' });

  if (!bcrypt.compareSync(password, user.password)) return res.render('login', { error: 'Invalid credentials' });

  req.session.userId = user.id;
  req.session.username = user.username;
  res.redirect('/dashboard');
});

app.get('/dashboard', requireAuth, (req, res) => {
  const tasks = readJSON(TASKS_FILE).filter(t => t.userId === req.session.userId);
  res.render('dashboard', { username: req.session.username, tasks });
});

app.get('/tasks/new', requireAuth, (req, res) => {
  res.render('newtask');
});

app.post('/tasks', requireAuth, (req, res) => {
  const { title } = req.body;
  if (!title) return res.redirect('/tasks/new');

  const tasks = readJSON(TASKS_FILE);
  const id = tasks.length ? Math.max(...tasks.map(t => t.id)) + 1 : 1;
  tasks.push({ id, userId: req.session.userId, title, status: 'pending' });
  writeJSON(TASKS_FILE, tasks);
  res.redirect('/dashboard');
});

// toggle status
app.post('/tasks/:id/toggle', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const tasks = readJSON(TASKS_FILE);
  const idx = tasks.findIndex(t => t.id === id && t.userId === req.session.userId);
  if (idx !== -1) {
    tasks[idx].status = tasks[idx].status === 'pending' ? 'completed' : 'pending';
    writeJSON(TASKS_FILE, tasks);
  }
  res.redirect('/dashboard');
});

// delete
app.post('/tasks/:id/delete', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  let tasks = readJSON(TASKS_FILE);
  tasks = tasks.filter(t => !(t.id === id && t.userId === req.session.userId));
  writeJSON(TASKS_FILE, tasks);
  res.redirect('/dashboard');
});

// logout
app.get('/logout', (req, res) => {
  req.session.destroy(err => res.redirect('/login'));
});

app.listen(PORT, () => console.log(`Server started at http://localhost:${PORT}`));
