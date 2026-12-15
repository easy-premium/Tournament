// Firebase ইনিশিয়ালাইজ + সব ফাংশন এক্সপোর্ট
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getDatabase, ref, set, onValue, push, update, get, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, updateProfile, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyAV9XwfLSZIHIZrOPKGnnsSUBetqboqFPw",
  authDomain: "sojib-xmod.firebaseapp.com",
  databaseURL: "https://sojib-xmod-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "sojib-xmod",
  storageBucket: "sojib-xmod.firebasestorage.app",
  messagingSenderId: "137389787618",
  appId: "1:137389787618:web:61f46be46cc55a986e11bb"
};

export const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);

export {
  ref, set, onValue, push, update, get, serverTimestamp,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
  onAuthStateChanged, updateProfile, updatePassword,
  reauthenticateWithCredential, EmailAuthProvider
};
