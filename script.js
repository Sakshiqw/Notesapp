
// ===== STATE =====
const API_BASE = 'http://localhost:8080/api'; // Change to your backend URL
let currentUser = null;
let token = null;
let notes = [];
let editingId = null;
let selectedColor = 'color-yellow';
let activeFilter = 'all';
let deleteTargetId = null;

// Demo mode flag (set to true to run without backend)
const DEMO_MODE = true;

// ===== DEMO DATA =====
const demoNotes = [
  { id: 1, title: 'Welcome to MyNotes!', body: 'This is your personal note-taking app. You can create, edit, and delete notes. Use colors to organize your thoughts!', color: 'color-accent', updatedAt: new Date().toISOString() },
  { id: 2, title: 'Meeting agenda', body: '• Review Q2 goals\n• Team updates\n• Product roadmap discussion\n• Blockers and action items', color: 'color-blue', updatedAt: new Date(Date.now()-86400000).toISOString() },
  { id: 3, title: 'Book list', body: 'Books to read this year:\n1. Atomic Habits\n2. Deep Work\n3. The Pragmatic Programmer\n4. Clean Code', color: 'color-yellow', updatedAt: new Date(Date.now()-2*86400000).toISOString() },
  { id: 4, title: 'Project ideas', body: 'Side project ideas:\n• Notes app with AI summarization\n• Habit tracker with streaks\n• Recipe organizer\n• Budget planner', color: 'color-pink', updatedAt: new Date(Date.now()-3*86400000).toISOString() },
  { id: 5, title: 'Grocery list', body: 'Milk, eggs, bread, butter\nFresh vegetables: spinach, tomatoes, onions\nFruits: apples, bananas, oranges', color: 'color-teal', updatedAt: new Date(Date.now()-4*86400000).toISOString() },
];

// ===== AUTH =====
function switchTab(tab) {
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  event.target.classList.add('active');
  document.getElementById('login-form').style.display = tab === 'login' ? '' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? '' : 'none';
  clearError();
}

function showError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg; el.style.display = 'block';
}
function clearError() { document.getElementById('auth-error').style.display = 'none'; }

async function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pass  = document.getElementById('login-pass').value;
  if (!email || !pass) return showError('Please fill in all fields.');

  if (DEMO_MODE) {
    const stored = JSON.parse(localStorage.getItem('mn_users') || '[]');
    const user = stored.find(u => u.email === email && u.password === pass);
    if (!user) return showError('Invalid email or password.');
    loginSuccess(user);
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: pass })
    });
    const data = await res.json();
    if (!res.ok) return showError(data.message || 'Login failed.');
    token = data.token;
    loginSuccess(data.user);
  } catch { showError('Cannot connect to server. Running in demo mode.'); }
}

async function doRegister() {
  const name  = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const pass  = document.getElementById('reg-pass').value;
  if (!name || !email || !pass) return showError('Please fill in all fields.');
  if (pass.length < 6) return showError('Password must be at least 6 characters.');

  if (DEMO_MODE) {
    const stored = JSON.parse(localStorage.getItem('mn_users') || '[]');
    if (stored.find(u => u.email === email)) return showError('Email already registered.');
    const user = { id: Date.now(), name, email, password: pass };
    stored.push(user);
    localStorage.setItem('mn_users', JSON.stringify(stored));
    localStorage.setItem('mn_notes_' + user.id, JSON.stringify(demoNotes));
    loginSuccess(user);
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password: pass })
    });
    const data = await res.json();
    if (!res.ok) return showError(data.message || 'Registration failed.');
    token = data.token;
    loginSuccess(data.user);
  } catch { showError('Cannot connect to server.'); }
}

function loginSuccess(user) {
  currentUser = user;
  clearError();
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app-screen').style.display = 'block';
  document.getElementById('user-name-display').textContent = user.name;
  document.getElementById('user-email-display').textContent = user.email;
  document.getElementById('user-avatar').textContent = user.name.charAt(0).toUpperCase();
  loadNotes();
}

function doLogout() {
  currentUser = null; token = null; notes = [];
  document.getElementById('app-screen').style.display = 'none';
  document.getElementById('auth-screen').style.display = 'flex';
  document.getElementById('login-email').value = '';
  document.getElementById('login-pass').value = '';
}

// ===== NOTES API =====
async function loadNotes() {
  if (DEMO_MODE) {
    const stored = JSON.parse(localStorage.getItem('mn_notes_' + currentUser.id) || 'null');
    notes = stored || [...demoNotes];
    renderNotes(); renderStats(); return;
  }
  try {
    const res = await fetch(`${API_BASE}/notes`, { headers: { Authorization: 'Bearer ' + token } });
    notes = await res.json();
    renderNotes(); renderStats();
  } catch { showToast('Could not load notes'); }
}

function saveToStorage() {
  if (DEMO_MODE) localStorage.setItem('mn_notes_' + currentUser.id, JSON.stringify(notes));
}

async function saveNote() {
  const title = document.getElementById('modal-title').value.trim();
  const body  = document.getElementById('modal-body').value.trim();
  if (!title && !body) return showToast('Note cannot be empty.');

  const noteData = { title: title || 'Untitled', body, color: selectedColor, updatedAt: new Date().toISOString() };

  if (DEMO_MODE) {
    if (editingId) {
      notes = notes.map(n => n.id === editingId ? { ...n, ...noteData } : n);
      showToast('Note updated!');
    } else {
      notes.unshift({ ...noteData, id: Date.now() });
      showToast('Note saved!');
    }
    saveToStorage(); closeModal(); renderNotes(); renderStats(); return;
  }

  try {
    const url = editingId ? `${API_BASE}/notes/${editingId}` : `${API_BASE}/notes`;
    const method = editingId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(noteData)
    });
    const saved = await res.json();
    if (editingId) notes = notes.map(n => n.id === editingId ? saved : n);
    else notes.unshift(saved);
    closeModal(); renderNotes(); renderStats(); showToast('Note saved!');
  } catch { showToast('Could not save note'); }
}

async function deleteNote(id) {
  if (DEMO_MODE) {
    notes = notes.filter(n => n.id !== id);
    saveToStorage(); renderNotes(); renderStats(); showToast('Note deleted.'); return;
  }
  try {
    await fetch(`${API_BASE}/notes/${id}`, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
    notes = notes.filter(n => n.id !== id);
    renderNotes(); renderStats(); showToast('Note deleted.');
  } catch { showToast('Could not delete note'); }
}

// ===== RENDER =====
function getFilteredNotes() {
  let filtered = [...notes];
  const q = document.getElementById('search-input').value.toLowerCase().trim();
  if (q) filtered = filtered.filter(n => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q));
  if (activeFilter === 'recent') filtered = filtered.slice(0, 5);
  else if (activeFilter.startsWith('color-')) filtered = filtered.filter(n => n.color === activeFilter);
  return filtered;
}

function renderNotes() {
  const grid = document.getElementById('notes-grid');
  const filtered = getFilteredNotes();
  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
      <div class="empty-icon">📝</div>
      <h3>No notes here</h3>
      <p>Click <strong>+ New note</strong> to get started.</p>
    </div>`;
    return;
  }
  grid.innerHTML = filtered.map(n => `
    <div class="note-card ${n.color || 'color-yellow'}" onclick="openModal(${n.id})">
      <div class="note-title">${escHtml(n.title)}</div>
      <div class="note-body">${escHtml(n.body)}</div>
      <div class="note-meta">
        <div class="note-date">${formatDate(n.updatedAt)}</div>
        <div class="note-actions">
          <button class="action-btn" title="Edit" onclick="event.stopPropagation();openModal(${n.id})">✏️</button>
          <button class="action-btn danger" title="Delete" onclick="event.stopPropagation();askDelete(${n.id})">🗑</button>
        </div>
      </div>
    </div>`).join('');
}

function renderStats() {
  const colors = ['color-yellow','color-blue','color-pink','color-teal','color-accent'];
  const colorEmoji = { 'color-yellow':'#ffd166','color-blue':'#6ca0f7','color-pink':'#f06ba0','color-teal':'#4ecdc4','color-accent':'#c8f04b' };
  const bar = document.getElementById('stats-bar');
  bar.innerHTML = `<div class="stat-pill"><strong>${notes.length}</strong> total notes</div>` +
    colors.map(c => {
      const count = notes.filter(n => n.color === c).length;
      return count ? `<div class="stat-pill"><div class="stat-dot" style="background:${colorEmoji[c]}"></div><strong>${count}</strong></div>` : '';
    }).join('');
}

// ===== MODAL =====
function openModal(id) {
  editingId = id || null;
  const modal = document.getElementById('note-modal');
  if (id) {
    const note = notes.find(n => n.id === id);
    if (!note) return;
    document.getElementById('modal-title').value = note.title;
    document.getElementById('modal-body').value  = note.body;
    document.getElementById('modal-date').textContent = 'Last edited ' + formatDate(note.updatedAt);
    selectColorByName(note.color || 'color-yellow');
  } else {
    document.getElementById('modal-title').value = '';
    document.getElementById('modal-body').value  = '';
    document.getElementById('modal-date').textContent = '';
    selectColorByName('color-yellow');
  }
  modal.classList.add('open');
  setTimeout(() => document.getElementById(editingId ? 'modal-body' : 'modal-title').focus(), 200);
}

function closeModal() {
  document.getElementById('note-modal').classList.remove('open');
  editingId = null;
}

function selectColor(dot) {
  document.querySelectorAll('.color-dot').forEach(d => d.classList.remove('selected'));
  dot.classList.add('selected');
  selectedColor = dot.dataset.color;
}

function selectColorByName(color) {
  document.querySelectorAll('.color-dot').forEach(d => {
    d.classList.toggle('selected', d.dataset.color === color);
  });
  selectedColor = color;
}

// ===== FILTER =====
function filterNotes(filter) {
  activeFilter = filter;
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  event.currentTarget.classList.add('active');
  const titles = { all: 'All notes', recent: 'Recent', 'color-yellow': 'Yellow', 'color-blue': 'Blue', 'color-pink': 'Pink', 'color-teal': 'Teal', 'color-accent': 'Green' };
  document.getElementById('view-title').textContent = titles[filter] || 'Notes';
  renderNotes();
}

// ===== DELETE =====
function askDelete(id) {
  deleteTargetId = id;
  document.getElementById('confirm-modal').classList.add('open');
}
function closeConfirm() {
  document.getElementById('confirm-modal').classList.remove('open');
  deleteTargetId = null;
}
function confirmDelete() {
  if (deleteTargetId) deleteNote(deleteTargetId);
  closeConfirm();
}

// ===== FORMAT HELPERS =====
function formatText(before, after) {
  const ta = document.getElementById('modal-body');
  const s = ta.selectionStart, e = ta.selectionEnd;
  const sel = ta.value.substring(s, e) || 'text';
  ta.value = ta.value.substring(0, s) + before + sel + after + ta.value.substring(e);
  ta.focus(); ta.setSelectionRange(s + before.length, s + before.length + sel.length);
}
function insertList() {
  const ta = document.getElementById('modal-body');
  const s = ta.selectionStart;
  ta.value = ta.value.substring(0, s) + '\n• ' + ta.value.substring(s);
  ta.focus(); ta.setSelectionRange(s + 3, s + 3);
}
function insertCheckbox() {
  const ta = document.getElementById('modal-body');
  const s = ta.selectionStart;
  ta.value = ta.value.substring(0, s) + '\n☐ ' + ta.value.substring(s);
  ta.focus(); ta.setSelectionRange(s + 3, s + 3);
}

function escHtml(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  const diff = (now - d) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff/60) + 'm ago';
  if (diff < 86400) return Math.floor(diff/3600) + 'h ago';
  if (diff < 604800) return Math.floor(diff/86400) + 'd ago';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeModal(); closeConfirm(); }
  if ((e.metaKey || e.ctrlKey) && e.key === 'n') { e.preventDefault(); openModal(); }
  if ((e.metaKey || e.ctrlKey) && e.key === 's' && document.getElementById('note-modal').classList.contains('open')) {
    e.preventDefault(); saveNote();
  }
});

