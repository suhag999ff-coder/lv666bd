/* ═══════════════════════════════════════════════════════════
   LV666 USER PANEL — Complete Working Version
   ═══════════════════════════════════════════════════════════ */
const firebaseConfig = {
  apiKey: "AIzaSyAf69U-MP2dnrbaZuKtgJePSYAQ53s569E",
  authDomain: "lv666bd.firebaseapp.com",
  databaseURL: "https://lv666bd-default-rtdb.firebaseio.com",
  projectId: "lv666bd",
  storageBucket: "lv666bd.firebasestorage.app",
  messagingSenderId: "1078039522028",
  appId: "1:1078039522028:web:798f2df83062edff5853c9"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

/* ─── Avatars (apnar original if any) ─── */
window.AVATARS = window.AVATARS || [];

/* ─── State ─── */
const S = {
  uid: null, phone: null, user: {}, settings: {}, banners: {}, notifs: {},
  chats: {}, unreadAdmin: 0,
  aviator: { state: 'idle', multiplier: 1, bet: 0, cashedOut: false, crashAt: 0, timer: null },
  wingo: { timer: null, bets: [] },
  mines: { active: false, mines: [], revealed: [], bet: 0 },
  chicken: { active: false, bombs: [], lane: 0, bet: 0 },
  slots: { spinning: false }
};

/* ─── Helpers ─── */
const $ = sel => document.querySelector(sel);
const el = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'html') e.innerHTML = attrs[k];
    else if (k.startsWith('on') && typeof attrs[k] === 'function') e.addEventListener(k.slice(2), attrs[k]);
    else e.setAttribute(k, attrs[k]);
  }
  kids.flat().forEach(c => e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
  return e;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
const n = v => { const x = Number(v); return isNaN(x) ? 0 : x; };
const fmt = v => n(v).toFixed(2);
const now = () => Date.now();

function toast(msg, type = 'info') {
  const t = document.createElement('div');
  t.style.cssText = `position:fixed;top:20px;right:20px;z-index:99999;padding:14px 22px;border-radius:10px;font:600 13px Inter,sans-serif;color:#fff;background:${type === 'success' ? '#16a34a' : type === 'error' ? '#dc2626' : '#1e293b'};box-shadow:0 10px 25px rgba(0,0,0,.2);animation:slideIn .3s ease;max-width:calc(100vw - 40px);`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
if (!document.getElementById('app-toast-style')) {
  const st = document.createElement('style');
  st.id = 'app-toast-style';
  st.textContent = '@keyframes slideIn{from{transform:translateX(400px);opacity:0}to{transform:translateX(0);opacity:1}}';
  document.head.appendChild(st);
}

/* ═══════════════════════════════════════════════════════════
   AUTH
   ═══════════════════════════════════════════════════════════ */
async function login() {
  const phoneRaw = ($('#login-phone')?.value || '').trim();
  if (!phoneRaw || phoneRaw.length < 6) return toast('Enter valid phone number', 'error');
  const uid = 'u_' + phoneRaw.replace(/\D/g, '');
  const userRef = db.ref('users/' + uid);
  const snap = await userRef.once('value');
  let user = snap.val();

  if (!user) {
    if (S.settings.regOpen === false) return toast('Registration is closed', 'error');
    user = {
      phone: phoneRaw,
      nickname: 'Player' + phoneRaw.slice(-4),
      balance: 0, vip: 0, status: 'active', joined: now()
    };
    await userRef.set(user);
  }

  if (user.status === 'blocked') return toast('Account blocked. Contact support.', 'error');

  S.uid = uid;
  S.phone = user.phone || phoneRaw;
  localStorage.setItem('lvUid', uid);
  localStorage.setItem('lvPhone', S.phone);

  await db.ref('chats/' + uid).update({ phone: S.phone, uid });

  attachListeners();
  renderApp();
  toast('Welcome, ' + (user.nickname || S.phone), 'success');
}

function logout() {
  if (!confirm('Logout?')) return;
  if (S.chatOpen) closeChat();
  localStorage.removeItem('lvUid');
  localStorage.removeItem('lvPhone');
  location.reload();
}

/* ═══════════════════════════════════════════════════════════
   LISTENERS
   ═══════════════════════════════════════════════════════════ */
function attachListeners() {
  db.ref('users/' + S.uid).on('value', s => {
    S.user = s.val() || {};
    updateBalanceUI();
    if (S.user.status === 'blocked') {
      toast('Account blocked by admin', 'error');
      setTimeout(logout, 1500);
    }
  });
  db.ref('settings').on('value', s => { S.settings = s.val() || {}; });
  db.ref('banners').on('value', s => { S.banners = s.val() || {}; });
  db.ref('notifications').on('value', s => { S.notifs = s.val() || {}; updateNotifBadge(); updateHomeNotifs(); });
  db.ref('chats/' + S.uid + '/messages').on('value', s => {
    S.chats = s.val() || {};
    if (S.chatOpen) renderChatMessages();
  });
  db.ref('chats/' + S.uid + '/unreadUser').on('value', s => {
    S.unreadAdmin = s.val() ? 1 : 0;
    updateChatBadge();
  });
}

/* ═══════════════════════════════════════════════════════════
   APP LAYOUT
   ═══════════════════════════════════════════════════════════ */
function renderApp() {
  const app = $('#app');
  app.innerHTML = `
    <div style="max-width:480px;margin:0 auto;min-height:100vh;background:#f4f5f8;padding-bottom:80px;font-family:Inter,sans-serif">
      <header style="background:linear-gradient(135deg,#4A8CD3,#3A78BD);padding:18px 16px;display:flex;justify-content:space-between;align-items:center;color:#fff;position:sticky;top:0;z-index:100">
        <div>
          <div style="font-size:11px;opacity:.8">Balance</div>
          <div id="hdr-balance" style="font-size:22px;font-weight:800">৳0.00</div>
        </div>
        <div style="display:flex;gap:10px;align-items:center">
          <button onclick="openNotifications()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:40px;height:40px;border-radius:50%;cursor:pointer;position:relative">
            <i class="fas fa-bell"></i>
            <span id="notif-badge" style="display:none;position:absolute;top:2px;right:2px;background:#ef4444;color:#fff;font-size:9px;font-weight:700;padding:1px 5px;border-radius:99px"></span>
          </button>
          <button onclick="logout()" style="background:rgba(255,255,255,.15);border:none;color:#fff;width:40px;height:40px;border-radius:50%;cursor:pointer">
            <i class="fas fa-right-from-bracket"></i>
          </button>
        </div>
      </header>
      <main id="main-view" style="padding:16px"></main>
      <nav style="position:fixed;bottom:0;left:0;right:0;max-width:480px;margin:0 auto;background:#fff;border-top:1px solid #DDE5EE;display:flex;z-index:99">
        <button onclick="showTab('home')" data-tab="home" class="nav-tab" style="flex:1;padding:12px;background:none;border:none;cursor:pointer;color:#4A8CD3;font-weight:600;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:3px"><i class="fas fa-house" style="font-size:16px"></i>Home</button>
        <button onclick="showTab('games')" data-tab="games" class="nav-tab" style="flex:1;padding:12px;background:none;border:none;cursor:pointer;color:#94a3b8;font-weight:600;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:3px"><i class="fas fa-gamepad" style="font-size:16px"></i>Games</button>
        <button onclick="showTab('wallet')" data-tab="wallet" class="nav-tab" style="flex:1;padding:12px;background:none;border:none;cursor:pointer;color:#94a3b8;font-weight:600;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:3px"><i class="fas fa-wallet" style="font-size:16px"></i>Wallet</button>
        <button onclick="showTab('profile')" data-tab="profile" class="nav-tab" style="flex:1;padding:12px;background:none;border:none;cursor:pointer;color:#94a3b8;font-weight:600;font-size:11px;display:flex;flex-direction:column;align-items:center;gap:3px"><i class="fas fa-user" style="font-size:16px"></i>Profile</button>
      </nav>
      <button onclick="openChat()" style="position:fixed;bottom:90px;right:20px;width:56px;height:56px;border-radius:50%;background:#4A8CD3;color:#fff;border:none;font-size:22px;cursor:pointer;box-shadow:0 8px 20px rgba(74,140,211,.4);z-index:98">
        <i class="fas fa-comments"></i>
        <span id="chat-badge" style="display:none;position:absolute;top:0;right:0;background:#ef4444;color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:99px">!</span>
      </button>
    </div>
  `;
  updateBalanceUI();
  showTab('home');
}

function updateBalanceUI() {
  const b = $('#hdr-balance');
  if (b) b.textContent = '৳' + fmt(S.user.balance);
}
function updateChatBadge() {
  const b = $('#chat-badge');
  if (b) b.style.display = S.unreadAdmin ? 'block' : 'none';
}
function updateNotifBadge() {
  const list = Object.values(S.notifs || {});
  const b = $('#notif-badge');
  if (b) { b.textContent = list.length; b.style.display = list.length ? 'block' : 'none'; }
}
function updateHomeNotifs() {
  const el2 = document.getElementById('home-notifs');
  if (!el2) return;
  const list = Object.values(S.notifs || {}).sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, 3);
  el2.innerHTML = list.length
    ? list.map(nn => `
      <div style="padding:8px 0;border-bottom:1px solid #f1f5f9">
        <div style="font-weight:700;font-size:12px;color:#00305F">${esc(nn.title)}</div>
        <div style="font-size:11px;color:#5B7B9A;margin-top:2px">${esc(nn.body)}</div>
      </div>`).join('')
    : '<div style="color:#94a3b8;font-size:12px;text-align:center;padding:8px 0">No announcements</div>';
}

function showTab(tab) {
  document.querySelectorAll('.nav-tab').forEach(b => {
    const on = b.dataset.tab === tab;
    b.style.color = on ? '#4A8CD3' : '#94a3b8';
  });
  const v = $('#main-view');
  if (tab === 'home') { v.innerHTML = viewHome(); updateHomeNotifs(); }
  else if (tab === 'games') v.innerHTML = viewGames();
  else if (tab === 'wallet') v.innerHTML = viewWallet();
  else if (tab === 'profile') v.innerHTML = viewProfile();
}

/* ═══════════════════════════════════════════════════════════
   VIEWS
   ═══════════════════════════════════════════════════════════ */
function viewHome() {
  const banners = Object.values(S.banners || {}).sort((a, b) => (a.order || 0) - (b.order || 0));
  const bannerHtml = banners.length
    ? `<div style="display:flex;gap:10px;overflow-x:auto;margin-bottom:16px;padding-bottom:6px;scrollbar-width:none">
        ${banners.map(b => `<img src="${esc(b.img)}" style="height:100px;border-radius:12px;flex-shrink:0">`).join('')}
       </div>` : '';
  const games = [
    { key: 'aviator', name: 'Aviator', icon: 'plane', color: '#f59e0b' },
    { key: 'wingo', name: 'Wingo', icon: 'dice', color: '#a855f7' },
    { key: 'mines', name: 'Mines', icon: 'bomb', color: '#ef4444' },
    { key: 'chickenroad', name: 'Chicken Road', icon: 'road', color: '#22c55e' },
    { key: 'slots', name: 'Slots', icon: 'gamepad', color: '#3b82f6' }
  ];
  return `
    ${bannerHtml}
    <h3 style="font-size:15px;font-weight:700;margin-bottom:10px;color:#00305F">Quick Play</h3>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px">
      ${games.map(g => `
        <div onclick="launchGame('${g.key}')" style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px;cursor:pointer;text-align:center">
          <i class="fas fa-${g.icon}" style="font-size:28px;color:${g.color};margin-bottom:8px"></i>
          <div style="font-weight:700;font-size:13px;color:#00305F">${g.name}</div>
        </div>`).join('')}
    </div>
    <h3 style="font-size:15px;font-weight:700;margin:16px 0 10px;color:#00305F">Announcements</h3>
    <div id="home-notifs" style="background:#fff;border-radius:12px;padding:14px;border:1px solid #DDE5EE"></div>
  `;
}

function viewGames() {
  const games = [
    { key: 'aviator', name: 'Aviator', icon: 'plane', color: '#f59e0b', desc: 'Crash multiplier' },
    { key: 'wingo', name: 'Wingo', icon: 'dice', color: '#a855f7', desc: 'Number lottery' },
    { key: 'mines', name: 'Mines', icon: 'bomb', color: '#ef4444', desc: 'Mine field' },
    { key: 'chickenroad', name: 'Chicken Road', icon: 'road', color: '#22c55e', desc: 'Step through' },
    { key: 'slots', name: 'Slots', icon: 'gamepad', color: '#3b82f6', desc: 'Spin to win' }
  ];
  return `
    <h3 style="font-size:15px;font-weight:700;margin-bottom:10px;color:#00305F">All Games</h3>
    <div style="display:grid;gap:10px">
      ${games.map(g => `
        <div onclick="launchGame('${g.key}')" style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px;cursor:pointer;display:flex;align-items:center;gap:14px">
          <div style="width:50px;height:50px;border-radius:12px;background:${g.color}20;display:flex;align-items:center;justify-content:center">
            <i class="fas fa-${g.icon}" style="font-size:22px;color:${g.color}"></i>
          </div>
          <div style="flex:1">
            <div style="font-weight:700;color:#00305F">${g.name}</div>
            <div style="font-size:12px;color:#5B7B9A">${g.desc}</div>
          </div>
          <i class="fas fa-chevron-right" style="color:#94a3b8"></i>
        </div>`).join('')}
    </div>
  `;
}

function viewWallet() {
  const minD = S.settings.minDeposit || 100;
  const minW = S.settings.minWithdraw || 500;
  const hasBkash = S.settings.bkash?.on !== false;
  const hasNagad = S.settings.nagad?.on !== false;
  return `
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:20px;text-align:center;margin-bottom:14px">
      <div style="font-size:12px;color:#5B7B9A">Current Balance</div>
      <div style="font-size:32px;font-weight:800;color:#4A8CD3">৳${fmt(S.user.balance)}</div>
    </div>
    <h3 style="font-size:15px;font-weight:700;margin:16px 0 10px;color:#00305F">Deposit</h3>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px">
      <label style="font-size:12px;color:#5B7B9A">Method</label>
      <select id="dep-method" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
        ${hasBkash ? '<option value="bkash">bKash</option>' : ''}
        ${hasNagad ? '<option value="nagad">Nagad</option>' : ''}
      </select>
      <label style="font-size:12px;color:#5B7B9A">Amount (min ৳${minD})</label>
      <input id="dep-amount" type="number" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <button onclick="submitDeposit()" style="width:100%;padding:12px;background:#4A8CD3;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">Submit Deposit</button>
    </div>
    <h3 style="font-size:15px;font-weight:700;margin:16px 0 10px;color:#00305F">Withdraw</h3>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px">
      ${S.settings.withdrawOn === false ? '<div style="color:#dc2626;font-weight:700">Withdraw disabled by admin</div>' : `
      <label style="font-size:12px;color:#5B7B9A">Method</label>
      <select id="wit-method" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
        ${hasBkash ? '<option value="bkash">bKash</option>' : ''}
        ${hasNagad ? '<option value="nagad">Nagad</option>' : ''}
      </select>
      <label style="font-size:12px;color:#5B7B9A">Your Number</label>
      <input id="wit-number" type="tel" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <label style="font-size:12px;color:#5B7B9A">Amount (min ৳${minW})</label>
      <input id="wit-amount" type="number" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <button onclick="submitWithdraw()" style="width:100%;padding:12px;background:#16a34a;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">Request Withdraw</button>
      `}
    </div>
  `;
}

function viewProfile() {
  return `
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:20px;text-align:center;margin-bottom:14px">
      <div style="width:70px;height:70px;border-radius:50%;background:#4A8CD3;color:#fff;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;margin:0 auto 12px">${esc((S.user.nickname || S.phone || 'U').charAt(0))}</div>
      <div style="font-weight:700;font-size:16px;color:#00305F">${esc(S.user.nickname || 'Player')}</div>
      <div style="font-size:12px;color:#5B7B9A">${esc(S.phone || '')}</div>
      <div style="font-size:12px;color:#5B7B9A;margin-top:4px">UID: ${esc(S.uid || '')}</div>
    </div>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px">
      <label style="font-size:12px;color:#5B7B9A">Nickname</label>
      <input id="prof-nick" value="${esc(S.user.nickname || '')}" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <button onclick="saveProfile()" style="width:100%;padding:12px;background:#4A8CD3;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">Save</button>
    </div>
  `;
}

/* ═══════════════════════════════════════════════════════════
   WALLET ACTIONS
   ═══════════════════════════════════════════════════════════ */
async function submitDeposit() {
  const method = $('#dep-method').value;
  const amount = n($('#dep-amount').value);
  const min = S.settings.minDeposit || 100;
  const max = S.settings.maxDeposit || 25000;
  if (amount < min) return toast(`Minimum deposit ৳${min}`, 'error');
  if (amount > max) return toast(`Maximum deposit ৳${max}`, 'error');
  const num = S.settings[method]?.number || '';
  if (!num) return toast('Payment number not configured. Contact admin.', 'error');
  await db.ref('deposits').push({
    uid: S.uid, phone: S.phone, amount, method, number: num, status: 'pending', time: now()
  });
  toast(`Send ৳${amount} to ${num} — admin will confirm`, 'success');
  $('#dep-amount').value = '';
}

async function submitWithdraw() {
  const method = $('#wit-method').value;
  const number = $('#wit-number').value.trim();
  const amount = n($('#wit-amount').value);
  const min = S.settings.minWithdraw || 500;
  if (amount < min) return toast(`Minimum withdraw ৳${min}`, 'error');
  if (amount > n(S.user.balance)) return toast('Insufficient balance', 'error');
  if (!number) return toast('Enter your number', 'error');
  const ok = await db.ref('users/' + S.uid + '/balance').transaction(cur => {
    if (n(cur) < amount) return;
    return n(cur) - amount;
  });
  if (!ok.committed) return toast('Insufficient balance', 'error');
  await db.ref('withdraws').push({
    uid: S.uid, phone: S.phone, amount, number, method, status: 'pending', time: now()
  });
  toast('Withdraw requested', 'success');
  $('#wit-amount').value = '';
}

async function saveProfile() {
  const nick = $('#prof-nick').value.trim();
  if (!nick) return toast('Nickname required', 'error');
  await db.ref('users/' + S.uid + '/nickname').set(nick);
  toast('Profile saved', 'success');
}

/* ═══════════════════════════════════════════════════════════
   CHAT
   ═══════════════════════════════════════════════════════════ */
function openChat() {
  if (S.chatOpen) return;
  S.chatOpen = true;
  db.ref('chats/' + S.uid + '/unreadUser').set(false);
  const wrap = document.createElement('div');
  wrap.id = 'chat-wrap';
  wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9999;display:flex;align-items:flex-end;justify-content:center';
  wrap.innerHTML = `
    <div style="width:100%;max-width:480px;height:80vh;background:#fff;border-radius:20px 20px 0 0;display:flex;flex-direction:column;overflow:hidden">
      <div style="padding:14px 16px;background:#4A8CD3;color:#fff;display:flex;justify-content:space-between;align-items:center">
        <div>
          <div style="font-weight:700">Support Chat</div>
          <div style="font-size:11px;opacity:.85">We typically reply fast</div>
        </div>
        <button onclick="closeChat()" style="background:rgba(255,255,255,.2);border:none;color:#fff;width:36px;height:36px;border-radius:50%;cursor:pointer"><i class="fas fa-xmark"></i></button>
      </div>
      <div id="chat-msgs" style="flex:1;overflow-y:auto;padding:14px;background:#f8fafc;display:flex;flex-direction:column;gap:8px"></div>
      <div style="padding:10px;border-top:1px solid #DDE5EE;display:flex;gap:8px">
        <input id="chat-input" placeholder="Type a message..." style="flex:1;padding:12px;border:1px solid #DDE5EE;border-radius:10px;font-size:14px" onkeyup="if(event.key==='Enter')sendChatMsg()">
        <button onclick="sendChatMsg()" style="background:#4A8CD3;color:#fff;border:none;width:48px;border-radius:10px;cursor:pointer"><i class="fas fa-paper-plane"></i></button>
      </div>
    </div>
  `;
  document.body.appendChild(wrap);
  renderChatMessages();
}
function closeChat() {
  S.chatOpen = false;
  const w = document.getElementById('chat-wrap');
  if (w) w.remove();
}
function renderChatMessages() {
  const win = $('#chat-msgs');
  if (!win) return;
  const arr = Object.entries(S.chats || {}).map(([id, m]) => ({ ...m, id }))
    .sort((a, b) => (a.time || 0) - (b.time || 0));
  win.innerHTML = arr.length ? arr.map(m => {
    const mine = m.from === 'user';
    return `<div style="max-width:78%;padding:10px 14px;border-radius:14px;font-size:13px;word-wrap:break-word;${mine ? 'align-self:flex-end;background:#4A8CD3;color:#fff' : 'align-self:flex-start;background:#fff;border:1px solid #DDE5EE;color:#00305F'}">
      ${esc(m.text || '')}
      <div style="font-size:10px;opacity:.6;margin-top:3px">${new Date(m.time || 0).toLocaleTimeString()}</div>
    </div>`;
  }).join('') : '<div style="text-align:center;color:#94a3b8;font-size:12px;padding:20px">Say hi to our support team 👋</div>';
  win.scrollTop = win.scrollHeight;
}
async function sendChatMsg() {
  const inp = $('#chat-input');
  const text = (inp?.value || '').trim();
  if (!text || !S.uid) return;
  inp.value = '';
  await db.ref('chats/' + S.uid + '/messages').push({ from: 'user', text, time: now() });
  await db.ref('chats/' + S.uid).update({
    lastMsg: text, lastTime: now(), unreadAdmin: true, phone: S.phone
  });
}

/* ═══════════════════════════════════════════════════════════
   NOTIFICATIONS
   ═══════════════════════════════════════════════════════════ */
function openNotifications() {
  const list = Object.entries(S.notifs || {}).map(([id, nn]) => ({ ...nn, id }))
    .sort((a, b) => (b.time || 0) - (a.time || 0));
  const wrap = document.createElement('div');
  wrap.id = 'notif-wrap';
  wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
  wrap.innerHTML = `
    <div style="background:#fff;border-radius:16px;max-width:420px;width:100%;max-height:80vh;overflow-y:auto;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
        <h3 style="font-size:16px;font-weight:800">Notifications</h3>
        <i class="fas fa-xmark" style="cursor:pointer;color:#94a3b8" onclick="document.getElementById('notif-wrap').remove()"></i>
      </div>
      ${list.length ? list.map(nn => `
        <div style="padding:12px;border:1px solid #DDE5EE;border-radius:10px;margin-bottom:8px">
          <div style="font-weight:700;font-size:13px;color:#00305F">${esc(nn.title)}</div>
          <div style="font-size:12px;color:#5B7B9A;margin-top:4px">${esc(nn.body)}</div>
          <div style="font-size:10px;color:#94a3b8;margin-top:6px">${new Date(nn.time || 0).toLocaleString()}</div>
        </div>`).join('') : '<div style="color:#94a3b8;text-align:center;padding:30px">No notifications</div>'}
    </div>
  `;
  document.body.appendChild(wrap);
}

/* ═══════════════════════════════════════════════════════════
   GAME CONTROL READERS (Admin sets → Game obeys)
   ═══════════════════════════════════════════════════════════ */
async function getAviatorCrash() {
  const snap = await db.ref('gameControl/aviator').once('value');
  const ctrl = snap.val() || {};
  let crash;
  if (ctrl.mode === 'manual' && ctrl.nextRoundForced != null) {
    crash = Number(ctrl.nextRoundForced);
    await db.ref('gameControl/aviator/nextRoundForced').set(null);
  } else {
    const min = Number(ctrl.minCrash) || 1.0;
    const max = Number(ctrl.maxCrash) || 100.0;
    crash = generateCrash(min, max);
  }
  await db.ref('gameControl/aviator').update({ lastCrash: crash, lastCrashTime: now() });
  await db.ref('gameControl/aviator/history').push({ crash, time: now() });
  return crash;
}
function generateCrash(min, max) {
  const r = Math.random();
  let c;
  if (r < 0.40) c = 1 + Math.random() * 0.5;
  else if (r < 0.70) c = 1.5 + Math.random() * 1.5;
  else if (r < 0.90) c = 3 + Math.random() * 7;
  else if (r < 0.98) c = 10 + Math.random() * 40;
  else c = 50 + Math.random() * 50;
  return Math.min(Math.max(c, min), max);
}

async function getWingoResult() {
  const snap = await db.ref('gameControl/wingo').once('value');
  const ctrl = snap.val() || {};
  let result;
  if (ctrl.mode === 'manual' && ctrl.nextRoundForced != null) {
    result = Number(ctrl.nextRoundForced);
    await db.ref('gameControl/wingo/nextRoundForced').set(null);
  } else if (ctrl.mode === 'manual' && ctrl.nextColorForced) {
    result = pickNumberForColor(ctrl.nextColorForced);
    await db.ref('gameControl/wingo/nextColorForced').set(null);
  } else {
    result = Math.floor(Math.random() * 10);
  }
  await db.ref('gameControl/wingo').update({ lastResult: result, lastResultTime: now() });
  return result;
}
function pickNumberForColor(color) {
  const map = { green: [1, 3, 5, 7, 9], red: [0, 2, 4, 6, 8], violet: [0, 5] };
  const opts = map[color] || [0,1,2,3,4,5,6,7,8,9];
  return opts[Math.floor(Math.random() * opts.length)];
}

async function getMinesPositions() {
  const snap = await db.ref('gameControl/mines').once('value');
  const ctrl = snap.val() || {};
  if (ctrl.mode === 'manual' && Array.isArray(ctrl.nextMines) && ctrl.nextMines.length) {
    const pos = ctrl.nextMines.map(Number);
    await db.ref('gameControl/mines/nextMines').set(null);
    return pos;
  }
  const set = new Set();
  while (set.size < 3) set.add(1 + Math.floor(Math.random() * 25));
  return [...set];
}

async function getChickenRoadBombs() {
  const snap = await db.ref('gameControl/chickenroad').once('value');
  const ctrl = snap.val() || {};
  if (ctrl.mode === 'manual' && Array.isArray(ctrl.nextBombs) && ctrl.nextBombs.length) {
    const pos = ctrl.nextBombs.map(Number);
    await db.ref('gameControl/chickenroad/nextBombs').set(null);
    return pos;
  }
  const set = new Set();
  while (set.size < 4) set.add(1 + Math.floor(Math.random() * 12));
  return [...set];
}

async function getSlotsRTP() {
  const snap = await db.ref('gameControl/slots').once('value');
  const ctrl = snap.val() || {};
  return Number(ctrl.rtp) || 95;
}

/* ═══════════════════════════════════════════════════════════
   GAME LAUNCHER
   ═══════════════════════════════════════════════════════════ */
function launchGame(key) {
  const v = $('#main-view');
  if (key === 'aviator') v.innerHTML = viewAviator();
  else if (key === 'wingo') v.innerHTML = viewWingo();
  else if (key === 'mines') v.innerHTML = viewMines();
  else if (key === 'chickenroad') v.innerHTML = viewChicken();
  else if (key === 'slots') v.innerHTML = viewSlots();
}
function backToGames() { showTab('games'); }

/* ═══════════════════════════════════════════════════════════
   AVIATOR
   ═══════════════════════════════════════════════════════════ */
function viewAviator() {
  return `
    <button onclick="backToGames()" style="background:none;border:none;color:#4A8CD3;font-weight:700;cursor:pointer;margin-bottom:12px"><i class="fas fa-arrow-left"></i> Back</button>
    <div style="background:linear-gradient(135deg,#1e293b,#0f172a);border-radius:16px;padding:30px;text-align:center;margin-bottom:14px;min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center">
      <div id="av-mult" style="font-size:56px;font-weight:900;color:#22c55e">1.00x</div>
      <div id="av-status" style="color:#94a3b8;font-size:13px;margin-top:8px">Place a bet to start</div>
    </div>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px">
      <label style="font-size:12px;color:#5B7B9A">Bet Amount</label>
      <input id="av-bet" type="number" value="10" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <div style="display:flex;gap:8px">
        <button onclick="aviatorBet()" id="av-btn" style="flex:1;padding:14px;background:#4A8CD3;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">Bet</button>
        <button onclick="aviatorCashout()" id="av-cashout" style="flex:1;padding:14px;background:#22c55e;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer;display:none">Cashout</button>
      </div>
    </div>
  `;
}
async function aviatorBet() {
  if (S.aviator.state === 'running') return toast('Round in progress', 'error');
  const bet = n($('#av-bet').value);
  if (bet < 1) return toast('Bet too small', 'error');
  if (bet > n(S.user.balance)) return toast('Insufficient balance', 'error');
  const r = await db.ref('users/' + S.uid + '/balance').transaction(c => n(c) >= bet ? n(c) - bet : undefined);
  if (!r.committed) return toast('Insufficient balance', 'error');
  S.aviator.state = 'running';
  S.aviator.bet = bet;
  S.aviator.cashedOut = false;
  S.aviator.multiplier = 1;
  S.aviator.crashAt = await getAviatorCrash();
  $('#av-btn').style.display = 'none';
  $('#av-cashout').style.display = 'block';
  $('#av-status').textContent = 'Flying...';
  $('#av-mult').style.color = '#22c55e';
  const start = now();
  S.aviator.timer = setInterval(() => {
    const t = (now() - start) / 1000;
    const mult = Math.pow(1.06, t * 2);
    if (mult >= S.aviator.crashAt) {
      S.aviator.multiplier = S.aviator.crashAt;
      $('#av-mult').textContent = S.aviator.crashAt.toFixed(2) + 'x';
      $('#av-mult').style.color = '#ef4444';
      $('#av-status').textContent = 'CRASHED!';
      clearInterval(S.aviator.timer);
      S.aviator.state = 'idle';
      $('#av-btn').style.display = 'block';
      $('#av-cashout').style.display = 'none';
      if (!S.aviator.cashedOut) toast('Lost ৳' + S.aviator.bet, 'error');
    } else {
      S.aviator.multiplier = mult;
      $('#av-mult').textContent = mult.toFixed(2) + 'x';
    }
  }, 100);
}
async function aviatorCashout() {
  if (S.aviator.state !== 'running' || S.aviator.cashedOut) return;
  S.aviator.cashedOut = true;
  const win = S.aviator.bet * S.aviator.multiplier;
  await db.ref('users/' + S.uid + '/balance').transaction(c => n(c) + win);
  toast(`Won ৳${fmt(win)}`, 'success');
  $('#av-cashout').style.display = 'none';
  $('#av-btn').style.display = 'block';
  $('#av-status').textContent = `Cashed out at ${S.aviator.multiplier.toFixed(2)}x`;
}

/* ═══════════════════════════════════════════════════════════
   WINGO
   ═══════════════════════════════════════════════════════════ */
function viewWingo() {
  return `
    <button onclick="backToGames()" style="background:none;border:none;color:#4A8CD3;font-weight:700;cursor:pointer;margin-bottom:12px"><i class="fas fa-arrow-left"></i> Back</button>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px;text-align:center;margin-bottom:14px">
      <div style="font-size:12px;color:#5B7B9A">Next Round</div>
      <div id="wg-timer" style="font-size:32px;font-weight:900;color:#4A8CD3">--s</div>
      <div id="wg-result" style="font-size:14px;color:#5B7B9A;margin-top:6px">Pick a number or color</div>
    </div>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px;margin-bottom:14px">
      <label style="font-size:12px;color:#5B7B9A">Pick Number (0-9)</label>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:8px 0 14px">
        ${[0,1,2,3,4,5,6,7,8,9].map(i => `<button onclick="wgPick('number',${i},9)" style="padding:12px;background:#f1f5f9;border:1px solid #DDE5EE;border-radius:8px;font-weight:800;cursor:pointer">${i}</button>`).join('')}
      </div>
      <label style="font-size:12px;color:#5B7B9A">Pick Color</label>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0 14px">
        <button onclick="wgPick('color','green',2)" style="padding:10px;background:#dcfce7;color:#15803d;border:none;border-radius:8px;font-weight:700;cursor:pointer">Green x2</button>
        <button onclick="wgPick('color','violet',4.5)" style="padding:10px;background:#f3e8ff;color:#7c3aed;border:none;border-radius:8px;font-weight:700;cursor:pointer">Violet x4.5</button>
        <button onclick="wgPick('color','red',2)" style="padding:10px;background:#fee2e2;color:#b91c1c;border:none;border-radius:8px;font-weight:700;cursor:pointer">Red x2</button>
      </div>
      <label style="font-size:12px;color:#5B7B9A">Bet Amount</label>
      <input id="wg-bet" type="number" value="10" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <div id="wg-picks" style="font-size:12px;color:#5B7B9A;margin-bottom:10px">No bet placed</div>
    </div>
  `;
}
function wgPick(type, value, mult) {
  const bet = n($('#wg-bet')?.value) || 10;
  if (bet < 1) return toast('Bet too small', 'error');
  if (bet > n(S.user.balance)) return toast('Insufficient balance', 'error');
  S.wingo.bets.push({ type, value, mult, bet });
  $('#wg-picks').textContent = `${S.wingo.bets.length} bet(s) placed`;
  db.ref('users/' + S.uid + '/balance').transaction(c => n(c) >= bet ? n(c) - bet : undefined);
  toast(`${type} ${value} — ৳${bet}`, 'success');
  if (!S.wingo.timer) startWingoRound();
}
function startWingoRound() {
  let left = 30;
  const update = () => {
    const t = $('#wg-timer');
    if (t) t.textContent = left + 's';
    if (left <= 0) {
      clearInterval(S.wingo.timer);
      S.wingo.timer = null;
      runWingoResult();
    }
    left--;
  };
  update();
  S.wingo.timer = setInterval(update, 1000);
}
async function runWingoResult() {
  const result = await getWingoResult();
  const color = result === 0 || result === 5 ? 'violet' : result % 2 === 0 ? 'red' : 'green';
  const r = $('#wg-result');
  if (r) r.textContent = `Result: ${result} (${color})`;
  let win = 0;
  S.wingo.bets.forEach(b => {
    if (b.type === 'number' && b.value === result) win += b.bet * 9;
    if (b.type === 'color' && b.value === color) win += b.bet * b.mult;
  });
  if (win > 0) {
    await db.ref('users/' + S.uid + '/balance').transaction(c => n(c) + win);
    toast(`Won ৳${fmt(win)}`, 'success');
  }
  S.wingo.bets = [];
  const p = $('#wg-picks');
  if (p) p.textContent = 'No bet placed';
}

/* ═══════════════════════════════════════════════════════════
   MINES
   ═══════════════════════════════════════════════════════════ */
function viewMines() {
  return `
    <button onclick="backToGames()" style="background:none;border:none;color:#4A8CD3;font-weight:700;cursor:pointer;margin-bottom:12px"><i class="fas fa-arrow-left"></i> Back</button>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px;text-align:center;margin-bottom:14px">
      <div style="font-size:12px;color:#5B7B9A">Multiplier</div>
      <div id="mn-mult" style="font-size:28px;font-weight:900;color:#22c55e">1.00x</div>
    </div>
    <div id="mn-grid" style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:14px"></div>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px">
      <label style="font-size:12px;color:#5B7B9A">Bet Amount</label>
      <input id="mn-bet" type="number" value="10" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <div style="display:flex;gap:8px">
        <button onclick="minesStart()" style="flex:1;padding:14px;background:#4A8CD3;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">Start</button>
        <button onclick="minesCashout()" style="flex:1;padding:14px;background:#22c55e;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">Cashout</button>
      </div>
    </div>
  `;
}
function minesStart() {
  if (S.mines.active) return toast('Round in progress', 'error');
  const bet = n($('#mn-bet').value);
  if (bet < 1) return toast('Bet too small', 'error');
  if (bet > n(S.user.balance)) return toast('Insufficient balance', 'error');
  S.mines = { active: true, mines: [], revealed: [], bet };
  db.ref('users/' + S.uid + '/balance').transaction(c => n(c) >= bet ? n(c) - bet : undefined);
  getMinesPositions().then(pos => { S.mines.mines = pos; renderMinesGrid(); });
}
function renderMinesGrid() {
  const grid = $('#mn-grid');
  if (!grid) return;
  grid.innerHTML = '';
  for (let i = 1; i <= 25; i++) {
    const revealed = S.mines.revealed.includes(i);
    const isMine = S.mines.mines.includes(i);
    const show = revealed || (!S.mines.active && isMine);
    const btn = document.createElement('button');
    btn.onclick = () => minesReveal(i);
    btn.style.cssText = `padding:20px 0;border:none;border-radius:8px;cursor:pointer;font-size:18px;font-weight:800;${show && isMine ? 'background:#fee2e2;color:#b91c1c' : show ? 'background:#dcfce7;color:#15803d' : 'background:#f1f5f9;color:#475569'}`;
    btn.textContent = show ? (isMine ? '💣' : '💎') : '?';
    grid.appendChild(btn);
  }
}
function minesReveal(i) {
  if (!S.mines.active || S.mines.revealed.includes(i)) return;
  S.mines.revealed.push(i);
  if (S.mines.mines.includes(i)) {
    S.mines.active = false;
    renderMinesGrid();
    toast('Hit a mine! Lost ৳' + S.mines.bet, 'error');
    return;
  }
  const mult = Math.pow(1.1, S.mines.revealed.length);
  const m = $('#mn-mult');
  if (m) m.textContent = mult.toFixed(2) + 'x';
  renderMinesGrid();
}
async function minesCashout() {
  if (!S.mines.active || S.mines.revealed.length === 0) return;
  const mult = Math.pow(1.1, S.mines.revealed.length);
  const win = S.mines.bet * mult;
  S.mines.active = false;
  await db.ref('users/' + S.uid + '/balance').transaction(c => n(c) + win);
  toast(`Won ৳${fmt(win)}`, 'success');
  renderMinesGrid();
}

/* ═══════════════════════════════════════════════════════════
   CHICKEN ROAD
   ═══════════════════════════════════════════════════════════ */
function viewChicken() {
  return `
    <button onclick="backToGames()" style="background:none;border:none;color:#4A8CD3;font-weight:700;cursor:pointer;margin-bottom:12px"><i class="fas fa-arrow-left"></i> Back</button>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px;text-align:center;margin-bottom:14px">
      <div style="font-size:12px;color:#5B7B9A">Multiplier</div>
      <div id="cr-mult" style="font-size:28px;font-weight:900;color:#22c55e">1.00x</div>
      <div id="cr-lane" style="font-size:12px;color:#5B7B9A;margin-top:4px">Lane: 0 / 12</div>
    </div>
    <div id="cr-grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:14px"></div>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px">
      <label style="font-size:12px;color:#5B7B9A">Bet Amount</label>
      <input id="cr-bet" type="number" value="10" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <div style="display:flex;gap:8px">
        <button onclick="chickenStart()" style="flex:1;padding:14px;background:#4A8CD3;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">Start</button>
        <button onclick="chickenCashout()" style="flex:1;padding:14px;background:#22c55e;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">Cashout</button>
      </div>
    </div>
  `;
}
function chickenStart() {
  if (S.chicken.active) return toast('Round in progress', 'error');
  const bet = n($('#cr-bet').value);
  if (bet < 1) return toast('Bet too small', 'error');
  if (bet > n(S.user.balance)) return toast('Insufficient balance', 'error');
  S.chicken = { active: true, bombs: [], lane: 0, bet };
  db.ref('users/' + S.uid + '/balance').transaction(c => n(c) >= bet ? n(c) - bet : undefined);
  getChickenRoadBombs().then(pos => { S.chicken.bombs = pos; renderChickenGrid(); });
}
function renderChickenGrid() {
  const grid = $('#cr-grid');
  if (!grid) return;
  grid.innerHTML = '';
  for (let i = 1; i <= 12; i++) {
    const isBomb = S.chicken.bombs.includes(i);
    const passed = i <= S.chicken.lane;
    const btn = document.createElement('button');
    btn.onclick = () => chickenStep(i);
    btn.style.cssText = `padding:18px 0;border:none;border-radius:8px;cursor:pointer;font-size:16px;font-weight:800;${passed && isBomb ? 'background:#fee2e2;color:#b91c1c' : passed ? 'background:#dcfce7;color:#15803d' : 'background:#f1f5f9;color:#475569'}`;
    btn.textContent = passed ? (isBomb ? '💣' : '🐔') : String(i);
    grid.appendChild(btn);
  }
}
function chickenStep(i) {
  if (!S.chicken.active || i !== S.chicken.lane + 1) return;
  if (S.chicken.bombs.includes(i)) {
    S.chicken.active = false;
    S.chicken.lane = i;
    renderChickenGrid();
    toast('Hit a bomb! Lost ৳' + S.chicken.bet, 'error');
    return;
  }
  S.chicken.lane = i;
  const mult = Math.pow(1.15, S.chicken.lane);
  const m = $('#cr-mult');
  const l = $('#cr-lane');
  if (m) m.textContent = mult.toFixed(2) + 'x';
  if (l) l.textContent = `Lane: ${S.chicken.lane} / 12`;
  renderChickenGrid();
  if (S.chicken.lane === 12) chickenCashout();
}
async function chickenCashout() {
  if (!S.chicken.active || S.chicken.lane === 0) return;
  const mult = Math.pow(1.15, S.chicken.lane);
  const win = S.chicken.bet * mult;
  S.chicken.active = false;
  await db.ref('users/' + S.uid + '/balance').transaction(c => n(c) + win);
  toast(`Won ৳${fmt(win)}`, 'success');
  S.chicken.lane = 0;
  const m = $('#cr-mult');
  const l = $('#cr-lane');
  if (m) m.textContent = '1.00x';
  if (l) l.textContent = 'Lane: 0 / 12';
  renderChickenGrid();
}

/* ═══════════════════════════════════════════════════════════
   SLOTS
   ═══════════════════════════════════════════════════════════ */
function viewSlots() {
  return `
    <button onclick="backToGames()" style="background:none;border:none;color:#4A8CD3;font-weight:700;cursor:pointer;margin-bottom:12px"><i class="fas fa-arrow-left"></i> Back</button>
    <div style="background:#1e293b;border-radius:16px;padding:30px;text-align:center;margin-bottom:14px">
      <div id="sl-reels" style="display:flex;gap:12px;justify-content:center;font-size:48px">🍒🍒🍒</div>
      <div id="sl-result" style="color:#94a3b8;font-size:13px;margin-top:12px">Spin to win!</div>
    </div>
    <div style="background:#fff;border:1px solid #DDE5EE;border-radius:12px;padding:16px">
      <label style="font-size:12px;color:#5B7B9A">Bet Amount</label>
      <input id="sl-bet" type="number" value="10" style="width:100%;padding:10px;border:1px solid #DDE5EE;border-radius:8px;margin:6px 0 10px;font-size:14px">
      <button onclick="slotsSpin()" style="width:100%;padding:14px;background:#4A8CD3;color:#fff;border:none;border-radius:10px;font-weight:700;cursor:pointer">SPIN</button>
    </div>
  `;
}
const SLOT_SYMBOLS = ['🍒', '🍋', '🔔', '⭐', '💎', '7️⃣'];
async function slotsSpin() {
  if (S.slots.spinning) return;
  const bet = n($('#sl-bet').value);
  if (bet < 1) return toast('Bet too small', 'error');
  if (bet > n(S.user.balance)) return toast('Insufficient balance', 'error');
  S.slots.spinning = true;
  db.ref('users/' + S.uid + '/balance').transaction(c => n(c) >= bet ? n(c) - bet : undefined);
  const rtp = await getSlotsRTP();
  const reels = $('#sl-reels');
  const spinInt = setInterval(() => {
    if (reels) reels.textContent = [0,0,0].map(() => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]).join('');
  }, 60);
  setTimeout(async () => {
    clearInterval(spinInt);
    const winChance = rtp / 100;
    const win = Math.random() < winChance * 0.3;
    let symbols;
    if (win) {
      const s = SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)];
      symbols = [s, s, s];
    } else {
      symbols = [0,0,0].map(() => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]);
      if (symbols[0] === symbols[1] && symbols[1] === symbols[2])
        symbols[2] = SLOT_SYMBOLS[(SLOT_SYMBOLS.indexOf(symbols[0]) + 1) % SLOT_SYMBOLS.length];
    }
    if (reels) reels.textContent = symbols.join('');
    const payout = win ? bet * 10 : 0;
    if (payout > 0) {
      await db.ref('users/' + S.uid + '/balance').transaction(c => n(c) + payout);
      const r = $('#sl-result');
      if (r) r.textContent = `Won ৳${fmt(payout)}!`;
      toast(`Won ৳${fmt(payout)}`, 'success');
    } else {
      const r = $('#sl-result');
      if (r) r.textContent = 'No luck. Try again.';
    }
    S.slots.spinning = false;
  }, 1500);
}

/* ═══════════════════════════════════════════════════════════
   BOOTSTRAP
   ═══════════════════════════════════════════════════════════ */
async function bootstrap() {
  const s = await db.ref('settings').once('value');
  S.settings = s.val() || {};
  const savedUid = localStorage.getItem('lvUid');
  const savedPhone = localStorage.getItem('lvPhone');
  if (savedUid && savedPhone) {
    S.uid = savedUid;
    S.phone = savedPhone;
    db.ref('chats/' + savedUid).update({ phone: savedPhone, uid: savedUid });
    attachListeners();
    renderApp();
  } else {
    renderLogin();
  }
}

function renderLogin() {
  const app = $('#app');
  app.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;background:linear-gradient(160deg,#f4f5f8,#e8f0f9,#dce8f4);font-family:Inter,sans-serif">
      <div style="background:#fff;border-radius:20px;padding:36px 28px;width:100%;max-width:400px;box-shadow:0 25px 50px rgba(74,140,211,.18);border:1px solid #DDE5EE;text-align:center">
        <div style="font-size:34px;font-weight:900;color:#4A8CD3;letter-spacing:-.5px">LV<span style="color:#00305F">666</span></div>
        <h2 style="font-size:20px;font-weight:800;color:#00305F;margin:16px 0 4px">Welcome</h2>
        <p style="font-size:13px;color:#5B7B9A;margin-bottom:22px">Login or create account</p>
        <div style="position:relative;margin-bottom:14px">
          <i class="fas fa-phone" style="position:absolute;left:14px;top:50%;transform:translateY(-50%);color:#94a3b8"></i>
          <input id="login-phone" type="tel" placeholder="Phone number" style="width:100%;padding:14px 14px 14px 42px;border:1.5px solid #DDE5EE;border-radius:10px;font-size:14px;background:#f9fafb" onkeyup="if(event.key==='Enter')login()">
        </div>
        <button onclick="login()" style="width:100%;padding:14px;background:#4A8CD3;color:#fff;border:none;border-radius:10px;font-weight:700;font-size:14px;cursor:pointer">Continue</button>
        <p style="font-size:11px;color:#94a3b8;margin-top:18px"><i class="fas fa-shield-halved"></i> LV666 Secure Login</p>
      </div>
    </div>
  `;
}

document.addEventListener('DOMContentLoaded', bootstrap);