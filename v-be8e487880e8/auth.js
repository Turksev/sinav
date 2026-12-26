import config from './public-config.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {initializeAuth, browserLocalPersistence, browserSessionPersistence, setPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signOut} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';

export const app=initializeApp(config,'sinav-211');
// Adopt a pre-update tab once. Never restore its old session after a sign-out.
const migrationKey='sinav.211.auth.local.v1';
const legacy=!localStorage.getItem(migrationKey)&&sessionStorage.getItem('sinav.211.mode')==='google';
export const auth=initializeAuth(app,{
 persistence:legacy?[browserLocalPersistence,browserSessionPersistence]:browserLocalPersistence,
 popupRedirectResolver:browserPopupRedirectResolver
});
auth.languageCode='tr';
export const ready=auth.authStateReady().then(async()=>{
 if(legacy)await setPersistence(auth,browserLocalPersistence);
 if(auth.currentUser)localStorage.setItem(migrationKey,'1');
});
export async function login(){
 const result=await signInWithPopup(auth,new GoogleAuthProvider());
 localStorage.setItem(migrationKey,'1');
 return result;
}
export async function logout(){
 const uid=auth.currentUser?.uid;
 localStorage.setItem(migrationKey,'1');
 await signOut(auth);
 if(uid)sessionStorage.removeItem('sinav.211.pending.'+uid);
 sessionStorage.removeItem('sinav.211.mode');
}
