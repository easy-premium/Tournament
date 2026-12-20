import { db, ref, onValue } from "./firebase-config.js";
import { initAuth, toggleAuthMode, emailLogin, emailRegister, handleLogout, userPhone } from "./auth.js";
import {
  initMatches, openCategory, filterMatchTab, loadMyMatches, loadResults,
  openMatchDetails, openResultDetails, openPrizePool, checkRoom,
  prepJoin, closeJoinPage, confirmJoin
} from "./matches.js";
import {
  switchPayTab, triggerVerify, selectWithdrawMethod, submitWithdraw,
  loadHistory, loadNotifs, saveProfile, openPaymentGate
} from "./wallet.js";

// ===== GLOBAL HELPERS =====
let supportLink = "";
let shopLink = "";

function toggleLoader(show) {
  const l = document.getElementById('global-loader');
  if (show) l.classList.add('active'); else l.classList.remove('active');
}

function showTab(t) {
  toggleLoader(true);
  document.querySelectorAll('.tab-item').forEach(e => e.classList.remove('active'));
  const nav = document.getElementById(`nav-${t}`);
  if (nav) nav.classList.add('active');
  setTimeout(() => {
    document.querySelectorAll('.app-section').forEach(e => e.classList.remove('active'));
    const view = document.getElementById(`tab-${t}-view`);
    if (view) view.classList.add('active');
    if (['shop', 'home', 'mymatches', 'result', 'profile'].includes(t)) {
      document.body.classList.remove('sub-page');
      document.querySelector('.tab-bar').classList.remove('hidden');
    }
    if (t === 'mymatches') loadMyMatches();
    if (t === 'result') loadResults();
    toggleLoader(false);
  }, 200);
}

function navigateSub(t) {
  // ==== Add Money ক্লিক করলে সরাসরি পেমেন্ট গেটে যাবে ====
  if (t === 'add-money') {
    openPaymentGate();
    return;
  }

  // ==== Transaction History ক্লিক করলে সরাসরি TransactionHistory পেজে রিডাইরেক্ট ====
  if (t === 'history') {
    const baseUrl = "https://easy-premium.github.io/Tournament/TransactionHistory/index.html";
    const phone = userPhone || "";
    const finalUrl = phone ? `${baseUrl}?user=${encodeURIComponent(phone)}` : baseUrl;
    window.location.href = finalUrl;
    return;
  }

  toggleLoader(true);
  setTimeout(() => {
    document.querySelectorAll('.app-section').forEach(e => e.classList.remove('active'));
    document.body.classList.add('sub-page');
    document.querySelector('.tab-bar').classList.add('hidden');
    const map = {
      wallet: 'wallet-view',
      withdraw: 'withdraw-view',
      history: 'history-view',
      notifications: 'notifications-view',
      refer: 'refer-view',
      'edit-profile': 'edit-profile-view',
      developer: 'developer-view'
    };
    const targetId = map[t];
    if (targetId) document.getElementById(targetId).classList.add('active');
    if (t === 'notifications') loadNotifs();
    toggleLoader(false);
  }, 200);
}

function copyToClipboard(id) {
  navigator.clipboard.writeText(document.getElementById(id).innerText);
  Swal.fire({ icon: 'success', title: 'Copied!', timer: 1500, showConfirmButton: false });
}

function openShopLink() { if (shopLink) window.open(shopLink, '_blank'); }

// ===== App settings + Banner =====
function initSettings() {
  onValue(ref(db, 'app_settings'), s => {
    const d = s.val();
    if (!d) return;

    if (d.app_name) document.title = d.app_name;
    if (d.notice) document.getElementById('dynamic-notice').innerText = d.notice;
    if (d.bkash_number) document.getElementById('bkash-num-display').innerText = d.bkash_number;
    if (d.nagad_number) document.getElementById('nagad-num-display').innerText = d.nagad_number;
    if (d.rocket_number) document.getElementById('rocket-num-display').innerText = d.rocket_number;

    supportLink = d.support_link || '';
    shopLink = d.shop_link || '';

    if (d.show_popup && d.popup_text) {
      document.getElementById('startup-popup-content').innerHTML = d.popup_text.replace(/\n/g, '<br>');
      setTimeout(() => document.getElementById('startup-modal').classList.add('active'), 800);
    }

    // ==== ব্যানার: শুধু একটি ব্যানার (banner1) — উন্নত ও নিরাপদ ====
    if (d.banners) {
      const w = document.getElementById('banner-slider-wrapper');
      if (w) {
        const bannerValues = Array.isArray(d.banners)
          ? d.banners
          : Object.values(d.banners);

        const firstBanner = bannerValues.find(
          b => b && typeof b === 'object' && (b.img || b.image || b.link)
        );

        if (firstBanner) {
          const imgUrl = firstBanner.img || firstBanner.image || firstBanner.link;
          const targetUrl = firstBanner.url || '';
          const safeUrl = targetUrl.replace(/'/g, "\\'");

          const clickAttr = targetUrl
            ? `onclick="window.open('${safeUrl}','_blank')" style="cursor:pointer"`
            : "";

          w.innerHTML = `
            <div class="slide" ${clickAttr}>
              <img src="${imgUrl}" alt="banner" loading="lazy"
                   onerror="console.warn('Banner image failed:', this.src); this.style.background='linear-gradient(135deg,#e2e8f0,#cbd5e1)'; this.alt='Banner';"
                   style="width:100%;height:180px;object-fit:cover;display:block;">
            </div>`;
        } else {
          w.innerHTML = '';
        }
      }
    }
  });
}

function startTimers() {
  setInterval(() => {
    document.querySelectorAll('.match-countdown').forEach(e => {
      const t = parseInt(e.dataset.time);
      if (isNaN(t)) { e.innerText = "Time TBA"; return; }   // ✅ NaN প্রতিরোধ
      const diff = t - new Date().getTime();
      if (diff < 0) e.innerText = "Match Started";
      else {
        const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const s = Math.floor((diff % (1000 * 60)) / 1000);
        e.innerText = `Starts In: ${h}h:${m}m:${s}s`;
      }
    });
  }, 1000);
}

// ===== সব ফাংশন window-এ এক্সপোর্ট =====
Object.assign(window, {
  toggleLoader, showTab, navigateSub, copyToClipboard, openShopLink,
  toggleAuthMode, emailLogin, emailRegister, handleLogout,
  openCategory, filterMatchTab, openMatchDetails, openResultDetails,
  openPrizePool, checkRoom, prepJoin, closeJoinPage, confirmJoin,
  switchPayTab, triggerVerify, selectWithdrawMethod, submitWithdraw, saveProfile,
  openPaymentGate
});

// ===== START =====
initAuth();
initMatches();
initSettings();
startTimers();
