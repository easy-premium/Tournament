import { db, ref, set, onValue, push, update, get, serverTimestamp } from "./firebase-config.js";
import { currentUser, depositBal, winningBal } from "./auth.js";

let currentPayMethod = 'bkash';

export function switchPayTab(t) {
  currentPayMethod = t;
  document.querySelectorAll('.am-card').forEach(e => e.classList.remove('active'));
  document.getElementById(`tab-${t}`).classList.add('active');
  document.querySelectorAll('.am-box').forEach(e => e.style.display = 'none');
  document.getElementById(`content-${t}`).style.display = 'block';
  const btn = document.querySelector('.am-verify-btn');
  if (t === 'bkash') btn.style.backgroundColor = '#E2136E';
  if (t === 'rocket') btn.style.backgroundColor = '#8C3494';
  if (t === 'nagad') btn.style.backgroundColor = '#F7941D';
}

export function triggerVerify() { verifyAutoPay(currentPayMethod); }

async function verifyAutoPay(method) {
  if (!currentUser) return;
  const trxId = document.getElementById(`trx-${method}`).value.trim();
  const amount = parseFloat(document.getElementById(`amt-${method}`).value);
  if (!trxId || !amount) return Swal.fire({ icon: 'warning', title: 'Oops', text: 'Enter TrxID and Amount' });
  const usedSnap = await get(ref(db, `AutoPay/${trxId}`));
  if (usedSnap.exists()) return Swal.fire({ icon: 'error', title: 'Failed', text: 'This TrxID already used!' });
  const apiSnap = await get(ref(db, 'XNXANIKPAY'));
  let found = null;
  if (apiSnap.exists()) Object.values(apiSnap.val()).forEach(p => { if (p.txid && p.txid.toLowerCase() === trxId.toLowerCase()) found = p; });
  if (found) {
    const amt = parseFloat(found.amount) || amount;
    await update(ref(db, 'users/' + currentUser.uid), { deposit: depositBal + amt });
    await set(ref(db, `AutoPay/${trxId}`), { amount: amt, usedBy: currentUser.uid, time: serverTimestamp() });
    const txKey = push(ref(db, 'transactions/' + currentUser.uid)).key;
    await set(ref(db, 'transactions/' + currentUser.uid + '/' + txKey), { type: 'Deposit (Auto)', amount: amt, method, status: 'Success', txID: txKey, date: new Date().toLocaleString() });
    Swal.fire({ icon: 'success', title: 'Success', text: `Added ${amt} TK!` }).then(() => {
      document.getElementById(`trx-${method}`).value = '';
      document.getElementById(`amt-${method}`).value = '';
      window.navigateSub('wallet');
    });
  } else {
    Swal.fire({ icon: 'error', title: 'Invalid', text: 'Invalid TrxID. Contact support.' });
  }
}

export function selectWithdrawMethod(el, method) {
  document.querySelectorAll('.method-card').forEach(e => e.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('withdraw-method').value = method;
}

export async function submitWithdraw() {
  if (!currentUser) return Swal.fire('Error', 'Please login first', 'error');
  const amount = parseFloat(document.getElementById('withdraw-amount').value);
  const number = document.getElementById('withdraw-number').value;
  const method = document.getElementById('withdraw-method').value;
  if (!amount || !number) return Swal.fire('Error', 'Please fill all fields', 'error');
  if (amount < 100) return Swal.fire('Error', 'Minimum withdraw is 100 TK', 'error');
  if (amount > winningBal) return Swal.fire('Error', 'Insufficient winning balance', 'error');
  Swal.fire({
    title: 'Confirm Withdraw', text: `Withdraw ${amount} TK to ${method} (${number})?`, icon: 'question',
    showCancelButton: true, confirmButtonColor: '#00c853', cancelButtonColor: '#d33', confirmButtonText: 'Yes, Withdraw'
  }).then(async (result) => {
    if (result.isConfirmed) {
      window.toggleLoader(true);
      try {
        const requestId = push(ref(db, 'withdraw_requests')).key;
        const transactionId = push(ref(db, 'transactions/' + currentUser.uid)).key;
        const timestamp = new Date().toLocaleString();
        await update(ref(db, 'users/' + currentUser.uid), { winning: winningBal - amount });
        await set(ref(db, 'withdraw_requests/' + requestId), {
          userId: currentUser.uid, userName: currentUser.displayName || 'Unknown',
          userEmail: currentUser.email, amount, method, mobileNumber: number,
          status: 'pending', timestamp, requestedAt: serverTimestamp()
        });
        await set(ref(db, 'transactions/' + currentUser.uid + '/' + transactionId), {
          type: 'Withdraw Request', amount, method, number, status: 'Pending', date: timestamp, requestId
        });
        document.getElementById('withdraw-amount').value = '';
        document.getElementById('withdraw-number').value = '';
        window.toggleLoader(false);
        Swal.fire({ icon: 'success', title: 'Request Sent!', text: `Your withdraw request of ${amount} TK submitted.`, confirmButtonText: 'OK' }).then(() => window.navigateSub('wallet'));
      } catch (error) {
        window.toggleLoader(false);
        Swal.fire('Error', 'Failed to submit withdraw request', 'error');
      }
    }
  });
}

export function loadHistory() {
  const l = document.getElementById('history-list');
  if (!l) return;
  l.innerHTML = "<div style='padding:20px;text-align:center;'>Loading...</div>";
  if (!currentUser) return;
  onValue(ref(db, 'transactions/' + currentUser.uid), s => {
    l.innerHTML = "";
    const d = s.val();
    if (d) {
      Object.values(d).reverse().forEach(t => {
        const displayTitle = t.type || 'Transaction';
        const displayId = t.txID ? `#${t.txID.substring(0, 4)}` : '#TRX';
        l.innerHTML += `<div class="history-card" style="border-left:5px solid ${t.type.includes('Deposit') ? 'green' : 'red'};"><div class="hc-left"><div class="hc-title">${displayTitle}</div><div class="hc-date">${t.date}</div><div class="hc-amount">Won: ${t.type.includes('Win') ? t.amount : 0}</div></div><div class="hc-right"><div class="hc-tag">${displayId}</div><div style="font-size:10px;color:#888;">${t.status || 'Success'}</div></div></div>`;
      });
    } else l.innerHTML = "<div class='empty-msg'>No Transactions</div>";
  });
}

export function loadNotifs() {
  const l = document.getElementById('notif-list-container');
  if (!l) return;
  onValue(ref(db, 'notifications'), s => {
    l.innerHTML = "";
    const d = s.val();
    if (d) Object.values(d).reverse().forEach(n => {
      l.innerHTML += `<div style="padding:15px;border-bottom:1px solid #eee;font-weight:bold;">${n.title}<br><span style="font-weight:normal;font-size:13px;color:#666;">${n.body}</span></div>`;
    });
  });
}

export async function saveProfile() {
  const n = document.getElementById('ep-username').value;
  const ph = document.getElementById('ep-phone').value;
  const curP = document.getElementById('ep-pass-cur').value;
  const newP = document.getElementById('ep-pass-new').value;
  const conP = document.getElementById('ep-pass-con').value;
  const { updateProfile, updatePassword, reauthenticateWithCredential, EmailAuthProvider } = await import("./firebase-config.js");
  const promises = [];
  window.toggleLoader(true);
  if (n && n !== currentUser.displayName) {
    promises.push(updateProfile(currentUser, { displayName: n }).then(() => update(ref(db, 'users/' + currentUser.uid), { username: n })));
  }
  if (ph) promises.push(update(ref(db, 'users/' + currentUser.uid), { phone: ph }));
  if (newP) {
    if (newP !== conP) { window.toggleLoader(false); return Swal.fire('Error', 'New passwords do not match', 'error'); }
    if (!curP) { window.toggleLoader(false); return Swal.fire('Error', 'Current password required', 'error'); }
    const cred = EmailAuthProvider.credential(currentUser.email, curP);
    promises.push(reauthenticateWithCredential(currentUser, cred).then(() => updatePassword(currentUser, newP)));
  }
  Promise.all(promises).then(() => {
    window.toggleLoader(false);
    Swal.fire('Success', 'Profile Updated', 'success');
    document.getElementById('ep-pass-cur').value = '';
    document.getElementById('ep-pass-new').value = '';
    document.getElementById('ep-pass-con').value = '';
  }).catch(e => { window.toggleLoader(false); Swal.fire('Error', e.message, 'error'); });
}
