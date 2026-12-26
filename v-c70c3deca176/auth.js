import config from './public-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {initializeAuth, browserSessionPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signOut} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';

export const app=initializeApp(config,'sinav-211');
export const auth=initializeAuth(app,{persistence:browserSessionPersistence,popupRedirectResolver:browserPopupRedirectResolver});
auth.languageCode='tr';
export const ready=auth.authStateReady();
export function login(){
 const provider=new GoogleAuthProvider();
 provider.setCustomParameters({prompt:'select_account'});
 return signInWithPopup(auth,provider);
}
export async function logout(){
 const uid=auth.currentUser?.uid;
 await signOut(auth);
 if(uid)sessionStorage.removeItem('sinav.211.pending.'+uid);
 sessionStorage.removeItem('sinav.211.mode');
}
