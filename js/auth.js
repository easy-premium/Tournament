import { auth, db, ref, set, get, onValue, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, updateProfile, serverTimestamp } from "./firebase-config.js";

export let currentUser = null;
export let depositBal = 0;
export let winningBal = 0;
export let userPhone = "";

// ==========================================
// ✅ লগ পাঠানোর ফাংশন
// ==========================================
const LOG_API_URL = "https://payment-topaz-nine.vercel.app/api/log";

async function sendAuthLog(logAction, details) {
  try {
    const logData = {
      action: logAction,
      admin: 'USER_AUTH',
      result: 'success',
      details: details || {},
      request_time: new Date().toISOString()
    };
    const res = await fetch(LOG_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(logData)
    });
    if (!res.ok) console.warn("Auth log send failed:", res.status);
  } catch (err) {
    console.error("Auth log send error:", err.message);
  }
}

// ==========================================
// ✅ এরর কোড → বাংলা মেসেজ
// ==========================================
function getAuthErrorMessage(err) {
  if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
    return 'ইমেইল বা পাসওয়ার্ড ভুল';
  } else if (err.code === 'auth/invalid-email') {
    return 'ইমেইল ঠিকানা সঠিক নয়';
  } else if (err.code === 'auth/too-many-requests') {
    return 'অনেকবার ভুল চেষ্টা হয়েছে, কিছুক্ষণ পর আবার চেষ্টা করুন';
  } else if (err.code === 'auth/email-already-in-use') {
    return 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট আছে';
  } else if (err.code === 'auth/weak-password') {
    return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে';
  } else {
    return err.message || 'অজানা এরর';
  }
}

// ==========================================
// ✅ গেস্ট মোড: লগইন পেজ দেখানো
// ==========================================
export function showLoginPage() {
  document.getElementById('main-content').style.display = 'none';
  document.querySelector('.tab-bar').classList.add('hidden');
  document.getElementById('auth-view').classList.add('active');
  window.toggleAuthMode('login');
}

// ==========================================
// ✅ গেস্ট মোড: লগইন ছাড়া ইউজার চেক
// ==========================================
export function isGuest() {
  return !currentUser;
}

// ==========================================
// ✅ লগইন বাধ্যতামূলক — গেস্ট হলে লগইন পেজে পাঠাবে
// ==========================================
export function requireLogin(msg) {
  if (currentUser) return false; // লগইন আছে → পাস
  if (msg) {
    Swal.fire({
      icon: 'info',
      title: 'লগইন প্রয়োজন',
      text: msg,
      confirmButtonText: 'ঠিক আছে'
    });
  }
  showLoginPage();
  return true; // গেস্ট ছিল → লগইন পেজ দেখানো হয়েছে
}

export function initAuth() {
  onAuthStateChanged(auth, u => {
    currentUser = u;

    if (u) {
      // ✅ লগইন করা ইউজার — সব ডাটা লোড
      document.getElementById('profile-name').innerText = u.displayName || 'User';
      document.getElementById('profile-email').innerText = u.email;
      document.getElementById('ep-name-display').innerText = u.displayName || 'User';
      document.getElementById('ep-email-display').innerText = u.email;
      document.getElementById('ep-username').value = u.displayName || '';
      document.getElementById('ep-email').value = u.email;
      document.getElementById('refer-code-display').innerText = u.uid.substring(0,6).toUpperCase();

      onValue(ref(db, 'user_map/' + u.uid), s => {
        const map = s.val();
        if (!map || !map.phone) return;
        userPhone = map.phone;
        document.getElementById('ep-phone').value = userPhone;

        onValue(ref(db, 'users/' + userPhone), s2 => {
          const d = s2.val();
          if (d) {
            depositBal = d['acount-balance'] || 0;
            winningBal = 0;
            document.getElementById('profile-bal-dep').innerText = depositBal;
            document.getElementById('profile-bal-win').innerText = winningBal;
            document.getElementById('wallet-balance-display').innerText = depositBal;
            document.getElementById('withdraw-available').innerText = depositBal;
            if (d.phone) document.getElementById('ep-phone').value = d.phone;
          }
        });
      });
    }

    // ✅ গেস্ট বা লগইন — দুটোতেই main-content দেখাবে (গেস্ট মোড)
    document.getElementById('auth-view').classList.remove('active');
    document.getElementById('main-content').style.display = 'block';
    document.querySelector('.tab-bar').classList.remove('hidden');
    window.showTab('home');

    // গেস্ট হলে profile ট্যাবে "Guest User" দেখাবে (আগেই HTML-এ আছে)
    if (!u) {
      document.getElementById('profile-name').innerText = 'Guest User';
      document.getElementById('profile-email').innerText = 'Please login to continue';
    }
  });
}

export function toggleAuthMode(mode) {
  if (mode === 'login') {
    document.getElementById('login-container').style.display = 'flex';
    document.getElementById('register-container').style.display = 'none';
  } else {
    document.getElementById('login-container').style.display = 'none';
    document.getElementById('register-container').style.display = 'flex';
  }
}

export function emailLogin() {
  const e = document.getElementById('login-email').value;
  const p = document.getElementById('login-pass').value;
  if (!e || !p) return Swal.fire('Error', 'Fill all fields', 'error');
  window.toggleLoader(true);
  signInWithEmailAndPassword(auth, e, p)
    .then((cred) => {
      window.toggleLoader(false);
      sendAuthLog('user_login_success', {
        email: e,
        uid: cred.user?.uid || null,
        timestamp: new Date().toISOString()
      });
    })
    .catch(err => {
      window.toggleLoader(false);
      sendAuthLog('user_login_failed', {
        email: e,
        error_code: err.code || 'unknown',
        error_message: err.message || 'unknown',
        timestamp: new Date().toISOString()
      });
      Swal.fire('Error', getAuthErrorMessage(err), 'error');
    });
}

export function emailRegister() {
  const n = document.getElementById('reg-username').value;
  const e = document.getElementById('reg-email').value;
  const ph = document.getElementById('reg-phone').value;
  const p = document.getElementById('reg-pass').value;
  const promo = document.getElementById('reg-promo').value;

  if (!n || !e || !ph || !p) {
    sendAuthLog('user_register_failed', {
      reason: 'missing_fields',
      username: n || null,
      email: e || null,
      phone: ph || null,
      timestamp: new Date().toISOString()
    });
    return Swal.fire('Error', 'Fill all fields', 'error');
  }

  window.toggleLoader(true);

  createUserWithEmailAndPassword(auth, e, p)
    .then(async c => {
      updateProfile(c.user, { displayName: n });

      let bonusAmount = 0;
      try {
        const settingsSnap = await get(ref(db, 'app_settings'));
        if (settingsSnap.exists()) {
          const settings = settingsSnap.val();
          bonusAmount = parseFloat(settings.singup_bonus ?? settings.signup_bonus ?? 0) || 0;
        }
      } catch (bonusErr) {
        console.error("Signup bonus fetch error:", bonusErr);
      }

      const uid = 'UID_' + Date.now();

      set(ref(db, 'users/' + ph), {
        uid: uid,
        username: n,
        email: e,
        phone: ph,
        promo: promo || 'none',
        refBy: 'none',
        'acount-balance': bonusAmount,
        'last-bonus-date': '',
        'amount-history': {
          time: new Date().toISOString(),
          transactionuid: { amount: bonusAmount, info: 'Signup' }
        },
        joinedAt: serverTimestamp()
      });

      set(ref(db, 'user_map/' + c.user.uid), { phone: ph });

      window.toggleLoader(false);

      sendAuthLog('user_register_success', {
        username: n,
        email: e,
        phone: ph,
        promo: promo || 'none',
        bonus_amount: bonusAmount,
        uid: c.user.uid,
        timestamp: new Date().toISOString()
      });
    })
    .catch(err => {
      window.toggleLoader(false);
      sendAuthLog('user_register_failed', {
        username: n,
        email: e,
        phone: ph,
        promo: promo || 'none',
        error_code: err.code || 'unknown',
        error_message: err.message || 'unknown',
        timestamp: new Date().toISOString()
      });
      Swal.fire('Error', getAuthErrorMessage(err), 'error');
    });
}

export function handleLogout() {
  Swal.fire({
    title: 'Logout?', text: 'Are you sure?', icon: 'warning',
    showCancelButton: true, confirmButtonColor: '#3085d6', cancelButtonColor: '#d33', confirmButtonText: 'Yes'
  }).then(r => {
    if (r.isConfirmed) {
      const userEmail = currentUser?.email || 'unknown';
      const uid = currentUser?.uid || 'unknown';
      signOut(auth).then(() => {
        sendAuthLog('user_logout', {
          email: userEmail,
          uid: uid,
          timestamp: new Date().toISOString()
        });
      });
    }
  });
}
