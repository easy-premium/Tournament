import { auth, db, ref, set, get, onValue, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, updateProfile, serverTimestamp } from "./firebase-config.js";

export let currentUser = null;
export let depositBal = 0;
export let winningBal = 0;
export let userPhone = "";

export function initAuth() {
  onAuthStateChanged(auth, u => {
    currentUser = u;

    if (u) {
      document.getElementById('profile-name').innerText = u.displayName || 'User';
      document.getElementById('profile-email').innerText = u.email;
      document.getElementById('ep-name-display').innerText = u.displayName || 'User';
      document.getElementById('ep-email-display').innerText = u.email;
      document.getElementById('ep-username').value = u.displayName || '';
      document.getElementById('ep-email').value = u.email;
      document.getElementById('refer-code-display').innerText = u.uid.substring(0,6).toUpperCase();

      // ==== user_map থেকে ফোন নম্বর বের করি ====
      onValue(ref(db, 'user_map/' + u.uid), s => {
        const map = s.val();
        if (!map || !map.phone) return;
        userPhone = map.phone;
        document.getElementById('ep-phone').value = userPhone;

        // ==== আলামিনের স্ট্রাকচার অনুযায়ী users/<phone> থেকে পড়ি ====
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

    if (currentUser) {
      document.getElementById('auth-view').classList.remove('active');
      document.getElementById('main-content').style.display = 'block';
      document.querySelector('.tab-bar').classList.remove('hidden');
      window.showTab('home');
    } else {
      document.getElementById('main-content').style.display = 'none';
      document.querySelector('.tab-bar').classList.add('hidden');
      document.getElementById('auth-view').classList.add('active');
      window.toggleAuthMode('login');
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
    .then(() => window.toggleLoader(false))
    .catch(err => {
      window.toggleLoader(false);
      // ==== Firebase এরর মেসেজ বাংলায় দেখানো ====
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        Swal.fire('Error', 'ইমেইল বা পাসওয়ার্ড ভুল', 'error');
      } else if (err.code === 'auth/invalid-email') {
        Swal.fire('Error', 'ইমেইল ঠিকানা সঠিক নয়', 'error');
      } else if (err.code === 'auth/too-many-requests') {
        Swal.fire('Error', 'অনেকবার ভুল চেষ্টা হয়েছে, কিছুক্ষণ পর আবার চেষ্টা করুন', 'error');
      } else {
        Swal.fire('Error', err.message, 'error');
      }
    });
}

export function emailRegister() {
  const n = document.getElementById('reg-username').value;
  const e = document.getElementById('reg-email').value;
  const ph = document.getElementById('reg-phone').value;
  const p = document.getElementById('reg-pass').value;
  const promo = document.getElementById('reg-promo').value;
  if (!n || !e || !ph || !p) return Swal.fire('Error', 'Fill all fields', 'error');
  window.toggleLoader(true);

  createUserWithEmailAndPassword(auth, e, p).then(async c => {
    updateProfile(c.user, { displayName: n });

    // ==== app_settings থেকে সাইনআপ বোনাস পড়া (singup_bonus / signup_bonus) ====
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
    // ==== আলামিনের ডাটাবেজ স্ট্রাকচার অনুযায়ী ====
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
    // Firebase Auth UID → phone ম্যাপ
    set(ref(db, 'user_map/' + c.user.uid), { phone: ph });
    window.toggleLoader(false);
  }).catch(err => {
    window.toggleLoader(false);
    if (err.code === 'auth/email-already-in-use') {
      Swal.fire('Error', 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট আছে', 'error');
    } else if (err.code === 'auth/weak-password') {
      Swal.fire('Error', 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে', 'error');
    } else if (err.code === 'auth/invalid-email') {
      Swal.fire('Error', 'ইমেইল ঠিকানা সঠিক নয়', 'error');
    } else {
      Swal.fire('Error', err.message, 'error');
    }
  });
}

export function handleLogout() {
  Swal.fire({
    title: 'Logout?', text: 'Are you sure?', icon: 'warning',
    showCancelButton: true, confirmButtonColor: '#3085d6', cancelButtonColor: '#d33', confirmButtonText: 'Yes'
  }).then(r => { if (r.isConfirmed) signOut(auth); });
}
