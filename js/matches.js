import { db, ref, set, onValue, push, update, get, serverTimestamp } from "./firebase-config.js";
import { currentUser, depositBal, winningBal, userPhone, requireLogin } from "./auth.js";

export let rawMatches = [];
export let activeCategories = {};
export let allParticipants = {};
export let userJoinedMatches = [];
export let currentActiveCategory = null;
export let currentMatchFilter = 'Upcoming';
let currentJoinId = null, currentEntryFee = 0;

// ==========================================
// ✅ ম্যাচ জয়েনের লগ পাঠানোর ফাংশন
// ==========================================
const LOG_API_URL = "https://payment-topaz-nine.vercel.app/api/log";

async function sendJoinLog(details) {
  try {
    await fetch(LOG_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'match_join',
        admin: 'USER_PANEL',
        result: 'success',
        details: details,
        request_time: new Date().toISOString()
      })
    });
  } catch (err) {
    console.error("Join log send error:", err.message);
  }
}

export function initMatches() {
  onValue(ref(db, 'categories'), s => {
    const d = s.val();
    if (d) {
      activeCategories = d;
      const c = document.getElementById('dynamic-category-list');
      c.innerHTML = "";
      Object.entries(d).forEach(([k, v]) => {
        if (!v) return;
        c.innerHTML += `<div class="cat-card-new" onclick="window.openCategory('${k}')"><img src="${v.img}" class="cat-card-img" loading="lazy"><div class="cat-card-info"><div class="cat-card-title">${v.name}</div><div class="cat-card-count" id="count-${k}">0 matches found</div></div></div>`;
      });
      updateCounts();
    }
  });

  onValue(ref(db, 'matches'), s => {
    rawMatches = [];
    const d = s.val();
    if (d) Object.entries(d).forEach(([k, v]) => rawMatches.push({ dbKey: k, ...v }));
    updateCounts();
    if (document.getElementById('matches-view').classList.contains('active')) window.filterMatchTab(currentMatchFilter);
    if (document.getElementById('tab-mymatches-view').classList.contains('active')) loadMyMatches();
    loadResults();
  });

  onValue(ref(db, 'match_participants'), s => {
    allParticipants = s.val() || {};
    calculateJoinedMatches();
  });
}

function calculateJoinedMatches() {
  userJoinedMatches = [];
  if (allParticipants && currentUser) {
    Object.keys(allParticipants).forEach(mk => {
      const parts = Object.values(allParticipants[mk]);
      if (parts.some(p => p.joinedBy === currentUser.uid)) userJoinedMatches.push(mk);
    });
  }
}

function updateCounts() {
  Object.keys(activeCategories).forEach(k => {
    const n = rawMatches.filter(m => m.categoryId === k && m.status !== 'Finished').length;
    const el = document.getElementById(`count-${k}`);
    if (el) el.innerText = `${n} matches found`;
  });
}

export function openCategory(cid) {
  currentActiveCategory = cid;
  document.querySelectorAll('.app-section').forEach(e => e.classList.remove('active'));
  document.getElementById('matches-view').classList.add('active');
  document.body.classList.add('sub-page');
  document.querySelector('.tab-bar').classList.add('hidden');
  window.filterMatchTab('Upcoming');
}

export function filterMatchTab(status) {
  currentMatchFilter = status;
  document.querySelectorAll('.m-tab').forEach(e => e.classList.remove('active'));
  const tab = document.getElementById('mt-' + status);
  if (tab) tab.classList.add('active');
  const c = document.getElementById('matches-container');
  c.innerHTML = "";
  let m = [];
  if (status === 'Upcoming') m = rawMatches.filter(x => x.categoryId === currentActiveCategory && x.status === 'Upcoming');
  else if (status === 'Ongoing') m = rawMatches.filter(x => x.categoryId === currentActiveCategory && x.status === 'Ongoing');
  else m = rawMatches.filter(x => x.categoryId === currentActiveCategory && x.status === 'Finished');
  if (!m.length) c.innerHTML = `<div class="empty-msg">No ${status} Matches Found</div>`;
  else m.forEach(x => c.innerHTML += createMatchCardHTML(x, status === 'Finished' ? 'result' : 'play'));
}

export function loadMyMatches() {
  const c = document.getElementById('mymatches-container');
  if (!c) return;
  c.innerHTML = "";
  if (!currentUser) { c.innerHTML = "<div class='empty-msg'>Login to see matches</div>"; return; }
  const m = rawMatches.filter(x => userJoinedMatches.includes(x.dbKey));
  if (!m.length) c.innerHTML = "<div class='empty-msg'>No joined matches</div>";
  else m.forEach(x => c.innerHTML += createMatchCardHTML(x, 'joined'));
}

export function loadResults() {
  const c = document.getElementById('result-container');
  if (!c) return;
  c.innerHTML = "";
  const m = rawMatches.filter(x => x.status === 'Finished');
  if (!m.length) c.innerHTML = "<div class='empty-msg'>No results yet</div>";
  else m.forEach(x => c.innerHTML += createMatchCardHTML(x, 'result'));
}

function createMatchCardHTML(m, type) {
  const joined = m.joined || 0;
  const total = m.total || 48;
  const perc = Math.min((joined / total) * 100, 100);
  const isJoined = userJoinedMatches.includes(m.dbKey);
  const catImg = activeCategories[m.categoryId] ? activeCategories[m.categoryId].img : '';
  const isFinished = m.status === 'Finished';

  let btnJoinHTML = '';
  if (type === 'play') {
    if (isJoined) btnJoinHTML = `<button class="btn-join-main disabled">JOINED</button>`;
    else btnJoinHTML = `<button class="btn-join-main" onclick="event.stopPropagation(); window.prepJoin('${m.dbKey}','${m.type}',${m.entry},'${m.dbKey}','${m.title}')">Join</button>`;
  } else if (type === 'joined') {
    btnJoinHTML = `<button class="btn-join-main disabled">JOINED</button>`;
  } else {
    btnJoinHTML = `<button class="btn-join-main" onclick="event.stopPropagation(); window.openResultDetails('${m.dbKey}')">RESULT</button>`;
  }

  return `
  <div class="match-card" onclick="${type === 'result' ? `window.openResultDetails('${m.dbKey}')` : `window.openMatchDetails('${m.dbKey}')`}">
    <div class="mc-header">
      <img src="${catImg}" class="mc-thumb" loading="lazy">
      <div class="mc-header-info">
        <div class="mc-title-row">${m.title} | Mobile | Regular</div>
        <div class="mc-date-row">${m.time}</div>
      </div>
    </div>
    <div class="mc-stats-grid">
      <div class="mc-stat-box"><div class="mc-stat-label">WIN PRIZE</div><div class="mc-stat-value">${m.total_prize} TK</div></div>
      <div class="mc-stat-box"><div class="mc-stat-label">ENTRY TYPE</div><div class="mc-stat-value">${m.type}</div></div>
      <div class="mc-stat-box"><div class="mc-stat-label">ENTRY FEE</div><div class="mc-stat-value">${m.entry} TK</div></div>
      <div class="mc-stat-box"><div class="mc-stat-label">PER KILL</div><div class="mc-stat-value">${m.per_kill} TK</div></div>
      <div class="mc-stat-box"><div class="mc-stat-label">MAP</div><div class="mc-stat-value">${m.map}</div></div>
      <div class="mc-stat-box"><div class="mc-stat-label">VERSION</div><div class="mc-stat-value">MOBILE</div></div>
    </div>
    ${type !== 'result' && !isFinished ? `
    <div class="mc-join-row">
      <div class="mc-progress-wrapper">
        <div class="mc-prog-bar"><div class="mc-prog-fill" style="width:${perc}%"></div></div>
        <div class="mc-spots-info"><span>Only ${Math.max(0, total - joined)} spots left</span><span>${joined}/${total}</span></div>
      </div>
      ${btnJoinHTML}
    </div>` : ''}
    <div class="mc-details-row">
      <div class="btn-details" onclick="event.stopPropagation(); window.checkRoom('${m.dbKey}')"><i class="fas fa-key"></i> Room Details</div>
      ${type !== 'result' ? `<div class="btn-details" onclick="event.stopPropagation(); window.openPrizePool('${m.dbKey}')"><i class="fas fa-trophy"></i> Prize Details</div>` : ''}
    </div>
    ${type !== 'result' && !isFinished ? `<div class="mc-footer-timer match-countdown" data-time="${m.timestamp}"><i class="far fa-clock"></i> STARTS IN - Loading...</div>` : ''}
  </div>`;
}

export function openMatchDetails(key) {
  const m = rawMatches.find(x => x.dbKey === key);
  if (!m) return;
  window.toggleLoader(true);
  setTimeout(() => {
    document.querySelectorAll('.app-section').forEach(e => e.classList.remove('active'));
    document.body.classList.add('sub-page');
    document.querySelector('.tab-bar').classList.add('hidden');
    document.getElementById('match-details-view').classList.add('active');
    document.getElementById('md-title').innerText = m.title;
    const timerEl = document.getElementById('md-timer');
    timerEl.dataset.time = m.timestamp;
    document.getElementById('md-time').innerText = "Starts In: " + m.time;
    const pList = document.getElementById('md-p-list');
    pList.innerHTML = "";
    let parts = [];
    if (allParticipants[key]) parts = Object.values(allParticipants[key]);
    document.getElementById('md-count').innerText = `${parts.length}/${m.total || 48}`;
    if (!parts.length) pList.innerHTML = `<div style="text-align:center;padding:20px;color:#999;">No participants yet.</div>`;
    else parts.forEach((p, idx) => {
      pList.innerHTML += `<div class="md-p-row"><div style="width:10%">${idx + 1}</div><div style="width:50%">${p.ign || 'Unknown'}</div><div style="width:20%;text-align:center;">${p.kills || 0}</div><div style="width:20%;text-align:right;">${p.win || 0}</div></div>`;
    });
    window.toggleLoader(false);
  }, 200);
}

export function openResultDetails(key) {
  const m = rawMatches.find(x => x.dbKey === key);
  if (!m) return;
  window.toggleLoader(true);
  setTimeout(() => {
    document.querySelectorAll('.app-section').forEach(e => e.classList.remove('active'));
    document.body.classList.add('sub-page');
    document.querySelector('.tab-bar').classList.add('hidden');
    document.getElementById('result-details-view').classList.add('active');
    const c = document.getElementById('rd-container');
    let parts = [];
    if (allParticipants[key]) { parts = Object.values(allParticipants[key]); parts.sort((a, b) => (b.win || 0) - (a.win || 0)); }
    let winnersHTML = '', fullHTML = '';
    parts.forEach((p, idx) => {
      const row = `<div class="rd-row"><div class="col-hash">${idx + 1}</div><div class="col-name">${p.ign || 'Unknown'}</div><div class="col-kill">${p.kills || 0}</div><div class="col-win">৳${p.win || 0}</div></div>`;
      if (p.win > 0) winnersHTML += row;
      fullHTML += row;
    });
    if (!winnersHTML) winnersHTML = '<div style="padding:10px;text-align:center;color:#777;">No winners yet</div>';
    if (!fullHTML) fullHTML = '<div style="padding:10px;text-align:center;color:#777;">No participants</div>';
    c.innerHTML = `
      <div class="rd-card">
        <div class="rd-title-box"><div class="rd-main-title">${m.title} | Mobile</div><div class="rd-sub-title">Organized On ${m.time}</div></div>
        <div class="rd-stats-row">
          <div class="rd-stat-item"><div>WIN PRIZE</div><div>৳${m.total_prize}</div></div>
          <div class="rd-stat-item"><div>PER KILL</div><div>৳${m.per_kill}</div></div>
          <div class="rd-stat-item"><div>ENTRY FEE</div><div>৳${m.entry}</div></div>
        </div>
        <div class="rd-header-blue">WINNER WINNER CHICKEN DINNER</div>
        <div class="rd-table-head"><div class="col-hash">#</div><div class="col-name">Player Name</div><div class="col-kill">Kills</div><div class="col-win">Winning</div></div>
        ${winnersHTML}
        <div class="rd-header-blue" style="margin-top:10px;">FULL RESULT</div>
        <div class="rd-table-head"><div class="col-hash">#</div><div class="col-name">Player Name</div><div class="col-kill">Kills</div><div class="col-win">Winning</div></div>
        ${fullHTML}
      </div>`;
    window.toggleLoader(false);
  }, 200);
}

export function openPrizePool(key) {
  const m = rawMatches.find(x => x.dbKey === key);
  if (!m) return;
  document.getElementById('prize-modal-subtitle').innerText = m.title;
  const c = document.getElementById('prize-list-content');
  if (m.prize_desc) c.innerHTML = `<div style="text-align:left;font-size:14px;color:#333;line-height:1.6;">${m.prize_desc.replace(/\n/g, '<br>')}</div>`;
  else {
    const total = m.total_prize;
    const w = Math.floor(total * 0.4), s = Math.floor(total * 0.2), t = Math.floor(total * 0.1);
    c.innerHTML = `<div class="prize-row"><span class="prize-icon">👑</span> Winner - ${w} Taka</div><div class="prize-row"><span class="prize-icon">🥈</span> 2nd - ${s} Taka</div><div class="prize-row"><span class="prize-icon">🥉</span> 3rd - ${t} Taka</div><div class="prize-row"><span class="prize-icon">🔥</span> Per Kill : Based on Match</div><div class="prize-row"><span class="prize-icon">🏆</span> Total: ${total} Taka</div>`;
  }
  document.getElementById('prize-modal').classList.add('active');
}

export function checkRoom(key) {
  if (!currentUser) {
    requireLogin('রুম ডিটেইলস দেখতে লগইন করুন');
    return;
  }
  const m = rawMatches.find(x => x.dbKey === key);
  if (!m) return;
  const isJoined = userJoinedMatches.includes(key);
  if (isJoined) {
    const rId = m.room_id || '', rPass = m.room_pass || '';
    if (!rId || rId === 'undefined' || rId.length < 2) {
      Swal.fire({ icon: 'info', title: 'অপেক্ষা করুন', text: 'ম্যাচ শুরুর ১০ মিনিট আগে দেওয়া হবে', confirmButtonText: 'ঠিক আছে' });
    } else {
      document.getElementById('popup-room-id').innerText = rId;
      document.getElementById('popup-room-pass').innerText = rPass;
      document.getElementById('room-modal').classList.add('active');
    }
  } else {
    document.getElementById('join-warning-modal').classList.add('active');
  }
}

export function prepJoin(id, type, fee, key, title) {
  // ✅ গেস্ট চেক — লগইন না থাকলে লগইন পেজে রিডাইরেক্ট
  if (requireLogin('ম্যাচে জয়েন করতে লগইন করুন')) return;

  if (userJoinedMatches.includes(id)) { Swal.fire({ icon: 'warning', title: 'Already Joined', text: 'You have already joined!' }); return; }
  currentJoinId = id; currentEntryFee = fee;
  document.getElementById('join-page-title').innerText = title || "Match Joining";
  document.getElementById('join-page-meta').innerText = new Date().toLocaleDateString();

  const match = rawMatches.find(x => x.dbKey === key);
  const winPrize = match?.total_prize || 0;
  document.getElementById('join-page-win').innerText = winPrize;

  document.getElementById('join-page-fee').innerText = fee;
  document.getElementById('join-page-type').innerText = type;
  let slots = 1;
  if (type && type.toLowerCase().includes('duo')) slots = 2;
  if (type && type.toLowerCase().includes('squad')) slots = 4;
  const ic = document.getElementById('join-inputs-container');
  ic.innerHTML = "";
  // ✅ প্রতিটি প্লেয়ারের জন্য IGN + UID দুটোই ইনপুট
  for (let i = 1; i <= slots; i++) {
    ic.innerHTML += `
      <input type="text" class="join-input p-name" placeholder="Player ${i} IGN (Game Name)" style="margin-bottom:6px;">
      <input type="text" class="join-input p-uid" placeholder="Player ${i} UID (Game UID)" style="margin-bottom:14px;">
    `;
  }
  document.querySelector('.join-btn-full').dataset.key = key;
  document.querySelectorAll('.app-section').forEach(e => e.classList.remove('active'));
  document.body.classList.add('sub-page');
  document.querySelector('.tab-bar').classList.add('hidden');
  document.getElementById('join-match-view').classList.add('active');
}

export function closeJoinPage() {
  document.getElementById('join-match-view').classList.remove('active');
  if (currentActiveCategory) document.getElementById('matches-view').classList.add('active');
  else { document.getElementById('tab-home-view').classList.add('active'); document.body.classList.remove('sub-page'); document.querySelector('.tab-bar').classList.remove('hidden'); }
}

export async function confirmJoin() {
  if (requireLogin('ম্যাচে জয়েন করতে লগইন করুন')) return;
  if (userJoinedMatches.includes(currentJoinId)) return Swal.fire({ icon: 'warning', title: 'Already Joined', text: 'You have already joined!' });
  if (allParticipants[currentJoinId]) {
    const ex = Object.values(allParticipants[currentJoinId]).find(p => p.joinedBy === currentUser.uid);
    if (ex) return Swal.fire({ icon: 'warning', title: 'Already Joined', text: 'You are already in this match!' });
  }

  // ✅ IGN + UID দুটোই সংগ্রহ
  const ignInputs = document.querySelectorAll('.p-name');
  const uidInputs = document.querySelectorAll('.p-uid');
  const igns = [];
  const uids = [];
  ignInputs.forEach(i => { if (i.value.trim()) igns.push(i.value.trim()); });
  uidInputs.forEach(i => { if (i.value.trim()) uids.push(i.value.trim()); });

  if (igns.length !== ignInputs.length || uids.length !== uidInputs.length) {
    return Swal.fire('Error', 'সব প্লেয়ারের IGN ও UID পূরণ করুন', 'error');
  }

  const total = currentEntryFee * igns.length;
  if (depositBal < total) return Swal.fire('Error', 'Insufficient Balance', 'error');
  const key = document.querySelector('.join-btn-full').dataset.key;
  const newBal = depositBal - total;
  const currentTime = new Date().toISOString();

  window.toggleLoader(true);
  try {
    // ✅ ১. ইউজারের ব্যালেন্স আপডেট
    await update(ref(db, 'users/' + userPhone), { 'acount-balance': newBal });

    // ✅ ২. প্রতিটি প্লেয়ারের জন্য match_participants-এ IGN + UID সেভ
    for (let i = 0; i < igns.length; i++) {
      await push(ref(db, 'match_participants/' + currentJoinId), {
        ign: igns[i],
        uid: uids[i],
        joinedBy: currentUser.uid,
        kills: 0,
        win: 0,
        joinedAt: currentTime
      });
    }

    // ✅ ৩. ম্যাচের joined কাউন্ট আপডেট
    const mRef = ref(db, 'matches/' + key);
    const snap = await get(mRef);
    const cur = (snap.val() && snap.val().joined) ? snap.val().joined : 0;
    await update(mRef, { joined: cur + igns.length });

    // ✅ ৪. transactions/{uid}-তে সেভ (পুরনো স্ট্রাকচার)
    const tid = push(ref(db, 'transactions/' + currentUser.uid)).key;
    await set(ref(db, 'transactions/' + currentUser.uid + '/' + tid), {
      type: 'Match Join',
      amount: total,
      method: 'Wallet',
      status: 'Success',
      date: new Date().toLocaleString()
    });

    // ✅ ৫. users/{phone}/amount-history-তে সেভ (Transaction History পেজের জন্য)
    const match = rawMatches.find(x => x.dbKey === key);
    const histId = 'join_' + currentJoinId + '_' + Date.now();
    await update(ref(db, 'users/' + userPhone + '/amount-history'), {
      [histId]: {
        amount: total,
        time: currentTime,
        type: 'purchase',
        info: `Match Join - ${match?.title || 'Unknown'}`,
        match_key: currentJoinId,
        match_title: match?.title || 'Unknown',
        entry_fee: currentEntryFee,
        players_count: igns.length,
        igns: igns.join(', '),
        uids: uids.join(', '),
        moderator: 'ALAMIN'
      }
    });

    if (!userJoinedMatches.includes(currentJoinId)) userJoinedMatches.push(currentJoinId);

    // ✅ ৬. টেলিগ্রামে লগ
    await sendJoinLog({
      matchKey: key,
      matchTitle: match?.title || 'Unknown',
      userPhone: userPhone || 'Unknown',
      userEmail: currentUser.email || 'Unknown',
      userName: currentUser.displayName || 'Unknown',
      userUid: currentUser.uid,
      playerIGNs: igns,
      playerUIDs: uids,
      entryFee: currentEntryFee,
      playersCount: igns.length,
      totalPaid: total,
      oldBalance: depositBal,
      newBalance: newBal,
      joinedAfter: cur + igns.length,
      totalSlots: match?.total || 48,
      timestamp: currentTime
    });

    filterMatchTab(currentMatchFilter);
    window.toggleLoader(false);
    Swal.fire({ icon: 'success', title: 'Joined!', text: 'Successfully joined the match.' }).then(() => closeJoinPage());
  } catch (e) {
    window.toggleLoader(false);
    Swal.fire('Error', e.message, 'error');
  }
}
