/* ============================================================
   BondhuMatch LIVE layer (Firebase compat)
   Demo UI in index.html stays; this file overrides its actions
   with real Firestore data when signed in. If Firebase fails to
   load, the offline demo keeps working (toast explains).
   Collections: bondhu_users, bondhu_posts, bondhu_likes,
   bondhu_matches, bondhu_messages, bondhu_notifications,
   bondhu_reports, bondhu_settings/config, bondhu_refer_codes
   ============================================================ */
(function(){
"use strict";
var $id=function(id){return document.getElementById(id);};
var escHtml=function(s){return String(s==null?"":s).replace(/[&<>\"']/g,function(c){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});};
function L3(en,bn,hi){return (typeof L==="function")?L(en,bn,hi):en;}

/* ---------- state ---------- */
var fb=null, auth=null, db=null, liveUser=null, profile=null;
var firebaseReady=false, firebaseFailed=false, demoMode=false;
var settings={msgFree:50,msgRefer:100,announcement:"",cloudinaryCloud:"",
  cloudinaryPreset:"",premiumPrice:"",postApproval:false};
var unsubs=[], listenersUid=null, livePostIds={}, incomingLikes={}, outgoingSwipes={};
var matchIdByOther={}, lastRead={};
try{lastRead=JSON.parse(localStorage.getItem("bmLastRead")||"{}");}catch(e){lastRead={};}
var refParam="";
try{
  refParam=(new URLSearchParams(location.search).get("ref")||"").trim().toUpperCase();
  if(refParam)localStorage.setItem("bmRef",refParam);
  else refParam=localStorage.getItem("bmRef")||"";
}catch(e){}
var pendingAuthAction=null, errToastShown=false;

/* ---------- originals (demo behaviour) ---------- */
var O={
  submitAuth:window.submitAuth, quickDemo:window.quickDemo,
  oneClickLogin:window.oneClickLogin, finishSetup:window.finishSetup,
  logout:window.logout, publishPost:window.publishPost,
  likePost:window.likePost, addComment:window.addComment,
  resolveSwipe:window.resolveSwipe, makeMatch:window.makeMatch,
  openChat:window.openChat, sendChat:window.sendChat,
  renderMatches:window.renderMatches, readNotif:window.readNotif,
  markAllRead:window.markAllRead, submitReport:window.submitReport,
  blockUser:window.blockUser, openRefer:window.openRefer,
  openMsgLimit:window.openMsgLimit, referLink:window.referLink,
  simulateRefer:window.simulateRefer, buyPremium:window.buyPremium,
  openPremium:window.openPremium, randomChat:window.randomChat,
  openContest:window.openContest, renderAll:window.renderAll,
  renderProfile:window.renderProfile, openReport:window.openReport,
  authorOf:window.authorOf
};
function isLive(){return !!(firebaseReady&&liveUser&&profile&&!demoMode);}
function toastErrOnce(msg){if(!errToastShown){errToastShown=true;toast(msg);}}

/* ---------- auth screen tweaks ---------- */
function livePill(state,text){
  var el=$id("livePill");
  if(!el){
    var hero=document.querySelector("#authScreen .heroArt");
    if(!hero)return;
    el=document.createElement("div");el.id="livePill";el.className="livePill";
    hero.parentNode.insertBefore(el,hero.nextSibling);
  }
  el.className="livePill "+state;
  el.innerHTML="<i></i>"+escHtml(text);
}
function setupAuthUI(){
  var fbBtn=$id("fbBtnText");
  if(fbBtn&&fbBtn.parentNode)fbBtn.parentNode.style.display="none"; /* Google only */
  var authId=$id("authId"); if(authId){authId.type="email";authId.placeholder="you@example.com";}
  if(refParam&&!$id("referBanner")){
    var pill=$id("livePill"), d=document.createElement("div");
    d.id="referBanner";d.className="referBanner";
    d.innerHTML="👫 <b>"+L3("A friend invited you!","বন্ধু আপনাকে আমন্ত্রণ জানিয়েছে!","Dost ne bulaya hai!")
      +"</b><br>"+L3("Create your account — your friend gets +100 messages.",
        "অ্যাকাউন্ট খুলুন — আপনার বন্ধু +১০০ মেসেজ পাবে।","Account banao — dost ko +100 message milega.")
      +" <small>("+escHtml(refParam)+")</small>";
    if(pill&&pill.parentNode)pill.parentNode.insertBefore(d,pill.nextSibling);
  }
  if(!$id("forgotRow")){
    var err=$id("authErr");
    if(err){
      var f=document.createElement("div");f.id="forgotRow";f.className="forgotRow";
      f.innerHTML='<button type="button" onclick="bmForgot()">'
        +L3("Forgot password?","পাসওয়ার্ড ভুলে গেছেন?","Password bhool gaye?")+"</button>";
      err.parentNode.insertBefore(f,err);
    }
  }
}
window.bmForgot=function(){
  var email=($id("authId").value||"").trim();
  if(!firebaseReady){toast(L3("Live is not connected yet","লাইভ এখনো কানেক্ট হয়নি","Live connect nahi hua"));return;}
  if(!email){$id("authErr").textContent=L3("Write your email first, then tap Forgot password.",
    "আগে ইমেইল লিখুন, তারপর পাসওয়ার্ড ভুলে গেছেন চাপুন।","Pehle email likho.");return;}
  auth.sendPasswordResetEmail(email).then(function(){
    toast(L3("Password reset email sent ✓","পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে ✓","Reset email bheja ✓"));
  }).catch(function(e){$id("authErr").textContent=friendlyErr(e);});
};
function friendlyErr(e){
  var c=(e&&e.code)||"";
  if(c.indexOf("email-already-in-use")>-1)return L3("This email already has an account — log in instead.","এই ইমেইলে অ্যাকাউন্ট আছে — লগ ইন করুন।","Email pehle se hai — login karo.");
  if(c.indexOf("wrong-password")>-1||c.indexOf("invalid-credential")>-1||c.indexOf("invalid-login")>-1)
    return L3("Wrong email or password.","ইমেইল বা পাসওয়ার্ড ভুল।","Email ya password galat.");
  if(c.indexOf("user-not-found")>-1)return L3("No account with this email — create one.","এই ইমেইলে অ্যাকাউন্ট নেই — নতুন খুলুন।","Account nahi hai — banao.");
  if(c.indexOf("weak-password")>-1)return L3("Password must be at least 6 characters.","পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।","Password 6+ rakho.");
  if(c.indexOf("invalid-email")>-1)return L3("Please write a correct email.","সঠিক ইমেইল লিখুন।","Sahi email likho.");
  if(c.indexOf("popup")>-1)return L3("Google popup was closed/blocked — try again.","Google পপআপ বন্ধ হয়েছে — আবার চেষ্টা করুন।","Google popup band hua — phir try karo.");
  if(c.indexOf("permission")>-1)return L3("Permission denied — publish the new firestore.rules first (see README).","পারমিশন নেই — আগে নতুন firestore.rules পাবলিশ করুন (README দেখুন)।","Permission nahi — rules publish karo.");
  return (e&&e.message)||String(e);
}

/* ---------- load Firebase compat SDK ---------- */
function loadScript(src){
  return new Promise(function(res,rej){
    var s=document.createElement("script");s.src=src;s.onload=res;s.onerror=rej;
    document.head.appendChild(s);
  });
}
var SDK="https://www.gstatic.com/firebasejs/10.12.2/";
livePill("","Live connecting…");
setupAuthUI();
var loadTimeout=setTimeout(function(){if(!firebaseReady)firebaseFail();},12000);
loadScript(SDK+"firebase-app-compat.js")
 .then(function(){return loadScript(SDK+"firebase-auth-compat.js");})
 .then(function(){return loadScript(SDK+"firebase-firestore-compat.js");})
 .then(initFirebase)
 .catch(function(){firebaseFail();});
function firebaseFail(){
  if(firebaseReady||firebaseFailed)return;
  firebaseFailed=true;clearTimeout(loadTimeout);
  livePill("off",L3("Offline — demo mode","অফলাইন — ডেমো মোড","Offline — demo mode"));
  toast(L3("⚠️ Live connect failed — demo mode is on","⚠️ লাইভ কানেক্ট হয়নি — ডেমো মোড চালু","⚠️ Live connect nahi — demo mode on"));
}
function initFirebase(){
  if(!window.FIREBASE_CONFIG){firebaseFail();return;}
  try{
    fb=firebase.initializeApp(window.FIREBASE_CONFIG);
    auth=firebase.auth();db=firebase.firestore();
  }catch(e){firebaseFail();return;}
  firebaseReady=true;clearTimeout(loadTimeout);
  livePill("on",L3("Live — real accounts","লাইভ — আসল অ্যাকাউন্ট","Live — real account"));
  setupAuthUI();
  listenSettings();
  auth.onAuthStateChanged(function(user){
    if(demoMode)return;
    if(user){liveUser=user;loadProfile(user);}
    else{liveUser=null;profile=null;stopListeners();}
  });
  if(pendingAuthAction){var a=pendingAuthAction;pendingAuthAction=null;a();}
}
function listenSettings(){
  db.collection("bondhu_settings").doc("config").onSnapshot(function(doc){
    if(doc.exists){
      var d=doc.data()||{};
      settings.msgFree=(typeof d.msgFree==="number")?d.msgFree:50;
      settings.msgRefer=(typeof d.msgRefer==="number")?d.msgRefer:100;
      settings.announcement=d.announcement||"";
      settings.cloudinaryCloud=d.cloudinaryCloud||"";
      settings.cloudinaryPreset=d.cloudinaryPreset||"";
      settings.premiumPrice=d.premiumPrice||"";
      settings.postApproval=!!d.postApproval;
    }
    applySettings();
  },function(){/* defaults stay */});
}
function applySettings(){
  if(typeof BM!=="undefined"){
    BM.msgFree=settings.msgFree;BM.msgPerRefer=settings.msgRefer;
    BM.notice=settings.announcement||"";
    BM.cloud={name:settings.cloudinaryCloud,preset:settings.cloudinaryPreset};
  }
  syncMsgCounter();
  if(isLive()&&typeof renderHub==="function")renderHub();
}
function effectiveAllowance(){
  if(!profile)return settings.msgFree;
  var computed=settings.msgFree+(profile.referCount||0)*settings.msgRefer;
  return Math.max(computed,profile.msgAllowance||0);
}
function syncMsgCounter(){
  if(typeof BM==="undefined")return;
  if(profile){
    BM.msgSent=profile.msgUsed||0;
    BM.msgAllowance=effectiveAllowance();
    BM.refers=profile.referCount||0;
    BM.premium=!!profile.premium||BM.refers>=5;      /* tier: 5 refers = premium */
    BM.verified=!!profile.verified||BM.refers>=10;   /* tier: 10 refers = verified */
  }
  if(typeof renderMsgCounter==="function")renderMsgCounter();
}

/* ---------- auth actions ---------- */
function ageOk(){
  if($id("ageCheck")&&$id("ageCheck").checked)return true;
  $id("authErr").textContent=L3("⚠️ Please confirm you are 18 or older first.",
    "⚠️ আগে নিশ্চিত করুন আপনার বয়স ১৮+","⚠️ Pehle 18+ confirm karo.");
  return false;
}
window.submitAuth=function(){
  if(demoMode||firebaseFailed){return O.submitAuth();}
  if(!firebaseReady){
    pendingAuthAction=function(){window.submitAuth();};
    toast(L3("Connecting to live… one moment","লাইভে কানেক্ট হচ্ছে… একটু অপেক্ষা","Live connect ho raha hai…"));
    return;
  }
  if(!ageOk())return;
  var email=($id("authId").value||"").trim(), pass=$id("authPass").value||"";
  var mode=(typeof authMode!=="undefined")?authMode:"login";
  if(mode==="register"&&!($id("regName").value||"").trim()){
    $id("authErr").textContent=L3("Please write your name.","আপনার নাম লিখুন","Naam likho.");return;
  }
  if(!email||pass.length<6){
    $id("authErr").textContent=L3("Enter email and a password (6+ characters).",
      "ইমেইল ও কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন","Email aur 6+ password do.");return;
  }
  $id("authErr").textContent="";
  var btn=$id("authBtn");if(btn)btn.classList.add("busyBtn");
  var p=(mode==="register")
    ?auth.createUserWithEmailAndPassword(email,pass)
    :auth.signInWithEmailAndPassword(email,pass);
  p.then(function(cred){
    if(mode==="register"&&cred.user){
      var nm=($id("regName").value||"").trim();
      if(nm)cred.user.updateProfile({displayName:nm}).catch(function(){});
      $id("pName").value=nm;
    }
    /* onAuthStateChanged -> loadProfile */
  }).catch(function(e){
    $id("authErr").textContent=friendlyErr(e);
  }).finally(function(){if(btn)btn.classList.remove("busyBtn");});
};
window.oneClickLogin=function(provider){
  if(demoMode||firebaseFailed){return O.oneClickLogin(provider);}
  if(provider!=="Google")return;
  if(!ageOk())return;
  if(!firebaseReady){
    pendingAuthAction=function(){window.oneClickLogin("Google");};
    toast(L3("Connecting to live… one moment","লাইভে কানেক্ট হচ্ছে…","Live connect ho raha hai…"));
    return;
  }
  var providerObj=new firebase.auth.GoogleAuthProvider();
  auth.signInWithPopup(providerObj).catch(function(e){
    $id("authErr").textContent=friendlyErr(e);
  });
};
window.quickDemo=function(){
  demoMode=true;
  livePill("off",L3("Demo mode (offline)","ডেমো মোড (অফলাইন)","Demo mode (offline)"));
  return O.quickDemo();
};
window.logout=function(){
  var wasLive=isLive();
  demoMode=false;stopListeners();liveUser=null;profile=null;
  matches={};matchIdByOther={};
  if(wasLive&&auth)auth.signOut().catch(function(){});
  livePill(firebaseReady?"on":"off",firebaseReady
    ?L3("Live — real accounts","লাইভ — আসল অ্যাকাউন্ট","Live — real account")
    :L3("Offline — demo mode","অফলাইন — ডেমো মোড","Offline — demo mode"));
  return O.logout();
};

/* ---------- profile load / create ---------- */
function makeReferCode(uid){
  return "BM-"+uid.slice(0,6).toUpperCase();
}
function loadProfile(user){
  db.collection("bondhu_users").doc(user.uid).get().then(function(doc){
    if(!doc.exists){
      var code=makeReferCode(user.uid);
      profile={
        name:user.displayName||($id("regName")?$id("regName").value.trim():"")||"",
        email:user.email||"",age:0,city:"Dhaka",bio:"",
        photo:user.photoURL||"",interests:["Music","Travel"],
        referCode:code,referredBy:"",referCount:0,
        msgUsed:0,msgAllowance:settings.msgFree,
        premium:false,verified:false,banned:false,status:"approved",
        blocked:[],coins:120,setupDone:false
      };
      var data=Object.assign({},profile,{
        createdAt:firebase.firestore.FieldValue.serverTimestamp(),
        lastActive:firebase.firestore.FieldValue.serverTimestamp()});
      return db.collection("bondhu_users").doc(user.uid).set(data).then(function(){
        return db.collection("bondhu_refer_codes").doc(code)
          .set({uid:user.uid,createdAt:firebase.firestore.FieldValue.serverTimestamp()})
          .catch(function(){});
      }).then(function(){showSetupLive();});
    }
    profile=Object.assign({referCount:0,msgUsed:0,blocked:[],interests:[]},doc.data());
    if(profile.banned||profile.status==="banned"){
      toast(L3("⛔ This account is banned. Contact admin.","⛔ এই অ্যাকাউন্ট ব্যান করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।","⛔ Account banned hai."));
      auth.signOut().catch(function(){});
      $id("authScreen").classList.remove("hidden");
      $id("appWrap").classList.add("hidden");
      $id("setupScreen").classList.add("hidden");
      return;
    }
    if(!profile.referCode){
      profile.referCode=makeReferCode(user.uid);
      db.collection("bondhu_users").doc(user.uid)
        .update({referCode:profile.referCode}).catch(function(){});
      db.collection("bondhu_refer_codes").doc(profile.referCode)
        .set({uid:user.uid}).catch(function(){});
    }
    if(!profile.setupDone||!profile.age||profile.age<18){showSetupLive();return;}
    enterApp();
  }).catch(function(e){
    toastErrOnce(L3("⚠️ Could not load your profile: ","⚠️ প্রোফাইল লোড হয়নি: ","⚠️ Profile load nahi: ")+friendlyErr(e));
  });
}
function showSetupLive(){
  if(profile){
    $id("pName").value=profile.name||"";
    $id("pAge").value=profile.age||"";
    if(profile.city)$id("pCity").value=profile.city;
    $id("pBio").value=profile.bio||"";
    me.name=profile.name||"";me.photo=profile.photo||null;
    me.tags=(profile.interests&&profile.interests.length)?profile.interests.slice():me.tags;
    if(profile.photo)$id("profilePhotoWrap").innerHTML='<img src="'+escHtml(profile.photo)+'" alt="Your profile photo">';
    if(typeof renderInterests==="function")renderInterests();
  }
  if(typeof showSetup==="function")showSetup();
}
window.finishSetup=function(){
  if(!isLive()&&!(firebaseReady&&liveUser&&profile)){return O.finishSetup();}
  var name=$id("pName").value.trim(), age=parseInt($id("pAge").value,10);
  if(!name){$id("setupErr").textContent=L3("Please write your name.","নাম লিখুন","Naam likho.");return;}
  if(!age||age<18){
    $id("setupErr").textContent=L3("⛔ Sorry, BondhuMatch is strictly 18+. You cannot continue.",
      "⛔ দুঃখিত, BondhuMatch শুধু ১৮+ দের জন্য।","⛔ BondhuMatch sirf 18+ ke liye hai.");
    return;
  }
  $id("setupErr").textContent="";
  var firstSetup=!profile.setupDone;
  var photoPromise=me.photo?uploadPhoto(me.photo,500):Promise.resolve(profile.photo||"");
  photoPromise.then(function(photoUrl){
    var upd={
      name:name,age:age,city:$id("pCity").value,
      bio:$id("pBio").value.trim()||L3("Hello! Here for good conversation.","হ্যালো! ভালো কথোপকথনের জন্য এখানে।","Hello! Achhi baat-cheet ke liye yahan hoon."),
      photo:photoUrl||"",interests:me.tags.slice(),setupDone:true,
      lastActive:firebase.firestore.FieldValue.serverTimestamp()
    };
    return db.collection("bondhu_users").doc(liveUser.uid).update(upd).then(function(){
      Object.assign(profile,upd);
      if(firstSetup)return applyReferral().catch(function(){});
    });
  }).then(function(){
    enterApp();
    toast(L3("Welcome, ","স্বাগতম, ","Welcome, ")+name+" 💘");
  }).catch(function(e){
    $id("setupErr").textContent=friendlyErr(e);
  });
};
function applyReferral(){
  if(!refParam||profile.referredBy||refParam===profile.referCode)return Promise.resolve();
  return db.collection("bondhu_refer_codes").doc(refParam).get().then(function(doc){
    if(!doc.exists)return;
    var referrerUid=(doc.data()||{}).uid;
    if(!referrerUid||referrerUid===liveUser.uid)return;
    var inc=firebase.firestore.FieldValue.increment;
    return db.collection("bondhu_users").doc(referrerUid).update({
      msgAllowance:inc(settings.msgRefer),referCount:inc(1),
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }).then(function(){
      profile.referredBy=referrerUid;
      try{localStorage.removeItem("bmRef");}catch(e){}
      return db.collection("bondhu_users").doc(liveUser.uid)
        .update({referredBy:referrerUid,referredCode:refParam});
    }).then(function(){
      notifyUser(referrerUid,"👫",L3("Your friend joined BondhuMatch! +"+settings.msgRefer+" messages unlocked 🎉",
        "আপনার বন্ধু BondhuMatch-এ যোগ দিয়েছে! +"+settings.msgRefer+" মেসেজ আনলক 🎉",
        "Dost join hua! +"+settings.msgRefer+" message unlock 🎉"),"refer");
    });
  });
}
function enterApp(){
  me.name=profile.name;me.age=profile.age;me.city=profile.city;
  me.bio=profile.bio;me.photo=profile.photo||null;
  me.tags=(profile.interests||[]).slice();
  if(typeof BM!=="undefined")BM.coins=(typeof profile.coins==="number")?profile.coins:120;
  blocked={};(profile.blocked||[]).forEach(function(uid){blocked[uid]=true;});
  syncMsgCounter();
  $id("setupScreen").classList.add("hidden");
  $id("authScreen").classList.add("hidden");
  $id("appWrap").classList.remove("hidden");
  db.collection("bondhu_users").doc(liveUser.uid).update({
    lastActive:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});
  startListeners();
  if(typeof go==="function")go("feed");
  if(typeof renderAll==="function")renderAll();
}

/* ---------- image compress + Cloudinary ---------- */
function compressDataURL(dataUrl,maxPx,quality){
  return new Promise(function(res){
    if(!dataUrl||String(dataUrl).indexOf("data:image")!==0){res(dataUrl);return;}
    var img=new Image();
    img.onload=function(){
      var scale=Math.min(1,maxPx/Math.max(img.width,img.height));
      var c=document.createElement("canvas");
      c.width=Math.max(1,Math.round(img.width*scale));
      c.height=Math.max(1,Math.round(img.height*scale));
      c.getContext("2d").drawImage(img,0,0,c.width,c.height);
      try{res(c.toDataURL("image/jpeg",quality||0.72));}catch(e){res(dataUrl);}
    };
    img.onerror=function(){res(dataUrl);};
    img.src=dataUrl;
  });
}
function uploadPhoto(dataUrl,maxPx){
  return compressDataURL(dataUrl,maxPx||700,0.72).then(function(small){
    if(!small||String(small).indexOf("data:image")!==0)return small;
    if(settings.cloudinaryCloud&&settings.cloudinaryPreset){
      var fd=new FormData();
      fd.append("file",small);
      fd.append("upload_preset",settings.cloudinaryPreset);
      return fetch("https://api.cloudinary.com/v1_1/"
        +encodeURIComponent(settings.cloudinaryCloud)+"/image/upload",
        {method:"POST",body:fd})
        .then(function(r){return r.json();})
        .then(function(j){
          if(j&&j.secure_url)return j.secure_url;
          throw new Error("cloudinary");
        })
        .catch(function(){
          toast(L3("☁️ Cloudinary upload failed — photo saved in app instead",
            "☁️ Cloudinary আপলোড হয়নি — ছবি অ্যাপেই সেভ হয়েছে","☁️ Cloudinary fail — photo app mein save"));
          return small;
        });
    }
    return small; /* compressed dataURL stored in Firestore */
  });
}

/* ---------- helpers ---------- */
function relTime(ts){
  if(!ts)return "";
  var ms=(typeof ts==="number")?ts:(ts.toMillis?ts.toMillis():0);
  if(!ms)return "";
  var diff=Date.now()-ms, min=Math.floor(diff/60000);
  if(min<1)return L3("now","এখনই","abhi");
  if(min<60)return min+"m";
  var h=Math.floor(min/60); if(h<24)return h+"h";
  return Math.floor(h/24)+"d";
}
function gradFor(uid){
  var n=0;for(var i=0;i<String(uid).length;i++)n+=String(uid).charCodeAt(i);
  return n%8;
}
function notifyUser(toUid,icon,text,type){
  if(!isLive()||!toUid||toUid===liveUser.uid)return Promise.resolve();
  return db.collection("bondhu_notifications").add({
    to:toUid,from:liveUser.uid,fromName:profile?profile.name:"",
    icon:icon,text:text,type:type||"info",read:false,
    ts:firebase.firestore.FieldValue.serverTimestamp()
  }).catch(function(){});
}
function userToPerson(uid,d){
  var last=d.lastActive&&d.lastActive.toMillis?d.lastActive.toMillis():0;
  return {
    id:uid,name:d.name||"User",age:d.age||18,city:d.city||"Dhaka",
    km:(profile&&d.city===profile.city)?3:25,grad:gradFor(uid),
    likesYou:!!incomingLikes[uid],
    online:!!(last&&(Date.now()-last)<10*60*1000),
    status:d.banned?"banned":(d.status||"approved"),
    bio:d.bio||"",tags:d.interests||[],photo:d.photo||null,
    country:d.country||"Bangladesh",language:d.language||"Bangla",
    premium:!!d.premium,verified:!!d.verified
  };
}
function postToLocal(id,d){
  var photos=d.photos||(d.photo?[d.photo]:[]);
  var likesArr=Array.isArray(d.likes)?d.likes:[];
  return {
    id:id,author:d.author||"",authorName:d.authorName||"",
    authorPhoto:d.authorPhoto||"",official:!!d.official,
    text:d.caption||d.text||"",photos:photos,
    img:photos.length?photos[0]:null,
    slides:photos.length>1?photos.map(function(u){return{img:u};}):null,
    likes:likesArr,likeCount:likesArr.length,
    liked:!!(liveUser&&likesArr.indexOf(liveUser.uid)>-1),
    comments:(d.comments||[]).map(function(c){
      return {by:c.by||"",name:c.name||"User",text:c.text||"",ts:c.ts||0};
    }),
    time:relTime(d.createdAt),
    status:d.approved===false?"pending":"approved",
    createdMs:d.createdAt&&d.createdAt.toMillis?d.createdAt.toMillis():0
  };
}
window.authorOf=function(post){
  if(post.official||post.author==="admin")
    return {name:post.authorName||"BondhuMatch",photo:post.authorPhoto||null,grad:5,official:true};
  if(isLive()&&post.author===liveUser.uid)
    return {name:me.name,photo:me.photo,grad:0};
  if(!isLive()&&post.author==="me")return {name:me.name,photo:me.photo,grad:0};
  var p=(typeof person==="function")?person(post.author):null;
  if(p)return p;
  return {name:post.authorName||"User",photo:post.authorPhoto||null,grad:gradFor(post.author||"x")};
};

/* ---------- realtime listeners ---------- */
function stopListeners(){
  unsubs.forEach(function(u){try{u();}catch(e){}});
  unsubs=[];listenersUid=null;
}
function startListeners(){
  if(!liveUser||listenersUid===liveUser.uid)return;
  stopListeners();listenersUid=liveUser.uid;
  var uid=liveUser.uid;
  function onErr(e){
    toastErrOnce(L3("⚠️ Live data problem: ","⚠️ লাইভ ডেটা সমস্যা: ","⚠️ Live data problem: ")+friendlyErr(e));
  }
  /* my own profile (allowance / premium / ban changes) */
  unsubs.push(db.collection("bondhu_users").doc(uid).onSnapshot(function(doc){
    if(!doc.exists||!liveUser)return;
    var d=doc.data();
    if(d.banned||d.status==="banned"){
      toast(L3("⛔ This account is banned.","⛔ এই অ্যাকাউন্ট ব্যান করা হয়েছে।","⛔ Account banned."));
      window.logout();return;
    }
    profile=Object.assign({},profile,d);
    blocked={};(profile.blocked||[]).forEach(function(x){blocked[x]=true;});
    syncMsgCounter();
  },onErr));
  /* discover profiles */
  unsubs.push(db.collection("bondhu_users").limit(300).onSnapshot(function(snap){
    var list=[];
    snap.forEach(function(doc){
      if(doc.id===uid)return;
      var d=doc.data();
      if(d.banned||d.status==="banned"||d.status==="pending")return;
      if(d.setupDone===false||!d.age||d.age<18)return;
      list.push(userToPerson(doc.id,d));
    });
    people=list;
    rebuildDeck();
    if(typeof renderStories==="function")renderStories();
    if(typeof renderDeck==="function")renderDeck();
    if(typeof renderMatches==="function")renderMatches();
    if(typeof renderEasyFilter==="function")renderEasyFilter();
  },onErr));
  /* feed */
  unsubs.push(db.collection("bondhu_posts")
    .orderBy("createdAt","desc").limit(60).onSnapshot(function(snap){
      var list=[];livePostIds={};
      snap.forEach(function(doc){
        var p=postToLocal(doc.id,doc.data());
        livePostIds[doc.id]=true;
        if(p.status!=="approved"&&p.author!==uid)return; /* own pending still visible */
        if(blocked[p.author])return;
        list.push(p);
      });
      posts=list;
      if(typeof renderFeed==="function")renderFeed();
      if(typeof renderProfile==="function")renderProfile();
    },onErr));
  /* my swipes + incoming likes */
  unsubs.push(db.collection("bondhu_likes").where("from","==",uid)
    .onSnapshot(function(snap){
      outgoingSwipes={};
      snap.forEach(function(doc){var d=doc.data();outgoingSwipes[d.to]=d.action;});
      rebuildDeck();
      if(typeof renderDeck==="function")renderDeck();
    },onErr));
  unsubs.push(db.collection("bondhu_likes").where("to","==",uid)
    .onSnapshot(function(snap){
      incomingLikes={};
      snap.forEach(function(doc){
        var d=doc.data();
        if(d.action==="like"||d.action==="super")incomingLikes[d.from]=true;
      });
      people.forEach(function(p){p.likesYou=!!incomingLikes[p.id];});
      if(typeof renderDeck==="function")renderDeck();
    },onErr));
  /* matches */
  unsubs.push(db.collection("bondhu_matches")
    .where("participants","array-contains",uid).onSnapshot(function(snap){
      var seen={};
      snap.forEach(function(doc){
        var d=doc.data()||{};
        var other=(d.participants||[]).filter(function(x){return x!==uid;})[0];
        if(!other||blocked[other])return;
        seen[other]=true;matchIdByOther[other]=doc.id;
        if(!matches[other])matches[other]={unread:0,msgs:[
          {from:"sys",text:L3("You matched! Start kindly and be respectful 💘",
            "আপনারা ম্যাচ করেছেন! সম্মান দিয়ে কথা শুরু করুন 💘",
            "Match ho gaya! Respect se baat shuru karo 💘")}]};
        matches[other].matchId=doc.id;
      });
      Object.keys(matches).forEach(function(k){if(!seen[k])delete matches[k];});
      rebuildDeck();
      if(typeof renderMatches==="function")renderMatches();
      if(typeof renderBadges==="function")renderBadges();
      if(typeof renderProfile==="function")renderProfile();
    },onErr));
  /* messages */
  unsubs.push(db.collection("bondhu_messages")
    .where("participants","array-contains",uid).limit(400)
    .onSnapshot(function(snap){
      var byMatch={};
      snap.forEach(function(doc){
        var d=doc.data()||{};
        if(!byMatch[d.matchId])byMatch[d.matchId]=[];
        byMatch[d.matchId].push(d);
      });
      Object.keys(matchIdByOther).forEach(function(other){
        var mid=matchIdByOther[other];
        if(!matches[other])return;
        var docs=(byMatch[mid]||[]).slice().sort(function(a,b){
          return ((a.ts&&a.ts.toMillis?a.ts.toMillis():a.clientTs||0)
                 -(b.ts&&b.ts.toMillis?b.ts.toMillis():b.clientTs||0));
        });
        var docClientIds={};
        docs.forEach(function(d){if(d.clientMsgId)docClientIds[d.clientMsgId]=true;});
        var temps=(matches[other].msgs||[]).filter(function(m){
          return m._temp&&!docClientIds[m._temp];
        });
        var msgs=[{from:"sys",text:L3("You matched! Start kindly and be respectful 💘",
          "আপনারা ম্যাচ করেছেন! সম্মান দিয়ে কথা শুরু করুন 💘",
          "Match ho gaya! Respect se baat shuru karo 💘")}];
        docs.forEach(function(d){
          msgs.push({from:d.sender===uid?"me":"them",text:d.text||"",
            ts:d.ts&&d.ts.toMillis?d.ts.toMillis():(d.clientTs||0)});
        });
        matches[other].msgs=msgs.concat(temps);
        var readAt=lastRead[mid]||0;
        matches[other].unread=(currentChat===other)?0:docs.filter(function(d){
          var t=d.ts&&d.ts.toMillis?d.ts.toMillis():(d.clientTs||0);
          return d.sender!==uid&&t>readAt;
        }).length;
        if(currentChat===other&&typeof renderChat==="function")renderChat();
      });
      if(typeof renderMatches==="function")renderMatches();
      if(typeof renderBadges==="function")renderBadges();
    },onErr));
  /* notifications */
  unsubs.push(db.collection("bondhu_notifications").where("to","==",uid)
    .limit(60).onSnapshot(function(snap){
      var list=[];
      snap.forEach(function(doc){
        var d=doc.data()||{};
        list.push({id:doc.id,icon:d.icon||"🔔",
          text:escHtml(d.text||""),
          time:relTime(d.ts)||L3("Just now","এখনই","abhi"),
          read:!!d.read,
          _ms:d.ts&&d.ts.toMillis?d.ts.toMillis():0});
      });
      list.sort(function(a,b){return b._ms-a._ms;});
      notifs=list;
      if(typeof renderNotifs==="function")renderNotifs();
      if(typeof renderBadges==="function")renderBadges();
    },onErr));
}
function rebuildDeck(){
  var currentId=(typeof currentCard==="function"&&currentCard())?currentCard().id:null;
  deckIds=people.filter(function(p){
    return p.status==="approved"&&!blocked[p.id]&&!matches[p.id]&&!outgoingSwipes[p.id];
  }).map(function(p){return p.id;});
  var idx=currentId?deckIds.indexOf(currentId):-1;
  deckIdx=(idx>-1)?idx:0;
}

/* ---------- feed render (live + demo shapes) ---------- */
window.renderFeed=function(){
  var list=posts.filter(function(p){
    return (p.status==="approved"||(isLive()&&p.author===liveUser.uid))&&!blocked[p.author];
  });
  var feedEl=$id("feedList");if(!feedEl)return;
  if(!list.length){
    feedEl.innerHTML='<div class="empty"><div class="big">🌸</div><h3>'
      +L3("Feed is quiet","ফিড খালি","Feed khali hai")+"</h3><p>"
      +L3("Be the first to post something!","প্রথম পোস্টটা আপনিই করুন!","Pehla post aap karo!")
      +"</p></div>";
    return;
  }
  feedEl.innerHTML=list.map(function(p){
    var a=window.authorOf(p),media="";
    var photos=p.photos&&p.photos.length?p.photos:(p.img?[p.img]:[]);
    if(photos.length>1&&typeof carouselHTML==="function"){
      media=carouselHTML(photos.map(function(u){return{img:u};}),"post"+p.id);
    }else if(photos.length===1){
      media='<div class="postImg"><img src="'+escHtml(photos[0])+'" alt="Post photo"></div>';
    }else if(p.slides&&p.slides.length&&typeof carouselHTML==="function"){
      media=carouselHTML(p.slides,"post"+p.id);
    }else if(p.art){
      media='<div class="postImg"><div class="art" style="background:'+GRADS[p.grad||0]+'">'
        +'<div class="big">'+p.art+'</div><div class="cap">'+escHtml(p.artCap||"")+"</div></div></div>";
    }
    var likeCount=(typeof p.likeCount==="number")?p.likeCount
      :(Array.isArray(p.likes)?p.likes.length:(p.likes||0));
    var liked=!!p.liked;
    var comments=(p.comments||[]).map(function(c){
      var ca=c.name?{name:c.name,photo:c.photo||null,grad:gradFor(c.by||"x")}
        :(c.by==="me"?{name:me.name,photo:me.photo,grad:0}
          :((typeof person==="function"&&person(c.by))||{name:"User",grad:0}));
      return '<div class="comment">'+avaHTML(ca,"avaSm")+"<div><b>"
        +escHtml(ca.name)+"</b>"+escHtml(c.text)+"</div></div>";
    }).join("");
    var mine=isLive()?(p.author===liveUser.uid):(p.author==="me");
    var vb=(mine&&typeof BM!=="undefined"&&BM.verified)?' <span class="verified">✔</span>':"";
    var pend=(p.status==="pending")?'<span class="pendingBadge">'
      +L3("PENDING APPROVAL","অনুমোদনের অপেক্ষায়","PENDING")+"</span>":"";
    var off=a.official?'<span class="officialBadge">ADMIN</span>':"";
    return '<article class="card"><div class="postHead">'+avaHTML(a,"avaSm")
      +"<div><b>"+escHtml(a.name)+vb+off+pend+"</b><small>"+escHtml(p.time||"")
      +(a.city?" · "+escHtml(a.city):"")+"</small></div>"
      +(!mine&&!a.official
        ?'<button class="menuBtn" onclick="openReport(\''+p.author+'\',\'post\')" aria-label="Report or block">•••</button>':"")
      +"</div>"+(p.text?'<p class="postText">'+escHtml(p.text)+"</p>":"")+media
      +'<div class="postActions">'
      +'<button class="'+(liked?"liked":"")+'" onclick="likePost(\''+p.id+'\')">'
      +(liked?"♥":"♡")+" "+likeCount+"</button>"
      +'<button onclick="toggleComments(\''+p.id+'\')">💬 '+(p.comments||[]).length+"</button>"
      +'<button onclick="sendGift()">🎁 '+L3("Gift","গিফট","Gift")+"</button>"
      +'<button onclick="sharePost()">↗ '+L3("Share","শেয়ার","Share")+"</button></div>"
      +'<div class="comments hidden" id="comments-'+p.id+'">'+comments
      +'<div class="addComment"><input id="commentInput-'+p.id+'" placeholder="'+t("commentPh")+'" '
      +'onkeydown="if(event.key===\'Enter\')addComment(\''+p.id+'\')">'
      +'<button onclick="addComment(\''+p.id+'\')">'+L3("Send","পাঠান","Bhejo")
      +"</button></div></div></article>";
  }).join("");
};

/* ---------- publish / like / comment ---------- */
window.publishPost=function(){
  if(!isLive())return O.publishPost();
  var caption=$id("postCaption").value.trim();
  var photos=(typeof postPhotos!=="undefined")?postPhotos.slice():[];
  if(!caption&&!photos.length){
    toast(L3("Write something or add up to 5 gallery photos",
      "কিছু লিখুন বা গ্যালারি থেকে ৫টি পর্যন্ত ছবি দিন","Kuch likho ya 5 photo tak add karo"));
    return;
  }
  toast(L3("Posting…","পোস্ট হচ্ছে…","Post ho raha hai…"));
  Promise.all(photos.map(function(u){return uploadPhoto(u,700);}))
  .then(function(urls){
    return db.collection("bondhu_posts").add({
      author:liveUser.uid,authorName:profile.name,authorPhoto:profile.photo||"",
      official:false,photos:urls,caption:caption,
      likes:[],comments:[],approved:!settings.postApproval,
      createdAt:firebase.firestore.FieldValue.serverTimestamp()
    });
  }).then(function(){
    $id("postCaption").value="";
    if(typeof clearPostPhoto==="function")clearPostPhoto();
    toast(settings.postApproval
      ?L3("Post sent ✓ Waiting for admin approval","পোস্ট পাঠানো হয়েছে ✓ অ্যাডমিন অনুমোদনের অপেক্ষায়","Post bheja ✓ Approval ka wait")
      :L3("Posted 🎉 People can swipe your photos","পোস্ট হয়েছে 🎉 ছবি সোয়াইপ করে দেখা যাবে","Post ho gaya 🎉"));
  }).catch(function(e){toast("⚠️ "+friendlyErr(e));});
};
window.likePost=function(id){
  var p=posts.filter(function(x){return String(x.id)===String(id);})[0];
  if(!p)return;
  if(!isLive()||!livePostIds[id]){
    p.liked=!p.liked;
    if(typeof p.likes==="number")p.likes+=p.liked?1:-1;
    else p.likeCount=(p.likeCount||0)+(p.liked?1:-1);
    window.renderFeed();return;
  }
  var wasLiked=p.liked;
  p.liked=!wasLiked;p.likeCount=(p.likeCount||0)+(p.liked?1:-1);
  window.renderFeed();
  var FV=firebase.firestore.FieldValue;
  db.collection("bondhu_posts").doc(id).update({
    likes:wasLiked?FV.arrayRemove(liveUser.uid):FV.arrayUnion(liveUser.uid)
  }).then(function(){
    if(!wasLiked)notifyUser(p.author,"♥",
      profile.name+L3(" liked your post ♥"," আপনার পোস্টে লাইক করেছে ♥"," ne aapka post like kiya ♥"),"like");
  }).catch(function(e){toast("⚠️ "+friendlyErr(e));});
};
window.addComment=function(id){
  var inp=$id("commentInput-"+id);
  if(!inp||!inp.value.trim())return;
  var text=inp.value.trim();
  var p=posts.filter(function(x){return String(x.id)===String(id);})[0];
  if(!p)return;
  if(!isLive()||!livePostIds[id]){
    p.comments.push({by:"me",name:me.name,text:text});
    window.renderFeed();
    var box=$id("comments-"+id);if(box)box.classList.remove("hidden");
    return;
  }
  inp.value="";
  db.collection("bondhu_posts").doc(id).update({
    comments:firebase.firestore.FieldValue.arrayUnion({
      by:liveUser.uid,name:profile.name,text:text,ts:Date.now()})
  }).then(function(){
    notifyUser(p.author,"💬",
      profile.name+L3(" commented: "," কমেন্ট করেছে: "," ne comment kiya: ")+text.slice(0,60),"comment");
    setTimeout(function(){
      var b=$id("comments-"+id);if(b)b.classList.remove("hidden");
    },350);
  }).catch(function(e){toast("⚠️ "+friendlyErr(e));});
};

/* ---------- discover swipe / match ---------- */
function matchSheet(p){
  openSheet(
    '<div style="font-size:15px;font-weight:800;letter-spacing:.14em;color:var(--rose)">'
    +L3("IT'S A MATCH!","ম্যাচ হয়েছে!","MATCH HO GAYA!")+"</div>"
    +'<div class="matchFaces"><i style="background:'+GRADS[0]+'">'
    +(me.photo?'<img src="'+escHtml(me.photo)+'" alt="">':initial(me.name))+"</i>"
    +'<i style="background:'+GRADS[p.grad||0]+'">'
    +(p.photo?'<img src="'+escHtml(p.photo)+'" alt="">':initial(p.name))+"</i></div>"
    +"<h3>"+escHtml(me.name)+" 💘 "+escHtml(p.name)+"</h3>"
    +"<p>"+L3("You liked each other. Now you can message safely inside the app.",
      "দুজনেই একে অপরকে লাইক করেছেন। এখন মেসেজ করা যাবে।",
      "Dono ne like kiya. Ab message kar sakte ho.")+"</p>"
    +'<div class="stack">'
    +'<button class="btn" onclick="closeSheet();openChat(\''+p.id+'\')">💬 '
    +L3("Send a message","মেসেজ পাঠান","Message bhejo")+"</button>"
    +'<button class="btn ghost" onclick="closeSheet()">'
    +L3("Keep discovering","আরো দেখুন","Aur dekho")+"</button></div>");
}
window.makeMatch=function(p){
  if(!isLive())return O.makeMatch(p);
  if(!matches[p.id])matches[p.id]={unread:0,msgs:[
    {from:"sys",text:L3("You matched! Start kindly and be respectful 💘",
      "আপনারা ম্যাচ করেছেন! সম্মান দিয়ে কথা শুরু করুন 💘","Match ho gaya 💘")}]};
  notify("💘",L3("You matched with <b>","<b>","Match: <b>")+escHtml(p.name)+"</b>!");
  matchSheet(p);
  if(typeof renderMatches==="function")renderMatches();
  if(typeof renderProfile==="function")renderProfile();
  if(typeof renderBadges==="function")renderBadges();
};
window.resolveSwipe=function(action){
  if(!isLive())return O.resolveSwipe(action);
  var p=(typeof currentCard==="function")?currentCard():null;
  if(!p){renderDeck();return;}
  deckIdx++;
  outgoingSwipes[p.id]=action;
  var likeId=liveUser.uid+"_"+p.id;
  db.collection("bondhu_likes").doc(likeId).set({
    from:liveUser.uid,to:p.id,action:action,
    ts:firebase.firestore.FieldValue.serverTimestamp()
  }).catch(function(e){toast("⚠️ "+friendlyErr(e));});
  if(action==="like"||action==="super"){
    db.collection("bondhu_likes").doc(p.id+"_"+liveUser.uid).get()
    .then(function(doc){
      var d=doc.exists?doc.data():null;
      if(d&&(d.action==="like"||d.action==="super")){
        var participants=[liveUser.uid,p.id].sort();
        var mid=participants.join("_");
        matchIdByOther[p.id]=mid;
        return db.collection("bondhu_matches").doc(mid).set({
          participants:participants,
          createdAt:firebase.firestore.FieldValue.serverTimestamp(),
          lastText:"",lastTs:firebase.firestore.FieldValue.serverTimestamp()
        },{merge:true}).then(function(){
          notifyUser(p.id,"💘",
            L3("You matched with ","ম্যাচ হয়েছে: ","Match: ")+profile.name+" 💘","match");
          window.makeMatch(p);
        });
      }
      toast(L3("You liked ","লাইক পাঠানো হয়েছে ","Like bheja ")+p.name+" ♥");
      notifyUser(p.id,"♥",L3("Someone liked your profile ♥",
        "কেউ আপনার প্রোফাইল লাইক করেছে ♥","Kisi ne profile like kiya ♥"),"swipe");
    }).catch(function(e){toast("⚠️ "+friendlyErr(e));});
  }
  renderDeck();
  if(typeof renderBadges==="function")renderBadges();
};

/* ---------- matches list + chat ---------- */
window.renderMatches=function(){
  var el=$id("matchList");if(!el)return;
  var ids=Object.keys(matches).filter(function(id){return !blocked[id];});
  if(!ids.length){
    el.innerHTML='<div class="empty"><div class="big">💬</div><h3>'
      +L3("No matches yet","এখনো ম্যাচ নেই","Abhi match nahi")+"</h3><p>"
      +L3("Head to Discover and like someone — chat opens when you both like each other.",
        "ডিসকভারে গিয়ে কাউকে লাইক করুন — দুজন লাইক করলেই চ্যাট খুলবে।",
        "Discover mein like karo — dono like karein tab chat khulega.")
      +'</p><button class="btn small" onclick="go(\'discover\')">💘 '+t("navDiscover")+"</button></div>";
    return;
  }
  el.innerHTML=ids.map(function(id){
    var p=(typeof person==="function"&&person(id))||{name:"User",age:"",grad:gradFor(id),photo:null,online:false};
    var m=matches[id];
    var real=(m.msgs||[]).filter(function(x){return x.from!=="sys";});
    var last=real[real.length-1];
    var preview=last?((last.from==="me"?L3("You: ","আপনি: ","Aap: "):"")+last.text)
      :L3("Say hello 👋","হ্যালো বলুন 👋","Hello bolo 👋");
    return '<button class="matchRow" onclick="openChat(\''+id+'\')">'
      +'<span style="position:relative;display:inline-block">'+avaHTML(p,"avaSm")
      +(p.online?'<span class="online"></span>':"")+"</span>"
      +'<span style="flex:1;min-width:0"><b>'+escHtml(p.name)+(p.age?", "+p.age:"")
      +"</b><small>"+escHtml(preview)+"</small></span>"
      +(m.unread?'<span class="unread">'+m.unread+"</span>":"")
      +"</button>";
  }).join("");
};
window.openChat=function(id){
  if(isLive()&&!matches[id]){
    toast(L3("Chat opens after you both like each other 💘",
      "দুজন লাইক করলেই চ্যাট খুলবে 💘","Dono like karein tab chat khulega 💘"));
    return;
  }
  if(isLive()&&typeof person==="function"&&!person(id)){
    people.push({id:id,name:"User",age:"",city:"",km:0,grad:gradFor(id),
      likesYou:false,online:false,status:"approved",bio:"",tags:[],photo:null,
      country:"Bangladesh",language:"Bangla"});
  }
  O.openChat(id); /* demo chain adds gift/quick rows + msg counter */
  if(isLive()){
    var mid=matchIdByOther[id];
    if(mid){
      lastRead[mid]=Date.now();
      try{localStorage.setItem("bmLastRead",JSON.stringify(lastRead));}catch(e){}
    }
    if(matches[id])matches[id].unread=0;
    if(typeof renderChat==="function")renderChat();
    syncMsgCounter();
  }
};
window.sendChat=function(){
  if(!isLive())return O.sendChat();
  var inp=$id("chatText"),text=(inp.value||"").trim();
  if(!text||!currentChat)return;
  var other=currentChat,mid=matchIdByOther[other];
  if(!mid||!matches[other]){
    toast(L3("Chat opens after a match 💘","ম্যাচের পর চ্যাট খুলবে 💘","Match ke baad chat 💘"));
    return;
  }
  if(blocked[other]){toast(L3("This user is blocked 🚫","এই ইউজার ব্লক করা 🚫","User blocked hai 🚫"));return;}
  var premium=(typeof BM!=="undefined"&&BM.premium);
  var left=(typeof msgLeft==="function")?msgLeft():99;
  if(!premium&&left<=0){window.openMsgLimit();return;}
  var clientMsgId=liveUser.uid+"_"+Date.now()+"_"+Math.random().toString(36).slice(2,8);
  matches[other].msgs.push({from:"me",text:text,_temp:clientMsgId,ts:Date.now()});
  inp.value="";
  if(typeof renderChat==="function")renderChat();
  profile.msgUsed=(profile.msgUsed||0)+1;
  syncMsgCounter();
  var FV=firebase.firestore.FieldValue;
  db.collection("bondhu_messages").add({
    matchId:mid,participants:[liveUser.uid,other].sort(),
    sender:liveUser.uid,text:text,clientMsgId:clientMsgId,
    clientTs:Date.now(),ts:FV.serverTimestamp()
  }).then(function(){
    return db.collection("bondhu_users").doc(liveUser.uid)
      .update({msgUsed:FV.increment(1)});
  }).then(function(){
    return db.collection("bondhu_matches").doc(mid).update({
      lastText:text.slice(0,120),lastTs:FV.serverTimestamp()}).catch(function(){});
  }).catch(function(e){
    profile.msgUsed=Math.max(0,(profile.msgUsed||1)-1);syncMsgCounter();
    toast("⚠️ "+friendlyErr(e));
  });
  if(!premium){
    var leftNow=(typeof msgLeft==="function")?msgLeft():99;
    if(leftNow===10)toast(L3("⚠️ Only 10 messages left — refer 1 friend for +"+settings.msgRefer,
      "⚠️ মাত্র ১০ মেসেজ বাকি — ১ জন রেফার করলে +"+settings.msgRefer,
      "⚠️ Sirf 10 message baki — 1 refer = +"+settings.msgRefer));
    if(leftNow<=0)setTimeout(function(){window.openMsgLimit();},450);
  }
};

/* ---------- notifications ---------- */
window.readNotif=function(i){
  var n=notifs[i];if(!n)return;
  n.read=true;
  if(isLive()&&n.id){
    db.collection("bondhu_notifications").doc(n.id)
      .update({read:true}).catch(function(){});
  }
  if(typeof renderNotifs==="function")renderNotifs();
  if(typeof renderBadges==="function")renderBadges();
};
window.markAllRead=function(){
  if(!isLive())return O.markAllRead();
  var batch=db.batch(),count=0;
  notifs.forEach(function(n){
    if(!n.read&&n.id){
      batch.update(db.collection("bondhu_notifications").doc(n.id),{read:true});
      n.read=true;count++;
    }
  });
  if(count)batch.commit().catch(function(){});
  if(typeof renderNotifs==="function")renderNotifs();
  if(typeof renderBadges==="function")renderBadges();
  toast(L3("All marked as read ✓","সব পড়া হয়েছে ✓","Sab read ✓"));
};

/* ---------- report / block ---------- */
window.openReport=function(id,where){
  if(isLive()&&typeof person==="function"&&!person(id)){
    people.push({id:id,name:"User",age:"",city:"",km:0,grad:gradFor(id),
      likesYou:false,online:false,status:"approved",bio:"",tags:[],photo:null,
      country:"Bangladesh",language:"Bangla"});
  }
  return O.openReport(id,where);
};
window.submitReport=function(id,reason){
  if(!isLive())return O.submitReport(id,reason);
  db.collection("bondhu_reports").add({
    against:id,by:liveUser.uid,byName:profile.name,reason:reason,
    status:"open",ts:firebase.firestore.FieldValue.serverTimestamp()
  }).then(function(){
    toast(L3("Report sent ✓ An admin will review it",
      "রিপোর্ট পাঠানো হয়েছে ✓ অ্যাডমিন দেখবে","Report bheja ✓ Admin dekhega"));
  }).catch(function(e){toast("⚠️ "+friendlyErr(e));});
  if(typeof closeSheet==="function")closeSheet();
};
window.blockUser=function(id){
  if(!isLive())return O.blockUser(id);
  blocked[id]=true;
  delete matches[id];delete matchIdByOther[id];
  profile.blocked=Object.keys(blocked);
  db.collection("bondhu_users").doc(liveUser.uid).update({
    blocked:firebase.firestore.FieldValue.arrayUnion(id)
  }).catch(function(e){toast("⚠️ "+friendlyErr(e));});
  if(typeof closeSheet==="function")closeSheet();
  if(typeof closeChat==="function")closeChat();
  rebuildDeck();
  if(typeof renderAll==="function")renderAll();
  toast(L3("Blocked 🚫 They can no longer see or message you",
    "ব্লক করা হয়েছে 🚫 সে আর আপনাকে দেখতে পাবে না","Blocked 🚫"));
};

/* ---------- refer + message limit ---------- */
window.referLink=function(){
  if(isLive()&&profile&&profile.referCode){
    return location.origin+location.pathname+"?ref="+profile.referCode;
  }
  return O.referLink();
};
function tiersRows(){
  if(typeof TIERS==="undefined")return "";
  return TIERS.map(function(x){
    var ok=BM.refers>=x.n;
    return '<div class="tierRow '+(ok?"":"locked")+'"><span style="font-size:24px">'+x.ic
      +'</span><div class="grow"><b>'+x.n+" "+L3("refers","রেফার","refer")+"</b><small>"
      +x[lang==="bn"?"bn":(lang==="hi"?"hi":"en")]+"</small></div>"
      +'<span class="pill2 '+(ok?"ok":"")+'">'
      +(ok?L3("UNLOCKED ✓","আনলক ✓","UNLOCK ✓"):L3("LOCKED 🔒","লক 🔒","LOCK 🔒"))
      +"</span></div>";
  }).join("");
}
window.openRefer=function(){
  if(!isLive())return O.openRefer();
  openSheet('<div class="sheetHead"><h3>👫 '+L3("Refer & Unlock","রেফার করে আনলক","Refer karke Unlock")
    +'</h3><button class="storyClose" style="position:static" onclick="closeSheet()">✕</button></div>'
    +'<p class="sub">'+L3("Every friend who joins with your link gives you +"+settings.msgRefer+" messages. Features unlock step by step.",
      "আপনার লিংকে প্রতি বন্ধু যোগ দিলে +"+settings.msgRefer+" মেসেজ পাবেন। ধাপে ধাপে ফিচার আনলক হবে।",
      "Har dost join = +"+settings.msgRefer+" message. Feature step by step unlock.")
    +'</p><div class="progress"><i style="width:'+Math.min(100,BM.refers/20*100)+'%"></i></div>'
    +"<p><b>"+BM.refers+"</b> "+L3("friends joined","বন্ধু যোগ দিয়েছে","dost join hue")
    +" · 💬 "+(typeof msgText==="function"?msgText():"")+"</p>"+tiersRows()
    +'<div class="field"><label>'+L3("Your refer link","আপনার রেফার লিংক","Aapka refer link")
    +'</label><input readonly value="'+escHtml(window.referLink())+'"></div>'
    +'<button class="btn" onclick="shareRefer()">📤 '+L3("Share refer link","রেফার লিংক শেয়ার করুন","Refer link share karo")+"</button>"
    +'<button class="btn ghost" style="margin-top:10px" onclick="copyRefer()">📋 '
    +L3("Copy link","লিংক কপি","Link copy")+"</button>");
};
window.openMsgLimit=function(){
  if(!isLive())return O.openMsgLimit();
  openSheet('<div class="limitHero"><div class="big">🔒💬</div><h3>'
    +L3("Message limit finished!","মেসেজ লিমিট শেষ!","Message limit khatam!")+"</h3>"
    +'<p class="sub">'+L3("You used "+BM.msgSent+" messages. Refer just <b>1 friend</b> and get <b>+"+settings.msgRefer+" messages</b> instantly. Every new friend = +"+settings.msgRefer+" more.",
      "আপনি "+BM.msgSent+" মেসেজ ব্যবহার করেছেন। মাত্র <b>১ জন বন্ধু</b> রেফার করলেই সাথে সাথে <b>+"+settings.msgRefer+" মেসেজ</b> পাবেন।",
      "Aapne "+BM.msgSent+" message use kiye. 1 dost refer = <b>+"+settings.msgRefer+" message</b>.")
    +'</p></div><div class="field"><label>'+L3("Your refer link","আপনার রেফার লিংক","Aapka refer link")
    +'</label><input id="msgRefLink" readonly value="'+escHtml(window.referLink())+'"></div>'
    +'<button class="btn" onclick="shareRefer()">📤 '+L3("Share refer link","রেফার লিংক শেয়ার করুন","Refer link share karo")+"</button>"
    +'<button class="btn ghost" style="margin-top:10px" onclick="copyRefer()">📋 '
    +L3("Copy link","লিংক কপি","Link copy")+"</button>"
    +'<button class="btn ghost" style="margin-top:10px" onclick="openPremium()">👑 '
    +L3("Premium = unlimited messages","প্রিমিয়াম = আনলিমিটেড মেসেজ","Premium = unlimited message")
    +"</button>");
};
window.simulateRefer=function(){
  if(!isLive())return O.simulateRefer();
  toast(L3("Real refer only — share your link, +"+settings.msgRefer+" messages per friend 👫",
    "আসল রেফারেই হবে — লিংক শেয়ার করুন, প্রতি বন্ধুতে +"+settings.msgRefer+" মেসেজ 👫",
    "Real refer hi chalega — link share karo 👫"));
  window.openRefer();
};

/* ---------- premium / misc live honesty ---------- */
window.buyPremium=function(){
  if(!isLive())return O.buyPremium();
  openSheet('<div style="font-size:46px">👑</div><h3>Premium</h3><p>'
    +(settings.premiumPrice
      ?L3("Premium price: ","প্রিমিয়াম দাম: ","Premium price: ")+escHtml(settings.premiumPrice)+"<br>"
      :"")
    +L3("To activate Premium, contact the admin. Or refer 5 friends — Premium unlocks free!",
      "প্রিমিয়াম চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন। অথবা ৫ জন বন্ধু রেফার করুন — প্রিমিয়াম ফ্রি আনলক!",
      "Premium ke liye admin se contact karo. Ya 5 dost refer karo — free unlock!")
    +'</p><div class="stack"><button class="btn" onclick="closeSheet();openRefer()">👫 '
    +L3("Refer friends","বন্ধু রেফার করুন","Dost refer karo")+"</button>"
    +'<button class="btn ghost" onclick="closeSheet()">OK</button></div>');
};
window.openPremium=function(){
  if(!isLive())return O.openPremium();
  openSheet('<div class="sheetHead"><h3>👑 Premium & Coins</h3>'
    +'<button class="storyClose" style="position:static" onclick="closeSheet()">✕</button></div>'
    +'<p class="sub">🪙 '+BM.coins+" coins · "
    +(BM.premium?"👑 Premium active":L3("Free plan","ফ্রি প্ল্যান","Free plan"))
    +" · "+(typeof msgText==="function"?msgText():"")+"</p>"
    +tiersRows()
    +'<button class="btn" onclick="buyPremium()">👑 '
    +L3("Get Premium","প্রিমিয়াম নিন","Premium lo")+"</button>");
};
window.randomChat=function(){
  if(!isLive())return O.randomChat();
  if(typeof go==="function")go("discover");
  toast(L3("🎲 Like someone in Discover — chat opens on a match 💘",
    "🎲 ডিসকভারে কাউকে লাইক করুন — ম্যাচ হলেই চ্যাট খুলবে 💘",
    "🎲 Discover mein like karo — match par chat khulega 💘"));
};
window.openContest=function(){
  if(!isLive())return O.openContest();
  var top=posts.filter(function(p){return p.photos&&p.photos.length;}).slice(0,3);
  openSheet('<div class="sheetHead"><h3>📸 '
    +L3("Photo Contest — Best Smile","ফটো কনটেস্ট — সেরা হাসি","Photo Contest — Best Smile")
    +'</h3><button class="storyClose" style="position:static" onclick="closeSheet()">✕</button></div>'
    +(top.length?top.map(function(p){
        var a=window.authorOf(p);
        return '<div class="tierRow"><span style="font-size:30px">😊</span><div class="grow"><b>'
          +escHtml(a.name)+"</b><small>♥ "+(p.likeCount||0)+"</small></div></div>";
      }).join("")
      :'<p class="sub">'+L3("Post 4–5 photos with the slider to join!",
        "স্লাইডারে ৪–৫ ছবি পোস্ট করে যোগ দিন!","Slider mein 4–5 photo post karke join karo!")+"</p>")
    +'<p class="sub">'+L3("Winner gets VIP badge + 200 coins.",
      "বিজয়ী পাবে VIP ব্যাজ + ২০০ কয়েন।","Winner ko VIP badge + 200 coin.")+"</p>");
};

/* ---------- render wraps ---------- */
window.renderProfile=function(){
  O.renderProfile();
  if(!isLive())return;
  var myPosts=posts.filter(function(p){return p.author===liveUser.uid;});
  var st=$id("stPosts");if(st)st.textContent=myPosts.length;
  var sm=$id("stMatches");if(sm)sm.textContent=Object.keys(matches).length;
  var sl=$id("stLikes");
  if(sl)sl.textContent=myPosts.reduce(function(n,p){return n+(p.likeCount||0);},0);
  var gal=$id("myGallery");
  if(gal){
    var tiles="";
    if(me.photo)tiles+='<div class="g"><img src="'+escHtml(me.photo)+'" alt="Profile photo"></div>';
    myPosts.forEach(function(p){
      (p.photos||[]).forEach(function(u){
        tiles+='<div class="g"><img src="'+escHtml(u)+'" alt="My post photo"></div>';
      });
    });
    tiles+='<label class="g" for="postPhoto" style="background:var(--soft);color:var(--rose);cursor:pointer" '
      +'onclick="go(\'feed\')" title="Add from gallery">＋</label>';
    gal.innerHTML=tiles;
  }
};
window.renderAll=function(){
  O.renderAll();
  /* demo banner claimed a named person liked you — make it honest when live */
  if(isLive()){
    document.querySelectorAll(".bannerCard p").forEach(function(el){
      el.textContent=L3("See new people in Discover. Like someone — if they like you back, it's a match!",
        "ডিসকভারে নতুন মানুষ দেখুন। লাইক করুন — সেও লাইক করলেই ম্যাচ!",
        "Discover mein naye log dekho. Like karo — wapas like mila to match!");
    });
  }
  syncMsgCounter();
};
/* discover card + stories show real photos when live */
var _renderDeckLive=window.renderDeck;
window.renderDeck=function(){
  _renderDeckLive();
  if(!isLive())return;
  var p=(typeof currentCard==="function")?currentCard():null;
  var card=$id("topCard");
  if(p&&card&&p.photo){
    card.style.backgroundImage="url("+p.photo+")";
    card.style.backgroundSize="cover";card.style.backgroundPosition="center";
    var face=card.querySelector(".face");if(face)face.style.display="none";
  }
};
var _renderStoriesLive=window.renderStories;
window.renderStories=function(){
  _renderStoriesLive();
  if(!isLive())return;
  var btns=document.querySelectorAll("#stories .story");
  var list=people.filter(function(p){return p.status==="approved"&&!blocked[p.id];}).slice(0,7);
  list.forEach(function(p,i){
    var btn=btns[i+1];if(!btn||!p.photo)return;
    var ava=btn.querySelector(".ava");
    if(ava)ava.innerHTML='<img src="'+escHtml(p.photo)+'" alt="">';
  });
};
setupAuthUI();
})();
