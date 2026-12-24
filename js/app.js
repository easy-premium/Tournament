import { db, ref, onValue } from "./firebase-config.js";
import { initAuth, toggleAuthMode, emailLogin, emailRegister, handleLogout, userPhone, requireLogin, showLoginPage } from "./auth.js";
import {
  initMatches, openCategory, filterMatchTab, loadMyMatches, loadResults,
  openMatchDetails, openResultDetails, openPrizePool, checkRoom,
  prepJoin, closeJoinPage, confirmJoin
} from "./matches.js";
import {
  switchPayTab, triggerVerify, selectWithdrawMethod, submitWithdraw,
  loadHistory, loadNotifs, saveProfile, openPaymentGate
} from "./wallet.js";

let supportLink = "";
let shopLink = "";

function toggleLoader(show) {
  const l = document.getElementById('global-loader');
  if (show) l.classList.add('active'); else l.classList.remove('active');
}

function showTab(t) {
  // ✅ প্রোটেক্টেড ট্যাব — গেস্ট হলে লগইন পেজে পাঠাও
  const protectedTabs = ['mymatches', 'profile'];
  if (protectedTabs.includes(t)) {
    if (requireLogin('এই সেকশন ব্যবহার করতে লগইন করুন')) return;
  }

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
  if (t === 'add-money') {
    if (requireLogin('টাকা যোগ করতে লগইন করুন')) return;
    openPaymentGate();
    return;
  }

  if (t === 'history') {
    if (requireLogin('লেনদেন দেখতে লগইন করুন')) return;
    const baseUrl = "https://easy-premium.github.io/Tournament/TransactionHistory/index.html";
    const phone = userPhone || "";
    const finalUrl = phone ? `${baseUrl}?user=${encodeURIComponent(phone)}` : baseUrl;
    window.location.href = finalUrl;
    return;
  }

  // ✅ গেস্টদের জন্য অনুমোদিত সেকশন
  const guestAllowed = ['developer', 'PrivacyPolicy'];

  // ✅ প্রোটেক্টেড সেকশন
  const protectedSubs = ['wallet', 'withdraw', 'notifications', 'refer', 'edit-profile'];
  if (protectedSubs.includes(t)) {
    if (requireLogin('এই সেকশন ব্যবহার করতে লগইন করুন')) return;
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
      developer: 'developer-view',
      PrivacyPolicy: 'PrivacyPolicy-view'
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

function initSettings() {
  onValue(ref(db, 'app_settings'), s => {
    const d = s.val();
    if (!d) return;

    if (d.app_name) document.title = d.app_name;

    const noticeEl = document.getElementById('dynamic-notice');
    if (noticeEl && d.notice) noticeEl.innerText = d.notice;

    const bkashEl = document.getElementById('bkash-num-display');
    if (bkashEl && d.bkash_number) bkashEl.innerText = d.bkash_number;

    const nagadEl = document.getElementById('nagad-num-display');
    if (nagadEl && d.nagad_number) nagadEl.innerText = d.nagad_number;

    const rocketEl = document.getElementById('rocket-num-display');
    if (rocketEl && d.rocket_number) rocketEl.innerText = d.rocket_number;

    supportLink = d.support_link || '';
    shopLink = d.shop_link || '';

    if (d.show_popup && d.popup_text) {
      const sp = document.getElementById('startup-popup-content');
      if (sp) sp.innerHTML = d.popup_text.replace(/\n/g, '<br>');
      setTimeout(() => {
        const sm = document.getElementById('startup-modal');
        if (sm) sm.classList.add('active');
      }, 800);
    }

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

// ✅ টাইমার — টাইম শেষ হলে সম্পূর্ণ hide (আর "Match Started" দেখাবে না)
function startTimers() {
  setInterval(() => {
    document.querySelectorAll('.match-countdown').forEach(e => {
      const t = parseInt(e.dataset.time);
      if (isNaN(t)) { e.innerText = "Time TBA"; return; }
      const diff = t - new Date().getTime();
      if (diff < 0) {
        // ✅ টাইমার শেষ — সম্পূর্ণ hide
        e.style.display = 'none';
      } else {
        const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const s = Math.floor((diff % (1000 * 60)) / 1000);
        e.innerText = `Starts In: ${h}h:${m}m:${s}s`;
      }
    });
  }, 1000);
}

Object.assign(window, {
  toggleLoader, showTab, navigateSub, copyToClipboard, openShopLink,
  toggleAuthMode, emailLogin, emailRegister, handleLogout,
  openCategory, filterMatchTab, openMatchDetails, openResultDetails,
  openPrizePool, checkRoom, prepJoin, closeJoinPage, confirmJoin,
  switchPayTab, triggerVerify, selectWithdrawMethod, submitWithdraw, saveProfile,
  openPaymentGate,
  showLoginPage
});

initAuth();
initMatches();
initSettings();
startTimers();
