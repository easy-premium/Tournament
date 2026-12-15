import { auth, db, ref, set, onValue, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, updateProfile, serverTimestamp } from "./firebase-config.js";

export let currentUser = null;
export let depositBal = 0;
export let winningBal = 0;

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

      onValue(ref(db, 'users/' + u.uid), s => {
        const d = s.val();
        if (d) {
          depositBal = d.deposit || 0;
          winningBal = d.winning || 0;
          document.getElementById('profile-bal-dep').innerText = depositBal;
          document.getElementById('profile-bal-win').innerText = winningBal;
          document.getElementById('wallet-balance-display').innerText = (depositBal + winningBal);
          document.getElementById('withdraw-available').innerText = winningBal;
          if (d.phone) document.getElementById('ep-phone').value = d.phone;
        }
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
    .catch(err => { window.toggleLoader(false); Swal.fire('Error', err.message, 'error'); });
}

export function emailRegister() {
  const n = document.getElementById('reg-username').value;
  const e = document.getElementById('reg-email').value;
  const ph = document.getElementById('reg-phone').value;
  const p = document.getElementById('reg-pass').value;
  const promo = document.getElementById('reg-promo').value;
  if (!n || !e || !ph || !p) return Swal.fire('Error', 'Fill all fields', 'error');
  window.toggleLoader(true);
  createUserWithEmailAndPassword(auth, e, p).then(c => {
    updateProfile(c.user, { displayName: n });
    set(ref(db, 'users/' + c.user.uid), {
      username: n, email: e, phone: ph, deposit: 0, winning: 0,
      promo: promo || '', joinedAt: serverTimestamp()
    });
    window.toggleLoader(false);
  }).catch(err => { window.toggleLoader(false); Swal.fire('Error', err.message, 'error'); });
}

export function handleLogout() {
  Swal.fire({
    title: 'Logout?', text: 'Are you sure?', icon: 'warning',
    showCancelButton: true, confirmButtonColor: '#3085d6', cancelButtonColor: '#d33', confirmButtonText: 'Yes'
  }).then(r => { if (r.isConfirmed) signOut(auth); });
}
