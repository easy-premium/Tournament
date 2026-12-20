import { db, ref, set, onValue, push, update, get, serverTimestamp } from "./firebase-config.js";
import { currentUser, depositBal, winningBal, userPhone } from "./auth.js";

const PAYMENT_GATE_URL = "https://payment-topaz-nine.vercel.app/";
const MODERATOR_NAME = "ALAMIN";

// ✅ ডুয়াল ক্লিক / বারবার ক্লিক প্রতিরোধের ফ্ল্যাগ
let _paymentRedirecting = false;

// ===== Add Money -> পেমেন্ট গেটে রিডাইরেক্ট (একই ট্যাবে, ডুয়াল ক্লিক প্রতিরোধ) =====
export function openPaymentGate() {
  // ✅ ইতিমধ্যে রিডাইরেক্ট চলছে — দ্বিতীয়বার ক্লিক কাজ করবে না
  if (_paymentRedirecting) return;

  if (!currentUser) {
    return Swal.fire('Error', 'Please login first', 'error');
  }
  const phone = userPhone;
  if (!phone) {
    return Swal.fire('Error', 'Phone number not found', 'error');
  }

  _paymentRedirecting = true;

  const url = `${PAYMENT_GATE_URL}?moderator=${encodeURIComponent(MODERATOR_NAME)}&user=${encodeURIComponent(phone)}`;

  // ✅ একই ট্যাবে ওপেন (নতুন ট্যাবে নয়)
  window.location.href = url;

  // ✅ ৩ সেকেন্ড পর ফ্ল্যাগ রিসেট (যদি রিডাইরেক্ট বাতিল হয় বা ব্যাক করে আসে)
  setTimeout(() => { _paymentRedirecting = false; }, 3000);
}

// পুরনো ম্যানুয়াল ফাংশন (খালি রাখা — এরর এড়াতে)
export function switchPayTab() {}
export function triggerVerify() {}

// ===== Withdraw =====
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
  if (amount > depositBal) return Swal.fire('Error', 'Insufficient balance', 'error');

  Swal.fire({
    title: 'Confirm Withdraw',
    text: `Withdraw ${amount} TK to ${method} (${number})?`,
    icon: 'question',
    showCancelButton: true,
    confirmButtonColor: '#00c853',
    cancelButtonColor: '#d33',
    confirmButtonText: 'Yes, Withdraw'
  }).then(async (result) => {
    if (result.isConfirmed) {
      window.toggleLoader(true);
      try {
        const requestId = push(ref(db, 'withdraw_requests')).key;
        const transactionId = push(ref(db, 'transactions/' + currentUser.uid)).key;
        const timestamp = new Date().toLocaleString();

        await update(ref(db, 'users/' + userPhone), { 'acount-balance': depositBal - amount });
        await set(ref(db, 'withdraw_requests/' + requestId), {
          userId: currentUser.uid,
          userName: currentUser.displayName || 'Unknown',
          userEmail: currentUser.email,
          phone: userPhone,
          amount, method, mobileNumber: number,
          status: 'pending', timestamp,
          requestedAt: serverTimestamp()
        });
        await set(ref(db, 'transactions/' + currentUser.uid + '/' + transactionId), {
          type: 'Withdraw Request', amount, method, number,
          status: 'Pending', date: timestamp, requestId
        });

        document.getElementById('withdraw-amount').value = '';
        document.getElementById('withdraw-number').value = '';
        window.toggleLoader(false);
        Swal.fire({
          icon: 'success',
          title: 'Request Sent!',
          text: `Your withdraw request of ${amount} TK submitted.`,
          confirmButtonText: 'OK'
        }).then(() => window.navigateSub('wallet'));
      } catch (error) {
        window.toggleLoader(false);
        Swal.fire('Error', 'Failed to submit withdraw request', 'error');
      }
    }
  });
}

// ===== History =====
export function loadHistory() {
  const l = document.getElementById('history-list');
  if (!l) return;
  l.innerHTML = "<div style='padding:20px;text-align:center;'>Loading...</div>";
  if (!currentUser) return;

  // আলামিনের amount-history থেকে হিস্ট্রি লোড
  onValue(ref(db, 'users/' + userPhone + '/amount-history'), s => {
    l.innerHTML = "";
    const d = s.val();
    if (d) {
      Object.values(d).forEach(t => {
        if (typeof t !== 'object' || !t.amount) return;
        const displayTitle = t.info || t.type || 'Transaction';
        const displayId = t.trx_id ? `#${t.trx_id.substring(0, 6)}` : '#TRX';
        l.innerHTML += `<div class="history-card" style="border-left:5px solid ${t.info && t.info.includes('Deposit') ? 'green' : 'red'};"><div class="hc-left"><div class="hc-title">${displayTitle}</div><div class="hc-date">${t.time || ''}</div><div class="hc-amount">Amount: ${t.amount}</div></div><div class="hc-right"><div class="hc-tag">${displayId}</div></div></div>`;
      });
    } else l.innerHTML = "<div class='empty-msg'>No Transactions</div>";
  });
}

// ===== Notifications =====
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

// ===== Profile Save =====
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
    promises.push(updateProfile(currentUser, { displayName: n }).then(() => update(ref(db, 'users/' + userPhone), { username: n })));
  }
  if (ph && ph !== userPhone) {
    promises.push(update(ref(db, 'users/' + userPhone), { phone: ph }));
    promises.push(update(ref(db, 'user_map/' + currentUser.uid), { phone: ph }));
  }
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
