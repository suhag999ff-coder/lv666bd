/* ═══════════════════════════════════════════════════════════
   LV666 ADMIN — Auto-seed payment numbers (v2 with migration)
   bKash: 01619908049 | Nagad: +8801619908049 | Rocket: +8801619908049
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
firebase.auth().signInAnonymously().catch(e => console.warn('Auth:', e.message));

db.ref('.info/connected').on('value', s => {
  const el = document.getElementById('connStatus');
  if (el) el.textContent = s.val() === true ? 'Online' : 'Offline';
  const el2 = document.getElementById('gcSystem');
  if (el2) el2.textContent = s.val() === true ? 'Online' : 'Offline';
});

/* ═══ AUTO-SEED DEFAULT PAYMENT NUMBERS ═══ */
const DEFAULT_SETTINGS = {
  minDeposit: 100, maxDeposit: 25000, minWithdraw: 500,
  depositBonus: 0, turnoverMultiplier: 1, jackpot: 7777,
  bkash:  { on: true, number: '01619908049' },
  nagad:  { on: true, number: '+8801619908049' },
  rocket: { on: true, number: '+8801619908049' },
  maintenance: false, regOpen: true, withdrawOn: true
};

const PAYMENT_SEED_VERSION = 2;

async function seedSettings() {
  try {
    const snap = await db.ref('settings').once('value');
    const cur = snap.val() || {};
    const updates = {};
    const currentVersion = Number(cur.paymentSeedVersion) || 0;

    if (currentVersion < PAYMENT_SEED_VERSION) {
      updates.bkash  = { on: cur.bkash?.on  !== false, number: DEFAULT_SETTINGS.bkash.number  };
      updates.nagad  = { on: cur.nagad?.on  !== false, number: DEFAULT_SETTINGS.nagad.number  };
      updates.rocket = { on: cur.rocket?.on !== false, number: DEFAULT_SETTINGS.rocket.number };
      updates.paymentSeedVersion = PAYMENT_SEED_VERSION;
      console.log('✅ Payment numbers migrated to v' + PAYMENT_SEED_VERSION);
    } else {
      if (!cur.bkash?.number)  updates.bkash  = DEFAULT_SETTINGS.bkash;
      if (!cur.nagad?.number)  updates.nagad  = DEFAULT_SETTINGS.nagad;
      if (!cur.rocket?.number) updates.rocket = DEFAULT_SETTINGS.rocket;
    }

    if (Object.keys(updates).length) {
      await db.ref('settings').update(updates);
    }
  } catch(e) { console.warn('Seed failed:', e.message); }
}
seedSettings();

const DEFAULT_ADMIN = { id: "scnoyon11@gmail.com", pass: "scnoyon11@" };
const getAdminId = () => localStorage.getItem('adAdminId') || DEFAULT_ADMIN.id;
const getAdminPass = () => localStorage.getItem('adAdminPass') || DEFAULT_ADMIN.pass;

let USERS = {}, CHATS = {}, DEPOSITS = {}, WITHDRAWS = {};
let GAMES = {}, BANNERS = {}, NOTIFS = {}, SETTINGS = {};
let GAMECTRL = {};
let activeChatUid = null, chatListener = null;
let depFilter = 'pending', withFilter = 'pending';
let adInitialized = false;

const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const n = v => { const x = Number(v); return isNaN(x) ? 0 : x; };
const fmt = v => n(v).toFixed(2);
const fmtTime = t => t ? new Date(t).toLocaleTimeString() : '—';
const fmtDate = t => t ? new Date(t).toLocaleString() : '—';

/* AUTH */
function adLogin() {
  const id = document.getElementById('adEmail').value.trim();
  const pass = document.getElementById('adPass').value;
  const err = document.getElementById('adErr');
  if (id === getAdminId() && pass === getAdminPass()) {
    sessionStorage.setItem('adLogged', '1');
    document.getElementById('loginPage').classList.add('hidden-el');
    document.getElementById('mainApp').classList.remove('hidden-el');
    adInit();
    adToast('Welcome back!', 'success');
  } else {
    err.textContent = '❌ Invalid credentials';
    err.classList.remove('hidden-el');
  }
}
function adTogglePass() { const p = document.getElementById('adPass'); p.type = p.type === 'password' ? 'text' : 'password'; }
function adLogout() { if (confirm('Logout?')) { sessionStorage.removeItem('adLogged'); location.reload(); } }
if (sessionStorage.getItem('adLogged') === '1') {
  document.getElementById('loginPage').classList.add('hidden-el');
  document.getElementById('mainApp').classList.remove('hidden-el');
  setTimeout(adInit, 100);
}

/* NAV */
function adTab(tab, el) {
  document.querySelectorAll('.ad-nav-item').forEach(x => x.classList.remove('on'));
  if (el) el.classList.add('on');
  document.querySelectorAll('.ad-tab-content').forEach(x => x.classList.add('hidden-el'));
  const t = document.getElementById('tab-' + tab); if (t) t.classList.remove('hidden-el');
  const titles = {
    dashboard:['Dashboard','Platform overview'], users:['Users','Manage user accounts'],
    chat:['Live Chat','Real-time support'], deposits:['Deposits','Approve / reject deposits'],
    withdraws:['Withdraws','Approve / reject withdraws'], gamecontrol:['Game Control','Control game outcomes in real time'],
    games:['Games','Manage game library'], banners:['Banners','Homepage banners'],
    notifications:['Notifications','Broadcast messages'], settings:['Settings','Platform config'],
    security:['Security','Admin credentials']
  };
  document.getElementById('adTitle').textContent = titles[tab][0];
  document.getElementById('adSub').textContent = titles[tab][1];
  if (window.innerWidth < 900) document.getElementById('adSidebar').classList.remove('show');
}
function adToggleSidebar() { document.getElementById('adSidebar').classList.toggle('show'); }

/* INIT */
function adInit() {
  if (adInitialized) return;
  adInitialized = true;
  db.ref('users').on('value', s => { USERS = s.val()||{}; renderDash(); renderUsers(); renderChatList(); });
  db.ref('chats').on('value', s => { CHATS = s.val()||{}; renderChatList(); updateBadges(); });
  db.ref('deposits').on('value', s => { DEPOSITS = s.val()||{}; renderDash(); renderDeposits(); updateBadges(); });
  db.ref('withdraws').on('value', s => { WITHDRAWS = s.val()||{}; renderWithdraws(); updateBadges(); });
  db.ref('settings').on('value', s => { SETTINGS = s.val()||{}; fillSettings(); });
  db.ref('games').on('value', s => { GAMES = s.val()||{}; renderGames(); });
  db.ref('banners').on('value', s => { BANNERS = s.val()||{}; renderBanners(); });
  db.ref('notifications').on('value', s => { NOTIFS = s.val()||{}; renderNotifHistory(); });
  db.ref('gameControl').on('value', s => { GAMECTRL = s.val()||{}; renderGameControl(); });
}

/* DASHBOARD */
function renderDash() {
  const users = Object.values(USERS);
  const totalBal = users.reduce((a,u)=> a + n(u.balance), 0);
  const pending = Object.values(DEPOSITS).filter(d=>d.status==='pending').length;
  const activeChats = Object.values(CHATS).filter(c=>c.messages && Object.keys(c.messages).length>0).length;
  document.getElementById('stUsers').textContent = users.length;
  document.getElementById('stBalance').textContent = '৳' + totalBal.toFixed(2);
  document.getElementById('stPending').textContent = pending;
  document.getElementById('stChats').textContent = activeChats;
  const recUsers = users.sort((a,b)=>(b.joined||0)-(a.joined||0)).slice(0,6);
  document.getElementById('recentUsers').innerHTML = recUsers.length
    ? recUsers.map(u=>`<div class="ad-recent-item"><div class="ad-av">${esc((u.phone||'U').charAt(0))}</div><div><b>${esc(u.phone||'N/A')}</b><small>৳${n(u.balance).toFixed(2)}</small></div></div>`).join('')
    : '<div class="ad-empty">No users yet</div>';
  const recDeps = Object.entries(DEPOSITS).map(([id,d])=>({...d,id})).sort((a,b)=>(b.time||0)-(a.time||0)).slice(0,6);
  document.getElementById('recentDeposits').innerHTML = recDeps.length
    ? recDeps.map(d=>`<div class="ad-recent-item"><div class="ad-av" style="background:#22c55e">৳</div><div><b>৳${n(d.amount).toFixed(2)}</b><small>${esc(d.phone||'-')} · ${esc(d.method||'-')}</small></div><span class="ad-pill ${d.status==='approved'?'green':d.status==='rejected'?'red':'yellow'}">${esc(d.status||'pending')}</span></div>`).join('')
    : '<div class="ad-empty">No deposits yet</div>';
}

/* USERS */
function renderUsers() {
  const q = (document.getElementById('userSearch')?.value||'').toLowerCase();
  const f = document.getElementById('userFilter')?.value||'all';
  const tbody = document.getElementById('usersTable'); if (!tbody) return;
  let list = Object.entries(USERS).map(([uid,u])=>({...u,uid}));
  list = list.filter(u=>{
    if (f!=='all' && (u.status||'active')!==f) return false;
    if (q && !(u.phone||'').toLowerCase().includes(q) && !uid.toLowerCase().includes(q)) return false;
    return true;
  });
  tbody.innerHTML = list.length ? list.map(u=>`<tr>
    <td><div style="display:flex;align-items:center;gap:8px"><span class="ad-mini-av">${esc((u.phone||'U').charAt(0))}</span><span style="font-weight:600">${esc(u.nickname||'-')}</span></div></td>
    <td>${esc(u.phone||'-')}</td>
    <td><b>৳${n(u.balance).toFixed(2)}</b></td>
    <td><span class="ad-pill ${u.status==='blocked'?'red':'green'}">${esc(u.status||'active')}</span></td>
    <td style="font-size:11px;color:#5B7B9A">${u.joined?new Date(u.joined).toLocaleDateString():'-'}</td>
    <td><button class="ad-action-btn" onclick="openEditUser('${esc(u.uid)}')">Edit</button><button class="ad-action-btn ${u.status==='blocked'?'approve':'reject'}" onclick="toggleBlock('${esc(u.uid)}')">${u.status==='blocked'?'Unblock':'Block'}</button></td>
  </tr>`).join('') : '<tr><td colspan="6" class="ad-empty">No users found</td></tr>';
}
function openEditUser(uid) {
  const u = USERS[uid] || {};
  adModal('Edit User', `
    <label class="ad-label">Phone</label><input class="ad-input" value="${esc(u.phone||'')}" readonly>
    <label class="ad-label">Nickname</label><input class="ad-input" id="editNick" value="${esc(u.nickname||'')}">
    <label class="ad-label">Balance (৳)</label><input class="ad-input" type="number" step="0.01" id="editBal" value="${n(u.balance)}">
    <label class="ad-label">VIP Level</label><input class="ad-input" type="number" id="editVip" value="${n(u.vip)}">
    <button class="ad-btn-primary" style="margin-top:12px;width:100%" onclick="saveUser('${esc(uid)}')">Save Changes</button>
  `);
}
function saveUser(uid) {
  db.ref(`users/${uid}`).update({ nickname: document.getElementById('editNick').value, balance: n(document.getElementById('editBal').value), vip: parseInt(document.getElementById('editVip').value)||0 })
    .then(()=>{ adModalClose(); adToast('User updated','success'); }).catch(e=>adToast('Error: '+e.message,'error'));
}
function toggleBlock(uid) {
  const u = USERS[uid]||{}; const newStatus = u.status==='blocked'?'active':'blocked';
  if (!confirm(`Set user status to ${newStatus}?`)) return;
  db.ref(`users/${uid}/status`).set(newStatus).then(()=>adToast('Status updated','success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function exportUsers() {
  const rows = [['UID','Phone','Nickname','Balance','Status','Joined']];
  Object.entries(USERS).forEach(([uid,u])=>{ rows.push([uid,u.phone||'',u.nickname||'',u.balance||0,u.status||'active',u.joined?new Date(u.joined).toISOString():'']); });
  const csv = rows.map(r=>r.map(x=>`"${String(x).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv],{type:'text/csv'}); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'users.csv'; a.click();
}

/* DEPOSITS */
function setDepFilter(f, el) {
  depFilter = f;
  document.querySelectorAll('#depTabs button').forEach(b=>b.classList.remove('on'));
  if (el) el.classList.add('on'); renderDeposits();
}
function renderDeposits() {
  const tbody = document.getElementById('depositsTable'); if (!tbody) return;
  let list = Object.entries(DEPOSITS).map(([id,d])=>({...d,id}));
  if (depFilter !== 'all') list = list.filter(d=>d.status===depFilter);
  list.sort((a,b)=>(b.time||0)-(a.time||0));
  tbody.innerHTML = list.length ? list.map(d=>`<tr>
    <td>${esc(d.phone||'-')}</td>
    <td><b>৳${n(d.amount).toFixed(2)}</b></td>
    <td>${esc(d.method||'-')}</td>
    <td><span class="ad-pill ${d.status==='approved'?'green':d.status==='rejected'?'red':'yellow'}">${esc(d.status||'pending')}</span></td>
    <td style="font-size:11px">${fmtDate(d.time)}</td>
    <td>${d.status==='pending' ? `<button class="ad-action-btn approve" onclick="approveDep('${esc(d.id)}')">✓ Approve</button><button class="ad-action-btn reject" onclick="rejectDep('${esc(d.id)}')">✗ Reject</button>` : '-'}</td>
  </tr>`).join('') : '<tr><td colspan="6" class="ad-empty">No deposits</td></tr>';
}
function approveDep(id) {
  const d = DEPOSITS[id]; if (!d) return;
  if (!d.uid) return adToast('Missing uid on deposit','error');
  if (!confirm(`Approve ৳${n(d.amount).toFixed(2)} for ${d.phone}?`)) return;
  db.ref(`users/${d.uid}/balance`).transaction(cur=>(n(cur)+n(d.amount)))
    .then(()=>{ db.ref(`deposits/${id}`).update({status:'approved',approvedAt:Date.now()}); adToast('Deposit approved','success'); })
    .catch(e=>adToast('Error: '+e.message,'error'));
}
function rejectDep(id) {
  if (!confirm('Reject this deposit?')) return;
  db.ref(`deposits/${id}`).update({status:'rejected',rejectedAt:Date.now()}).then(()=>adToast('Deposit rejected','success')).catch(e=>adToast('Error: '+e.message,'error'));
}

/* WITHDRAWS */
function setWithFilter(f, el) {
  withFilter = f;
  document.querySelectorAll('#withTabs button').forEach(b=>b.classList.remove('on'));
  if (el) el.classList.add('on'); renderWithdraws();
}
function renderWithdraws() {
  const tbody = document.getElementById('withdrawsTable'); if (!tbody) return;
  let list = Object.entries(WITHDRAWS).map(([id,w])=>({...w,id}));
  if (withFilter !== 'all') list = list.filter(w=>w.status===withFilter);
  list.sort((a,b)=>(b.time||0)-(a.time||0));
  tbody.innerHTML = list.length ? list.map(w=>`<tr>
    <td>${esc(w.phone||'-')}</td>
    <td><b>৳${n(w.amount).toFixed(2)}</b></td>
    <td>${esc(w.number||'-')} <br><small style="color:#5B7B9A">${esc(w.method||'')}</small></td>
    <td><span class="ad-pill ${w.status==='approved'?'green':w.status==='rejected'?'red':'yellow'}">${esc(w.status||'pending')}</span></td>
    <td style="font-size:11px">${fmtDate(w.time)}</td>
    <td>${w.status==='pending' ? `<button class="ad-action-btn approve" onclick="approveWith('${esc(w.id)}')">✓ Approve</button><button class="ad-action-btn reject" onclick="rejectWith('${esc(w.id)}')">✗ Reject</button>` : '-'}</td>
  </tr>`).join('') : '<tr><td colspan="6" class="ad-empty">No withdraws</td></tr>';
}
function approveWith(id) {
  const w = WITHDRAWS[id]; if (!w) return;
  if (!w.uid) return adToast('Missing uid on withdraw','error');
  if (!confirm(`Approve ৳${n(w.amount).toFixed(2)} for ${w.phone}?`)) return;
  db.ref(`withdraws/${id}`).update({status:'approved',approvedAt:Date.now()}).then(()=>adToast('Withdraw approved','success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function rejectWith(id) {
  const w = WITHDRAWS[id]; if (!w) return;
  if (!w.uid) return adToast('Missing uid on withdraw','error');
  if (!confirm(`Reject withdraw? ৳${n(w.amount).toFixed(2)} will be refunded.`)) return;
  db.ref(`users/${w.uid}/balance`).transaction(cur=>(n(cur)+n(w.amount)))
    .then(()=>{ db.ref(`withdraws/${id}`).update({status:'rejected',rejectedAt:Date.now()}); adToast('Withdraw rejected & refunded','success'); })
    .catch(e=>adToast('Error: '+e.message,'error'));
}

/* CHAT */
function renderChatList() {
  const el = document.getElementById('chatList'); if (!el) return;
  const list = Object.entries(CHATS).map(([uid,c])=>({...c,uid}))
    .filter(c=>c.messages && Object.keys(c.messages).length>0)
    .sort((a,b)=>(b.lastTime||0)-(a.lastTime||0));
  el.innerHTML = list.length ? list.map(c=>{
    const user = USERS[c.uid]||{};
    const phone = user.phone || c.phone || c.uid;
    const unread = c.unreadAdmin ? 1 : 0;
    return `<div class="ad-conv ${activeChatUid===c.uid?'on':''}" onclick="openChat('${esc(c.uid)}')">
      <div class="ad-av">${esc(phone.charAt(0))}</div>
      <div class="ad-conv-info"><b>${esc(phone)}</b><small>${esc(c.lastMsg||'(no messages)')}</small></div>
      ${unread?'<span class="unread">●</span>':''}
    </div>`;
  }).join('') : '<div class="ad-chat-empty">No conversations yet</div>';
}
function openChat(uid) {
  const prevUid = activeChatUid; activeChatUid = uid;
  const user = USERS[uid]||{}; const c = CHATS[uid]||{};
  const phone = user.phone || c.phone || uid;
  document.getElementById('chatHeaderAv').textContent = phone.charAt(0);
  document.getElementById('chatHeaderName').textContent = phone;
  document.getElementById('chatHeaderPhone').textContent = 'UID: ' + uid;
  db.ref(`chats/${uid}/unreadAdmin`).set(false).catch(()=>{});
  if (chatListener && prevUid) db.ref(`chats/${prevUid}/messages`).off('value', chatListener);
  chatListener = db.ref(`chats/${uid}/messages`).on('value', snap=>{
    const msgs = snap.val()||{};
    const win = document.getElementById('chatWindow');
    const arr = Object.entries(msgs).map(([id,m])=>({...m,id})).sort((a,b)=>(a.time||0)-(b.time||0));
    win.innerHTML = arr.length ? arr.map(m=>`<div class="chat-bubble ${m.from==='admin'?'admin':'user'}">${esc(m.text||'')}<small>${fmtTime(m.time)}</small></div>`).join('') : '<div class="ad-empty">No messages yet</div>';
    win.scrollTop = win.scrollHeight;
  });
  renderChatList();
}
function sendAdminMsg() {
  const input = document.getElementById('adminChatInput');
  const text = input.value.trim();
  if (!text || !activeChatUid) return;
  const uid = activeChatUid;
  db.ref(`chats/${uid}/messages`).push({from:'admin',text,time:Date.now(),read:false})
    .then(()=>{ db.ref(`chats/${uid}`).update({lastMsg:text,lastTime:Date.now(),unreadUser:true,unreadAdmin:false}); input.value = ''; })
    .catch(e=>adToast('Send failed: '+e.message,'error'));
}
function updateBadges() {
  const unreadChats = Object.values(CHATS).filter(c=>c.unreadAdmin).length;
  const badge = document.getElementById('navChatBadge');
  if (badge) { badge.textContent = unreadChats; badge.classList.toggle('hidden-el', unreadChats===0); }
  const pendingDeps = Object.values(DEPOSITS).filter(d=>d.status==='pending').length;
  const dbEl = document.getElementById('navDepBadge');
  if (dbEl) { dbEl.textContent = pendingDeps; dbEl.classList.toggle('hidden-el', pendingDeps===0); }
}

/* GAME CONTROL */
function gcSwitch(name, el) {
  document.querySelectorAll('#gcTabs button').forEach(b => b.classList.remove('on'));
  if (el) el.classList.add('on');
  document.querySelectorAll('.gc-panel').forEach(p => p.classList.add('hidden-el'));
  const p = document.getElementById('gc-' + name); if (p) p.classList.remove('hidden-el');
}
function gcSetMode(game, isManual) {
  const update = { mode: isManual ? 'manual' : 'auto' };
  if (!isManual) {
    update.nextRoundForced = null;
    if (game === 'wingo') update.nextColorForced = null;
    if (game === 'chickenroad') update.nextBombs = null;
    if (game === 'mines') update.nextMines = null;
  }
  db.ref(`gameControl/${game}`).update(update).then(()=>adToast(`${game}: ${isManual?'Manual':'Auto'}`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcClearForce(game) {
  const update = { nextRoundForced: null };
  if (game === 'wingo') update.nextColorForced = null;
  if (game === 'chickenroad') update.nextBombs = null;
  if (game === 'mines') update.nextMines = null;
  db.ref(`gameControl/${game}`).update(update).then(()=>adToast(`${game}: Cleared`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcAvPreset(x) { const el = document.getElementById('gc-av-value'); if (el) el.value = x; gcAvForce(); }
function gcAvForce() {
  const v = parseFloat(document.getElementById('gc-av-value').value);
  if (!v || v < 1) return alert('Crash value must be ≥ 1.0');
  db.ref('gameControl/aviator').update({mode:'manual', nextRoundForced:v, forceSetAt:Date.now()})
    .then(()=>adToast(`✈️ Aviator: ${v.toFixed(2)}x`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcAvSaveRange() {
  const min = parseFloat(document.getElementById('gc-av-min').value) || 1.0;
  const max = parseFloat(document.getElementById('gc-av-max').value) || 100.0;
  if (min < 1) return alert('Min must be ≥ 1.0');
  if (max <= min) return alert('Max must be > Min');
  db.ref('gameControl/aviator').update({minCrash:min,maxCrash:max}).then(()=>adToast(`Range: ${min}x–${max}x`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcWgForce(nVal) {
  db.ref('gameControl/wingo').update({mode:'manual', nextRoundForced:parseInt(nVal), nextColorForced:null, forceSetAt:Date.now()})
    .then(()=>adToast(`🎲 Wingo: ${nVal}`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcWgForceColor(c) {
  db.ref('gameControl/wingo').update({mode:'manual', nextRoundForced:null, nextColorForced:c, forceSetAt:Date.now()})
    .then(()=>adToast(`🎲 Wingo: ${c}`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcCrForce() {
  const s = document.getElementById('gc-cr-bombs').value.trim();
  if (!s) return alert('Enter bomb positions');
  const bombs = s.split(',').map(x=>parseInt(x.trim())).filter(x=>!isNaN(x)&&x>0&&x<=12);
  if (!bombs.length) return alert('Invalid (1-12)');
  db.ref('gameControl/chickenroad').update({mode:'manual', nextBombs:bombs, forceSetAt:Date.now()})
    .then(()=>adToast(`🐔 ${bombs.join(', ')}`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcMnForce() {
  const s = document.getElementById('gc-mn-pos').value.trim();
  if (!s) return alert('Enter mine positions');
  const pos = s.split(',').map(x=>parseInt(x.trim())).filter(x=>!isNaN(x)&&x>0&&x<=25);
  if (!pos.length) return alert('Invalid (1-25)');
  db.ref('gameControl/mines').update({mode:'manual', nextMines:pos, forceSetAt:Date.now()})
    .then(()=>adToast(`💣 ${pos.join(', ')}`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcSlSave() {
  const rtp = parseInt(document.getElementById('gc-sl-rtp').value);
  db.ref('gameControl/slots').update({rtp}).then(()=>adToast(`🎰 RTP: ${rtp}%`,'success')).catch(e=>adToast('Error: '+e.message,'error'));
}
function gcResetAll() {
  if (!confirm('Reset ALL games?')) return;
  db.ref('gameControl').set({
    aviator:{mode:'auto',nextRoundForced:null,minCrash:1.0,maxCrash:100.0},
    wingo:{mode:'auto',nextRoundForced:null,nextColorForced:null},
    chickenroad:{mode:'auto',nextBombs:null},
    mines:{mode:'auto',nextMines:null},
    slots:{rtp:95}
  }).then(()=>adToast('All reset to auto','success')).catch(e=>adToast('Error: '+e.message,'error'));
}

function renderGameControl() {
  const gc = GAMECTRL || {};
  const active = document.activeElement;
  const setTxt = (id,v) => { const e=document.getElementById(id); if(e) e.textContent=v; };
  const setVal = (id,v) => { const e=document.getElementById(id); if(e && active!==e && v!=null) e.value=v; };
  const av = gc.aviator || {};
  const avManual = document.getElementById('gc-av-manual');
  if (avManual && active !== avManual) avManual.checked = av.mode === 'manual';
  setVal('gc-av-min', av.minCrash); setVal('gc-av-max', av.maxCrash);
  const avForce = av.nextRoundForced != null ? Number(av.nextRoundForced) : null;
  const avActive = document.getElementById('gc-av-active');
  if (avActive) avActive.classList.toggle('hidden-el', !(av.mode==='manual' && avForce));
  setTxt('gc-av-active-val', avForce ? avForce.toFixed(2)+'x' : '—');
  setTxt('gc-av-mode', av.mode==='manual' ? 'Manual' : 'Auto');
  setTxt('gc-av-pending', avForce ? avForce.toFixed(2)+'x' : '—');
  setTxt('gc-av-last', av.lastCrash != null ? Number(av.lastCrash).toFixed(2)+'x' : '—');
  setTxt('gc-av-lasttime', fmtTime(av.lastCrashTime));
  const hist = av.history ? Object.values(av.history).sort((a,b)=>b.time-a.time).slice(0,12) : [];
  const hEl = document.getElementById('gc-av-history');
  if (hEl) hEl.innerHTML = hist.length ? hist.map(h=>`<span class="gc-hist-chip ${Number(h.crash)>=2?'big':''}">${Number(h.crash||0).toFixed(2)}x</span>`).join('') : '<span style="color:#94a3b8;font-size:12px">No rounds yet</span>';
  const wg = gc.wingo || {};
  const wgManual = document.getElementById('gc-wg-manual');
  if (wgManual && active !== wgManual) wgManual.checked = wg.mode === 'manual';
  const wgNum = wg.nextRoundForced != null ? wg.nextRoundForced : null;
  const wgCol = wg.nextColorForced || null;
  const wgHasForce = wg.mode==='manual' && (wgNum!=null || wgCol);
  const wgActive = document.getElementById('gc-wg-active');
  if (wgActive) wgActive.classList.toggle('hidden-el', !wgHasForce);
  setTxt('gc-wg-active-val', wgNum!=null ? String(wgNum) : (wgCol||'—'));
  setTxt('gc-wg-mode', wg.mode==='manual' ? 'Manual' : 'Auto');
  setTxt('gc-wg-pending', wgHasForce ? (wgNum!=null?String(wgNum):(wgCol||'—')) : '—');
  setTxt('gc-wg-last', wg.lastResult != null ? String(wg.lastResult) : '—');
  setTxt('gc-wg-lasttime', fmtTime(wg.lastResultTime));
  const cr = gc.chickenroad || {};
  const crManual = document.getElementById('gc-cr-manual');
  if (crManual && active !== crManual) crManual.checked = cr.mode === 'manual';
  const crBombs = Array.isArray(cr.nextBombs) ? cr.nextBombs : [];
  const crHasForce = cr.mode==='manual' && crBombs.length>0;
  const crActive = document.getElementById('gc-cr-active');
  if (crActive) crActive.classList.toggle('hidden-el', !crHasForce);
  setTxt('gc-cr-active-val', crHasForce ? crBombs.join(', ') : '—');
  const mn = gc.mines || {};
  const mnManual = document.getElementById('gc-mn-manual');
  if (mnManual && active !== mnManual) mnManual.checked = mn.mode === 'manual';
  const mnPos = Array.isArray(mn.nextMines) ? mn.nextMines : [];
  const mnHasForce = mn.mode==='manual' && mnPos.length>0;
  const mnActive = document.getElementById('gc-mn-active');
  if (mnActive) mnActive.classList.toggle('hidden-el', !mnHasForce);
  setTxt('gc-mn-active-val', mnHasForce ? mnPos.join(', ') : '—');
  const sl = gc.slots || {};
  const slRtp = document.getElementById('gc-sl-rtp');
  if (slRtp && active !== slRtp && sl.rtp) { slRtp.value = sl.rtp; const valEl = document.getElementById('gc-sl-rtp-val'); if (valEl) valEl.textContent = sl.rtp + '%'; }
  setTxt('gcLastAviator', av.lastCrash != null ? Number(av.lastCrash).toFixed(2)+'x' : '—');
  setTxt('gcLastWingo', wg.lastResult != null ? String(wg.lastResult) : '—');
  setTxt('gcLastUpdate', new Date().toLocaleTimeString());
}

/* GAMES */
function renderGames() {
  const grid = document.getElementById('gamesGrid'); if (!grid) return;
  const list = Object.entries(GAMES);
  grid.innerHTML = list.length ? list.map(([key,g])=>`<div class="ad-game-card ${g.on===false?'off':''}"><button class="ad-del" onclick="delGame('${esc(key)}')">✗</button><img src="${esc(g.img||'')}" onerror="this.style.display='none'"><b>${esc(g.name||key)}</b><small>${esc(g.category||'—')}</small></div>`).join('') : '<div class="ad-empty" style="grid-column:1/-1">No games yet</div>';
}
function addGame() {
  adModal('Add Game', `<label class="ad-label">Game Key</label><input class="ad-input" id="gKey" placeholder="e.g. wingo"><label class="ad-label">Name</label><input class="ad-input" id="gName"><label class="ad-label">Image URL</label><input class="ad-input" id="gImg" placeholder="https://..."><label class="ad-label">Category</label><select class="ad-input" id="gCat"><option value="slots">Slots</option><option value="live">Live Casino</option><option value="crash">Crash</option><option value="sports">Sports</option><option value="table">Table</option></select><button class="ad-btn-primary" style="width:100%;margin-top:12px" onclick="saveGame()">Save</button>`);
}
function saveGame() {
  const key = document.getElementById('gKey').value.trim();
  if (!key) return alert('Key required');
  db.ref(`games/${key}`).set({key, name:document.getElementById('gName').value, img:document.getElementById('gImg').value, category:document.getElementById('gCat').value, on:true, order:Date.now()})
    .then(()=>{ adModalClose(); adToast('Game added','success'); }).catch(e=>adToast('Error: '+e.message,'error'));
}
function delGame(key) { if (!confirm('Delete?')) return; db.ref(`games/${key}`).remove().then(()=>adToast('Deleted','success')).catch(e=>adToast('Error: '+e.message,'error')); }

/* BANNERS */
function renderBanners() {
  const grid = document.getElementById('bannersGrid'); if (!grid) return;
  const list = Object.entries(BANNERS);
  grid.innerHTML = list.length ? list.map(([id,b])=>`<div class="ad-banner-card"><button class="ad-del" onclick="delBanner('${esc(id)}')">✗</button><img src="${esc(b.img||'')}" onerror="this.style.display='none'"><b>Order: ${esc(b.order||'-')}</b></div>`).join('') : '<div class="ad-empty" style="grid-column:1/-1">No banners</div>';
}
function addBanner() {
  adModal('Add Banner', `<label class="ad-label">Image URL</label><input class="ad-input" id="bImg" placeholder="https://..."><label class="ad-label">Link</label><input class="ad-input" id="bLink"><label class="ad-label">Order</label><input class="ad-input" id="bOrder" type="number" value="1"><button class="ad-btn-primary" style="width:100%;margin-top:12px" onclick="saveBanner()">Save</button>`);
}
function saveBanner() {
  const img = document.getElementById('bImg').value.trim();
  if (!img) return alert('Image URL required');
  db.ref('banners').push({img, link:document.getElementById('bLink').value, order:parseInt(document.getElementById('bOrder').value)||1})
    .then(()=>{ adModalClose(); adToast('Banner added','success'); }).catch(e=>adToast('Error: '+e.message,'error'));
}
function delBanner(id) { if (!confirm('Delete?')) return; db.ref(`banners/${id}`).remove().then(()=>adToast('Deleted','success')).catch(e=>adToast('Error: '+e.message,'error')); }

/* NOTIFICATIONS */
function sendNotif() {
  const title = document.getElementById('notifTitle').value.trim();
  const body = document.getElementById('notifBody').value.trim();
  if (!title || !body) return alert('Title & body required');
  db.ref('notifications').push({title, body, target:document.getElementById('notifTarget').value, time:Date.now()})
    .then(()=>{ document.getElementById('notifTitle').value = ''; document.getElementById('notifBody').value = ''; adToast('Notification sent','success'); })
    .catch(e=>adToast('Error: '+e.message,'error'));
}
function renderNotifHistory() {
  const el = document.getElementById('notifHistory'); if (!el) return;
  const list = Object.entries(NOTIFS).map(([id,nn])=>({...nn,id})).sort((a,b)=>(b.time||0)-(a.time||0)).slice(0,15);
  el.innerHTML = list.length ? list.map(nn=>`<div class="ad-recent-item"><div class="ad-av" style="background:#3b82f6"><i class="fas fa-bell" style="font-size:12px"></i></div><div><b>${esc(nn.title)}</b><small>${fmtDate(nn.time)} → ${esc(nn.target)}</small></div></div>`).join('') : '<div class="ad-empty">No notifications sent</div>';
}

/* SETTINGS */
function fillSettings() {
  const s = SETTINGS || {};
  const set = (id,v)=>{ const el=document.getElementById(id); if(el) el.value = v??''; };
  const chk = (id,v)=>{ const el=document.getElementById(id); if(el) el.checked = !!v; };
  set('setMinDep', s.minDeposit??100);
  set('setMaxDep', s.maxDeposit??25000);
  set('setMinWith', s.minWithdraw??500);
  set('setTurnover', s.turnoverMultiplier??1);
  set('setJackpot', s.jackpot??7777);
  set('setBkashNum', s.bkash?.number || DEFAULT_SETTINGS.bkash.number);
  set('setNagadNum', s.nagad?.number || DEFAULT_SETTINGS.nagad.number);
  set('setRocketNum', s.rocket?.number || DEFAULT_SETTINGS.rocket.number);
  set('setDepBonus', s.depositBonus??0);
  chk('setBkashOn', s.bkash?.on ?? true);
  chk('setNagadOn', s.nagad?.on ?? true);
  chk('setRocketOn', s.rocket?.on ?? true);
  chk('setMaintenance', s.maintenance);
  chk('setRegOpen', s.regOpen ?? true);
  chk('setWithOn', s.withdrawOn ?? true);
}
function saveSettings() {
  const num = id => parseFloat(document.getElementById(id).value)||0;
  const chk = id => document.getElementById(id).checked;
  const val = id => document.getElementById(id).value;
  db.ref('settings').update({
    minDeposit:num('setMinDep'), maxDeposit:num('setMaxDep'),
    minWithdraw:num('setMinWith'), turnoverMultiplier:num('setTurnover'),
    jackpot:num('setJackpot'), depositBonus:num('setDepBonus'),
    bkash:{on:chk('setBkashOn'), number:val('setBkashNum')},
    nagad:{on:chk('setNagadOn'), number:val('setNagadNum')},
    rocket:{on:chk('setRocketOn'), number:val('setRocketNum')},
    maintenance:chk('setMaintenance'), regOpen:chk('setRegOpen'), withdrawOn:chk('setWithOn')
  }).then(()=>adToast('Settings saved','success')).catch(e=>adToast('Error: '+e.message,'error'));
}

/* SECURITY */
function changeAdminPass() {
  const cur = document.getElementById('secCurr').value;
  const nw = document.getElementById('secNew').value;
  const cf = document.getElementById('secConf').value;
  if (cur !== getAdminPass()) return alert('Current password wrong');
  if (nw.length < 6) return alert('Min 6 chars');
  if (nw !== cf) return alert('Passwords do not match');
  localStorage.setItem('adAdminPass', nw);
  document.getElementById('secCurr').value = '';
  document.getElementById('secNew').value = '';
  document.getElementById('secConf').value = '';
  adToast('Password updated','success');
}

/* MODAL + TOAST */
function adModal(title, html) {
  document.getElementById('adModalTitle').textContent = title;
  document.getElementById('adModalBody').innerHTML = html;
  document.getElementById('adModal').classList.remove('hidden-el');
}
function adModalClose() { document.getElementById('adModal').classList.add('hidden-el'); }
function adToast(msg, type='info') {
  const t = document.createElement('div');
  t.className = 'ad-toast ' + type;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(()=>t.remove(), 2500);
}