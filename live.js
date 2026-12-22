/* ============================================================
   Fantasy BD LIVE layer (Firebase compat)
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
var settings={msgFree:50,msgRefer:100,referUnlimited:6,referPopupHours:6,announcement:"",cloudinaryCloud:"",
  cloudinaryPreset:"",premiumPrice:"",postApproval:false,
  adLink:"https://uplcm.com/4/12546147",adLink2:"https://asiaso.org/4/22083a58cf979b576ea12000ab19574f",adReward:5,adDailyCap:10,adWaitSec:15,
  socialBarOn:true,socialBarDelaySec:10,socialBarCap24h:4,popunderOn:true,popunderCap24h:1,pwaInstallOn:true,browserNotifOn:true,
  scrollAdOn:true,scrollAdFirstAt:5,scrollAdSecondAt:20,scrollAdReward:20,scrollAdWaitSec:40,scrollAdDailyCap:4,
  maintenanceOn:false,maintenanceMsg:"",dailyPrompt:"",reportFlagThreshold:3,
  newPostNotifOn:true,newPostNotifDailyCap:15,newPostNotifCooldownMin:10};
var unsubs=[], listenersUid=null, livePostIds={}, incomingLikes={}, outgoingSwipes={};
/* feed pagination: latest page realtime, scroll korle limit bare (sob post) */
var feedDeepPost="";
try{feedDeepPost=(new URLSearchParams(location.search).get("post")||"").trim();}catch(e){}
var FEED_PAGE=60, feedLimit=FEED_PAGE, feedRawCount=0, feedEnded=false,
    feedLoadingMore=false, feedFirst=true, feedUnsub=null;
/* discover/all-people pagination: age limit(300) chilo — 300 er beshi account
   kokhonoi asto na. Ekhon feed er moto page page kore limit bare, sob account
   ashe. Search korle sob page load hoye complete result dekhay. */
var PEOPLE_PAGE=60, peopleLimit=PEOPLE_PAGE, peopleRawCount=0, peopleEnded=false,
    peopleLoadingMore=false, peopleUnsub=null, peopleSearch="", peopleLoadAll=false,
    peopleLoadFailed=false, pendingPeopleAction=null;
var personalNotifs=[], postAlerts=[], postAlertFirst=true, postAlertRead={};
try{postAlertRead=JSON.parse(localStorage.getItem("bmPostAlertRead")||"{}");}catch(e){postAlertRead={};}
var matchIdByOther={}, lastRead={}, follows={}, followerCount=0, followerIds=[], msgReqIn={}, msgReqOut={}, stories=[], storySeen={}, prevOnline={}, presenceTimer=null, spotIdx=0, spotTimer=null;
try{lastRead=JSON.parse(localStorage.getItem("bmLastRead")||"{}");}catch(e){lastRead={};}
try{storySeen=JSON.parse(localStorage.getItem("bmStorySeen")||"{}");}catch(e){storySeen={};}
var refParam="";
try{
  refParam=(new URLSearchParams(location.search).get("ref")||"").trim().toUpperCase();
  if(refParam)localStorage.setItem("bmRef",refParam);
  else refParam=localStorage.getItem("bmRef")||"";
}catch(e){}
var pendingAuthAction=null, errToastShown=false;
var authStateKnown=false, profileLoadUid=null, pendingLinkCred=null, pendingLinkEmail="";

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
  if(c.indexOf("invalid-argument")>-1)return L3("Post was too large — photos are auto-shrunk now, please tap Post again.","পোস্টটা বড় হয়ে গিয়েছিল — ছবি এখন অটো ছোট হবে, আবার Post চাপুন।","Post bada tha — photo auto chhota hoga, phir Post dabao.");
  if(c.indexOf("unavailable")>-1||c.indexOf("network")>-1)return L3("Network problem — post not saved. Check internet and tap Post again.","নেটওয়ার্ক সমস্যা — পোস্ট সেভ হয়নি। ইন্টারনেট দেখে আবার Post চাপুন।","Network problem — post save nahi hua, phir try karo.");
  if(c.indexOf("unauthenticated")>-1)return L3("Login expired — log in again, then post.","লগইন শেষ হয়ে গেছে — আবার লগইন করে পোস্ট করুন।","Login khatam — phir login karke post karo.");
  if(c.indexOf("resource-exhausted")>-1)return L3("Server busy/quota full — post not saved, try a little later.","সার্ভার ব্যস্ত — পোস্ট সেভ হয়নি, একটু পরে আবার চেষ্টা করুন।","Server busy — post save nahi, thodi der baad try karo.");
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
  livePill("off",L3("Live connect failed — tap Log in to retry","লাইভ কানেক্ট হয়নি — আবার লগইন চাপুন","Live connect nahi — phir login dabao"));
  toast(L3("⚠️ Live connect failed. Your account/posts are safe — reload and log in again. Demo is separate.","⚠️ লাইভ কানেক্ট হয়নি। অ্যাকাউন্ট/পোস্ট ঠিক আছে — রিলোড করে আবার লগইন করুন। ডেমো আলাদা।","⚠️ Live connect nahi. Account/post safe hai — reload karke login karo."));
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
  /* Explicit LOCAL persistence: browser/PWA bondho kore khulleo same
     account ei thakbe, prottekbar notun kore login/setup lagbe na. */
  var persistP=(auth.setPersistence&&firebase.auth&&firebase.auth.Auth&&firebase.auth.Auth.Persistence)
    ?auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(function(){})
    :Promise.resolve();
  persistP.then(function(){
    auth.onAuthStateChanged(function(user){
      authStateKnown=true;
      if(demoMode)return;
      if(user){
        if(liveUser&&liveUser.uid===user.uid&&profile)return; /* duplicate callback e profile reset na */
        liveUser=user;loadProfile(user);
      }else{liveUser=null;profile=null;profileLoadUid=null;stopListeners();}
    });
  });
  if(pendingAuthAction){var a=pendingAuthAction;pendingAuthAction=null;a();}
}
function listenSettings(){
  db.collection("bondhu_settings").doc("config").onSnapshot(function(doc){
    if(doc.exists){
      var d=doc.data()||{};
      settings.msgFree=(typeof d.msgFree==="number")?d.msgFree:50;
      settings.msgRefer=(typeof d.msgRefer==="number")?d.msgRefer:100;
      settings.referUnlimited=(typeof d.referUnlimited==="number"&&d.referUnlimited>=1)?Math.floor(d.referUnlimited):6;
      settings.referPopupHours=(typeof d.referPopupHours==="number"&&d.referPopupHours>=0)?d.referPopupHours:6;
      settings.announcement=d.announcement||"";
      settings.cloudinaryCloud=d.cloudinaryCloud||"";
      settings.cloudinaryPreset=d.cloudinaryPreset||"";
      settings.premiumPrice=d.premiumPrice||"";
      settings.postApproval=!!d.postApproval;
      settings.adLink=(typeof d.adLink==="string"&&/^https:\/\//.test(d.adLink))?d.adLink:"https://uplcm.com/4/12546147";
      settings.adLink2=(typeof d.adLink2==="string"&&/^https:\/\//.test(d.adLink2))?d.adLink2:"https://asiaso.org/4/22083a58cf979b576ea12000ab19574f";
      if(settings.adLink2==="https://auctionr.org/4/46daf4dbdc3229cc7c466fb2a24b7738")settings.adLink2="https://asiaso.org/4/22083a58cf979b576ea12000ab19574f"; /* purono direct link -> notun Smartlink */
      settings.adReward=(typeof d.adReward==="number"&&d.adReward>=1)?Math.floor(d.adReward):5;
      settings.adDailyCap=(typeof d.adDailyCap==="number"&&d.adDailyCap>=0)?Math.floor(d.adDailyCap):10;
      settings.adWaitSec=(typeof d.adWaitSec==="number"&&d.adWaitSec>=0)?Math.floor(d.adWaitSec):15;
      settings.socialBarOn=d.socialBarOn!==false;
      settings.socialBarDelaySec=(typeof d.socialBarDelaySec==="number"&&d.socialBarDelaySec>=0)?Math.floor(d.socialBarDelaySec):10;
      settings.socialBarCap24h=(typeof d.socialBarCap24h==="number"&&d.socialBarCap24h>=0)?Math.floor(d.socialBarCap24h):4;
      if(settings.socialBarDelaySec===30&&settings.socialBarCap24h===2){settings.socialBarDelaySec=10;settings.socialBarCap24h=4;} /* purono default 30s/2 -> notun 10s/4 */
      settings.popunderOn=d.popunderOn!==false;
      settings.popunderCap24h=(typeof d.popunderCap24h==="number"&&d.popunderCap24h>=0)?Math.floor(d.popunderCap24h):1;
      settings.pwaInstallOn=d.pwaInstallOn!==false;
      settings.browserNotifOn=d.browserNotifOn!==false;
      settings.scrollAdOn=d.scrollAdOn!==false;
      settings.scrollAdFirstAt=(typeof d.scrollAdFirstAt==="number"&&d.scrollAdFirstAt>=0)?Math.floor(d.scrollAdFirstAt):5;
      settings.scrollAdSecondAt=(typeof d.scrollAdSecondAt==="number"&&d.scrollAdSecondAt>=0)?Math.floor(d.scrollAdSecondAt):20;
      settings.scrollAdReward=(typeof d.scrollAdReward==="number"&&d.scrollAdReward>=1)?Math.floor(d.scrollAdReward):20;
      settings.scrollAdWaitSec=(typeof d.scrollAdWaitSec==="number"&&d.scrollAdWaitSec>=0)?Math.floor(d.scrollAdWaitSec):40;
      settings.scrollAdDailyCap=(typeof d.scrollAdDailyCap==="number"&&d.scrollAdDailyCap>=0)?Math.floor(d.scrollAdDailyCap):4;
      settings.maintenanceOn=!!d.maintenanceOn;
      settings.maintenanceMsg=(typeof d.maintenanceMsg==="string")?d.maintenanceMsg.slice(0,300):"";
      settings.dailyPrompt=(typeof d.dailyPrompt==="string")?d.dailyPrompt.slice(0,280):"";
      settings.reportFlagThreshold=(typeof d.reportFlagThreshold==="number"&&d.reportFlagThreshold>=1)?Math.floor(d.reportFlagThreshold):3;
      settings.newPostNotifOn=d.newPostNotifOn!==false;
      settings.newPostNotifDailyCap=(typeof d.newPostNotifDailyCap==="number")
        ?Math.min(15,Math.max(10,Math.floor(d.newPostNotifDailyCap))):15;
      settings.newPostNotifCooldownMin=(typeof d.newPostNotifCooldownMin==="number"&&d.newPostNotifCooldownMin>=0)
        ?Math.min(180,Math.floor(d.newPostNotifCooldownMin)):10;
    }
    applySettings();
  },function(){/* defaults stay */});
}
function applySettings(){
  if(typeof BM!=="undefined"){
    BM.msgFree=settings.msgFree;BM.msgPerRefer=settings.msgRefer;BM.referUnlimited=settings.referUnlimited;BM.referPopupHours=settings.referPopupHours;
    BM.notice=settings.announcement||"";
    BM.cloud={name:settings.cloudinaryCloud,preset:settings.cloudinaryPreset};
    BM.adLink=settings.adLink;BM.adLink2=settings.adLink2;BM.adReward=settings.adReward;
    BM.adDailyCap=settings.adDailyCap;BM.adWaitSec=settings.adWaitSec;
    BM.socialBarOn=settings.socialBarOn;BM.socialBarDelaySec=settings.socialBarDelaySec;BM.socialBarCap24h=settings.socialBarCap24h;
    BM.popunderOn=settings.popunderOn;BM.popunderCap24h=settings.popunderCap24h;
    BM.pwaInstallOn=settings.pwaInstallOn;BM.browserNotifOn=settings.browserNotifOn;
    BM.scrollAdOn=settings.scrollAdOn;BM.scrollAdFirstAt=settings.scrollAdFirstAt;BM.scrollAdSecondAt=settings.scrollAdSecondAt;
    BM.scrollAdReward=settings.scrollAdReward;BM.scrollAdWaitSec=settings.scrollAdWaitSec;BM.scrollAdDailyCap=settings.scrollAdDailyCap;
    if(typeof window.bmPwaSettingsChanged==="function")window.bmPwaSettingsChanged();
    if(typeof window.bmSocialBarSettingsChanged==="function")window.bmSocialBarSettingsChanged();
    if(typeof window.bmPopunderSettingsChanged==="function")window.bmPopunderSettingsChanged();
    BM.maintenanceOn=settings.maintenanceOn;BM.maintenanceMsg=settings.maintenanceMsg;
    BM.newPostNotifOn=settings.newPostNotifOn;BM.newPostNotifDailyCap=settings.newPostNotifDailyCap;
    BM.newPostNotifCooldownMin=settings.newPostNotifCooldownMin;
    window.BM_DAILY_PROMPT=settings.dailyPrompt||"";
    if(typeof renderBM5==="function")renderBM5();
  }
  syncMsgCounter();applyMaintenance();
  if(isLive()&&typeof mergeNotifs==="function")mergeNotifs();
  if(isLive()&&typeof renderFeed==="function")renderFeed();
  if(isLive()&&typeof renderHub==="function")renderHub();
}
function applyMaintenance(){
  var el=$id("bmMaintenance");
  var isAdmin=liveUser&&(liveUser.email||"").toLowerCase()==="quicksolutionns@gmail.com";
  var app=$id("appWrap");
  var show=settings.maintenanceOn&&!isAdmin&&app&&!app.classList.contains("hidden");
  if(!show){if(el)el.remove();return;}
  if(!el){el=document.createElement("div");el.id="bmMaintenance";
    el.style.cssText="position:fixed;inset:0;z-index:10000;background:linear-gradient(160deg,#4a1030,#e8365d);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:28px";
    document.body.appendChild(el);}
  var _mk=settings.maintenanceMsg+"|"+(typeof lang!=="undefined"?lang:"");
  if(el._bmKey===_mk)return;el._bmKey=_mk;
  el.innerHTML='<div style="font-size:56px">🛠️</div><h2>'
    +L3("Fantasy BD is under maintenance","Fantasy BD এখন মেইনটেন্যান্সে আছে","Fantasy BD maintenance mein hai")+'</h2><p style="max-width:420px;line-height:1.6">'
    +escHtml(settings.maintenanceMsg||L3("We are improving the app. Please come back a little later.","আমরা অ্যাপটা ভালো করছি। একটু পরে আবার আসুন।","App behtar kar rahe hain. Thodi der baad aao."))
    +'</p><button class="btn ghost" onclick="logout()">'+L3("Log out","লগ আউট","Log out")+'</button>';
}
setInterval(applyMaintenance,1000);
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
    BM.premium=!!profile.premium;
    BM.unlimitedMsg=BM.premium||BM.refers>=(settings.referUnlimited||6); /* 6 refer = unlimited */
    BM.verified=!!profile.verified||BM.refers>=10;   /* tier: 10 refers = verified */
    BM.adDay=profile.adDay||"";BM.adCountToday=profile.adCountToday||0;BM.adTotal=profile.adTotal||0;
    BM.scrollAdDay=profile.scrollAdDay||"";BM.scrollAdCountToday=profile.scrollAdCountToday||0;BM.scrollAdTotal=profile.scrollAdTotal||0;
    BM.scrollAdLastClaim=(profile.scrollAdLastAt&&profile.scrollAdLastAt.toMillis)?profile.scrollAdLastAt.toMillis():(profile.scrollAdLastClaim||0);
    BM.adLastClaim=(profile.adLastAt&&profile.adLastAt.toMillis)?profile.adLastAt.toMillis():(profile.adLastClaim||0);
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
  if(demoMode){toast(L3("You are in DEMO — log out first, then log in live. Demo posts are not saved.","আপনি ডেমোতে আছেন — আগে লগআউট করে লাইভ লগইন করুন। ডেমো পোস্ট সেভ হয় না।","Demo mein ho — logout karke live login karo."));return;}
  if(firebaseFailed){toast(L3("⚠️ Live connect failed — reload the page and log in again. (Not demo: your real account is safe.)","⚠️ লাইভ কানেক্ট হয়নি — পেজ রিলোড করে আবার লগইন করুন। (ডেমো নয়: আসল অ্যাকাউন্ট ঠিক আছে।)","⚠️ Live connect nahi — reload karke login karo."));return;}
  if(!firebaseReady){
    pendingAuthAction=function(){window.submitAuth();};
    toast(L3("Connecting to live… one moment","লাইভে কানেক্ট হচ্ছে… একটু অপেক্ষা","Live connect ho raha hai…"));
    return;
  }
  if(!ageOk())return;
  var email=($id("authId").value||"").trim().toLowerCase(), pass=$id("authPass").value||"";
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
    if(pendingLinkCred&&cred.user&&pendingLinkEmail===email){
      var lc=pendingLinkCred;pendingLinkCred=null;pendingLinkEmail="";
      cred.user.linkWithCredential(lc).then(function(){
        toast(L3("Google linked to this account ✓ Same account, same posts.","Google এই অ্যাকাউন্টের সাথে যুক্ত হয়েছে ✓ একই অ্যাকাউন্ট, একই পোস্ট।","Google link ho gaya ✓ Wahi account, wahi post."));
      }).catch(function(){});
    }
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
  if(demoMode){toast(L3("You are in DEMO — log out first, then log in with Google.","আপনি ডেমোতে আছেন — আগে লগআউট করে Google লগইন করুন।","Demo mein ho — logout karke Google login karo."));return;}
  if(firebaseFailed){toast(L3("⚠️ Live connect failed — reload and try Google again.","⚠️ লাইভ কানেক্ট হয়নি — রিলোড করে আবার Google চেষ্টা করুন।","⚠️ Live connect nahi — reload karke Google try karo."));return;}
  if(provider!=="Google")return;
  if(!ageOk())return;
  if(!firebaseReady){
    pendingAuthAction=function(){window.oneClickLogin("Google");};
    toast(L3("Connecting to live… one moment","লাইভে কানেক্ট হচ্ছে…","Live connect ho raha hai…"));
    return;
  }
  var providerObj=new firebase.auth.GoogleAuthProvider();
  providerObj.setCustomParameters({prompt:"select_account"});
  auth.signInWithPopup(providerObj).catch(function(e){
    /* Same email e age password account thakle Google alada account
       banabe na — password diye login korlei Google link hoye jabe,
       tai purono profile/post ei thakbe. */
    if(e&&e.code==="auth/account-exists-with-different-credential"){
      pendingLinkCred=e.credential||null;
      pendingLinkEmail=(e.email||"").toLowerCase();
      if(pendingLinkEmail)$id("authId").value=pendingLinkEmail;
      if(typeof authTab==="function")authTab("login");
      $id("authErr").textContent=L3("This email already has a password account. Log in with that password once — Google will link to the SAME account and your old posts stay.",
        "এই ইমেইলে আগের পাসওয়ার্ড অ্যাকাউন্ট আছে। একবার সেই পাসওয়ার্ড দিয়ে লগইন করুন — Google একই অ্যাকাউন্টে যুক্ত হবে, পুরনো পোস্ট থাকবে।",
        "Is email par password account hai. Ek baar password se login karo — Google wahi account se link hoga, purane post rahenge.");
      return;
    }
    $id("authErr").textContent=friendlyErr(e);
  });
};
window.quickDemo=function(){
  /* Demo alada: live session thakle sign out kore demo — na hole demo
     post/profile live account er sathe mishe hariye geche mone hoy. */
  if(auth&&auth.currentUser)auth.signOut().catch(function(){});
  liveUser=null;profile=null;stopListeners();
  if(typeof BM!=="undefined")BM.live=false;
  demoMode=true;
  livePill("off",L3("Demo mode (offline)","ডেমো মোড (অফলাইন)","Demo mode (offline)"));
  return O.quickDemo();
};
window.logout=function(){
  if(typeof BM!=="undefined")BM.live=false;
  demoMode=false;stopListeners();liveUser=null;profile=null;profileLoadUid=null;
  matches={};matchIdByOther={};
  /* profile setup baki thakleo / demo theke asleo session sign out —
     na hole reload e purono account nijei dhuke jeto. */
  if(auth&&auth.currentUser)auth.signOut().catch(function(){});
  livePill(firebaseReady?"on":"off",firebaseReady
    ?L3("Live — real accounts","লাইভ — আসল অ্যাকাউন্ট","Live — real account")
    :L3("Offline — demo mode","অফলাইন — ডেমো মোড","Offline — demo mode"));
  return O.logout();
};

/* ---------- profile load / create ---------- */
function makeReferCode(uid){
  /* Random code: uid theke banano code onno kew age squat korte parto */
  var chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789",c="";
  for(var i=0;i<8;i++)c+=chars[Math.floor(Math.random()*chars.length)];
  return "BM-"+c;
}
function loadProfile(user){
  if(profileLoadUid===user.uid)return; /* ek uid er jonno ekbar-i load */
  profileLoadUid=user.uid;
  var uid=user.uid;
  var email=(user.email||"").toLowerCase();
  function stale(){return !liveUser||liveUser.uid!==uid||demoMode;}
  function finish(data){
    if(stale())return;
    profile=Object.assign({referCount:0,msgUsed:0,blocked:[],interests:[]},data);
    /* Message restriction nai: purono matches/nobody thakleo sobai
       message korte parbe — nijer doc everyone e migrate hoye jay.
       Block/ban safety rules ei thake. */
    if(profile.msgPrivacy!=="everyone"){
      profile.msgPrivacy="everyone";
      try{localStorage.setItem("bmMsgPrivacy","everyone");}catch(e){}
      db.collection("bondhu_users").doc(uid)
        .update({msgPrivacy:"everyone"}).catch(function(){});
    }
    if(profile.banned||profile.status==="banned"){
      toast(L3("⛔ This account is banned. Contact admin.","⛔ এই অ্যাকাউন্ট ব্যান করা হয়েছে। অ্যাডমিনের সাথে যোগাযোগ করুন।","⛔ Account banned hai."));
      profileLoadUid=null;liveUser=null;profile=null;stopListeners();
      auth.signOut().catch(function(){});
      $id("authScreen").classList.remove("hidden");
      $id("appWrap").classList.add("hidden");
      $id("setupScreen").classList.add("hidden");
      return;
    }
    if(!profile.referCode){
      profile.referCode=makeReferCode(uid);
      var _code=profile.referCode;
      db.collection("bondhu_users").doc(uid)
        .update({referCode:_code}).then(function(){
          return db.collection("bondhu_refer_codes").doc(_code).set({uid:uid});
        }).catch(function(){});
    }
    if(profile.referCode){
      db.collection("bondhu_refer_codes").doc(profile.referCode)
        .set({uid:uid}).catch(function(){});
    }
    /* email normalize kore rakha: Google/password duitai same manush
       chinbe, alada notun profile hobe na */
    if(email&&profile.email!==email){
      profile.email=email;
      db.collection("bondhu_users").doc(uid).update({email:email}).catch(function(){});
    }
    if(!profile.setupDone||!profile.age||profile.age<18){showSetupLive();return;}
    enterApp();
  }
  function createFresh(inherited,inheritedUid){
    /* Transaction create-if-absent: age blind set() chilo — doc thaka
       sotteo race hole setupDone/name/photo muche "notun account"
       hoye jeto. Ekhon doc thakle shetai ferot ashe, overwrite na. */
    var code=makeReferCode(uid);
    var base={
      name:user.displayName||($id("regName")?$id("regName").value.trim():"")||"",
      email:email,age:0,city:"Dhaka",bio:"",
      photo:user.photoURL||"",interests:["Music","Travel"],
      referCode:code,referredBy:"",referCount:0,
      msgUsed:0,msgAllowance:settings.msgFree,
      premium:false,verified:false,banned:false,status:"approved",
      blocked:[],coins:120,setupDone:false
    };
    if(inherited){
      /* Same verified email er purono profile (Google vs password alada
         UID hole): setup/name/photo/age niye asha hoy — abar setup na,
         post gula feed ei thake (author purono uid holeo sob post show). */
      ["name","age","city","bio","photo","interests","setupDone","coins",
       "msgUsed","msgAllowance","referCount","referredBy","blocked"].forEach(function(k){
        if(inherited[k]!==undefined)base[k]=inherited[k];
      });
      base.mergedFromEmail=email;base.mergedFromUid=inheritedUid||"";
    }
    var ref=db.collection("bondhu_users").doc(uid);
    return db.runTransaction(function(tx){
      return tx.get(ref).then(function(doc){
        if(doc.exists)return doc.data();
        var data=Object.assign({},base,{
          createdAt:firebase.firestore.FieldValue.serverTimestamp(),
          lastActive:firebase.firestore.FieldValue.serverTimestamp()});
        tx.set(ref,data);
        return data;
      });
    }).then(function(data){
      db.collection("bondhu_refer_codes").doc(data.referCode||code)
        .set({uid:uid},{merge:true}).catch(function(){});
      finish(data);
    });
  }
  db.collection("bondhu_users").doc(uid).get().then(function(doc){
    if(stale())return;
    if(doc.exists){finish(doc.data());return;}
    /* Doc nai: same email er purono complete profile ache kina dekho
       (shudhu verified email — Google verified thake; unverified
       password diye onner profile neya jabe na). */
    if(email&&user.emailVerified){
      return db.collection("bondhu_users").where("email","==",email).limit(5).get()
        .then(function(snap){
          var best=null,bestUid="";
          snap.forEach(function(d){
            if(d.id===uid)return;
            var v=d.data()||{};
            if(v.banned||v.status==="banned")return;
            if(!best||(v.setupDone&&!best.setupDone)){best=v;bestUid=d.id;}
          });
          return createFresh(best,bestUid);
        }).catch(function(){return createFresh(null);});
    }
    return createFresh(null);
  }).catch(function(e){
    if(profile&&liveUser&&liveUser.uid===uid)return; /* profile load hoise, render error e bhul toast na */
    profileLoadUid=null; /* retry hobe, faka notun profile banano hobe na */
    toastErrOnce(L3("⚠️ Could not load your profile: ","⚠️ প্রোফাইল লোড হয়নি: ","⚠️ Profile load nahi: ")+friendlyErr(e));
  });
}
/* ---------- own profile edit: photo + name + bio + city, easy ---------- */
var editingProfile=false;
function setCityValue(city){
  var sel=$id("pCity");if(!sel||!city)return;
  var found=false;
  for(var i=0;i<sel.options.length;i++)if(sel.options[i].value===city)found=true;
  if(!found){ /* list e nai emon city (Sreenagar) Dhaka hoye jeto — option baniye nao */
    var o=document.createElement("option");o.textContent=city;o.value=city;
    sel.insertBefore(o,sel.firstChild);
  }
  sel.value=city;
}
function setupSaveBtn(editing){
  var btn=document.querySelector('#setupScreen button[onclick="finishSetup()"]');
  if(btn)btn.textContent=editing
    ?"💾 "+L3("Save profile","প্রোফাইল সেভ করুন","Profile save karo")
    :L3("Start matching 💘","ম্যাচ শুরু করুন 💘","Matching shuru karo 💘");
  var title=document.querySelector("#setupScreen h2");
  if(title)title.textContent=editing
    ?"✏️ "+L3("Edit profile","প্রোফাইল এডিট","Profile edit")
    :L3("Create your profile","আপনার প্রোফাইল বানান","Apni profile banao");
  var cancel=$id("cancelEditBtn");
  if(!cancel&&btn){
    cancel=document.createElement("button");
    cancel.id="cancelEditBtn";cancel.className="btn ghost";
    cancel.style.marginTop="10px";
    cancel.onclick=function(){window.bmCancelEdit();};
    btn.parentNode.insertBefore(cancel,btn.nextSibling);
  }
  if(cancel){
    cancel.textContent="↩ "+L3("Cancel — back to profile","বাতিল — প্রোফাইলে ফিরুন","Cancel — profile par wapas");
    cancel.style.display=editing?"":"none";
  }
}
window.bmEditProfile=function(){
  editingProfile=true;
  var src=(isLive()&&profile)?profile:me;
  $id("pName").value=src.name||me.name||"";
  $id("pAge").value=src.age||me.age||"";
  setCityValue(src.city||me.city||"Dhaka");
  $id("pBio").value=src.bio||me.bio||"";
  me.photo=src.photo||me.photo||null;
  me.tags=((src.interests&&src.interests.length)?src.interests:(me.tags||[])).slice();
  $id("profilePhotoWrap").innerHTML=me.photo
    ?'<img src="'+escHtml(me.photo)+'" alt="Your profile photo">'
    :'<span class="ph" id="profilePh">'+escHtml(typeof initial==="function"?initial($id("pName").value||"?"):"?")+"</span>";
  if(typeof renderInterests==="function")renderInterests();
  $id("setupErr").textContent="";
  setupSaveBtn(true);
  if(typeof showSetup==="function")showSetup();
};
window.editProfile=window.bmEditProfile; /* Profile menu button */
window.bmCancelEdit=function(){
  editingProfile=false;
  me.photo=(isLive()&&profile)?(profile.photo||null):me.photo; /* unsaved photo baad */
  $id("setupScreen").classList.add("hidden");
  $id("authScreen").classList.add("hidden");
  $id("appWrap").classList.remove("hidden");
  if(typeof go==="function")go("profile");
  if(typeof renderAll==="function")renderAll();
};
function ensureProfileEditUI(){
  var hero=document.querySelector("#view-profile .profileHero");if(!hero)return;
  ["myAvaBig","myNameAge"].forEach(function(id){
    var el=$id(id);if(!el||el._bmEdit)return;el._bmEdit=true;
    el.style.cursor="pointer";
    el.title=L3("Tap to edit profile","ট্যাপ করে প্রোফাইল এডিট করুন","Tap karke profile edit karo");
    el.onclick=function(){window.bmEditProfile();};
  });
  if(!$id("editProfileBtn")){
    var b=document.createElement("button");
    b.id="editProfileBtn";b.className="editProfileBtn";
    b.onclick=function(){window.bmEditProfile();};
    hero.appendChild(b);
  }
  $id("editProfileBtn").textContent="✏️ "+L3("Edit photo, name, bio, city",
    "ছবি, নাম, বায়ো, শহর এডিট করুন","Photo, naam, bio, sheher edit karo");
}
function showSetupLive(){
  if(profile){
    $id("pName").value=profile.name||"";
    $id("pAge").value=profile.age||"";
    setCityValue(profile.city);
    $id("pBio").value=profile.bio||"";
    me.name=profile.name||"";me.photo=profile.photo||null;
    me.tags=(profile.interests&&profile.interests.length)?profile.interests.slice():me.tags;
    if(profile.photo)$id("profilePhotoWrap").innerHTML='<img src="'+escHtml(profile.photo)+'" alt="Your profile photo">';
    if(typeof renderInterests==="function")renderInterests();
  }
  editingProfile=false;setupSaveBtn(false);
  if(typeof showSetup==="function")showSetup();
}
window.finishSetup=function(){
  if(!isLive()&&!(firebaseReady&&liveUser&&profile)){
    var wasEditingDemo=editingProfile;editingProfile=false;
    var r=O.finishSetup();
    if(wasEditingDemo&&me.name){
      if(typeof go==="function")go("profile");
      toast(L3("Profile saved ✓","প্রোফাইল সেভ হয়েছে ✓","Profile save ho gaya ✓"));
    }
    return r;
  }
  var name=$id("pName").value.trim(), age=parseInt($id("pAge").value,10);
  if(!name){$id("setupErr").textContent=L3("Please write your name.","নাম লিখুন","Naam likho.");return;}
  if(!age||age<18){
    $id("setupErr").textContent=L3("⛔ Sorry, Fantasy BD is strictly 18+. You cannot continue.",
      "⛔ দুঃখিত, Fantasy BD শুধু ১৮+ দের জন্য।","⛔ Fantasy BD sirf 18+ ke liye hai.");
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
    var wasEditing=editingProfile&&!firstSetup;editingProfile=false;
    enterApp();
    if(wasEditing){
      if(typeof go==="function")go("profile");
      toast(L3("Profile saved ✓","প্রোফাইল সেভ হয়েছে ✓","Profile save ho gaya ✓"));
    }else toast(L3("Welcome, ","স্বাগতম, ","Welcome, ")+name+" 💘");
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
    /* Atomic batch: claim doc (ekbar-i) + referrer credit + own
       referredBy. Rules claim chara credit dey na, tai self/repeat
       refer farm hobe na. */
    var batch=db.batch();
    batch.set(db.collection("bondhu_refer_claims").doc(referrerUid+"_"+liveUser.uid),{
      referrer:referrerUid,referred:liveUser.uid,code:refParam,
      ts:firebase.firestore.FieldValue.serverTimestamp()});
    batch.update(db.collection("bondhu_users").doc(referrerUid),{
      msgAllowance:inc(settings.msgRefer),referCount:inc(1),
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
    batch.update(db.collection("bondhu_users").doc(liveUser.uid),
      {referredBy:referrerUid,referredCode:refParam});
    return batch.commit().then(function(){
      profile.referredBy=referrerUid;
      try{localStorage.removeItem("bmRef");}catch(e){}
    }).then(function(){
      notifyUser(referrerUid,"👫",L3("Your friend joined Fantasy BD! Total "+(settings.referUnlimited||6)+" refers = unlimited messages. +"+settings.msgRefer+" messages unlocked 🎉",
        "আপনার বন্ধু Fantasy BD-এ যোগ দিয়েছে! +"+settings.msgRefer+" মেসেজ আনলক 🎉",
        "Dost join hua! +"+settings.msgRefer+" message unlock 🎉"),"refer");
    });
  });
}
function enterApp(){
  if(typeof BM!=="undefined")BM.live=true;
  me.name=profile.name;me.age=profile.age;me.city=profile.city;
  me.bio=profile.bio;me.photo=profile.photo||null;
  me.tags=(profile.interests||[]).slice();
  if(typeof BM!=="undefined")BM.coins=(typeof profile.coins==="number")?profile.coins:120;
  blocked={};(profile.blocked||[]).forEach(function(uid){blocked[uid]=true;});
  syncMsgCounter();
  $id("setupScreen").classList.add("hidden");
  $id("authScreen").classList.add("hidden");
  $id("appWrap").classList.remove("hidden");
  startPresence();
  if(!window._bmLoginCounted){window._bmLoginCounted=true;
    db.collection("bondhu_users").doc(liveUser.uid).update({
      loginCount:firebase.firestore.FieldValue.increment(1),
      lastLoginAt:firebase.firestore.FieldValue.serverTimestamp(),
      lastActive:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});}
  startListeners();
  var _view="feed";
  try{var _v=new URLSearchParams(location.search).get("view");
    if(["feed","discover","matches","alerts","profile"].indexOf(_v)>-1)_view=_v;}catch(e){}
  if(typeof go==="function")go(_view);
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
    img.onerror=function(){res("");}; /* HEIC/kharap photo: boro original ferot dile doc fail kore */
    img.src=dataUrl;
  });
}
function uploadPhoto(dataUrl,maxPx){
  return compressDataURL(dataUrl,maxPx||700,0.72).then(function(small){
    if(!small&&dataUrl&&String(dataUrl).indexOf("data:image")===0){
      var e=new Error("photo-decode");e.code="photo-decode";throw e;
    }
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

/* Firestore ekta doc max ~1MB. Age 5 photo 700px kore dile mot size
   1MB par hoye post silently fail korto (admin e post asto na).
   Ekhon prottek photo budget er moddhe na asa porjonto chhoto hoy. */
function fitPhotoToBudget(dataUrl,budgetChars,_noCloud){
  if(!dataUrl||String(dataUrl).indexOf("data:image")!==0)
    return Promise.resolve(dataUrl||"");
  if(!_noCloud&&settings.cloudinaryCloud&&settings.cloudinaryPreset)
    return uploadPhoto(dataUrl,700).then(function(u){
      /* Cloudinary fail hole dataURL ferot ashe — budget er baire gele
         abar chhoto koro, na hole 5 photo mile 1MB par hobe */
      if(u&&String(u).indexOf("data:image")===0&&u.length>budgetChars)
        return fitPhotoToBudget(u,budgetChars,true);
      return u;
    });
  var steps=[[760,0.72],[680,0.66],[600,0.60],[520,0.54],[450,0.48],[390,0.42],[330,0.36],[260,0.32],[200,0.28]];
  var i=0;
  function next(){
    if(i>=steps.length)return Promise.resolve("");
    var st=steps[i++];
    return compressDataURL(dataUrl,st[0],st[1]).then(function(out){
      if(!out)return ""; /* decode hoy nai */
      if(out.length<=budgetChars||i>=steps.length)return out;
      return next();
    });
  }
  return next();
}
function postPhotosWithinBudget(photos){
  var n=photos.length;
  var per=n?Math.floor(760000/n):760000;
  return Promise.all(photos.map(function(u){return fitPhotoToBudget(u,per);}))
  .then(function(urls){
    if(urls.some(function(u){return !u;})){
      var e=new Error("photo-decode");e.code="photo-decode";throw e;
    }
    function shrinkLoop(round){
      var total=urls.reduce(function(a,u){return a+u.length;},0);
      if(total<=820000||round>=6)return Promise.resolve(urls);
      var idx=0;urls.forEach(function(u,i){if(u.length>urls[idx].length)idx=i;});
      if(String(urls[idx]).indexOf("data:image")!==0)return Promise.resolve(urls);
      return fitPhotoToBudget(urls[idx],Math.max(40000,Math.floor(urls[idx].length*0.7)),true)
        .then(function(smaller){
          if(smaller&&smaller.length<urls[idx].length)urls[idx]=smaller;
          else return urls;
          return shrinkLoop(round+1);
        });
    }
    return shrinkLoop(0);
  });
}

/* ---------- share preview picture ----------
   Cloudinary na thakle post/profile photo data-URL hishebe Firestore e
   thake; Facebook/WhatsApp crawler sheta porte pare na, tai age banner
   preview asto. Share er somoy photo ta public bondhu_share doc e rakha
   hoy (shudhu title/desc/photo — ar kichu na), ar Vercel api/share-img
   shei doc theke asol chobita og:image hishebe serve kore.
   Doc id = postId_sharerUid (profile hole profile_uid_sharerUid), tai
   prottek sharer nijer doc ei update korte pare, onner ta na. */
window.bmTrackShare=function(kind,refId){
  if(!isLive()||kind!=="post"||!livePostIds[refId])return;
  db.collection("bondhu_posts").doc(String(refId)).update({
    shareCount:firebase.firestore.FieldValue.increment(1)}).catch(function(){});
};
window.bmEnsureShareDoc=function(kind,refId,owner,title,desc,rawImg){
  if(!isLive()||!rawImg||String(rawImg).indexOf("data:image")!==0)
    return Promise.resolve("");
  var docId=(kind==="profile"?"profile_":"")
    +String(refId).replace(/[^A-Za-z0-9_-]/g,"")+"_"+liveUser.uid;
  return compressDataURL(rawImg,1000,0.78).then(function(img){
    if(img&&img.length>750000)return compressDataURL(rawImg,700,0.62);
    return img;
  }).then(function(img){
    if(!img||String(img).indexOf("data:image")!==0||img.length>800000)return "";
    return db.collection("bondhu_share").doc(docId).set({
      kind:kind,refId:String(refId),owner:String(owner||""),by:liveUser.uid,
      title:String(title||"").slice(0,90),desc:String(desc||"").slice(0,180),
      img:img,updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }).then(function(){return docId;});
  }).catch(function(){return "";});
};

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
function browserNotify(title,body,url,tag){
  if(typeof window.bmPwaNotify==="function")window.bmPwaNotify(title,body,url,tag);
}
/* ---------- new-post broadcast notification (sob user) ----------
   Ekta post = bondhu_post_alerts/{postId} ekta doc (fan-out na, tai
   user barleo write barbe na). Sob signed-in user listener diye pay;
   nijer post baad, dine admin cap (10-15) + per-author 3/day +
   browser cooldown. In-app list ei doc thekei merge hoy. */
function dhakaDay(ms){
  try{return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",
    year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(ms||Date.now()));}
  catch(e){return new Date(ms||Date.now()).toISOString().slice(0,10);}
}
function newPostPref(){
  if(profile&&typeof profile.notifyNewPost==="boolean")return profile.notifyNewPost;
  if(profile&&typeof profile.notifyFollowPost==="boolean")return profile.notifyFollowPost;
  return true;
}
function postAlertEligible(a){
  if(!settings.newPostNotifOn||!newPostPref())return false;
  if(!a||!a.postId||!a.author)return false;
  if(liveUser&&(a.author===liveUser.uid
     ||(profile&&profile.mergedFromUid&&a.author===profile.mergedFromUid)))return false;
  if(blocked[a.author])return false;
  return true;
}
/* dine cap: chronological prothom N ta (per-author max 3) — pore
   asha spam post alert list eo dhukbe na */
function cappedPostAlerts(){
  var cap=settings.newPostNotifDailyCap||15, byDay={}, out=[];
  postAlerts.filter(postAlertEligible)
    .slice().sort(function(x,y){return (x._ms||0)-(y._ms||0);})
    .forEach(function(a){
      var day=dhakaDay(a._ms||Date.now());
      byDay[day]=byDay[day]||{total:0,authors:{}};
      var st=byDay[day];
      if(st.total>=cap)return;
      if((st.authors[a.author]||0)>=3)return;
      st.total++;st.authors[a.author]=(st.authors[a.author]||0)+1;
      out.push(a);
    });
  return out;
}
function mergeNotifs(){
  var alerts=cappedPostAlerts().map(function(a){
    return {id:"postalert_"+a.postId,icon:"📸",
      text:"<b>"+escHtml(a.authorName||"Someone")+"</b> "
        +L3("shared a new post 📸 Tap to see it.",
            "নতুন পোস্ট করেছে 📸 দেখতে চাপুন।",
            "ne naya post kiya 📸 Dekhne ke liye tap karo.")
        +(a.caption?' <span style="opacity:.75">'+escHtml(String(a.caption).slice(0,80))+"</span>":""),
      time:relTime(a._ms)||L3("Just now","এখনই","abhi"),
      read:!!postAlertRead[a.postId],_type:"new_post",_ms:a._ms||0,
      _postAlert:true,postId:a.postId};
  });
  notifs=personalNotifs.concat(alerts)
    .sort(function(x,y){return (y._ms||0)-(x._ms||0);});
  if(typeof renderNotifs==="function")renderNotifs();
  if(typeof renderBadges==="function")renderBadges();
}
function savePostAlertRead(){
  try{localStorage.setItem("bmPostAlertRead",JSON.stringify(postAlertRead));}catch(e){}
}
/* browser notification delivery state: dine cap + cooldown + author cap */
function maybeBrowserPostAlert(a){
  if(!postAlertEligible(a))return;
  if(!a._ms||Date.now()-a._ms>10*60*1000)return; /* purono post e popup na */
  var day=dhakaDay(), st={day:day,count:0,lastAt:0,authors:{},ids:{}};
  try{var raw=JSON.parse(localStorage.getItem("bmNewPostNotifState")||"null");
      if(raw&&raw.day===day)st=raw;}catch(e){}
  if(st.ids&&st.ids[a.postId])return;
  if((st.count||0)>=(settings.newPostNotifDailyCap||15))return;
  if(((st.authors||{})[a.author]||0)>=3)return;
  var cool=(settings.newPostNotifCooldownMin||0)*60*1000;
  if(cool&&st.lastAt&&Date.now()-st.lastAt<cool)return;
  browserNotify("Fantasy BD 📸",
    (a.authorName||"Someone")+L3(" shared a new post"," নতুন পোস্ট করেছে"," ne naya post kiya")
      +(a.caption?" — "+String(a.caption).slice(0,70):""),
    "/?source=pwa&post="+a.postId,"post-"+a.postId);
  st.count=(st.count||0)+1;st.lastAt=Date.now();
  st.authors=st.authors||{};st.authors[a.author]=(st.authors[a.author]||0)+1;
  st.ids=st.ids||{};st.ids[a.postId]=1;
  try{localStorage.setItem("bmNewPostNotifState",JSON.stringify(st));}catch(e){}
}
function createPostAlert(postId,caption){
  if(!isLive()||!postId||!settings.newPostNotifOn)return;
  db.collection("bondhu_post_alerts").doc(postId).set({
    postId:postId,author:liveUser.uid,
    authorName:String(profile.name||"User").slice(0,80),
    official:false,caption:String(caption||"").slice(0,120),
    ts:firebase.firestore.FieldValue.serverTimestamp()
  }).catch(function(){});
}
window.bmOpenPost=function(postId){
  postId=safeId(postId);if(!postId)return;
  if(typeof go==="function")go("feed");
  var tries=0;
  var iv=setInterval(function(){
    tries++;
    var el=document.querySelector('[data-post-id="'+postId+'"]');
    if(el){
      clearInterval(iv);
      el.scrollIntoView({behavior:"smooth",block:"center"});
      el.classList.add("postHighlight");
      setTimeout(function(){el.classList.remove("postHighlight");},3500);
    }else if(tries>40)clearInterval(iv);
  },400);
};
function safePhoto(u){return (typeof u==="string"&&(/^(data:image\/(jpeg|png|webp);base64,|https:\/\/)/.test(u)))?u:null;}
function safeId(x){return (typeof x==="string"&&/^[A-Za-z0-9_-]+$/.test(x))?x:"";}
function userToPerson(uid,d){
  var last=d.lastActive&&d.lastActive.toMillis?d.lastActive.toMillis():0;
  return {
    id:uid,name:d.name||"User",age:(parseInt(d.age,10)||0),setupDone:d.setupDone===true,city:d.city||"Dhaka",
    km:(profile&&d.city===profile.city)?3:25,grad:gradFor(uid),
    likesYou:!!incomingLikes[uid],
    online:!!(d.showOnline===true&&last&&(Date.now()-last)<10*60*1000),showOnline:d.showOnline===true,
    status:d.banned?"banned":(d.status||"approved"),
    bio:d.bio||"",tags:Array.isArray(d.interests)?d.interests:[],photo:safePhoto(d.photo),
    country:d.country||"Bangladesh",language:d.language||"Bangla",
    premium:!!d.premium,verified:!!d.verified,wishlist:Array.isArray(d.wishlist)?d.wishlist:[],wishlistPublic:d.wishlistPublic!==false,points:Number(d.points)||0,streak:Number(d.streak)||0,
    createdMs:d.createdAt&&d.createdAt.toMillis?d.createdAt.toMillis():0,
    msgPrivacy:"everyone",msgBlocked:!!(d.banned||d.status==="banned")
  };
}
function postToLocal(id,d){
  d=d||{};
  var photos=(Array.isArray(d.photos)?d.photos
    :(typeof d.photos==="string"&&d.photos?[d.photos]
    :((d.photo||d.img||d.image)?[d.photo||d.img||d.image]:[])))
    .map(safePhoto).filter(function(x){return !!x;});
  var likesArr=Array.isArray(d.likes)?d.likes:[];
  return {
    id:safeId(id),author:safeId(d.author),authorName:d.authorName||"",
    authorPhoto:safePhoto(d.authorPhoto)||"",official:!!d.official,
    text:d.caption||d.text||"",photos:photos,
    img:photos.length?photos[0]:null,
    slides:photos.length>1?photos.map(function(u){return{img:u};}):null,
    likes:likesArr,likeCount:likesArr.length||(typeof d.likes==="number"?d.likes:0)||d.likeCount||0,
    liked:!!(liveUser&&likesArr.indexOf(liveUser.uid)>-1),
    comments:(Array.isArray(d.comments)?d.comments:[]).map(function(c){c=c||{};
      return {by:c.by||"",name:c.name||"User",text:c.text||"",ts:c.ts||0};
    }),
    time:relTime(d.createdAt),
    status:d.approved===false?"pending":"approved",pinned:!!d.pinned,hidden:!!d.hidden,shareCount:d.shareCount||0,
    createdMs:d.createdAt&&d.createdAt.toMillis?d.createdAt.toMillis():0
  };
}
window.authorOf=function(post){
  if(post.official||post.author==="admin")
    return {name:post.authorName||"Fantasy BD",photo:post.authorPhoto||null,grad:5,official:true};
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
  unsubs=[];listenersUid=null;feedUnsub=null;feedLoadingMore=false;
  peopleUnsub=null;peopleLoadingMore=false;peopleLoadAll=false;pendingPeopleAction=null;
}
function subscribeFeed(uid,onErr,onSnap){
  if(feedUnsub){try{feedUnsub();}catch(e){} feedUnsub=null;}
  /* orderBy("createdAt") dile createdAt-field chara purono post Firestore
     query thekei baad pore jay — tai orderBy nai, client e sort hoy.
     Limit page page kore nijei bare jotokkhon sob post na ashe. */
  feedUnsub=db.collection("bondhu_posts")
    .limit(feedLimit).onSnapshot(function(snap){
      /* new-post notification ekhn bondhu_post_alerts listener theke
         ashe (sob user, cap/cooldown shoho) — ekhane dile duplicate hoto */
      feedFirst=false;
      feedRawCount=snap.size;
      feedEnded=snap.size<feedLimit;
      feedLoadingMore=false;
      var list=[];livePostIds={};
      snap.forEach(function(doc){
        var p;try{p=postToLocal(doc.id,doc.data());}catch(e){return;} /* ekta kharap post e puro feed bondho hobe na */
        livePostIds[doc.id]=true;
        /* approval OFF thakle purono pending post-o sobai dekhbe (user:
           "website e jotto post ase aktar por akta asbe"). Approval ON
           korle pending shudhu author dekhbe, admin approve korle live. */
        var ownAuthor=(p.author===uid||(profile&&profile.mergedFromUid&&p.author===profile.mergedFromUid));
        if(!ownAuthor){ /* nijer post kokhonoi filter hobe na */
          if(p.status!=="approved"&&settings.postApproval)return;
          if(p.hidden)return; /* admin hidden (onno der) */
          if(blocked[p.author])return;
        }
        list.push(p);
      });
      list.sort(function(a,b){return ((b.pinned?1:0)-(a.pinned?1:0))||((b.createdMs||0)-(a.createdMs||0));});
      posts=list;
      /* Auto-load age schedule: render e error holeo porer page asbe,
         na hole prothom page ei feed atke "sob post nai" mone hoto. */
      if(!feedEnded)setTimeout(function(){window.bmLoadMoreFeed();},50);
      try{renderSpotlight();}catch(e){}
      try{if(typeof renderFeed==="function")renderFeed();}catch(e){}
      try{if(typeof renderProfile==="function")renderProfile();}catch(e){}
      if(onSnap)try{onSnap();}catch(e){}
    },onErr||function(e){
      feedLoadingMore=false;
      toastErrOnce(L3("\u26a0\uFE0F Live data problem: ","\u26a0\uFE0F \u09b2\u09be\u0987\u09ad \u09a1\u09c7\u099f\u09be \u09b8\u09ae\u09b8\u09cd\u09af\u09be: ","\u26a0\uFE0F Live data problem: ")+friendlyErr(e));
    });
  unsubs.push(feedUnsub);
}
window.bmLoadMoreFeed=function(){
  if(!isLive()||feedEnded||feedLoadingMore)return;
  feedLoadingMore=true;
  feedLimit+=FEED_PAGE;
  subscribeFeed(liveUser.uid);
  if(typeof renderFeed==="function")renderFeed(); /* tail e loading dekhabe */
};
/* Pull-to-refresh: ek-i limit e abar subscribe kore prothom snapshot
   porjonto wait — notun post load hobe, loaded sob post thakbe
   (limit reset korle purono post hariye jeto). */
window.bmRefreshFeed=function(){
  if(!isLive()){if(typeof renderFeed==="function")renderFeed();return Promise.resolve();}
  return new Promise(function(resolve){
    var done=false;
    var finish=function(){if(!done){done=true;resolve();}};
    setTimeout(finish,8000);
    feedLoadingMore=false;
    subscribeFeed(liveUser.uid,function(){finish();},function(){finish();});
  });
};
window.bmFeedState=function(){
  return {limit:feedLimit,raw:feedRawCount,visible:(typeof posts!=="undefined"?posts.length:0),
          ended:feedEnded,loading:feedLoadingMore};
};
/* ---------- discover profiles: sob account, page page kore ---------- */
function subscribePeople(uid,onErr){
  if(peopleUnsub){try{peopleUnsub();}catch(e){} peopleUnsub=null;}
  peopleUnsub=db.collection("bondhu_users").limit(peopleLimit).onSnapshot(function(snap){
    peopleRawCount=snap.size;
    peopleEnded=snap.size<peopleLimit;
    peopleLoadingMore=false;peopleLoadFailed=false;
    var list=[];
    snap.forEach(function(doc){
      if(doc.id===uid)return;
      var d=doc.data()||{};
      /* shudhu approved account: banned/pending/onno status, setup baki,
         18 er niche — egula baad. Matched/swiped holeo thakbe (sob account). */
      /* SOB account dekhabe (user: total jotto account ase sob show hbe):
         setup baki / pending / age nai holeo grid e thakbe, badge shoho.
         Shudhu banned ar explicit 18-er-niche baad. */
      if(d.banned||d.status==="banned")return;
      var _age=parseInt(d.age,10);
      if(_age&&_age<18)return;
      list.push(userToPerson(doc.id,d));
    });
    /* online age, tarpor notun account age */
    list.sort(function(a,b){return ((b.online?1:0)-(a.online?1:0))
      ||((b.createdMs||0)-(a.createdMs||0))||String(a.name).localeCompare(String(b.name));});
    people=list;checkOnlineAlerts(list);renderSpotlight();
    rebuildDeck();
    if(typeof renderStories==="function")renderStories();
    if(typeof renderDeck==="function")renderDeck();
    if(typeof renderMatches==="function")renderMatches();
    if(typeof renderEasyFilter==="function")renderEasyFilter();
    if(typeof renderBM5==="function")renderBM5();
    if(typeof renderFollowStats==="function")renderFollowStats();
    renderAllPeople();
    if(peopleEnded&&pendingPeopleAction){
      var act=pendingPeopleAction;pendingPeopleAction=null;peopleLoadAll=false;
      if(act==="filter"&&typeof window.applyFilter==="function")window.applyFilter();
      if(act==="reset"&&typeof window.resetFilter==="function")window.resetFilter();
    }
    /* search/filter e sob account lagbe; page er beshir bhag filtered holeo
       porer page ano — na hole "sob account" faka/kom mone hobe */
    if(!peopleEnded&&(peopleLoadAll||list.length<12))
      setTimeout(function(){window.bmLoadMorePeople();},0);
  },onErr||function(e){
    peopleLoadingMore=false;peopleLoadFailed=true;
    toastErrOnce(L3("⚠️ Live data problem: ","⚠️ লাইভ ডেটা সমস্যা: ","⚠️ Live data problem: ")+friendlyErr(e));
    renderAllPeople();
  });
  unsubs.push(peopleUnsub);
}
window.bmLoadMorePeople=function(){
  if(!isLive()||peopleEnded||peopleLoadingMore)return;
  peopleLoadingMore=true;peopleLoadFailed=false;
  peopleLimit+=PEOPLE_PAGE;
  subscribePeople(liveUser.uid);
  renderAllPeople(); /* tail e loading dekhabe */
};
window.bmPeopleState=function(){
  return {limit:peopleLimit,raw:peopleRawCount,
          visible:(typeof people!=="undefined"?people.length:0),
          ended:peopleEnded,loading:peopleLoadingMore,search:peopleSearch};
};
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
    d.msgPrivacy="everyone"; /* legacy matches/nobody ignore */
    profile=Object.assign({},profile,d);
    blocked={};(profile.blocked||[]).forEach(function(x){blocked[x]=true;});
    syncMsgCounter();
  },onErr));
  /* discover profiles: sob account, infinite pagination (subscribePeople) */
  peopleLimit=PEOPLE_PAGE;peopleRawCount=0;peopleEnded=false;
  peopleLoadingMore=false;peopleLoadAll=false;peopleLoadFailed=false;
  subscribePeople(uid,onErr);
  /* feed: realtime page + infinite scroll (limit barale purono post o ashe).
     Age shudhu latest 60 raw doc asto — pending/hidden/blocked segular moddhe
     thakle aro kom dekha jeto, 60 er purono post kokhonoi asto na. */
  feedLimit=FEED_PAGE;feedRawCount=0;feedEnded=false;feedLoadingMore=false;feedFirst=true;
  subscribeFeed(uid,onErr);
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
        var isMatched=d.matched===true||d.direct!==true; /* purono match doc e direct flag nai */
        if(!matches[other])matches[other]={unread:0,msgs:[
          {from:"sys",text:isMatched?L3("You matched! Start kindly and be respectful 💘",
            "আপনারা ম্যাচ করেছেন! সম্মান দিয়ে কথা শুরু করুন 💘",
            "Match ho gaya! Respect se baat shuru karo 💘")
            :L3("Direct message — be kind and respectful 💬",
            "ডাইরেক্ট মেসেজ — ভদ্র ও সম্মান দিয়ে কথা বলুন 💬",
            "Direct message — respect se baat karo 💬")}]};
        matches[other].matchId=doc.id;
        matches[other].matched=isMatched;matches[other].direct=!isMatched;
      });
      Object.keys(matches).forEach(function(k){
        if(!seen[k]&&!(matches[k]&&matches[k]._pending))delete matches[k];});
      rebuildDeck();
      if(typeof renderMatches==="function")renderMatches();
      if(typeof renderBadges==="function")renderBadges();
      if(typeof renderProfile==="function")renderProfile();
    },onErr));
  /* messages */
  var msgsFirst=true;
  unsubs.push(db.collection("bondhu_messages")
    .where("participants","array-contains",uid).limit(400)
    .onSnapshot(function(snap){
      if(!msgsFirst){
        snap.docChanges().forEach(function(ch){
          if(ch.type!=="added")return;
          var d=ch.doc.data()||{};
          if(d.sender===uid||blocked[d.sender])return;
          var sender=(typeof person==="function"&&person(d.sender))?person(d.sender).name:"Someone";
          browserNotify("💬 "+sender,String(d.text||"").slice(0,90),
            "/?source=pwa&view=matches","msg-"+ch.doc.id);
        });
      }
      msgsFirst=false;
      var byMatch={};
      snap.forEach(function(doc){
        var d=doc.data()||{};
        if(!byMatch[d.matchId])byMatch[d.matchId]=[];
        d._id=doc.id;byMatch[d.matchId].push(d);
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
        var msgs=[{from:"sys",text:(matches[other].matched?L3("You matched! Start kindly and be respectful 💘",
          "আপনারা ম্যাচ করেছেন! সম্মান দিয়ে কথা শুরু করুন 💘",
          "Match ho gaya! Respect se baat shuru karo 💘")
          :L3("Direct message — be kind and respectful 💬",
          "ডাইরেক্ট মেসেজ — ভদ্র ও সম্মান দিয়ে কথা বলুন 💬",
          "Direct message — respect se baat karo 💬"))}];
        docs.forEach(function(d){
          msgs.push({from:d.sender===uid?"me":"them",text:d.text||"",id:d._id||"",
            kind:d.kind||"text",photo:d.photo||"",timerSec:d.timerSec||10,
            viewedAt:d.viewedAt||0,deleted:!!d.deleted,
            ts:d.ts&&d.ts.toMillis?d.ts.toMillis():(d.clientTs||0)});
        });
        /* legacy message-request text (accept system bondho) chat ei dekhabe */
        var legacyIn=msgReqIn[other],legacyOut=msgReqOut[other];
        if(legacyIn&&legacyIn.text&&!docs.some(function(d){return d.text===legacyIn.text;}))
          msgs.push({from:"them",text:legacyIn.text,ts:legacyIn.clientTs||0});
        if(legacyOut&&legacyOut.text&&!docs.some(function(d){return d.text===legacyOut.text;}))
          msgs.push({from:"me",text:legacyOut.text,ts:legacyOut.clientTs||0});
        matches[other].msgs=msgs.concat(temps);
        var readAt=lastRead[mid]||0;
        matches[other].unread=(currentChat===other)?0:docs.filter(function(d){
          var t=d.ts&&d.ts.toMillis?d.ts.toMillis():(d.clientTs||0);
          return d.sender!==uid&&t>readAt;
        }).length;
        if(currentChat===other){
          lastRead[mid]=Date.now();
          try{localStorage.setItem("bmLastRead",JSON.stringify(lastRead));}catch(e){}
          if(typeof renderChat==="function")renderChat();
        }
      });
      if(typeof renderMatches==="function")renderMatches();
      if(typeof renderBadges==="function")renderBadges();
    },onErr));
  /* follows: who I follow + my follower count */
  unsubs.push(db.collection("bondhu_follows").where("follower","==",uid)
    .onSnapshot(function(snap){
      follows={};snap.forEach(function(doc){follows[doc.data().following]=true;});
      if(typeof renderFeed==="function")renderFeed();
      if(typeof renderProfile==="function")renderProfile();
    },onErr));
  unsubs.push(db.collection("bondhu_follows").where("following","==",uid)
    .onSnapshot(function(snap){
      followerCount=snap.size;followerIds=[];
      snap.forEach(function(doc){followerIds.push(doc.data().follower);});
      if(typeof renderProfile==="function")renderProfile();
      if(typeof renderFollowStats==="function")renderFollowStats();
    },onErr));
  /* legacy message requests (accept system off; shown as direct chats) */
  unsubs.push(db.collection("bondhu_msg_requests").where("to","==",uid).limit(100)
    .onSnapshot(function(snap){
      msgReqIn={};snap.forEach(function(doc){var d=doc.data()||{};d._id=doc.id;msgReqIn[d.from]=d;});
      if(typeof renderMatches==="function")renderMatches();
      if(typeof renderBadges==="function")renderBadges();
    },onErr));
  unsubs.push(db.collection("bondhu_msg_requests").where("from","==",uid).limit(100)
    .onSnapshot(function(snap){
      msgReqOut={};snap.forEach(function(doc){var d=doc.data()||{};d._id=doc.id;msgReqOut[d.to]=d;});
      if(typeof renderMatches==="function")renderMatches();
    },onErr));
  /* stories: 24h expire (client filter + expiresAt) */
  unsubs.push(db.collection("bondhu_stories").orderBy("createdAt","desc").limit(100)
    .onSnapshot(function(snap){
      var now=Date.now();stories=[];
      snap.forEach(function(doc){var d=doc.data()||{};
        var exp=d.expiresAt&&d.expiresAt.toMillis?d.expiresAt.toMillis():(d.expiresMs||0);
        if(exp&&exp<now)return; if(blocked[d.author])return; if(d.hidden&&d.author!==uid)return;
        stories.push({id:doc.id,author:d.author,authorName:d.authorName||"User",
          photo:d.photo||"",text:d.text||"",grad:(typeof d.grad==="number"?d.grad:gradFor(d.author)),
          createdMs:d.createdAt&&d.createdAt.toMillis?d.createdAt.toMillis():(d.clientTs||0),
          expiresMs:exp,viewedBy:d.viewedBy||[],hidden:!!d.hidden});});
      if(typeof renderStories==="function")renderStories();
    },onErr));
  /* notifications (personal) */
  var notifFirst=true;
  unsubs.push(db.collection("bondhu_notifications").where("to","==",uid)
    .limit(60).onSnapshot(function(snap){
      if(!notifFirst){
        snap.docChanges().forEach(function(ch){
          if(ch.type!=="added")return;
          var d=ch.doc.data()||{};
          if(d.read)return;
          if(d.type==="new_post")return; /* broadcast alert handle kore, duplicate na */
          browserNotify("Fantasy BD "+(d.icon||"🔔"),String(d.text||"").slice(0,110),
            "/?source=pwa&view=alerts","notif-"+ch.doc.id);
        });
      }
      notifFirst=false;
      var list=[];
      snap.forEach(function(doc){
        var d=doc.data()||{};
        if(d.type==="new_post")return; /* purono follower-only alert, ekhn broadcast */
        list.push({id:doc.id,icon:d.icon||"🔔",
          text:escHtml(d.text||""),
          time:relTime(d.ts)||L3("Just now","এখনই","abhi"),
          read:!!d.read,_type:d.type||'',
          _ms:d.ts&&d.ts.toMillis?d.ts.toMillis():0});
      });
      personalNotifs=list;
      mergeNotifs();
    },onErr));
  /* new-post broadcast alerts: sob user, dine cap/cooldown */
  postAlertFirst=true;
  unsubs.push(db.collection("bondhu_post_alerts")
    .orderBy("ts","desc").limit(80).onSnapshot(function(snap){
      var added=[];
      snap.forEach(function(doc){
        var d=doc.data()||{};
        added.push({postId:safeId(d.postId||doc.id),author:safeId(d.author),
          authorName:d.authorName||"Someone",official:!!d.official,
          caption:d.caption||"",
          _ms:d.ts&&d.ts.toMillis?d.ts.toMillis():0});
      });
      postAlerts=added;
      if(!postAlertFirst){
        snap.docChanges().forEach(function(ch){
          if(ch.type!=="added")return;
          var d=ch.doc.data()||{};
          maybeBrowserPostAlert({postId:safeId(d.postId||ch.doc.id),
            author:safeId(d.author),authorName:d.authorName||"Someone",
            caption:d.caption||"",
            _ms:d.ts&&d.ts.toMillis?d.ts.toMillis():Date.now()});
        });
      }
      postAlertFirst=false;
      mergeNotifs();
    },onErr));
}
function rebuildDeck(){
  var currentId=(typeof currentCard==="function"&&currentCard())?currentCard().id:null;
  deckIds=people.filter(function(p){
    return p.status==="approved"&&p.setupDone!==false&&p.age>=18&&!blocked[p.id]&&!matches[p.id]&&!outgoingSwipes[p.id];
  }).map(function(p){return p.id;});
  var idx=currentId?deckIds.indexOf(currentId):-1;
  deckIdx=(idx>-1)?idx:0;
}

/* ---------- reel home feed (live + demo shapes) ---------- */
window.bmReelFit=function(){
  var fill=false;try{fill=localStorage.getItem("bmReelFit")==="fill";}catch(e){}
  document.documentElement.classList.toggle("reelFill",fill);
  var b=$id("reelFitBtn");if(b)b.textContent=fill?"🖼️ Fill":"🖼️ Fit";
};
window.bmToggleReelFit=function(){
  var fill=!document.documentElement.classList.contains("reelFill");
  try{localStorage.setItem("bmReelFit",fill?"fill":"fit");}catch(e){}
  window.bmReelFit();
  toast(fill?L3("Fill screen (may crop)","স্ক্রিন ভরে (ক্রপ হতে পারে)","Fill screen")
            :L3("Full picture, no crop ✓","পুরো ছবি, ক্রপ নেই ✓","Puri photo, crop nahi ✓"));
};
window.bmReelComposer=function(open){
  var c=document.querySelector("#view-feed .composer");if(!c)return;
  c.classList.toggle("reelOpen",open!==false);
  if(open!==false&&!c.querySelector(".reelComposerClose")){
    var x=document.createElement("button");x.className="reelComposerClose";x.textContent="✕";
    x.setAttribute("aria-label","Close");
    x.style.cssText="position:absolute;top:8px;right:8px;width:36px;height:36px;border-radius:50%;background:var(--soft);font-weight:900";
    x.onclick=function(){window.bmReelComposer(false);};c.appendChild(x);
  }
  if(open!==false){var t=$id("postCaption");if(t)setTimeout(function(){t.focus();},80);}
};
window.bmReelDaily=function(){
  var d=$id("bm5Home");if(!d){toast("⭐ Daily");return;}
  d.classList.toggle("reelOpen");
};
window.bmReelMessage=function(author){window.bmMessage(author);};
window.bmReelScroll=function(track,id){
  var i=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));
  var c=$id("reelCount-"+id);if(c)c.textContent=(i+1)+"/"+track.children.length;
  var d=$id("reelDots-"+id);if(d)[].forEach.call(d.children,function(x,j){x.classList.toggle("on",j===i);});
};
window.bmReelDblLike=function(id,liked){if(!liked)window.likePost(id);};
function reelMediaHTML(p,photos){
  if(photos.length>1){
    var slides=photos.map(function(u){
      return '<div class="reelSlide"><img class="reelBlur" loading="lazy" decoding="async" src="'+escHtml(u)+'" alt="">'
        +'<img src="'+escHtml(u)+'" alt="Post photo" loading="lazy"></div>';}).join("");
    var dots=photos.map(function(_,i){return '<i class="'+(i===0?"on":"")+'"></i>';}).join("");
    return '<div class="reelTrack" onscroll="bmReelScroll(this,\''+p.id+'\')">'+slides+'</div>'
      +'<span class="reelCount" id="reelCount-'+p.id+'">1/'+photos.length+'</span>'
      +'<div class="reelDots" id="reelDots-'+p.id+'">'+dots+'</div>';
  }
  if(photos.length===1){
    return '<img class="reelBlur" loading="lazy" decoding="async" src="'+escHtml(photos[0])+'" alt="">'
      +'<img class="reelImg" src="'+escHtml(photos[0])+'" alt="Post photo" loading="lazy">';
  }
  if(p.slides&&p.slides.length){
    if(p.slides.length>1){
      var sl=p.slides.map(function(s){
        return '<div class="reelSlide" style="background:'+(s.img?"#160812":GRADS[s.grad||0])+'">'
          +(s.img?'<img class="reelBlur" loading="lazy" decoding="async" src="'+escHtml(s.img)+'" alt=""><img src="'+escHtml(s.img)+'" alt="Post photo">'
                 :'<div class="reelArt"><div class="big">'+(s.art||"🖼️")+'</div>'
                   +(s.cap?'<div class="cap">'+escHtml(s.cap)+'</div>':"")+'</div>')
          +'</div>';}).join("");
      var dt=p.slides.map(function(_,i){return '<i class="'+(i===0?"on":"")+'"></i>';}).join("");
      return '<div class="reelTrack" onscroll="bmReelScroll(this,\''+p.id+'\')">'+sl+'</div>'
        +'<span class="reelCount" id="reelCount-'+p.id+'">1/'+p.slides.length+'</span>'
        +'<div class="reelDots" id="reelDots-'+p.id+'">'+dt+'</div>';
    }
    var s0=p.slides[0];
    if(s0.img)return '<img class="reelBlur" loading="lazy" decoding="async" src="'+escHtml(s0.img)+'" alt=""><img class="reelImg" src="'+escHtml(s0.img)+'" alt="Post photo" loading="lazy" decoding="async">';
    return '<div class="reelArt" style="background:'+GRADS[s0.grad||0]+'"><div class="big">'+escHtml(s0.art||"🖼️")+'</div>'
      +(s0.cap?'<div class="cap">'+escHtml(s0.cap)+'</div>':"")+'</div>';
  }
  if(p.art)return '<div class="reelArt" style="background:'+GRADS[p.grad||0]+'"><div class="big">'+p.art+'</div>'
    +'<div class="cap">'+escHtml(p.artCap||"")+'</div></div>';
  return '<div class="reelArt" style="background:linear-gradient(160deg,#711844,#e8365d)"><div class="big">💘</div></div>';
}
window.renderFeed=function(){
  var list=posts.filter(function(p){
    var mine=isLive()&&(p.author===liveUser.uid
      ||(profile&&profile.mergedFromUid&&p.author===profile.mergedFromUid));
    return mine||((p.status==="approved"||!settings.postApproval)&&!blocked[p.author]);
  });
  var feedEl=$id("feedList");if(!feedEl)return;
  /* re-render e scroll jayga dhore rakha: age prottek snapshot/like e feed
     top e chole jeto, tai niche post gula dekha-i jeto na mone hoto */
  var anchorId=null,anchorTop=feedEl.scrollTop||0;
  if(feedEl.clientHeight&&anchorTop>feedEl.clientHeight*0.5){
    var kids=feedEl.querySelectorAll("[data-post-id]");
    for(var ki=0;ki<kids.length;ki++){
      if(kids[ki].offsetTop<=anchorTop+feedEl.clientHeight*0.5)
        anchorId=kids[ki].getAttribute("data-post-id");
      else break;
    }
  }
  var openComments={},commentDrafts={};
  feedEl.querySelectorAll(".comments:not(.hidden)").forEach(function(c){openComments[c.id]=true;});
  feedEl.querySelectorAll(".addComment input").forEach(function(inp){
    if(inp.value)commentDrafts[inp.id]=inp.value;
  });
  if(!feedEl.dataset.bmInfinite){
    feedEl.dataset.bmInfinite="1";
    feedEl.addEventListener("scroll",function(){
      if(!feedEl.clientHeight)return;
      if(feedEl.scrollHeight-feedEl.scrollTop-feedEl.clientHeight<feedEl.clientHeight*3)
        window.bmLoadMoreFeed();
    },{passive:true});
  }
  function restoreFeedScroll(){
    Object.keys(openComments).forEach(function(id){
      var b=$id(id);if(b)b.classList.remove("hidden");
    });
    Object.keys(commentDrafts).forEach(function(id){
      var inp=$id(id);if(inp)inp.value=commentDrafts[id];
    });
    if(anchorId){
      var el=feedEl.querySelector('[data-post-id="'+String(anchorId).replace(/"/g,"")+'"]');
      if(el){feedEl.scrollTop=el.offsetTop;return;}
    }
    if(anchorTop>0)feedEl.scrollTop=anchorTop;
  }
  feedEl.classList.add("reelFeed");
  /* ad slot gula bachiye rakha, render er por reel slide e bosbe */
  var adNative=$id("adNativeSlot"),adBanner=$id("adBannerSlot");
  var holder=$id("bmAdHolder");
  if(!holder){holder=document.createElement("div");holder.id="bmAdHolder";holder.style.display="none";document.body.appendChild(holder);}
  if(adNative)holder.appendChild(adNative);
  if(adBanner)holder.appendChild(adBanner);
  var tools='<div class="reelTools">'
    +'<button onclick="bmReelComposer(true)">➕ '+L3("Post","পোস্ট","Post")+'</button>'
    +'<button onclick="go(\'discover\')">🔍 '+L3("Search","খুঁজুন","Search")+'</button>'
    +'<button id="reelFitBtn" onclick="bmToggleReelFit()">🖼️ Fit</button>'
    +'<button onclick="bmReelDaily()">⭐ '+L3("Daily","আজকের","Daily")+'</button></div>';
  var feedView=$id("view-feed");
  if(feedView){
    feedView.querySelectorAll(".reelTools").forEach(function(x){x.remove();});
    var td=document.createElement("div");td.innerHTML=tools;
    feedView.appendChild(td.firstChild);
  }
  if(!list.length){
    if(isLive()&&!feedEnded){
      feedEl.innerHTML='<div class="reelEmpty"><div style="font-size:56px">⏳</div><h3>'
        +L3("Loading posts…","পোস্ট লোড হচ্ছে…","Posts load ho rahe hain…")+"</h3></div>";
    }else{
      feedEl.innerHTML='<div class="reelEmpty"><div style="font-size:56px">🌸</div><h3>'
        +L3("Feed is quiet","ফিড খালি","Feed khali hai")+"</h3><p>"
        +L3("Be the first to post something!","প্রথম পোস্টটা আপনিই করুন!","Pehla post aap karo!")
        +'</p><button class="btn small" onclick="bmReelComposer(true)">➕ '+L3("Add photo","ছবি দিন","Photo do")+'</button></div>';
    }
    window.bmReelFit();return;
  }
  var html=list.map(function(p,idx){
    var a=window.authorOf(p);
    var photos=p.photos&&p.photos.length?p.photos:(p.img?[p.img]:[]);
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
    var mine=isLive()?(p.author===liveUser.uid||(profile&&profile.mergedFromUid&&p.author===profile.mergedFromUid)):(p.author==="me");
    var vb=(mine&&typeof BM!=="undefined"&&BM.verified)?' <span class="verified">✔</span>':"";
    var pend=(p.status==="pending")?'<span class="pendingBadge">'
      +L3("PENDING","অনুমোদনের অপেক্ষায়","PENDING")+"</span>":"";
    var off=(a.official?'<span class="officialBadge">ADMIN</span>':"")+(p.pinned?'<span class="officialBadge">📌 PINNED</span>':"")+(p.hidden?'<span class="pendingBadge">HIDDEN</span>':"");
    var post='<article class="reelPost" data-post-id="'+p.id+'">'
      +'<div class="reelMedia" ondblclick="bmReelDblLike(\''+p.id+'\','+(liked?"true":"false")+')">'
      +reelMediaHTML(p,photos)+'</div><div class="reelShade"></div>'
      +'<div class="reelInfo">'
      +'<button class="reelAuthor" onclick="openUserProfile(\''+p.author+'\')">'+avaHTML(a,"avaSm")
      +'<span><b>'+escHtml(a.name)+vb+off+pend+'</b><small>'+escHtml(p.time||"")
      +(a.city?" · "+escHtml(a.city):"")
      +(a.online?' · <span style="color:#4ade80;font-weight:900">● '+L3("Online","অনলাইন","Online")+"</span>":"")
      +'</small></span></button>'
      +(p.text?'<p class="reelCaption">'+escHtml(p.text)+'</p>':"")
      +(!mine&&!a.official?'<div class="reelFollow">'+followBtnHTML(p.author)+" "+msgBtnHTML(p.author)+" "+favBtnHTML(p.author)+'</div>':"")
      +'</div>'
      +'<div class="reelRail">'
      +'<button class="railAva" onclick="openUserProfile(\''+p.author+'\')" aria-label="Profile">'
      +(a.photo?'<img src="'+escHtml(a.photo)+'" alt="">':escHtml((a.name||"U").charAt(0)))+'</button>'
      +'<button class="'+(liked?"liked":"")+'" onclick="likePost(\''+p.id+'\')" aria-label="Like">'
      +(liked?"♥":"♡")+'<small>'+likeCount+'</small></button>'
      +'<button onclick="toggleComments(\''+p.id+'\')" aria-label="Comments">💬<small>'
      +(p.comments||[]).length+'</small></button>'
      +'<button onclick="sharePost(\''+p.id+'\')" aria-label="Share">↗<small>'
      +L3("Share","শেয়ার","Share")+'</small></button>'
      +(!mine?'<button onclick="bmReelMessage(\''+p.author+'\')" aria-label="Message">✉️<small>'
        +L3("Message","মেসেজ","Message")+'</small></button>':"")
      +(!mine&&!a.official?'<button onclick="openReport(\''+p.author+'\',\'post\')" aria-label="Report or block">•••</button>':"")
      +'</div>'
      +'<div class="comments hidden" id="comments-'+p.id+'">'+comments
      +'<div class="addComment"><input maxlength="500" id="commentInput-'+p.id+'" placeholder="'+t("commentPh")+'" '
      +'onkeydown="if(event.key===\'Enter\')addComment(\''+p.id+'\')">'
      +'<button onclick="addComment(\''+p.id+'\')">'+L3("Send","পাঠান","Bhejo")
      +'</button></div></div></article>';
    if(idx===2)post+='<section class="reelPost reelAdSlide" id="reelAdNative"></section>';
    if(idx===list.length-1)post+='<section class="reelPost reelAdSlide" id="reelAdBanner"></section>';
    return post;
  }).join("");
  if(isLive()){
    html+='<section class="reelPost reelTail">'
      +(feedEnded
        ?'<div style="font-size:52px">🎉</div><h3>'
          +L3("You saw every post","সব পোস্ট দেখা শেষ","Saare post dekh liye")+"</h3><p>"
          +list.length+" "+L3("posts","টা পোস্ট","posts")+"</p>"
        :'<div style="font-size:52px">⏳</div><h3>'
          +L3("More posts are loading…","আরো পোস্ট লোড হচ্ছে…","Aur posts load ho rahe hain…")+"</h3>"
          +'<button class="btn small" onclick="bmLoadMoreFeed()">⬇️ '
          +L3("Load more posts","আরো পোস্ট দেখুন","Aur posts dekho")+"</button>")
      +"</section>";
  }
  feedEl.innerHTML=html;
  var na=$id("reelAdNative");if(na&&adNative)na.appendChild(adNative);
  var ba=$id("reelAdBanner");if(ba&&adBanner)ba.appendChild(adBanner);
  restoreFeedScroll();
  window.bmReelFit();
};
/* reel mode on/off view onujayi; tabs/search ager tai */
(function(){
  function apply(){
    var feed=$id("view-feed"),app=$id("appWrap");
    var on=!!(feed&&app&&!app.classList.contains("hidden")&&!feed.classList.contains("hidden"));
    document.documentElement.classList.toggle("reelHome",on);
  }
  if(typeof window.go==="function"){
    var _go=window.go;
    window.go=function(v){_go(v);apply();};
  }
  setInterval(apply,700);apply();
})();

/* ---------- publish / like / comment ---------- */
var postingNow=false;
window.publishPost=function(){
  if(postingNow){toast(L3("Posting… please wait","পোস্ট হচ্ছে… একটু অপেক্ষা করুন","Post ho raha hai… ruko"));return;}
  if(demoMode){
    O.publishPost();
    toast(L3("⚠️ Demo post only — NOT saved live. Log in to post for everyone.",
      "⚠️ এটা শুধু ডেমো পোস্ট — লাইভে সেভ হয়নি। সবার জন্য পোস্ট করতে লগইন করুন।",
      "⚠️ Demo post hai — live save nahi hua. Login karke post karo."));
    return;
  }
  if(!isLive()){
    /* Age ekhane demo publishPost cholto: "Posted" dekhaito kintu
       Firestore e kichu save hoto na — tai admin/feed e post asto na. */
    var why=firebaseFailed
      ?L3("Live connect failed — post NOT saved. Reload the page and log in again.",
          "লাইভ কানেক্ট হয়নি — পোস্ট সেভ হয়নি। পেজ রিলোড করে আবার লগইন করুন।",
          "Live connect nahi — post save nahi hua. Reload karke login karo.")
      :(!liveUser
        ?L3("Please log in first — post NOT saved.","আগে লগইন করুন — পোস্ট সেভ হয়নি।","Pehle login karo — post save nahi hua.")
        :L3("Finish your profile setup first — post NOT saved yet.",
            "আগে প্রোফাইল সেটআপ শেষ করুন — পোস্ট এখনো সেভ হয়নি।",
            "Profile setup pura karo — post abhi save nahi hua."));
    toast("⚠️ "+why);
    if(liveUser&&profile&&(!profile.setupDone||!profile.age||profile.age<18))showSetupLive();
    return;
  }
  var caption=$id("postCaption").value.trim().slice(0,2000);
  var photos=(typeof postPhotos!=="undefined")?postPhotos.slice(0,5):[];
  if(!caption&&!photos.length){
    toast(L3("Write something or add up to 5 gallery photos",
      "কিছু লিখুন বা গ্যালারি থেকে ৫টি পর্যন্ত ছবি দিন","Kuch likho ya 5 photo tak add karo"));
    return;
  }
  postingNow=true;
  var postBtn=document.querySelector("#view-feed .composerBtns .btn");
  if(postBtn){postBtn.disabled=true;postBtn.textContent="⏳";}
  toast(L3("Posting…","পোস্ট হচ্ছে…","Post ho raha hai…"));
  var savedUrls=[];
  var authorPhotoP=(profile.photo&&String(profile.photo).indexOf("data:image")===0&&profile.photo.length>60000)
    ?fitPhotoToBudget(profile.photo,45000)
    :Promise.resolve(profile.photo||"");
  Promise.all([postPhotosWithinBudget(photos),authorPhotoP])
  .then(function(parts){
    savedUrls=parts[0];
    return db.collection("bondhu_posts").add({
      author:liveUser.uid,authorName:String(profile.name||"User").slice(0,80),
      authorPhoto:parts[1]||"",
      official:false,photos:savedUrls,caption:caption,
      likes:[],comments:[],approved:!settings.postApproval,pinned:false,hidden:false,shareCount:0,
      createdAt:firebase.firestore.FieldValue.serverTimestamp()
    });
  }).then(function(ref){
    if(ref&&savedUrls.length)
      window.bmEnsureShareDoc("post",ref.id,liveUser.uid,
        profile.name+" shared a post on Fantasy BD 💘",
        caption||"Tap to see the photo, match and message. 18+ only.",
        savedUrls[0]);
    if(ref&&!settings.postApproval)createPostAlert(ref.id,caption);
    $id("postCaption").value="";
    if(typeof clearPostPhoto==="function")clearPostPhoto();
    window.bmReelComposer(false);toast(settings.postApproval
      ?L3("Post sent ✓ Waiting for admin approval","পোস্ট পাঠানো হয়েছে ✓ অ্যাডমিন অনুমোদনের অপেক্ষায়","Post bheja ✓ Approval ka wait")
      :L3("Posted 🎉 People can swipe your photos","পোস্ট হয়েছে 🎉 ছবি সোয়াইপ করে দেখা যাবে","Post ho gaya 🎉"));
  }).catch(function(e){
    /* caption/photo muche na — user abar Post chaplei retry hobe.
       Error sheet e boro kore dekhano hoy, chhoto toast miss hoto. */
    var msg=(e&&e.code==="photo-decode")
      ?L3("One photo could not be read (HEIC/corrupt). Remove it and use JPG/PNG photo.",
          "একটা ছবি পড়া যায়নি (HEIC/খারাপ ফাইল)। ওটা সরিয়ে JPG/PNG ছবি দিন।",
          "Ek photo padha nahi gaya. JPG/PNG photo do.")
      :friendlyErr(e);
    if(typeof openSheet==="function"){
      openSheet('<div style="text-align:center"><div style="font-size:44px">⚠️</div>'
        +'<h3>'+L3("Post not saved","পোস্ট সেভ হয়নি","Post save nahi hua")+'</h3>'
        +'<p class="sub">'+escHtml(msg)+'</p>'
        +'<p class="sub">'+L3("Your caption and photos are still here — fix and tap Post again.",
            "আপনার লেখা আর ছবি এখানেই আছে — ঠিক করে আবার Post চাপুন।",
            "Caption aur photo yahin hai — phir Post dabao.")+'</p>'
        +'<button class="btn" onclick="closeSheet()">'+L3("OK, try again","ঠিক আছে, আবার চেষ্টা করি","OK, phir try")+'</button></div>');
    }else toast("⚠️ "+msg);
  }).then(function(){
    postingNow=false;
    if(postBtn){postBtn.disabled=false;postBtn.textContent=L3("Post","পোস্ট","Post");}
  });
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
  }).catch(function(e){
    p.liked=wasLiked;p.likeCount=(p.likeCount||0)+(wasLiked?1:-1);
    window.renderFeed();toast("⚠️ "+friendlyErr(e));});
};
window.addComment=function(id){
  var inp=$id("commentInput-"+id);
  if(!inp||!inp.value.trim())return;
  var text=inp.value.trim().slice(0,500);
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
  }).catch(function(e){
    var i2=$id("commentInput-"+id);if(i2)i2.value=text;
    var b2=$id("comments-"+id);if(b2)b2.classList.remove("hidden");
    toast("⚠️ "+friendlyErr(e));});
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
          participants:participants,matched:true,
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


/* ---------- direct message everywhere: no match/accept needed ---------- */
function ensurePerson(id){
  if(typeof person==="function"&&person(id))return person(id);
  var p={id:id,name:"User",age:"",city:"",km:0,grad:gradFor(id),likesYou:false,
    online:false,status:"approved",bio:"",tags:[],photo:null,country:"Bangladesh",language:"Bangla"};
  if(typeof people!=="undefined")people.push(p);return p;
}
function msgBtnHTML(id){
  return '<button class="followBtn" onclick="event.stopPropagation();bmMessage(\''+id+'\')">✉️ '
    +L3("Message","মেসেজ","Message")+"</button>";
}
function unlimitedNow(){return !!(typeof BM!=="undefined"&&(BM.premium||BM.unlimitedMsg));}
function createMatchWith(p){
  if(!isLive()){
    if(!matches[p.id])matches[p.id]={unread:0,msgs:[{from:"sys",
      text:L3("You matched! Start kindly 💘","ম্যাচ হয়েছে! সম্মান দিয়ে কথা শুরু করুন 💘","Match ho gaya 💘")}]};
    return Promise.resolve(true);
  }
  var participants=[liveUser.uid,p.id].sort(),mid=participants.join("_");
  matchIdByOther[p.id]=mid;
  if(!matches[p.id])matches[p.id]={unread:0,msgs:[{from:"sys",
    text:L3("You matched! Start kindly and be respectful 💘","আপনারা ম্যাচ করেছেন! সম্মান দিয়ে কথা শুরু করুন 💘","Match ho gaya 💘")}]};
  matches[p.id].matchId=mid;
  if(matches[p.id])matches[p.id].matched=true;
  var _mref=db.collection("bondhu_matches").doc(mid);
  return _mref.set({participants:participants,matched:true,
    createdAt:firebase.firestore.FieldValue.serverTimestamp(),lastText:"",
    lastTs:firebase.firestore.FieldValue.serverTimestamp()})
    .then(function(){return true;})
    .catch(function(createErr){
      /* doc age thekei thakle (direct chat) set reject hobe — get kore
         confirm, match flag listener theke asbe, overwrite na */
      return _mref.get().then(function(doc){
        if(!doc.exists)throw createErr;return true;
      },function(){throw createErr;});
    });
}
function likePerson(id){
  var p=ensurePerson(id);
  if(!isLive()){
    if(p.likesYou){return createMatchWith(p).then(function(){window.makeMatch(p);return true;});}
    toast(L3("You liked ","লাইক পাঠানো হয়েছে ","Like bheja ")+p.name+" ♥");return Promise.resolve(false);
  }
  outgoingSwipes[id]="like";
  return db.collection("bondhu_likes").doc(liveUser.uid+"_"+id).set({
    from:liveUser.uid,to:id,action:"like",ts:firebase.firestore.FieldValue.serverTimestamp()
  }).then(function(){
    return db.collection("bondhu_likes").doc(id+"_"+liveUser.uid).get();
  }).then(function(doc){
    var d=doc.exists?doc.data():null;
    if(d&&(d.action==="like"||d.action==="super")){
      return createMatchWith(p).then(function(){
        notifyUser(id,"💘",L3("You matched with ","ম্যাচ হয়েছে: ","Match: ")+profile.name+" 💘","match");
        window.makeMatch(p);return true;});
    }
    notifyUser(id,"♥",L3("Someone liked your profile ♥","কেউ আপনার প্রোফাইল লাইক করেছে ♥","Kisi ne profile like kiya ♥"),"swipe");
    toast(L3("You liked ","লাইক পাঠানো হয়েছে ","Like bheja ")+p.name+" ♥");
    return false;
  }).catch(function(e){toast("⚠️ "+friendlyErr(e));return false;});
}
window.bmLikeFromMsg=function(id){likePerson(id);};
function msgPrivacyOf(p){
  return "everyone"; /* restriction nai — legacy matches/nobody ignore */
}
/* Direct message: sobai sobaire, match/accept/privacy restriction nai.
   Shudhu block/ban safety: ami block korechi, se amake block koreche
   (msgBlocked, fresh check e boshe), ba account banned hole bondho. */
function canMessagePerson(p){
  if(!p||blocked[p.id])return false;
  if(p.msgBlocked||p.status==="banned")return false;
  return true;
}
function ensureDirectChat(p,force){
  if(matches[p.id]&&!force)return Promise.resolve(true);
  var sys={from:"sys",text:L3("Direct message — be kind and respectful 💬",
    "ডাইরেক্ট মেসেজ — ভদ্র ও সম্মান দিয়ে কথা বলুন 💬",
    "Direct message — respect se baat karo 💬")};
  if(!matches[p.id])matches[p.id]={unread:0,msgs:[sys],direct:true,matched:false,_pending:true};
  if(!isLive())return Promise.resolve(true);
  var participants=[liveUser.uid,p.id].sort(),mid=participants.join("_");
  matchIdByOther[p.id]=mid;matches[p.id].matchId=mid;
  var ref=db.collection("bondhu_matches").doc(mid);
  /* Age ref.get() chilo: match doc na thakle get rule (participant
     check) permission-denied dito, tai notun chat-i khulto na
     ("Chat could not be opened — blocked or banned").
     Ekhon create try age; doc thakle set update hishebe reject hobe,
     tokhn get kore confirm kori doc ache — overwrite hoy na. */
  return ref.set({participants:participants,
      direct:true,createdBy:liveUser.uid,
      createdAt:firebase.firestore.FieldValue.serverTimestamp(),lastText:"",
      lastTs:firebase.firestore.FieldValue.serverTimestamp()})
    .then(function(){return true;})
    .catch(function(createErr){
      return ref.get().then(function(doc){
        if(!doc.exists)throw createErr;
        var d=doc.data()||{};
        if(matches[p.id]){
          matches[p.id].matched=d.matched===true||d.direct!==true;
          matches[p.id].direct=!matches[p.id].matched;
        }
        return true;
      },function(){throw createErr;});
    });
}
function seedLegacyRequest(id){
  var inc=msgReqIn[id],out=msgReqOut[id];
  if(!matches[id])return;
  function has(text){return matches[id].msgs.some(function(m){return m.text===text;});}
  if(inc&&inc.text&&!has(inc.text))matches[id].msgs.push({from:"them",text:inc.text,ts:inc.clientTs||0});
  if(out&&out.text&&!has(out.text))matches[id].msgs.push({from:"me",text:out.text,ts:out.clientTs||0});
  if(isLive()&&inc&&inc.status==="pending"){
    inc.status="accepted"; /* legacy request ekhn direct chat */
    db.collection("bondhu_msg_requests").doc(id+"_"+liveUser.uid)
      .update({status:"accepted",ts:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});
  }
}
function openDirectChat(p){
  return ensureDirectChat(p).then(function(){
    if(matches[p.id])delete matches[p.id]._pending;
    seedLegacyRequest(p.id);
    if(typeof closeSheet==="function")closeSheet();
    openChat(p.id);
    if(typeof renderMatches== "function")renderMatches();
    return true;
  }).catch(function(e){
    delete matches[p.id];delete matchIdByOther[p.id];
    toast("⚠️ "+L3("Chat could not be opened: ","চ্যাট খোলা যায়নি: ","Chat nahi khula: ")
      +friendlyErr(e)+" ("+((e&&e.code)||"error")+")");
    return false;
  });
}
function msgPrivacySheet(p){
  /* Ekhn shudhu block/ban holei ashe — privacy restriction nai. */
  var head='<div style="text-align:center">'+avaHTML(p,"avaLg")+"<h3>"+escHtml(p.name)
    +(p.age?", "+p.age:"")+'</h3><p class="sub">📍 '+escHtml(p.city||"")+"</p></div>";
  openSheet(head+"<p>🚫 <b>"+escHtml(p.name)+"</b> "
    +L3("— messaging is unavailable because this account is blocked or banned.",
        "— এই অ্যাকাউন্ট ব্লক/ব্যান থাকায় মেসেজ করা যাবে না।","— account blocked/banned hai, message nahi ho sakta.")
    +'</p><div class="stack">'
    +'<button class="btn ghost" onclick="openUserProfile(\''+p.id+'\')">👁 '
    +L3("View profile","প্রোফাইল দেখুন","Profile dekho")+"</button>"
    +'<button class="btn ghost" onclick="openReport(\''+p.id+'\',\'profile\')">⚠️ '
    +L3("Report / Block","রিপোর্ট / ব্লক","Report / Block")+"</button>"
    +'<button class="btn ghost" onclick="closeSheet()">'+L3("Close","বন্ধ করুন","Band karo")+"</button></div>");
}
window.bmMessage=function(id){
  if(!id)return Promise.resolve(false);
  if(isLive()&&id===liveUser.uid){toast(L3("This is your own profile","এটা আপনার নিজের প্রোফাইল","Ye aapka profile hai"));return Promise.resolve(false);}
  if(id==="admin"||id==="me"){
    openSheet("<h3>💘 Fantasy BD</h3><p>"+L3("Official account — message real people from Discover or the feed.",
      "অফিসিয়াল অ্যাকাউন্ট — ডিসকভার বা ফিড থেকে আসল মানুষকে মেসেজ করুন।","Official account — Discover ya feed se logo ko message karo.")
      +'</p><div class="stack"><button class="btn" onclick="closeSheet();go(\'discover\')">💘 '
      +L3("Discover people","মানুষ খুঁজুন","Log dhundo")+'</button><button class="btn ghost" onclick="closeSheet()">'
      +L3("Close","বন্ধ করুন","Band karo")+"</button></div>");return Promise.resolve(false);
  }
  if(blocked[id]){toast(L3("This user is blocked 🚫","এই ইউজার ব্লক করা 🚫","User blocked hai 🚫"));return Promise.resolve(false);}
  var p=ensurePerson(id);
  function go(){
    if(matches[id]){if(typeof closeSheet==="function")closeSheet();seedLegacyRequest(id);openChat(id);return Promise.resolve(true);} /* purono chat khulbe, send e block/ban check hobe */
    if(!canMessagePerson(p)){msgPrivacySheet(p);return Promise.resolve(false);}
    return openDirectChat(p); /* accept charai direct chat */
  }
  if(isLive()&&!matches[id]){
    /* fresh recipient block/ban check (people list purono hote pare) */
    return db.collection("bondhu_users").doc(id).get().then(function(doc){
      if(doc.exists){
        var d=doc.data()||{};
        p.msgPrivacy="everyone"; /* legacy matches/nobody ignore */
        p.msgBlocked=(Array.isArray(d.blocked)&&d.blocked.indexOf(liveUser.uid)>-1)
          ||!!d.banned||d.status==="banned";
      }
      return go();
    }).catch(function(){return go();});
  }
  return go();
};
/* Legacy naam rakha holo (purono button/cache): accept/decline nai,
   request text shoho direct chat khulbe. */
window.bmSendMsgRequest=function(id){return window.bmMessage(id);};
window.bmAcceptMsgRequest=function(id){return window.bmMessage(id);};
window.bmDeclineMsgRequest=function(id){
  var p=ensurePerson(id);delete msgReqIn[id];
  if(isLive())db.collection("bondhu_msg_requests").doc(id+"_"+liveUser.uid)
    .update({status:"declined",ts:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});
  if(typeof closeSheet==="function")closeSheet();
  toast(L3("Hidden. You can block from their profile if needed 🚫",
    "লুকানো হয়েছে। দরকার হলে প্রোফাইল থেকে ব্লক করুন 🚫","Hide ho gaya. Zarurat ho to profile se block karo 🚫"));
  if(typeof renderMatches==="function")renderMatches();
};

/* ---------- stories: upload photo/text, 24h, viewer, reply ---------- */
var _storyPhoto="",_storyGrad=0,_storyQueue=[],_storyIdx=0;
function storyGroups(){
  var by={},order=[];
  stories.forEach(function(s){
    if(!by[s.author]){by[s.author]=[];order.push(s.author);}
    by[s.author].push(s);
  });
  order.forEach(function(a){by[a].sort(function(x,y){return x.createdMs-y.createdMs;});});
  return {by:by,order:order};
}
window.renderStories=function(){
  var el=$id("stories");if(!el)return;
  var myId=isLive()?liveUser.uid:"me";
  var g=storyGroups();
  var myStories=g.by[myId]||[];
  var html='<button class="story" onclick="'+(myStories.length?"openStory('"+myId+"')":"bmAddStory()")+'">'
    +'<span class="ring'+(myStories.length?"":" seen")+'"><span class="ava" style="background:'+GRADS[0]+'">'
    +((typeof me!=="undefined"&&me.photo)?'<img src="'+escHtml(me.photo)+'" alt="">':escHtml(initial((typeof me!=="undefined"&&me.name)||"Y")))
    +'</span></span><small>'+(myStories.length?L3("Your story","আপনার স্টোরি","Aapki story")
      :"➕ "+L3("Add story","স্টোরি দিন","Story do"))+"</small></button>"
    +'<button class="story" onclick="bmAddStory()"><span class="ring seen"><span class="ava" style="background:linear-gradient(135deg,#f59e0b,#e8365d)">➕</span></span><small>'
    +L3("New story","নতুন স্টোরি","Nayi story")+"</small></button>";
  g.order.filter(function(a){return a!==myId;}).forEach(function(a){
    var p=ensurePerson(a),list=g.by[a];
    var seen=list.every(function(s){return storySeen[s.id];});
    html+='<button class="story" onclick="openStory(\''+a+'\')">'
      +'<span class="ring'+(seen?" seen":"")+'"><span class="ava" style="background:'+GRADS[(p.grad||0)%GRADS.length]+'">'
      +(p.photo?'<img src="'+escHtml(p.photo)+'" alt="">':escHtml(initial(p.name)))
      +'</span></span><small>'+escHtml(p.name)+"</small></button>";
  });
  if(!isLive()&&g.order.length<=1){
    (typeof people!=="undefined"?people:[]).filter(function(p){return p.status==="approved"&&!blocked[p.id];}).slice(0,7)
    .forEach(function(p){
      html+='<button class="story" onclick="openStory(\''+p.id+'\')">'
        +'<span class="ring'+(typeof seenStories!=="undefined"&&seenStories[p.id]?" seen":"")+'"><span class="ava" style="background:'+GRADS[(p.grad||0)%GRADS.length]+'">'
        +escHtml(initial(p.name))+'</span></span><small>'+escHtml(p.name)+"</small></button>";
    });
  }
  el.innerHTML=html;
};
window.bmAddStory=function(){
  _storyPhoto="";_storyGrad=Math.floor(Math.random()*8);
  openSheet('<div class="sheetHead"><h3>📸 '+L3("Add story (24 hours)","স্টোরি দিন (২৪ ঘণ্টা)","Story do (24 ghante)")
    +'</h3><button class="storyClose" style="position:static" onclick="closeSheet()">✕</button></div>'
    +'<div id="storyPreview" style="height:280px;border-radius:22px;display:grid;place-items:center;color:#fff;font-weight:900;font-size:22px;text-align:center;padding:20px;background:'+GRADS[_storyGrad]+'">'
    +L3("Your story preview","স্টোরির প্রিভিউ","Story preview")+"</div>"
    +'<label class="btn ghost" style="margin-top:12px;cursor:pointer">🖼️ '
    +L3("Choose photo","ছবি বেছে নিন","Photo chuno")
    +'<input type="file" accept="image/*" style="display:none" onchange="bmStoryPhoto(this)"></label>'
    +'<div class="field"><label>'+L3("Story text","স্টোরির লেখা","Story text")
    +'</label><textarea id="storyText" rows="3" maxlength="280" placeholder="'
    +L3("Write something…","কিছু লিখুন…","Kuch likho…")+'" oninput="bmStoryPreviewText(this.value)"></textarea></div>'
    +'<div style="display:flex;gap:8px;justify-content:center;margin:10px 0">'
    +GRADS.slice(0,8).map(function(gr,i){
        return '<button aria-label="Color '+(i+1)+'" onclick="bmStoryGrad('+i+')" style="width:34px;height:34px;border-radius:50%;background:'+gr+';border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.2)"></button>';}).join("")
    +'</div><button class="btn" onclick="bmPublishStory()">📸 '
    +L3("Publish story","স্টোরি প্রকাশ করুন","Story publish karo")+"</button>"
    +'<p class="sub" style="text-align:center">'+L3("Story auto-deletes after 24 hours.","স্টোরি ২৪ ঘণ্টা পর নিজে মুছে যাবে।","Story 24 ghante baad delete ho jayegi.")+"</p>");
};
window.bmStoryGrad=function(i){_storyGrad=i;var p=$id("storyPreview");if(p&&!_storyPhoto)p.style.background=GRADS[i];};
window.bmStoryPreviewText=function(v){var p=$id("storyPreview");if(p&&!_storyPhoto)p.textContent=v||L3("Your story preview","স্টোরির প্রিভিউ","Story preview");};
window.bmStoryPhoto=function(input){
  var f=input.files&&input.files[0];if(!f)return;
  var r=new FileReader();
  r.onload=function(){_storyPhoto=r.result;var p=$id("storyPreview");
    if(p){p.style.background="url("+_storyPhoto+") center/cover";p.textContent="";}};
  r.readAsDataURL(f);
};
var _storyPosting=false;
window.bmPublishStory=function(){
  if(_storyPosting)return;
  var text=(($id("storyText")||{}).value||"").trim();
  if(!_storyPhoto&&!text){toast(L3("Add a photo or write text first","আগে ছবি দিন বা লেখা লিখুন","Pehle photo ya text do"));return;}
  var myId=isLive()?liveUser.uid:"me";
  function done(photo,realId){
    var s={id:realId||("story"+Date.now()),author:myId,authorName:(typeof me!=="undefined"&&me.name)||"Me",
      photo:photo||"",text:text,grad:_storyGrad,createdMs:Date.now(),expiresMs:Date.now()+86400000,viewedBy:[]};
    stories.unshift(s);closeSheet();window.renderStories();
    toast(L3("📸 Story published — 24 hours","📸 স্টোরি প্রকাশ হয়েছে — ২৪ ঘণ্টা","📸 Story publish — 24 ghante"));
  }
  if(!isLive()){done(_storyPhoto);return;}
  _storyPosting=true;
  var photoP=_storyPhoto?fitPhotoToBudget(_storyPhoto,700000):Promise.resolve("");
  photoP.then(function(photo){
    if(_storyPhoto&&!photo)throw new Error("photo-decode");
    var FV=firebase.firestore.FieldValue;
    return db.collection("bondhu_stories").add({
      author:liveUser.uid,authorName:profile.name||"User",photo:photo||"",text:text.slice(0,280),
      grad:_storyGrad,viewedBy:[],hidden:false,clientTs:Date.now(),expiresMs:Date.now()+86400000,
      createdAt:FV.serverTimestamp(),
      expiresAt:firebase.firestore.Timestamp.fromMillis(Date.now()+86400000)
    }).then(function(ref){ref._photo=photo;return ref;});
  }).then(function(ref){_storyPosting=false;done(ref&&ref._photo||"",ref&&ref.id);})
    .catch(function(e){_storyPosting=false;toast("⚠️ "+friendlyErr(e));});
};
window.openStory=function(authorId){
  var g=storyGroups(),list=g.by[authorId]||[];
  if(!list.length&&!isLive()){
    var p=ensurePerson(authorId);
    list=[{id:"demo-"+authorId,author:authorId,authorName:p.name,photo:p.photo||"",
      text:p.bio||"",grad:p.grad||0,createdMs:Date.now()-3600000,expiresMs:Date.now()+82800000}];
  }
  if(!list.length){if(authorId===(isLive()?liveUser.uid:"me"))window.bmAddStory();return;}
  _storyQueue=list;_storyIdx=0;showStory();
};
function showStory(){
  var s=_storyQueue[_storyIdx];if(!s){closeSheet();window.renderStories();return;}
  var p=s.author==="me"||(isLive()&&s.author===liveUser.uid)
    ?{name:(typeof me!=="undefined"&&me.name)||s.authorName,photo:(typeof me!=="undefined"&&me.photo),grad:0,city:""}
    :ensurePerson(s.author);
  storySeen[s.id]=true;
  try{localStorage.setItem("bmStorySeen",JSON.stringify(storySeen));}catch(e){}
  if(typeof seenStories!=="undefined")seenStories[s.author]=true;
  if(isLive()&&s.author!==liveUser.uid&&String(s.id).indexOf("demo")!==0){
    db.collection("bondhu_stories").doc(s.id).update({
      viewedBy:firebase.firestore.FieldValue.arrayUnion(liveUser.uid)}).catch(function(){});
  }
  var mine=s.author==="me"||(isLive()&&s.author===liveUser.uid);
  var bars=_storyQueue.map(function(_,i){
    return '<span style="flex:1;height:4px;border-radius:99px;background:rgba(255,255,255,.35);overflow:hidden"><i id="storySeg'+i+'" style="display:block;height:100%;width:'+(i<_storyIdx?"100":0)+'%;background:#fff"></i></span>';
  }).join("");
  $id("overlayHost").innerHTML='<div class="overlay" onclick="if(event.target===this)closeSheet()">'
    +'<div class="storyView" style="background:'+(s.photo?"#160812":GRADS[(s.grad||0)%GRADS.length])+'">'
    +(s.photo?'<img src="'+escHtml(s.photo)+'" alt="Story photo" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">':"")
    +'<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.45),transparent 35%,transparent 55%,rgba(0,0,0,.65))"></div>'
    +'<div style="position:absolute;top:12px;left:14px;right:14px;display:flex;gap:5px;z-index:3">'+bars+"</div>"
    +'<div class="storyMeta" style="top:26px;display:flex;align-items:center;gap:8px;cursor:pointer" onclick="openUserProfile(\''+s.author+'\')">'
    +avaHTML(p,"avaSm")+"<span>"+escHtml(p.name||s.authorName)
    +'<small style="display:block;font-weight:700;opacity:.9">'+escHtml(relTime(s.createdMs)||"")
    +" · "+L3("24h story","২৪ ঘণ্টার স্টোরি","24h story")+"</small></span></div>"
    +'<button class="storyClose" onclick="closeSheet()" aria-label="Close">✕</button>'
    +'<button aria-label="Previous story" onclick="bmStoryNav(-1)" style="position:absolute;left:0;top:70px;bottom:110px;width:28%;z-index:2;background:transparent"></button>'
    +'<button aria-label="Next story" onclick="bmStoryNav(1)" style="position:absolute;right:0;top:70px;bottom:110px;width:28%;z-index:2;background:transparent"></button>'
    +(s.text?'<div style="position:absolute;left:20px;right:20px;bottom:104px;z-index:2;text-align:center;font-size:22px;font-weight:900;line-height:1.4;text-shadow:0 2px 14px rgba(0,0,0,.7)">'+escHtml(s.text)+"</div>":"")
    +'<div style="position:absolute;left:14px;right:14px;bottom:16px;z-index:3;display:flex;gap:8px">'
    +(mine
      ?'<button class="btn" onclick="bmDeleteStory(\''+s.id+'\')">🗑️ '+L3("Delete story","স্টোরি মুছুন","Story delete karo")+"</button>"
       +'<button class="btn ghost" onclick="bmAddStory()">➕ '+L3("Add more","আরো দিন","Aur do")+"</button>"
      :'<input id="storyReplyText" maxlength="300" placeholder="'+L3("Reply to story…","স্টোরিতে উত্তর দিন…","Story par reply…")
       +'" style="flex:1;border-radius:999px;border:1px solid rgba(255,255,255,.7);background:rgba(0,0,0,.35);color:#fff;padding:13px 16px;font-weight:700" onkeydown="if(event.key===\'Enter\')bmStoryReply(\''+s.author+'\')">'
       +'<button class="followBtn" onclick="bmStoryReply(\''+s.author+'\')">✉️ '+L3("Reply","উত্তর","Reply")+"</button>"
       +'<button class="followBtn" onclick="bmMessage(\''+s.author+'\')" aria-label="Message">💬</button>')
    +"</div></div></div>";
  var w=0;clearInterval(storyTimer);
  storyTimer=setInterval(function(){
    var inp=$id("storyReplyText");
    if(inp&&document.activeElement===inp)return; /* reply likhle pause */
    w+=2;var bar=$id("storySeg"+_storyIdx);
    if(!bar){clearInterval(storyTimer);return;}
    bar.style.width=Math.min(100,w)+"%";
    if(w>=100)window.bmStoryNav(1);
  },100);
}
window.bmStoryNav=function(d){
  _storyIdx+=d;
  if(_storyIdx<0)_storyIdx=0;
  if(_storyIdx>=_storyQueue.length){clearInterval(storyTimer);closeSheet();window.renderStories();return;}
  showStory();
};
window.bmStoryReply=function(authorId){
  var el=$id("storyReplyText"),text=((el&&el.value)||"").trim();
  if(!text){toast(L3("Write a reply first","আগে উত্তর লিখুন","Pehle reply likho"));return;}
  clearInterval(storyTimer);
  /* story reply = direct message (accept lagbe na) */
  window.bmMessage(authorId).then(function(ok){
    if(!ok||currentChat!==authorId)return;
    var inp=$id("chatText");
    if(inp){inp.value="📸 "+L3("Story reply: ","স্টোরির উত্তর: ","Story reply: ")+text;window.sendChat();}
  });
};
window.bmDeleteStory=function(id){
  stories=stories.filter(function(s){return s.id!==id;});
  if(isLive()&&String(id).indexOf("story")!==0)
    db.collection("bondhu_stories").doc(id).delete().catch(function(e){toast("⚠️ "+friendlyErr(e));});
  closeSheet();window.renderStories();
  toast(L3("Story deleted","স্টোরি মোছা হয়েছে","Story delete ho gaya"));
};

/* ---------- refer progress popup (majhe majhe) ---------- */
window.bmReferProgress=function(force){
  if(typeof BM==="undefined"||!isLive())return;
  var _app=$id("appWrap");
  if(!_app||_app.classList.contains("hidden"))return;
  var need=0;
  if(isLive())need=settings.referUnlimited||6;
  else need=BM.referUnlimited||6;
  var refers=BM.refers||0;
  if(BM.premium||BM.unlimitedMsg||refers>=need)return;
  if(!force){
    var hours=isLive()?(settings.referPopupHours==null?6:settings.referPopupHours):(BM.referPopupHours==null?6:BM.referPopupHours);
    if(!hours)return;
    var last=0;try{last=+localStorage.getItem("bmReferPopupAt")||0;}catch(e){}
    if(Date.now()-last<hours*3600000)return;
    var host=$id("overlayHost");
    if(host&&host.innerHTML.trim())return;
    if(typeof currentChat!=="undefined"&&currentChat)return;
  }
  try{localStorage.setItem("bmReferPopupAt",String(Date.now()));}catch(e){}
  var left=need-refers,pct=Math.min(100,Math.round(refers/need*100));
  openSheet('<div style="text-align:center;font-size:52px">👫💬</div>'
    +"<h3>"+L3("Unlimited messages unlock!","আনলিমিটেড মেসেজ আনলক!","Unlimited message unlock!")+"</h3>"
    +"<p>"+L3("Total <b>"+need+" refers</b> = <b>unlimited messages</b>. You have <b>"+refers+"/"+need+"</b> — only <b>"+left+" more</b> friend"+(left>1?"s":"")+" to go!",
        "মোট <b>"+need+" রেফার</b> = <b>আনলিমিটেড মেসেজ</b>। আপনার <b>"+refers+"/"+need+"</b> — আর মাত্র <b>"+left+" জন</b> বন্ধু বাকি!",
        "Total <b>"+need+" refer</b> = <b>unlimited message</b>. Aapka <b>"+refers+"/"+need+"</b> — sirf <b>"+left+" dost</b> aur!")
    +'</p><div class="progress"><i style="width:'+pct+'%"></i></div>'
    +"<p><b>"+refers+" / "+need+"</b> · "+pct+"%</p>"
    +'<div class="stack"><button class="btn" onclick="shareRefer()">📤 '
    +L3("Share refer link","রেফার লিংক শেয়ার করুন","Refer link share karo")+"</button>"
    +'<button class="btn ghost" onclick="copyRefer()">📋 '+L3("Copy link","লিংক কপি","Link copy")+"</button>"
    +'<button class="btn ghost" onclick="closeSheet()">'+L3("Later","পরে","Baad mein")+"</button></div>");
};
setTimeout(function(){window.bmReferProgress(false);},45000);
setInterval(function(){window.bmReferProgress(false);},30*60*1000);

/* ---------- matches list + chat ---------- */
window.renderMatches=function(){
  var el=$id("matchList");if(!el)return;
  var ids=Object.keys(matches).filter(function(id){return !blocked[id];});
  /* legacy pending request = ekhn direct chat row (accept/decline nai) */
  var legacyIds={};
  Object.keys(msgReqIn).forEach(function(id){
    if(msgReqIn[id].status==="pending"&&!blocked[id]&&!matches[id])legacyIds[id]=msgReqIn[id].text||"";});
  Object.keys(msgReqOut).forEach(function(id){
    if(msgReqOut[id].status==="pending"&&!blocked[id]&&!matches[id]&&!(id in legacyIds))
      legacyIds[id]=L3("You: ","আপনি: ","Aap: ")+(msgReqOut[id].text||"");});
  var legacyList=Object.keys(legacyIds);
  var html="";
  if(ids.length||legacyList.length){
    html+='<h3 style="margin:6px 0 10px">💬 '+L3("Your chats","আপনার চ্যাট","Aapki chat")+"</h3>"
      +legacyList.map(function(id){
        var p=ensurePerson(id);
        return '<div class="matchRow" onclick="bmMessage(\''+id+'\')" role="button">'
          +'<button class="profileLink" onclick="event.stopPropagation();openUserProfile(\''+id+'\')" aria-label="View profile">'
          +avaHTML(p,"avaSm")+'</button><span style="flex:1;min-width:0"><b>'+escHtml(p.name)
          +(p.age?", "+p.age:"")+"</b><small>"+escHtml(legacyIds[id])+"</small></span>"
          +'<span class="unread">1</span>'
          +'<button class="followBtn" onclick="event.stopPropagation();bmMessage(\''+id+'\')">✉️ '
          +L3("Message","মেসেজ","Message")+"</button></div>";
      }).join("")
      +ids.map(function(id){
        var p=ensurePerson(id),m=matches[id];
        var real=(m.msgs||[]).filter(function(x){return x.from!=="sys";});
        var last=real[real.length-1];
        var preview=last?((last.from==="me"?L3("You: ","আপনি: ","Aap: "):"")
          +(last.kind==="photo"?"📷 "+L3("Timer photo","টাইমার ছবি","Timer photo"):(last.text||"")))
          :L3("Say hello 👋","হ্যালো বলুন 👋","Hello bolo 👋");
        return '<div class="matchRow" onclick="openChat(\''+id+'\')" role="button">'
          +'<button class="profileLink" onclick="event.stopPropagation();openUserProfile(\''+id+'\')" aria-label="View profile"><span style="position:relative;display:inline-block">'+avaHTML(p,"avaSm")
          +(p.online?'<span class="online"></span>':"")+"</span></button>"
          +'<span style="flex:1;min-width:0"><b>'+escHtml(p.name)+(p.age?", "+p.age:"")
          +"</b><small>"+escHtml(preview)+"</small></span>"
          +(m.unread?'<span class="unread">'+m.unread+"</span>":"")
          +'<button class="followBtn" onclick="event.stopPropagation();openChat(\''+id+'\')">✉️ '
          +L3("Message","মেসেজ","Message")+"</button></div>";
      }).join("");
  }
  if(!ids.length&&!legacyList.length){
    var sug=(typeof people!=="undefined"?people:[]).filter(function(p){
      return p.status==="approved"&&!blocked[p.id]&&!matches[p.id]
        &&!(isLive()&&p.id===liveUser.uid);}).slice(0,6);
    html+='<div class="empty"><div class="big">💬</div><h3>'
      +L3("No chats yet — message anyone","এখনো চ্যাট নেই — কাউকে মেসেজ করুন","Abhi chat nahi — kisi ko message karo")
      +"</h3><p>"+L3("Tap Message on any profile and chat directly — everyone can message everyone, no match or accept needed.",
        "যেকোনো প্রোফাইলে Message চাপলেই সরাসরি চ্যাট — সবাই সবাইকে মেসেজ করতে পারবে, ম্যাচ বা গ্রহণ লাগবে না।",
        "Kisi profile par Message dabate hi direct chat — match ya accept nahi chahiye.")
      +'</p><button class="btn small" onclick="go(\'discover\')">💘 '+t("navDiscover")+"</button></div>";
    if(sug.length){
      html+='<h3 style="margin:14px 0 10px">💘 '+L3("People you can message","যাদের মেসেজ করতে পারেন","Jinhe message kar sakte ho")+"</h3>"
        +sug.map(function(p){
          return '<div class="matchRow"><button class="profileLink" onclick="openUserProfile(\''+p.id+'\')">'
            +avaHTML(p,"avaSm")+'</button><span style="flex:1;min-width:0"><b>'+escHtml(p.name)
            +(p.age?", "+p.age:"")+"</b><small>📍 "+escHtml(p.city||"")+"</small></span>"
            +msgBtnHTML(p.id)+"</div>";
        }).join("");
    }
  }
  el.innerHTML=html;
};
window.openChat=function(id){
  if(!matches[id]){window.bmMessage(id);return;}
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
  var inp=$id("chatText"),text=(inp.value||"").trim().slice(0,2000);
  if(!text||!currentChat)return;
  var other=currentChat,mid=matchIdByOther[other];
  if(!mid||!matches[other]){
    toast(L3("Tap Message on their profile to start 💬","শুরু করতে প্রোফাইলে Message চাপুন 💬","Profile par Message dabao 💬"));
    return;
  }
  if(blocked[other]){toast(L3("This user is blocked 🚫","এই ইউজার ব্লক করা 🚫","User blocked hai 🚫"));return;}
  if(!canMessagePerson(ensurePerson(other))){
    toast("🚫 "+L3("Message blocked — this account is blocked or banned.",
      "মেসেজ ব্লক — এই অ্যাকাউন্ট ব্লক/ব্যান করা।","Message blocked — account blocked/banned hai."));return;}
  var premium=unlimitedNow();
  var left=(typeof msgLeft==="function")?msgLeft():99;
  if(!premium&&left<=0){window.openMsgLimit();return;}
  var clientMsgId=liveUser.uid+"_"+Date.now()+"_"+Math.random().toString(36).slice(2,8);
  matches[other].msgs.push({from:"me",text:text,_temp:clientMsgId,ts:Date.now()});
  inp.value="";
  if(typeof renderChat==="function")renderChat();
  profile.msgUsed=(profile.msgUsed||0)+1;
  syncMsgCounter();
  var FV=firebase.firestore.FieldValue;
  /* Atomic: message + msgUsed count + lastText ek batch e — rules
     count chara message ney na, limit bypass hobe na */
  var _batch=db.batch();
  _batch.set(db.collection("bondhu_messages").doc(),{
    matchId:mid,participants:[liveUser.uid,other].sort(),
    sender:liveUser.uid,text:text,clientMsgId:clientMsgId,
    clientTs:Date.now(),ts:FV.serverTimestamp()});
  _batch.update(db.collection("bondhu_users").doc(liveUser.uid),
    {msgUsed:FV.increment(1)});
  /* lastText batch e na: match doc update fail hole puro message
     atke jeto. Message+count atomic, lastText pore best-effort. */
  function _commitSend(retried){
    return _batch.commit().then(function(){
      db.collection("bondhu_matches").doc(mid)
        .update({lastText:text.slice(0,120),lastTs:FV.serverTimestamp()})
        .catch(function(){});
    }).catch(function(e){
      if(!retried&&e&&e.code==="permission-denied"){
        /* match doc na thakle (legacy/local chat) baniye ekbar retry */
        return ensureDirectChat(ensurePerson(other),true).then(function(){
          var b2=db.batch();
          b2.set(db.collection("bondhu_messages").doc(),{
            matchId:mid,participants:[liveUser.uid,other].sort(),
            sender:liveUser.uid,text:text,clientMsgId:clientMsgId,
            clientTs:Date.now(),ts:FV.serverTimestamp()});
          b2.update(db.collection("bondhu_users").doc(liveUser.uid),
            {msgUsed:FV.increment(1)});
          _batch=b2;return _commitSend(true);
        }).catch(function(e2){throw e2;});
      }
      throw e;
    });
  }
  _commitSend(false).catch(function(e){
    profile.msgUsed=Math.max(0,(profile.msgUsed||1)-1);syncMsgCounter();
    matches[other].msgs=matches[other].msgs.filter(function(m){return m._temp!==clientMsgId;});
    if(currentChat===other&&typeof renderChat==="function")renderChat();
    if(inp&&!inp.value)inp.value=text; /* lekha hariye jabe na */
    toast("⚠️ "+L3("Message could not be sent: ","মেসেজ যায়নি: ","Message nahi gaya: ")
      +friendlyErr(e)+" ("+((e&&e.code)||"error")+")");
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
  if(n._postAlert&&n.postId){
    postAlertRead[n.postId]=1;savePostAlertRead();
    mergeNotifs();
    window.bmOpenPost(n.postId); /* click e post khulbe */
    return;
  }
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
    if(n._postAlert&&n.postId){postAlertRead[n.postId]=1;n.read=true;return;}
    if(!n.read&&n.id){
      batch.update(db.collection("bondhu_notifications").doc(n.id),{read:true});
      n.read=true;count++;
    }
  });
  if(count)batch.commit().catch(function(){});
  savePostAlertRead();
  if(typeof renderNotifs==="function")renderNotifs();
  if(typeof renderBadges==="function")renderBadges();
  toast(L3("All marked as read ✓","সব পড়া হয়েছে ✓","Sab read ✓"));
};

/* ---------- report / block ---------- */
window.openReport=function(id,where){
  window._bmReportKind=(where==="post"?"post":(where==="chat"?"chat":"user"));
  if(isLive()&&typeof person==="function"&&!person(id)){
    people.push({id:id,name:"User",age:"",city:"",km:0,grad:gradFor(id),
      likesYou:false,online:false,status:"approved",bio:"",tags:[],photo:null,
      country:"Bangladesh",language:"Bangla"});
  }
  return O.openReport(id,where);
};
function reportDocId(against,kind){
  var day=(typeof bmAdDay==="function")?bmAdDay():new Date().toISOString().slice(0,10);
  return liveUser.uid+"_"+against+"_"+kind+"_"+day;
}
window.submitReport=function(id,reason){
  if(!isLive())return O.submitReport(id,reason);
  var _kind=window._bmReportKind||"user";
  db.collection("bondhu_reports").doc(reportDocId(id,_kind)).set({
    against:id,by:liveUser.uid,byName:profile.name,reason:String(reason||"").slice(0,200),
    kind:_kind,status:"open",
    ts:firebase.firestore.FieldValue.serverTimestamp()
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
    +'<p class="sub">'+L3("Every friend who joins gives +"+settings.msgRefer+" messages. Total "+(settings.referUnlimited||6)+" refers = <b>unlimited messages</b> 👑",
      "আপনার লিংকে প্রতি বন্ধু যোগ দিলে +"+settings.msgRefer+" মেসেজ পাবেন। ধাপে ধাপে ফিচার আনলক হবে।",
      "Har dost join = +"+settings.msgRefer+" message. Feature step by step unlock.")
    +'</p><div class="progress"><i style="width:'+Math.min(100,BM.refers/(settings.referUnlimited||6)*100)+'%"></i></div>'
    +"<p><b>"+BM.refers+"</b> "+L3("friends joined","বন্ধু যোগ দিয়েছে","dost join hue")
    +" / "+(settings.referUnlimited||6)+" · 💬 "+(typeof msgText==="function"?msgText():"")+"</p>"+tiersRows()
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
    +'</p><p><b>'+BM.refers+" / "+(settings.referUnlimited||6)+'</b> '+L3("refers — total "+(settings.referUnlimited||6)+" = unlimited messages 👑","রেফার — মোট "+(settings.referUnlimited||6)+" হলেই আনলিমিটেড মেসেজ 👑","refer — total "+(settings.referUnlimited||6)+" = unlimited message 👑")+'</p><div class="progress"><i style="width:'+Math.min(100,BM.refers/(settings.referUnlimited||6)*100)+'%">'+'</i></div></div><div class="field"><label>'+L3("Your refer link","আপনার রেফার লিংক","Aapka refer link")
    +'</label><input id="msgRefLink" readonly value="'+escHtml(window.referLink())+'"></div>'
    +'<button class="btn" onclick="shareRefer()">📤 '+L3("Share refer link","রেফার লিংক শেয়ার করুন","Refer link share karo")+"</button>"
    +'<button class="btn ghost" style="margin-top:10px" onclick="copyRefer()">📋 '
    +L3("Copy link","লিংক কপি","Link copy")+"</button>"
    +'<button class="btn" style="margin-top:10px;background:linear-gradient(135deg,#f59e0b,#ef4444)" onclick="openAdReward()">📺 '
    +L3("Watch 1 ad = +"+settings.adReward+" messages","১টা অ্যাড দেখলেই +"+settings.adReward+" মেসেজ","1 ad dekho = +"+settings.adReward+" message")+"</button>"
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


/* ---------- Monetag ad reward claim (live, Firestore) ----------
   Direct link has no callback: timer+return+claim in index.html,
   daily cap + 60s cooldown enforced here AND in firestore.rules. */
var _demoClaimAd=window.claimAdReward;
window.claimAdReward=function(){
  if(!isLive())return _demoClaimAd&&_demoClaimAd();
  if(typeof _adOpened!=="undefined"&&!_adOpened)return;
  if(typeof _adReadyAt!=="undefined"&&Date.now()<_adReadyAt)return;
  var btn=$id("adClaimBtn");if(btn){btn.disabled=true;btn.style.opacity=.55;}
  var today=(typeof bmAdDay==="function")?bmAdDay():new Date().toISOString().slice(0,10);
  var ref=db.collection("bondhu_users").doc(liveUser.uid);
  db.runTransaction(function(tx){
    return tx.get(ref).then(function(doc){
      var d=doc.data()||{};
      var count=(d.adDay===today)?(d.adCountToday||0):0;
      if(count>=settings.adDailyCap)throw new Error("AD_CAP");
      var last=(d.adLastAt&&d.adLastAt.toMillis)?d.adLastAt.toMillis():0;
      if(last&&Date.now()-last<60000)throw new Error("AD_COOL");
      var computed=settings.msgFree+(d.referCount||0)*settings.msgRefer;
      var base=Math.max(computed,d.msgAllowance||0);
      tx.update(ref,{msgAllowance:base+settings.adReward,adDay:today,
        adCountToday:count+1,adTotal:(d.adTotal||0)+1,
        adLastAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
      return {count:count+1,allowance:base+settings.adReward};
    });
  }).then(function(r){
    if(typeof _adOpened!=="undefined")_adOpened=false;
    profile.msgAllowance=r.allowance;profile.adDay=today;
    profile.adCountToday=r.count;profile.adTotal=(profile.adTotal||0)+1;BM.adTotal=profile.adTotal;
    profile.adLastClaim=Date.now();
    syncMsgCounter();if(typeof renderHub==="function")renderHub();
    toast(L3("🎉 +"+settings.adReward+" messages added!",
      "🎉 +"+settings.adReward+" মেসেজ যোগ হয়েছে!",
      "🎉 +"+settings.adReward+" message mil gaya!"));
    if(typeof openAdReward==="function")openAdReward();
  }).catch(function(e){
    if(e&&e.message==="AD_CAP"){toast(L3("⏳ Today's ad limit finished — come back tomorrow",
      "⏳ আজকের অ্যাড লিমিট শেষ — কাল আবার আসুন","⏳ Aaj ka ad limit khatam — kal aao"));
      if(typeof openAdReward==="function")openAdReward();return;}
    if(e&&e.message==="AD_COOL"){toast(L3("⏳ Wait a little before the next ad",
      "⏳ পরের অ্যাডের আগে একটু অপেক্ষা করুন","⏳ Agle ad se pehle thoda ruko"));return;}
    toast("⚠️ "+friendlyErr(e));
    if(btn){btn.disabled=false;btn.style.opacity=1;}
  });
};

/* ---------- Scroll ad popup claim (live, Firestore) ----------
   5 scroll = Adsterra popup, 20 scroll = Monetag popup (index.html).
   Voluntary tap + 40s wait + Claim +20. Daily cap + 60s cooldown
   enforced here AND in firestore.rules (isScrollAdClaim). */
var _demoClaimScrollAd=window.claimScrollAdReward;
window.claimScrollAdReward=function(){
  if(!isLive())return _demoClaimScrollAd&&_demoClaimScrollAd();
  if(typeof _scrollOpened!=="undefined"&&!_scrollOpened)return;
  if(typeof _scrollReadyAt!=="undefined"&&Date.now()<_scrollReadyAt)return;
  var btn=$id("scrollAdClaimBtn");if(btn){btn.disabled=true;btn.style.opacity=.55;}
  var today=(typeof bmAdDay==="function")?bmAdDay():new Date().toISOString().slice(0,10);
  var ref=db.collection("bondhu_users").doc(liveUser.uid);
  db.runTransaction(function(tx){
    return tx.get(ref).then(function(doc){
      var d=doc.data()||{};
      var count=(d.scrollAdDay===today)?(d.scrollAdCountToday||0):0;
      if(count>=settings.scrollAdDailyCap)throw new Error("SCROLL_CAP");
      var last=(d.scrollAdLastAt&&d.scrollAdLastAt.toMillis)?d.scrollAdLastAt.toMillis():0;
      if(last&&Date.now()-last<60000)throw new Error("SCROLL_COOL");
      var computed=settings.msgFree+(d.referCount||0)*settings.msgRefer;
      var base=Math.max(computed,d.msgAllowance||0);
      tx.update(ref,{msgAllowance:base+settings.scrollAdReward,scrollAdDay:today,
        scrollAdCountToday:count+1,scrollAdTotal:(d.scrollAdTotal||0)+1,
        scrollAdLastAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
      return {count:count+1,allowance:base+settings.scrollAdReward};
    });
  }).then(function(r){
    if(typeof _scrollOpened!=="undefined")_scrollOpened=false;
    profile.msgAllowance=r.allowance;profile.scrollAdDay=today;
    profile.scrollAdCountToday=r.count;profile.scrollAdTotal=(profile.scrollAdTotal||0)+1;
    profile.scrollAdLastClaim=Date.now();
    syncMsgCounter();if(typeof renderHub==="function")renderHub();
    toast(L3("🎉 +"+settings.scrollAdReward+" messages added!",
      "🎉 +"+settings.scrollAdReward+" মেসেজ যোগ হয়েছে!",
      "🎉 +"+settings.scrollAdReward+" message mil gaya!"));
    if(typeof closeScrollAd==="function")closeScrollAd(true);
  }).catch(function(e){
    if(e&&e.message==="SCROLL_CAP"){toast(L3("⏳ Today's bonus limit finished — come back tomorrow",
      "⏳ আজকের বোনাস লিমিট শেষ — কাল আবার আসুন","⏳ Aaj ka bonus limit khatam — kal aao"));
      if(typeof closeScrollAd==="function")closeScrollAd(true);return;}
    if(e&&e.message==="SCROLL_COOL"){toast(L3("⏳ Wait a little before the next bonus",
      "⏳ পরের বোনাসের আগে একটু অপেক্ষা করুন","⏳ Agle bonus se pehle thoda ruko"));
      if(btn){btn.disabled=false;btn.style.opacity=1;}return;}
    toast("⚠️ "+friendlyErr(e));
    if(btn){btn.disabled=false;btn.style.opacity=1;}
  });
};

/* ---------- premium / misc live honesty ---------- */
window.buyPremium=function(){
  if(!isLive())return O.buyPremium();
  openSheet('<div style="font-size:46px">👑</div><h3>Premium</h3><p>'
    +(settings.premiumPrice
      ?L3("Premium price: ","প্রিমিয়াম দাম: ","Premium price: ")+escHtml(settings.premiumPrice)+"<br>"
      :"")
    +L3("To activate Premium, contact the admin. Or refer "+(settings.referUnlimited||6)+" friends — unlimited messages unlock free!",
      "প্রিমিয়াম চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন। অথবা "+(settings.referUnlimited||6)+" জন বন্ধু রেফার করুন — আনলিমিটেড মেসেজ ফ্রি আনলক!",
      "Premium ke liye admin se contact karo. Ya "+(settings.referUnlimited||6)+" dost refer karo — unlimited message free!")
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
  ensureProfileEditUI();
  renderPrivacyBox();renderFollowStats();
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
        tiles+='<div class="g" style="position:relative"><img src="'+escHtml(u)+'" alt="My post photo"><button class="ppShare" onclick="sharePost(\''+p.id+'\')" aria-label="Share post">↗</button></div>';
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
/* ---------- Match section: sob account grid + search + infinite scroll ----------
   Deck e shudhu swipe baki manush thake; ekhane website er total sob approved
   account dekhay (matched/swiped shoho). Banned/pending/blocked baad. */
var peopleSearchTimer=null;
function allPeopleList(){
  var q=peopleSearch.toLowerCase().trim();
  return (typeof people!=="undefined"?people:[]).filter(function(p){
    if(blocked[p.id])return false; /* sob account */
    if(!q)return true;
    return (p.name+" "+p.city+" "+(p.country||"")+" "+(p.language||"")+" "
      +((p.tags||[]).join(" "))+" "+(p.bio||"")).toLowerCase().indexOf(q)>-1;
  });
}
function ensureAllPeopleBox(){
  var view=$id("view-discover");if(!view)return null;
  var box=$id("allPeopleBox");
  if(box)return box;
  box=document.createElement("div");box.id="allPeopleBox";box.className="allPeopleBox";
  box.innerHTML='<h3 class="allPeopleTitle" id="allPeopleTitle"></h3>'
    +'<input id="allPeopleSearch" class="allPeopleSearch" type="search" autocomplete="off"'
    +' oninput="bmPeopleSearch(this.value)">'
    +'<p class="sub allPeopleCount" id="allPeopleCount"></p>'
    +'<div class="allPeopleGrid" id="allPeopleGrid"></div>'
    +'<div class="allPeopleTail" id="allPeopleTail"></div>';
  view.appendChild(box);
  /* niche scroll korlei porer page (infinite) */
  if(typeof IntersectionObserver!=="undefined"){
    var io=new IntersectionObserver(function(entries){
      if(entries.some(function(e){return e.isIntersecting;}))window.bmLoadMorePeople();
    },{rootMargin:"700px"});
    io.observe($id("allPeopleTail"));
  }
  return box;
}
window.bmPeopleSearch=function(v){
  peopleSearch=String(v||"");
  clearTimeout(peopleSearchTimer);
  peopleSearchTimer=setTimeout(function(){
    /* search result complete korte sob page load koro */
    if(isLive()&&peopleSearch.trim()&&!peopleEnded){
      peopleLoadAll=true;window.bmLoadMorePeople();
    }
    renderAllPeople();
  },250);
  renderAllPeople();
};
function renderAllPeople(){
  var box=ensureAllPeopleBox();if(!box)return;
  var title=$id("allPeopleTitle"),count=$id("allPeopleCount"),
      grid=$id("allPeopleGrid"),tail=$id("allPeopleTail"),input=$id("allPeopleSearch");
  if(!title||!grid)return;
  title.textContent="👥 "+L3("All accounts","সব অ্যাকাউন্ট","Sab account");
  if(input&&document.activeElement!==input)
    input.placeholder="🔍 "+L3("Search name, city or interest","নাম, শহর বা আগ্রহ খুঁজুন","Naam, sheher ya pasand dhundo");
  var list=allPeopleList();
  var total=(typeof people!=="undefined"?people.filter(function(p){
    return !blocked[p.id];}).length:0);
  if(count){
    if(!isLive())count.textContent=total+" "+L3("people","জন","log");
    else if(peopleEnded)
      count.textContent=peopleSearch.trim()
        ?list.length+" "+L3("found","জন পাওয়া গেছে","mile")+" · "
          +L3("total","মোট","total")+" "+total+" "+L3("accounts","অ্যাকাউন্ট","account")
        :L3("Total","মোট","Total")+" "+total+" "+L3("accounts — everyone is here ✓",
          "অ্যাকাউন্ট — সবাই এখানে আছে ✓","account — sab yahan hai ✓");
    else
      count.textContent=total+" "+L3("loaded, more below — keep scrolling",
        "জন লোড হয়েছে, নিচে আরো আছে — স্ক্রল করুন","load hue, neeche aur hai — scroll karo")
        +(peopleLoadingMore?" · "+L3("loading…","লোড হচ্ছে…","load ho raha hai…"):"");
  }
  grid.innerHTML=list.length?list.map(function(p){
    var badge=p.online?'<span class="apBadge">🟢 Online</span>'
      :(matches[p.id]?'<span class="apBadge">💘 '+L3("Matched","ম্যাচ","Match")+"</span>"
      :((p.setupDone===false||!p.age)?'<span class="apBadge">✏️ '+L3("New account","নতুন অ্যাকাউন্ট","Naya account")+"</span>":""));
    return '<div class="apCard" onclick="openUserProfile(\''+p.id+'\')" role="button">'
      +'<div class="apPhoto" style="background:'+GRADS[p.grad||0]+'">'
      +(p.photo?'<img src="'+escHtml(p.photo)+'" alt="" loading="lazy" decoding="async">'
               :'<span>'+escHtml(typeof initial==="function"?initial(p.name):"?")+"</span>")
      +badge+"</div>"
      +'<div class="apInfo"><b>'+escHtml(p.name)+(p.age?", "+escHtml(p.age):"")
      +(p.verified?" ✔":"")+(p.premium?" 👑":"")+"</b>"
      +"<small>📍 "+escHtml(p.city)+"</small>"
      +msgBtnHTML(p.id)+"</div></div>";
  }).join("")
    :'<div class="empty" style="grid-column:1/-1"><div class="big">🔍</div><p>'
      +(peopleLoadingMore||(isLive()&&!peopleEnded&&peopleSearch.trim())
        ?L3("Searching all accounts…","সব অ্যাকাউন্টে খুঁজছি…","Sab account mein dhund raha hai…")
        :L3("No one found. Try another name or city.","কাউকে পাওয়া যায়নি। অন্য নাম বা শহর লিখুন।",
            "Koi nahi mila. Dusra naam ya sheher likho."))
      +"</p></div>";
  if(tail){
    if(!isLive()||peopleEnded)
      tail.innerHTML=isLive()&&total
        ?'<p class="sub">🎉 '+L3("That is everyone","সবাইকে দেখা শেষ","Sab ko dekh liya")
          +" · "+total+" "+L3("accounts","অ্যাকাউন্ট","account")+"</p>":"";
    else if(peopleLoadFailed)
      tail.innerHTML='<button class="btn ghost small" onclick="bmLoadMorePeople()">↻ '
        +L3("Load more accounts","আরো অ্যাকাউন্ট লোড করুন","Aur account load karo")+"</button>";
    else
      tail.innerHTML='<p class="sub">'+(peopleLoadingMore
        ?L3("Loading more accounts…","আরো অ্যাকাউন্ট লোড হচ্ছে…","Aur account load ho rahe hai…")
        :L3("Scroll for more accounts","আরো অ্যাকাউন্টের জন্য স্ক্রল করুন","Aur account ke liye scroll karo"))
        +'</p><button class="btn ghost small" onclick="bmLoadMorePeople()">'
        +L3("Load more","আরো দেখুন","Aur dekho")+"</button>";
  }
}
/* purono Discover filter/search o jate sob account er upor chole:
   sob page load na hole age load kore, tarpor filter apply hoy */
["applyFilter","resetFilter"].forEach(function(name){
  var orig=window[name];if(typeof orig!=="function")return;
  window[name]=function(){
    if(isLive()&&!peopleEnded){
      pendingPeopleAction=(name==="applyFilter"?"filter":"reset");
      peopleLoadAll=true;window.bmLoadMorePeople();
      toast(L3("Loading all accounts first…","আগে সব অ্যাকাউন্ট লোড হচ্ছে…",
        "Pehle sab account load ho rahe hai…"));
      return;
    }
    orig();
    /* deck e matched/swiped/blocked thakbe na (grid e sobai thake) */
    if(typeof deckIds!=="undefined"){
      deckIds=deckIds.filter(function(id){
        return !matches[id]&&!blocked[id]&&!outgoingSwipes[id];});
      deckIdx=0;
      var fc=$id("filterCount");
      if(fc&&name==="applyFilter")fc.textContent=deckIds.length+" "
        +L3("people found","জন পাওয়া গেছে","log mile");
      if(typeof renderDeck==="function")renderDeck();
    }
  };
});
/* discover card + stories show real photos when live */
var _renderDeckLive=window.renderDeck;
window.renderDeck=function(){
  _renderDeckLive();
  renderAllPeople(); /* sob account grid (demo teo) */
  if(!isLive())return;
  var p=(typeof currentCard==="function")?currentCard():null;
  var card=$id("topCard");
  if(p&&card&&p.photo){
    card.style.backgroundImage="url("+p.photo+")";
    card.style.backgroundSize="cover";card.style.backgroundPosition="center";
    var face=card.querySelector(".face");if(face)face.style.display="none";
  }
  var deck=$id("deck");
  if(deck&&p){
    var old=$id("deckSocial");if(old)old.remove();
    var d=document.createElement("div");d.id="deckSocial";d.className="deckSocial";
    d.innerHTML='<button class="followBtn" onclick="openUserProfile(\''+p.id+'\')">👁 '
      +L3("Profile","প্রোফাইল","Profile")+"</button>"+msgBtnHTML(p.id)+followBtnHTML(p.id)+favBtnHTML(p.id)
      +'<button class="followBtn" onclick="shareProfile(\''+p.id+'\')">↗ '+L3("Share","শেয়ার","Share")+"</button>";deck.appendChild(d);
  }
};
/* renderStories (upore) nijei author photo bosay — ekhane alada patch
   chilo jeta bhul manusher photo onno story te bosiye dito, tai bad. */

/* ---------- follow / favorite / online privacy / spotlight ---------- */
function pref(key,def){return profile&&typeof profile[key]==="boolean"?profile[key]:def;}
function isFav(id){return !!(profile&&Array.isArray(profile.favorites)&&profile.favorites.indexOf(id)>-1)
  ||!!(typeof BM!=="undefined"&&BM.favorites&&BM.favorites[id]);}
function followBtnHTML(id){
  var on=!!follows[id];
  return '<button class="followBtn '+(on?"on":"")+'" onclick="bmFollow(\''+id+'\')">'
    +(on?"✓ "+L3("Following","ফলো করছেন","Following"):"＋ "+L3("Follow","ফলো","Follow"))+"</button>";
}
function favBtnHTML(id){
  var on=isFav(id);
  return '<button class="favBtn" title="'+L3("Favorite","প্রিয়","Favorite")+'" onclick="bmFavorite(\''+id+'\')">'
    +(on?"⭐":"☆")+"</button>";
}
window.bmFollow=function(id){
  if(!id||(liveUser&&id===liveUser.uid))return;
  var on=!follows[id];follows[id]=on;if(!on)delete follows[id];
  if(typeof renderFeed==="function")renderFeed();
  if(isLive()){
    var ref=db.collection("bondhu_follows").doc(liveUser.uid+"_"+id);
    var p=on?ref.set({follower:liveUser.uid,following:id,
      ts:firebase.firestore.FieldValue.serverTimestamp()}):ref.delete();
    p.then(function(){
      if(on)notifyUser(id,"👫",profile.name+L3(" started following you. You will get their new-post alerts if you follow back.",
        " আপনাকে ফলো করেছে।"," ne aapko follow kiya."),"follow");
    }).catch(function(e){toast("⚠️ "+friendlyErr(e));});
  }
  toast(on?L3("Following ✓ New-post alerts on 🔔","ফলো হয়েছে ✓ নতুন পোস্টের নোটিফিকেশন চালু 🔔","Following ✓ New post alert on 🔔")
    :L3("Unfollowed","আনফলো হয়েছে","Unfollow ho gaya"));
};
window.bmFavorite=function(id){
  var on=!isFav(id);
  if(typeof BM!=="undefined"){BM.favorites=BM.favorites||{};if(on)BM.favorites[id]=true;else delete BM.favorites[id];}
  if(profile){profile.favorites=profile.favorites||[];
    if(on&&profile.favorites.indexOf(id)<0)profile.favorites.push(id);
    if(!on)profile.favorites=profile.favorites.filter(function(x){return x!==id;});}
  if(isLive())db.collection("bondhu_users").doc(liveUser.uid)
    .update({favorites:profile.favorites}).catch(function(e){toast("⚠️ "+friendlyErr(e));});
  if(typeof renderFeed==="function")renderFeed();
  toast(on?L3("⭐ Favorite added — online alert on","⭐ প্রিয়তে যোগ হয়েছে — অনলাইন অ্যালার্ট চালু","⭐ Favorite add — online alert on")
    :L3("Removed from favorites","প্রিয় থেকে বাদ","Favorite se hataya"));
};
function startPresence(){
  if(presenceTimer)clearInterval(presenceTimer);
  function beat(){
    if(!isLive())return;
    if(pref("showOnline",false)){
      db.collection("bondhu_users").doc(liveUser.uid).update({
        showOnline:true,lastActive:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});
    }
  }
  beat();presenceTimer=setInterval(beat,60000);
}
window.bmTogglePref=function(key){
  var def=(key==="showOnline")?false:true;
  var val=(key==="notifyNewPost")?!newPostPref():!pref(key,def);
  if(profile)profile[key]=val;
  try{localStorage.setItem("bmPref_"+key,val?"1":"0");}catch(e){}
  if(isLive()){
    var upd={};upd[key]=val;
    if(key==="showOnline"&&val)upd.lastActive=firebase.firestore.FieldValue.serverTimestamp();
    db.collection("bondhu_users").doc(liveUser.uid).update(upd)
      .then(function(){startPresence();})
      .catch(function(e){toast("⚠️ "+friendlyErr(e));});
  }
  renderPrivacyBox();
  if(key==="notifyNewPost")mergeNotifs();
  toast(key==="showOnline"
    ?(val?L3("🟢 Online show ON — matches/followers can see you online",
      "🟢 অনলাইন দেখানো চালু — ম্যাচ/ফলোয়াররা দেখবে","🟢 Online show ON")
      :L3("⚪ Online show OFF — nobody sees you online",
      "⚪ অনলাইন দেখানো বন্ধ — কেউ দেখবে না","⚪ Online show OFF"))
    :L3("Saved ✓","সেভ হয়েছে ✓","Save ho gaya ✓"));
};
function toggleRow(key,icon,title,sub,def){
  var on=pref(key,def);
  return '<div class="toggleRow"><span style="font-size:24px">'+icon+'</span><div><b>'+title
    +'</b><small>'+sub+'</small></div><button class="switch '+(on?"on":"")
    +'" aria-label="'+title+'" onclick="bmTogglePref(\''+key+'\')"></button></div>';
}
window.bmSetMsgPrivacy=function(val){
  /* Restriction nai — purono cached button chapleo everyone-i thakbe. */
  val="everyone";
  if(profile)profile.msgPrivacy=val;
  if(typeof BM!=="undefined")BM.msgPrivacy=val;
  try{localStorage.setItem("bmMsgPrivacy",val);}catch(e){}
  if(isLive())db.collection("bondhu_users").doc(liveUser.uid).update({msgPrivacy:val})
    .catch(function(e){toast("⚠️ "+friendlyErr(e));});
  renderPrivacyBox();
  toast(L3("💬 Everyone can message you directly","💬 সবাই সরাসরি মেসেজ করতে পারবে","💬 Sab direct message kar sakenge"));
};
function myMsgPrivacy(){return "everyone";}
function msgPrivacyRow(){
  return '<div style="margin:12px 0"><b>💬 '+L3("Everyone can message you","সবাই আপনাকে মেসেজ করতে পারবে","Sab aapko message kar sakte hain")
    +'</b><small style="display:block;color:var(--muted);margin:4px 0 8px">'
    +L3("Direct message for everyone — no match or accept needed. Block/report always available in chat.",
        "সবার জন্য সরাসরি মেসেজ — ম্যাচ/গ্রহণ লাগবে না। চ্যাটে ব্লক/রিপোর্ট সবসময় আছে।",
        "Sabke liye direct message — match/accept nahi chahiye. Chat mein block/report hamesha hai.")
    +"</small></div>";
}
function renderPrivacyBox(){
  var el=$id("privacyBox");if(!el)return;
  el.innerHTML='<div class="privacyCard"><h3>🔒 '
    +L3("Message, online & notification privacy","মেসেজ, অনলাইন ও নোটিফিকেশন প্রাইভেসি","Message, online aur notification privacy")
    +'</h3><p>'+L3("You control it. Online is hidden unless you turn it on. Everyone gets a new-post notification (daily limit applies).",
      "নিয়ন্ত্রণ আপনার হাতে। চালু না করলে অনলাইন দেখা যাবে না। নতুন পোস্টে সবাই নোটিফিকেশন পাবে (দৈনিক সীমা আছে)।",
      "Control aapke haath mein. On na karo to online nahi dikhega. Naye post par sabko notification milega (daily limit).")
    +'</p>'
    +msgPrivacyRow()
    +toggleRow("showOnline","🟢",L3("Show me online","আমাকে অনলাইন দেখাও","Mujhe online dikhao"),
      L3("Default OFF. Only turn on if you want matches/followers to know.",
        "ডিফল্ট বন্ধ। চাইলে তবেই চালু করুন।","Default OFF. Chaho tabhi on karo."),false)
    +toggleRow("notifyMatchOnline","💘",L3("Match online alert","ম্যাচ অনলাইন অ্যালার্ট","Match online alert"),
      L3("Tell me when a match comes online (if they show online).",
        "ম্যাচ অনলাইন হলে জানাও (সে দেখাতে চাইলে)।","Match online ho to batao."),true)
    +toggleRow("notifyFavoriteOnline","⭐",L3("Favorite online alert","প্রিয় প্রোফাইল অনলাইন অ্যালার্ট","Favorite online alert"),
      L3("Tell me when a ⭐ favorite comes online.",
        "⭐ প্রিয় কেউ অনলাইন হলে জানাও।","⭐ Favorite online ho to batao."),true)
    +toggleRow("notifyNewPost","📸",L3("New post notifications","নতুন পোস্টের নোটিফিকেশন","Naye post ka notification"),
      L3("When anyone posts — max "+(settings.newPostNotifDailyCap||15)+" per day. Your own post never alerts you.",
        "কেউ পোস্ট করলেই — দিনে সর্বোচ্চ "+(settings.newPostNotifDailyCap||15)+"টা। নিজের পোস্টে নিজে পাবেন না।",
        "Koi bhi post kare — din mein max "+(settings.newPostNotifDailyCap||15)+". Apne post par nahi milega."),newPostPref())
    +'</div>';
}
window.renderFollowStats=function(){
  var el=$id("followStats");if(!el)return;
  var fav=profile&&profile.favorites?profile.favorites.length:0;
  function personRow(id,sub){
    var p=ensurePerson(id);
    return '<div class="matchRow" style="margin-top:8px"><button class="profileLink" onclick="openUserProfile(\''+id+'\')">'
      +avaHTML(p,"avaSm")+'</button><span style="flex:1;min-width:0"><b>'+escHtml(p.name)
      +(p.age?", "+p.age:"")+"</b><small>"+escHtml(sub||p.city||"")+"</small></span>"
      +msgBtnHTML(id)+"</div>";
  }
  var following=Object.keys(follows).filter(function(id){return !blocked[id];});
  var followers=(followerIds||[]).filter(function(id){return !blocked[id];});
  el.innerHTML='<div class="followStats">'
    +'<div class="stat"><b>'+following.length+'</b><small>'+L3("Following","ফলো করছি","Following")+'</small></div>'
    +'<div class="stat"><b>'+followerCount+'</b><small>'+L3("Followers","ফলোয়ার","Followers")+'</small></div>'
    +'<div class="stat"><b>'+fav+'</b><small>⭐ '+L3("Favorites","প্রিয়","Favorites")+'</small></div></div>'
    +(following.length?'<h3 style="margin:14px 0 4px">👫 '+L3("Following","ফলো করছি","Following")+"</h3>"
      +following.slice(0,20).map(function(id){return personRow(id);}).join(""):"")
    +(followers.length?'<h3 style="margin:14px 0 4px">👥 '+L3("Followers","ফলোয়ার","Followers")+"</h3>"
      +followers.slice(0,20).map(function(id){return personRow(id);}).join(""):"");
}
function checkOnlineAlerts(list){
  list.forEach(function(p){
    var was=prevOnline[p.id];prevOnline[p.id]=p.online;
    if(!p.online||was)return;
    var isMatch=!!matches[p.id],fav=isFav(p.id),fol=!!follows[p.id];
    if(isMatch&&!pref("notifyMatchOnline",true))return;
    if(fav&&!isMatch&&!pref("notifyFavoriteOnline",true))return;
    if(!isMatch&&!fav&&!fol)return;
    var key="bmOnlineAlert_"+p.id,last=0;
    try{last=+localStorage.getItem(key)||0;}catch(e){}
    if(Date.now()-last<30*60*1000)return;
    try{localStorage.setItem(key,String(Date.now()));}catch(e){}
    var label=isMatch?L3("Your match is online 💘","আপনার ম্যাচ অনলাইন 💘","Aapka match online 💘")
      :(fav?L3("Your ⭐ favorite is online","আপনার ⭐ প্রিয় অনলাইন","Aapka ⭐ favorite online")
      :L3("Someone you follow is online","ফলো করা কেউ অনলাইন","Follow wala online hai"));
    if(typeof notifs!=="undefined")notifs.unshift({icon:"🟢",
      text:"<b>"+escHtml(p.name)+"</b> · "+label,
      time:L3("Just now","এখনই","abhi"),read:false});
    if(typeof renderNotifs==="function")renderNotifs();
    if(typeof renderBadges==="function")renderBadges();
    toast("🟢 "+p.name+" · "+label);
  });
}
function renderSpotlight(){
  var el=$id("homeSpotlight");if(!el)return;
  var slides=[];
  (typeof posts!=="undefined"?posts:[]).forEach(function(p){
    var ph=p.photos&&p.photos.length?p.photos:(p.img?[p.img]:[]);
    if(ph.length||p.art)slides.push({img:ph[0]||"",art:p.art||"",grad:p.grad||0,title:window.authorOf(p).name,
      sub:p.text||L3("Swipe photos, like, follow for new-post alerts 🔔",
        "ছবি সোয়াইপ করুন, লাইক করুন, নতুন পোস্টের জন্য ফলো করুন 🔔",
        "Photo swipe karo, like karo, naye post ke liye follow karo 🔔"),
      badge:"📸 "+L3("New post","নতুন পোস্ট","Naya post"),pid:p.author});
  });
  (typeof people!=="undefined"?people:[]).filter(function(p){return p.photo;}).forEach(function(p){
    slides.push({img:p.photo,title:p.name+(p.age?", "+p.age:""),
      sub:(p.city||"")+(p.online?" · 🟢 "+L3("Online now","এখন অনলাইন","Abhi online"):""),
      badge:"💘 "+L3("Discover","ডিসকভার","Discover"),pid:p.id});
  });
  slides=slides.slice(0,5);
  if(!slides.length){
    el.innerHTML='<div class="spotlight"><div class="spotInfo"><span class="spotBadge">💘 Fantasy BD</span>'
      +'<h3>'+L3("Meet, match & chat","মিট, ম্যাচ ও চ্যাট","Meet, match aur chat")+'</h3><p>'
      +L3("Post 4–5 photos, follow people, get notified on new posts.",
        "৪–৫ ছবি পোস্ট করুন, ফলো করুন, নতুন পোস্টে নোটিফিকেশন পান।",
        "4–5 photo post karo, follow karo, naye post par notification pao.")
      +'</p></div><div class="spotBtns"><button onclick="go(\'discover\')">💘 '
      +L3("Discover","ডিসকভার","Discover")+'</button><button onclick="document.getElementById(\'postCaption\').focus()">📸 '
      +L3("Add photo","ছবি দিন","Photo do")+'</button></div></div>';
    return;
  }
  if(spotIdx>=slides.length)spotIdx=0;
  el.innerHTML='<div class="spotlight">'
    +slides.map(function(s,i){
      return '<div class="spotSlide '+(i===spotIdx?"on":"")+'" '+(s.pid?'onclick="openUserProfile(\''+s.pid+'\')" style="cursor:pointer;':'style="')+(s.img?'background-image:url(&quot;'+escHtml(s.img)+'&quot;)':'background:'+(typeof GRADS!=="undefined"?GRADS[s.grad||0]:"linear-gradient(135deg,#ff6b8a,#a4134c)"))+'">'
        +(s.art?'<div style="font-size:64px;text-align:center;padding-top:34px;opacity:.9">'+s.art+'</div>':"")
        +'<div class="spotShade"></div><div class="spotInfo"><span class="spotBadge">'+s.badge+'</span>'
        +'<h3>'+escHtml(s.title)+'</h3><p>'+escHtml(s.sub)+'</p></div></div>';
    }).join("")
    +'<div class="spotDots">'+slides.map(function(_,i){
      return '<i class="'+(i===spotIdx?"on":"")+'"></i>';}).join("")+'</div>'
    +'<div class="spotBtns"><button onclick="bmSpotNext()">'+L3("Next ›","পরেরটা ›","Agla ›")
    +'</button><button onclick="go(\'discover\')">💘 '+L3("Discover","ডিসকভার","Discover")
    +'</button><button onclick="go(\'alerts\')">🔔 '+L3("Alerts","অ্যালার্ট","Alerts")+'</button></div></div>';
  if(spotTimer)clearInterval(spotTimer);
  if(slides.length>1)spotTimer=setInterval(function(){
    spotIdx=(spotIdx+1)%slides.length;renderSpotlight();
  },4500);
}
window.bmSpotNext=function(){spotIdx++;renderSpotlight();};
var _setLangLive=window.setLang;
if(typeof _setLangLive==="function")window.setLang=function(l){
  _setLangLive(l);renderSpotlight();renderPrivacyBox();renderFollowStats();
  if(typeof renderFeed==="function")renderFeed();
};
setTimeout(function(){renderSpotlight();renderPrivacyBox();renderFollowStats();if(typeof renderStories==="function")renderStories();if(typeof renderFeed==="function")renderFeed();if(typeof renderMatches==="function")renderMatches();},600);

/* ---------- v5 live: interest/anon/daily/telegram ---------- */
settings.telegramBot="";
var _applySettings5=applySettings;
applySettings=function(){_applySettings5();window.BM_TELEGRAM_BOT=settings.telegramBot||"";
 if(typeof renderBM5==="function")renderBM5();};
var _listenSettings5=listenSettings;
/* settings doc fields are read in listenSettings; patch via extra listener below */
var bm5Listening=false,bm5AnonAuthor={},bm5Uid=null,bm5Unsubs=[],bm5PrivFirst=true;
function bm5Start(){
 if(!isLive()){
   if(bm5Listening){bm5Unsubs.forEach(function(u){try{u();}catch(e){}});
     bm5Unsubs=[];bm5Listening=false;bm5Uid=null;bm5AnonAuthor={};}
   return;}
 if(bm5Listening&&bm5Uid===liveUser.uid)return;
 if(bm5Listening){bm5Unsubs.forEach(function(u){try{u();}catch(e){}});bm5Unsubs=[];}
 bm5Listening=true;bm5Uid=liveUser.uid;bm5PrivFirst=true;var uid=liveUser.uid;
 bm5Unsubs.push(db.collection("bondhu_settings").doc("config").onSnapshot(function(doc){
   if(doc.exists){settings.telegramBot=doc.data().telegramBot||"";window.BM_TELEGRAM_BOT=settings.telegramBot;
     if(typeof renderBM5==="function")renderBM5();}},function(){}));
 if(profile&&typeof BM5!=="undefined"){
   ["wishlist","wishlistPublic","anonMode","points","streak","lastDay","promptDay","telegram"].forEach(function(k){
     if(profile[k]!==undefined)BM5[k]=profile[k];});
   if(typeof renderBM5==="function")renderBM5();}
 bm5Unsubs.push(db.collection("bondhu_anon_posts").orderBy("createdAt","desc").limit(60).onSnapshot(function(snap){
   var list=[];snap.forEach(function(doc){var d=doc.data();bm5AnonAuthor[doc.id]=d.author;
     if(d.status==="removed"||d.hidden)return;
     list.push({id:doc.id,text:d.text||"",cat:d.cat||"soft",city:d.city||"",pinned:!!d.pinned,
       reactions:{like:Number(d.reactions&&d.reactions.like)||0,love:Number(d.reactions&&d.reactions.love)||0},
       mine:{like:!!(d.reactedBy&&d.reactedBy[uid+"_like"]),love:!!(d.reactedBy&&d.reactedBy[uid+"_love"])},
       time:relTime(d.createdAt)});});
   list.sort(function(a,b){return (b.pinned?1:0)-(a.pinned?1:0);});
   if(typeof BM5!=="undefined"){BM5.anonPosts=list;if(typeof renderBM5==="function")renderBM5();}
 },function(){}));
 bm5Unsubs.push(db.collection("bondhu_plans").where("owner","==",uid).limit(20).onSnapshot(function(snap){
   var list=[];snap.forEach(function(doc){var d=doc.data();list.push({title:d.title,city:d.city,date:d.date,code:d.code});});
   if(typeof BM5!=="undefined"){BM5.plans=list;if(typeof renderBM5==="function")renderBM5();}
 },function(){}));
 bm5Unsubs.push(db.collection("bondhu_private_replies").where("to","==",uid).limit(30).onSnapshot(function(snap){
   if(bm5PrivFirst){bm5PrivFirst=false;return;}
   snap.docChanges().forEach(function(ch){if(ch.type!=="added")return;var d=ch.doc.data();
     if(typeof notifs!=="undefined")notifs.unshift({icon:"🔒",text:"<b>"+escHtml(d.fromName||"Someone")+"</b> · "
       +L3("private reply to your anonymous post","তোমার বেনামি পোস্টে গোপন উত্তর","tumhare anonymous post par private reply")
       +": "+escHtml(d.text||""),time:L3("Just now","এখনই","abhi"),read:false});});
   if(typeof renderNotifs==="function")renderNotifs();
 },function(){}));
}
setInterval(bm5Start,1500);
window.bm5SyncProfile=function(fields){if(!isLive())return;
 db.collection("bondhu_users").doc(liveUser.uid).update(Object.assign({},fields,
  {updatedAt:firebase.firestore.FieldValue.serverTimestamp()})).catch(function(){});};
window.bm5CreateAnon=function(post){if(!isLive())return;
 db.collection("bondhu_anon_posts").add({author:liveUser.uid,text:post.text,cat:post.cat,
  city:post.city,reactions:{like:0,love:0},reactedBy:{},status:"approved",pinned:false,hidden:false,
  createdAt:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(e){toastErrOnce(friendlyErr(e));});};
window.bm5ReactAnon=function(id,kind,on){if(!isLive()||String(id).indexOf("demo")===0)return;
 var upd={};upd["reactions."+kind]=firebase.firestore.FieldValue.increment(on?1:-1);
 upd["reactedBy."+liveUser.uid+"_"+kind]=on;
 db.collection("bondhu_anon_posts").doc(id).update(upd).catch(function(){});};
window.bm5PrivateReplyLive=function(id,text){if(!isLive())return;
 var to=bm5AnonAuthor[id];if(!to){toast(L3("Demo post — private reply saved locally","ডেমো পোস্ট — উত্তর লোকালি রাখা হয়েছে","Demo post — reply local rakha"));return;}
 if(to===liveUser.uid){toast(L3("This is your own post","এটা আপনার নিজের পোস্ট","Ye aapka apna post hai"));return;}
 if(!unlimitedNow()&&typeof msgLeft==="function"&&msgLeft()<=0){window.openMsgLimit();return;}
 var FV=firebase.firestore.FieldValue,_pb=db.batch();
 _pb.set(db.collection("bondhu_private_replies").doc(),{from:liveUser.uid,to:to,postId:id,
  fromName:(profile&&profile.name)||"User",text:String(text).slice(0,500),
  createdAt:FV.serverTimestamp()});
 _pb.update(db.collection("bondhu_users").doc(liveUser.uid),{msgUsed:FV.increment(1)});
 _pb.commit().then(function(){
   profile.msgUsed=(profile.msgUsed||0)+1;syncMsgCounter();
   notifyUser(to,"🔒",L3("Private reply to your anonymous post","তোমার বেনামি পোস্টে গোপন উত্তর","Anonymous post par private reply"),"private_reply");})
  .catch(function(e){toast("⚠️ "+friendlyErr(e));});};
window.bm5ReportAnonLive=function(id){if(!isLive())return;
 var _against=bm5AnonAuthor[id]||"anon";
 db.collection("bondhu_reports").doc(reportDocId(_against,"anon_post")).set({by:liveUser.uid,byName:(profile&&profile.name)||"User",
  against:_against,kind:"anon_post",anonId:id,
  reason:"Anonymous post report",status:"open",
  ts:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});};
window.bm5DailyLive=function(text,prompt){if(!isLive())return;
 db.collection("bondhu_prompt_answers").doc(liveUser.uid+"_"+new Date().toISOString().slice(0,10))
  .set({uid:liveUser.uid,text:text,prompt:prompt,points:10,
   createdAt:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});};
window.bm5PlanLive=function(plan){if(!isLive())return;
 db.collection("bondhu_plans").add({owner:liveUser.uid,title:plan.title,city:plan.city,
  date:plan.date,code:plan.code,members:[liveUser.uid],
  createdAt:firebase.firestore.FieldValue.serverTimestamp()}).catch(function(){});};

/* ---------- view someone's profile (live) ---------- */
var _openUserProfileDemo=window.openUserProfile;
function profileSheetHTML(u,id,userPosts){
  var tiles=(userPosts||[]).map(function(x){
    var ph=(x.photos&&x.photos[0])||x.img||(x.slides&&x.slides[0]&&x.slides[0].img);
    return ph?'<span class="ppTile"><img src="'+escHtml(ph)+'" alt="Post photo"><button class="ppShare" onclick="sharePost(\''+x.id+'\')" aria-label="Share post">↗</button></span>'
      :'<div class="ppArt" style="background:'+GRADS[(x.grad||0)%GRADS.length]+'">'+escHtml(x.art||"💘")+"</div>";
  }).join("");
  var isMe=liveUser&&id===liveUser.uid;
  return '<div class="profileHero" style="'+(u.photo?'background-image:url(&quot;'+escHtml(u.photo)+'&quot;)'
      :'background:'+GRADS[(u.grad||0)%GRADS.length])+'">'
    +(u.photo?"":escHtml(initial(u.name)))
    +'<button class="storyClose" onclick="closeSheet()" aria-label="Close">✕</button></div>'
    +"<h3>"+escHtml(u.name)+(u.age?", "+u.age:"")
    +(u.verified?' <span class="verified">✔</span>':"")
    +(u.premium?' <span class="official">👑 PREMIUM</span>':"")+"</h3>"
    +'<div class="profileMeta">📍 '+escHtml(u.city||"")
    +(u.online?' · <span style="color:#12b76a;font-weight:900">● '+L3("Online","অনলাইন","Online")+"</span>":"")
    +((u.points||u.streak)?" · ⭐ "+(u.points||0)+" · 🔥 "+(u.streak||0):"")+"</div>"
    +(u.bio?"<p>"+escHtml(u.bio)+"</p>":"")
    +((u.tags&&u.tags.length)?'<div class="tagRow" style="justify-content:center">'
      +u.tags.map(function(x){return '<span class="tag">'+escHtml(x)+"</span>";}).join("")+"</div>":"")
    +((u.wishlistPublic&&u.wishlist&&u.wishlist.length)
      ?'<p style="margin-top:10px">✨ <b>'+L3("Wishlist","উইশলিস্ট","Wishlist")+":</b> "
        +u.wishlist.map(escHtml).join(", ")+"</p>":"")
    +(tiles?'<div class="profilePosts">'+tiles+"</div>"
      :"<p>"+L3("No posts yet","এখনো কোনো পোস্ট নেই","Abhi koi post nahi")+"</p>")
    +'<div class="stack">'
    +(isMe?'<button class="btn" onclick="closeSheet();go(\'profile\')">👤 '
        +L3("My profile","আমার প্রোফাইল","Mera profile")+"</button>"
      :'<button class="btn" onclick="bmMessage(\''+id+'\')">💬 '
          +L3("Message","মেসেজ","Message")+"</button>"
       +(canMessagePerson(u)?"":'<p class="sub">🚫 '
          +L3("Blocked / banned","ব্লক / ব্যান","Blocked / banned")+"</p>")
       +(matches[id]?"":'<button class="btn ghost" onclick="bmLikeFromMsg(\''+id+'\')">♥ '
          +L3("Like to match","ম্যাচ করতে লাইক করুন","Match ke liye like karo")+"</button>")
       +'<div style="display:flex;gap:8px;justify-content:center">'
       +'<span onclick="setTimeout(function(){openUserProfile(\''+id+'\')},80)">'+followBtnHTML(id)+"</span>"
       +'<span onclick="setTimeout(function(){openUserProfile(\''+id+'\')},80)">'+favBtnHTML(id)+"</span></div>"
       +'<button class="btn ghost" onclick="openReport(\''+id+'\',\'profile\')">⚠️ '
       +L3("Report / Block","রিপোর্ট / ব্লক","Report / Block")+"</button>")
    +'<button class="btn ghost" onclick="shareProfile(\''+id+'\')">↗ '+L3("Share profile","প্রোফাইল শেয়ার","Profile share")+"</button>"
    +'<button class="btn ghost" onclick="closeSheet()">'+L3("Close","বন্ধ করুন","Band karo")+"</button></div>";
}
var _profileSheetSeq=0;
window.openUserProfile=function(id){
  if(!id)return;
  var _seq=++_profileSheetSeq;
  if(!isLive()){if(_openUserProfileDemo)_openUserProfileDemo(id);return;}
  if(id==="admin"){if(_openUserProfileDemo)_openUserProfileDemo(id);return;}
  var cached=(typeof person==="function")?person(id):null;
  var localPosts=(typeof posts!=="undefined"?posts:[]).filter(function(x){
    return x.author===id&&x.status==="approved";});
  if(cached)openSheet(profileSheetHTML(cached,id,localPosts));
  else openSheet("<p>"+L3("Loading profile…","প্রোফাইল লোড হচ্ছে…","Profile load ho raha hai…")+"</p>");
  db.collection("bondhu_users").doc(id).get().then(function(doc){
    if(_seq!==_profileSheetSeq)return;
    if(!doc.exists){if(!cached)openSheet("<p>"+L3("Profile not found","প্রোফাইল পাওয়া যায়নি","Profile nahi mila")+"</p>");return;}
    var u=userToPerson(id,doc.data());
    return db.collection("bondhu_posts").where("author","==",id).limit(12).get()
      .then(function(snap){
        if(_seq!==_profileSheetSeq)return;
        var list=[];snap.forEach(function(d){var pp=postToLocal(d.id,d.data());
          if(pp.status==="approved"&&!pp.hidden)list.push(pp);});
        list.sort(function(a,b){return (b.createdMs||0)-(a.createdMs||0);});
        openSheet(profileSheetHTML(u,id,list.length?list:localPosts));
      }).catch(function(){openSheet(profileSheetHTML(u,id,localPosts));});
  }).catch(function(e){if(!cached)toast("⚠️ "+friendlyErr(e));});
};

/* ---------- disappearing blurred chat photo ---------- */
var _vanishTimer=null,_vanishMsg=null;
function vanishCSS(){if($id("vanishCSS"))return;var st=document.createElement("style");st.id="vanishCSS";
 st.textContent=".vanish{position:relative;width:190px;height:240px;border-radius:18px;overflow:hidden;background:#222;cursor:pointer}"
 +".vanish img{width:100%;height:100%;object-fit:cover;filter:blur(28px) brightness(.75);transform:scale(1.25)}"
 +".vanish .vOver{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:900;text-shadow:0 2px 8px #000;gap:6px}"
 +".vanish .vOver small{font-weight:700;opacity:.92}.bubble.vanishBubble{padding:6px;background:transparent}"
 +".vanishGone{opacity:.75;font-style:italic}"
 +"#vanishViewer{position:fixed;inset:0;background:#000;z-index:9999;display:flex;align-items:center;justify-content:center}"
 +"#vanishViewer img{max-width:100%;max-height:100%;object-fit:contain}"
 +"#vanishBar{position:absolute;top:0;left:0;height:5px;background:#ff4d7e;width:100%;transition:width linear}"
 +"#vanishCount{position:absolute;top:16px;right:16px;background:rgba(0,0,0,.65);color:#fff;border-radius:99px;padding:8px 14px;font-weight:900}"
 +"#vanishClose{position:absolute;top:14px;left:14px;background:rgba(0,0,0,.65);color:#fff;border:0;border-radius:99px;width:42px;height:42px;font-size:20px}"
 +".timerRow{display:flex;gap:10px;justify-content:center;margin:16px 0}.timerRow button{flex:1;padding:16px;border-radius:16px;border:2px solid #eee;background:#fff;font-size:20px;font-weight:900}.timerRow button.on{border-color:#e8365d;color:#e8365d;background:#fff0f4}";
 document.head.appendChild(st);}
window.renderChat=function(){
  vanishCSS(); if(!currentChat)return; var m=matches[currentChat]; if(!m)return;
  $id("chatBody").innerHTML=m.msgs.map(function(msg,idx){
    if(msg.from==="sys")return '<div class="chatSys">'+escHtml(msg.text)+'</div>';
    if(msg.kind==="photo"){
      if(msg.deleted||!msg.photo)return '<div class="bubble '+msg.from+' vanishGone">📷 '
        +L3("Photo deleted","ছবি ডিলিট হয়ে গেছে","Photo delete ho gayi")+'</div>';
      var mine=msg.from==="me";
      return '<div class="bubble '+msg.from+' vanishBubble"><div class="vanish" '
        +(mine?"":'onclick="bmViewVanish('+idx+')"')+'><img src="'+escHtml(msg.photo)+'" alt="">'
        +'<div class="vOver"><span style="font-size:34px">🔒</span><span>'
        +(mine?L3("Photo sent","ছবি পাঠানো হয়েছে","Photo bheji"):L3("Tap to view","দেখতে ট্যাপ করুন","Dekhne ke liye tap karo"))
        +'</span><small>⏱ '+(msg.timerSec||10)+'s · '+L3("then deleted","তারপর ডিলিট","phir delete")+'</small></div></div>'
        +(mine?"":'<button onclick="bmReportVanish('+idx+')" style="margin-top:6px;border:0;border-radius:99px;padding:8px 14px;font-weight:900;background:#ffe0e7;color:#c21847;cursor:pointer">⚠️ '
          +L3("Report photo (without viewing)","না দেখেই রিপোর্ট করুন","Bina dekhe report karo")+'</button>')
        +'</div>';
    }
    return '<div class="bubble '+msg.from+'">'+escHtml(msg.text)+'</div>';
  }).join("");
  var body=$id("chatBody");body.scrollTop=body.scrollHeight;
  ensureVanishBtn();
};
function ensureVanishBtn(){
  var input=document.querySelector(".chatInput"); if(!input||$id("vanishBtn"))return;
  var b=document.createElement("button");b.id="vanishBtn";b.type="button";b.textContent="📷";
  b.title="Timer photo";b.style.background="#7c3aed";
  b.onclick=function(){var f=$id("vanishFile");if(f)f.click();};
  var file=document.createElement("input");file.id="vanishFile";file.type="file";
  file.accept="image/*";file.style.display="none";
  file.onchange=function(){if(file.files&&file.files[0])bmPickVanish(file.files[0]);file.value="";};
  input.insertBefore(b,input.firstChild);input.appendChild(file);
}
var _vanishData="",_vanishSec=10;
window.bmPickVanish=function(file){
  var r=new FileReader();
  r.onload=function(){_vanishData=r.result;_vanishSec=10;vanishCSS();
    openSheet('<div class="sheetHead"><h3>📷 '+L3("Timer photo","টাইমার ছবি","Timer photo")
    +'</h3><button class="storyClose" style="position:static" onclick="closeSheet()">✕</button></div>'
    +'<div class="vanish" style="margin:0 auto"><img src="'+escHtml(_vanishData)+'"><div class="vOver"><span style="font-size:34px">🔒</span><span>'
    +L3("Blurred preview","ব্লার প্রিভিউ","Blur preview")+'</span></div></div>'
    +'<div class="timerRow">'+[5,10,30].map(function(n){
      return '<button class="'+(n===10?"on":"")+'" onclick="bmVanishSec('+n+',this)">'+n+'s</button>';}).join("")+'</div>'
    +'<p class="sub">⚠️ '+L3("After viewing, the photo is deleted for both. Screenshot cannot be fully stopped on any phone — only send if you trust this person.",
      "দেখার পর ছবি দুজনের কাছ থেকেই ডিলিট হবে। কোনো ফোনেই স্ক্রিনশট পুরোপুরি আটকানো যায় না — বিশ্বাস থাকলেই পাঠান।",
      "Dekhne ke baad photo dono taraf delete hogi. Screenshot pura rokna mumkin nahi — bharosa ho tabhi bhejo.")+'</p>'
    +'<button class="btn" onclick="bmSendVanish()">➤ '+L3("Send timer photo","টাইমার ছবি পাঠান","Timer photo bhejo")+'</button>');
  };
  r.readAsDataURL(file);
};
window.bmVanishSec=function(n,el){_vanishSec=n;
  el.parentNode.querySelectorAll("button").forEach(function(b){b.classList.remove("on");});
  el.classList.add("on");};
window.bmSendVanish=function(){
  if(!currentChat||!_vanishData)return;
  var other=currentChat,sec=_vanishSec;
  if(typeof closeSheet==="function")closeSheet();
  fitPhotoToBudget(_vanishData,800000).catch(function(e){
    toast("⚠️ "+L3("Photo could not be read — use JPG/PNG.","ছবি পড়া যায়নি — JPG/PNG ছবি দিন।","Photo padha nahi gaya — JPG/PNG do."));
    return "";
  }).then(function(url){
    if(!url)return;
    if(!isLive()){
      matches[other].msgs.push({from:"me",kind:"photo",photo:url,timerSec:sec,text:"📷 Photo",ts:Date.now()});
      renderChat();toast(L3("Timer photo sent 📷","টাইমার ছবি পাঠানো হয়েছে 📷","Timer photo bheji 📷"));return;
    }
    var mid=matchIdByOther[other]; if(!mid)return;
    if(blocked[other]||!canMessagePerson(ensurePerson(other))){
      toast("🚫 "+L3("Message blocked — this account is blocked or banned.",
        "মেসেজ ব্লক — এই অ্যাকাউন্ট ব্লক/ব্যান করা।","Message blocked — account blocked/banned hai."));return;}
    var premium=unlimitedNow();
    var left=(typeof msgLeft==="function")?msgLeft():99;
    if(!premium&&left<=0){window.openMsgLimit();return;}
    var clientMsgId=liveUser.uid+"_"+Date.now()+"_"+Math.random().toString(36).slice(2,8);
    matches[other].msgs.push({from:"me",kind:"photo",photo:url,timerSec:sec,
      text:"📷 Photo",_temp:clientMsgId,ts:Date.now()});
    renderChat();profile.msgUsed=(profile.msgUsed||0)+1;syncMsgCounter();
    var FV=firebase.firestore.FieldValue;
    var _vb=db.batch();
    _vb.set(db.collection("bondhu_messages").doc(),{matchId:mid,
      participants:[liveUser.uid,other].sort(),sender:liveUser.uid,
      text:"📷 Photo",kind:"photo",photo:url,timerSec:sec,viewedAt:0,deleted:false,
      clientMsgId:clientMsgId,clientTs:Date.now(),ts:FV.serverTimestamp()});
    _vb.update(db.collection("bondhu_users").doc(liveUser.uid),{msgUsed:FV.increment(1)});
    _vb.commit().then(function(){
      db.collection("bondhu_matches").doc(mid)
        .update({lastText:"📷 Photo",lastTs:FV.serverTimestamp()}).catch(function(){});
    }).catch(function(e){
      profile.msgUsed=Math.max(0,(profile.msgUsed||1)-1);syncMsgCounter();
      matches[other].msgs=matches[other].msgs.filter(function(m){return m._temp!==clientMsgId;});
      if(currentChat===other)renderChat();
      toast("⚠️ "+friendlyErr(e)+" ("+((e&&e.code)||"error")+")");});
  });
};
function vanishDelete(msg){
  msg.deleted=true;var photo=msg.photo;msg.photo="";
  if(isLive()&&msg.id){
    db.collection("bondhu_messages").doc(msg.id)
      .update({deleted:true,photo:""}).catch(function(){});
  }
  if(currentChat&&typeof renderChat==="function")renderChat();
}
window.bmViewVanish=function(idx){
  var m=matches[currentChat]; if(!m)return; var msg=m.msgs[idx];
  if(!msg||msg.deleted||!msg.photo)return;
  vanishCSS();
  if(isLive()&&msg.id&&!msg.viewedAt){
    msg.viewedAt=Date.now();
    db.collection("bondhu_messages").doc(msg.id)
      .update({viewedAt:msg.viewedAt}).catch(function(){});
  }
  _vanishMsg=msg;
  var sec=msg.timerSec||10,left=sec;
  var v=document.createElement("div");v.id="vanishViewer";
  v.innerHTML='<div id="vanishBar"></div><button id="vanishClose" onclick="bmCloseVanish()">✕</button>'
    +'<button onclick="bmReportVanishCurrent()" style="position:absolute;bottom:22px;left:50%;transform:translateX(-50%);z-index:2;border:0;border-radius:99px;padding:12px 20px;font-weight:900;background:#ffe0e7;color:#c21847;cursor:pointer">⚠️ '
    +L3("Report this photo","এই ছবি রিপোর্ট করুন","Is photo ko report karo")+'</button>'
    +'<div id="vanishCount">⏱ '+left+'s</div><img src="'+escHtml(msg.photo)+'">';
  document.body.appendChild(v);
  requestAnimationFrame(function(){var bar=$id("vanishBar");
    if(bar){bar.style.transitionDuration=sec+"s";bar.style.width="0%";}});
  toast("⚠️ "+L3("Screenshot cannot be stopped — photo deletes after timer",
    "স্ক্রিনশট আটকানো যায় না — টাইমার শেষে ছবি ডিলিট হবে",
    "Screenshot rokna mumkin nahi — timer ke baad delete"));
  clearInterval(_vanishTimer);
  _vanishTimer=setInterval(function(){left--;
    var c=$id("vanishCount");if(c)c.textContent="⏱ "+Math.max(left,0)+"s";
    if(left<=0)bmCloseVanish();
  },1000);
};
window.bmReportVanish=function(idx){
  var m=matches[currentChat];if(!m)return;var msg=m.msgs[idx];
  if(!msg||msg.from==="me"||msg.reported)return;
  msg.reported=true;
  var other=currentChat;
  function done(){
    toast(L3("⚠️ Reported. Admin will check the sender — the photo was NOT sent to admin.",
      "⚠️ রিপোর্ট হয়েছে। অ্যাডমিন পাঠানো ব্যক্তিকে দেখবে — ছবি অ্যাডমিনের কাছে যায়নি।",
      "⚠️ Report ho gaya. Admin sender ko check karega — photo admin ko nahi gayi."));
    vanishDelete(msg);
  }
  if(!isLive()){done();return;}
  /* metadata only: kind + messageId + sender. No photo, no text. */
  db.collection("bondhu_reports").doc(reportDocId(other,"timer_photo")).set({
    against:other,by:liveUser.uid,byName:(profile&&profile.name)||"User",
    kind:"timer_photo",messageId:msg.id||"",
    reason:"Timer photo report",status:"open",
    ts:firebase.firestore.FieldValue.serverTimestamp()
  }).then(done).catch(function(e){msg.reported=false;toast("⚠️ "+friendlyErr(e));});
};
window.bmReportVanishCurrent=function(){
  if(!_vanishMsg)return;
  var m=matches[currentChat];if(!m)return;
  var idx=m.msgs.indexOf(_vanishMsg);
  clearInterval(_vanishTimer);
  var v=$id("vanishViewer");if(v)v.remove();
  _vanishMsg=null;
  if(idx>-1)window.bmReportVanish(idx);
};
window.bmCloseVanish=function(){
  clearInterval(_vanishTimer);
  var v=$id("vanishViewer");if(v)v.remove();
  if(_vanishMsg){var msg=_vanishMsg;_vanishMsg=null;vanishDelete(msg);}
};
document.addEventListener("visibilitychange",function(){
  if(document.hidden&&_vanishMsg)bmCloseVanish();
});

setupAuthUI();
})();
