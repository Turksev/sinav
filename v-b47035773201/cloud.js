import {app,auth,ready,logout} from './auth.js';
import {getDatabase,ref,get,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
export async function connect(){
 await ready;
 const user=auth.currentUser;
 if(!user)return null;
 const handle=ref(getDatabase(app),'sinav211/'+user.uid);
 return {
  user,logout,
  onSessionEnd(end){
   return auth.onAuthStateChanged(next=>{if(next?.uid!==user.uid)end()});
  },
  async read(){ return (await get(handle)).val() },
  async write(rev,content){
   if(auth.currentUser?.uid!==user.uid)throw Error('Oturum sona erdi.');
   const res=await runTransaction(handle,prior=>{
     // The SDK may supply null before fetching the current value on the server.
     if(prior!==null&&prior.revision!==rev)return;
     return {revision:rev+1,updated:serverTimestamp(),content};
   },{applyLocally:false});
   return res.snapshot.val();
  }
 };
}
