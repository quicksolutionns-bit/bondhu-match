/* Fantasy BD PWA: install popup + browser notifications.
   Honest limit: notifications fire while the app/tab is open or in
   background (Firestore listener -> service worker). Fully-closed
   push needs FCM server + VAPID key (sw.js push handler is ready). */
(function(){
"use strict";
var deferredPrompt=null, swReg=null, shown=false, waiting=false, dismissedThisVisit=false;
function L3(en,bn,hi){return (typeof L==="function")?L(en,bn,hi):en;}
function cfg(){var b=(typeof BM!=="undefined")?BM:{};
  return {install:b.pwaInstallOn!==false,notif:b.browserNotifOn!==false};}
function isStandalone(){
  try{
    return window.matchMedia("(display-mode: standalone)").matches
      ||window.matchMedia("(display-mode: fullscreen)").matches
      ||window.matchMedia("(display-mode: minimal-ui)").matches
      ||window.matchMedia("(display-mode: window-controls-overlay)").matches
      ||window.navigator.standalone===true;
  }catch(e){return window.navigator.standalone===true;}
}
/* Install hole popup PERMANENT off: appinstalled / accepted / standalone
   (home-screen theke khula) — jekono ekta holei bmInstalled=1 boshe jay,
   pore browser tab e khulleo popup ar asbe na. Shudhu site data clear
   korle flag jabe. */
function markInstalled(){
  try{localStorage.setItem("bmInstalled","1");
      localStorage.removeItem("bmInstallDismiss");}catch(e){}
  deferredPrompt=null;hidePopup();renderPwaCard();
}
function installed(){
  if(isStandalone()){markInstalledFlagOnly();return true;}
  try{return localStorage.getItem("bmInstalled")==="1";}catch(e){return false;}
}
function markInstalledFlagOnly(){
  try{if(localStorage.getItem("bmInstalled")!=="1")
    localStorage.setItem("bmInstalled","1");}catch(e){}
}
/* Chrome: age thekei install kora thakle dhora (related apps API) */
function checkRelatedApps(){
  if(!navigator.getInstalledRelatedApps)return;
  navigator.getInstalledRelatedApps().then(function(apps){
    if(apps&&apps.length)markInstalled();
  }).catch(function(){});
}
function isIOS(){return /iphone|ipad|ipod/i.test(navigator.userAgent);}
function dismissed(){
  /* Install na kora porjonto PROTI visit e popup asbe — Later chaple
     shudhu ei visit er jonno hide, porer visit e abar. Install hole
     bmInstalled diye permanent off (installed() check). */
  return dismissedThisVisit;
}
function appOpen(){
  var app=document.getElementById("appWrap");
  return !!(app&&!app.classList.contains("hidden"));
}

/* ---------- service worker ---------- */
if("serviceWorker" in navigator){
  window.addEventListener("load",function(){
    navigator.serviceWorker.register("/sw.js").then(function(r){swReg=r;}).catch(function(){});
  });
  navigator.serviceWorker.addEventListener("message",function(e){
    var d=e.data||{};
    if(d.type==="NOTIF_CLICK"&&d.url){
      try{
        var u=new URL(d.url,location.origin),v=u.searchParams.get("view");
        var post=u.searchParams.get("post");
        if(post&&typeof window.bmOpenPost==="function")window.bmOpenPost(post);
        else if(v&&typeof go==="function")go(v);
        else if(post&&typeof go==="function")go("feed");
      }catch(err){}
    }
  });
}

/* ---------- install popup ---------- */
window.addEventListener("beforeinstallprompt",function(e){
  e.preventDefault();deferredPrompt=e;maybeShow();
});
window.addEventListener("appinstalled",function(){
  markInstalled();
  if(typeof toast==="function")toast(L3("Fantasy BD installed 🎉","Fantasy BD ইনস্টল হয়েছে 🎉","Fantasy BD install ho gaya 🎉"));
  maybeNotifAsk();
});
function popupEl(){
  var el=document.getElementById("pwaPopup");
  if(el)return el;
  el=document.createElement("div");el.id="pwaPopup";
  el.style.cssText="position:fixed;left:12px;right:12px;bottom:86px;z-index:9999;max-width:456px;margin:0 auto;"
    +"background:var(--card,#fff);color:var(--ink,#2b1220);border:1px solid var(--line,#f0dde6);border-radius:20px;"
    +"box-shadow:0 18px 50px rgba(74,16,48,.28);padding:14px;display:none";
  document.body.appendChild(el);return el;
}
function hidePopup(){var el=document.getElementById("pwaPopup");if(el)el.style.display="none";}
window.bmPwaDismiss=function(){
  hidePopup();
  dismissedThisVisit=true; /* ei visit e ar na, porer visit e abar asbe */
  try{localStorage.removeItem("bmInstallDismiss");}catch(e){}
};
window.bmPwaInstalled=function(){markInstalled();};
window.bmPwaHide=function(){hidePopup();};
window.bmPwaInstall=function(){
  if(installed()){hidePopup();return;}
  if(deferredPrompt){
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function(c){
      deferredPrompt=null;
      if(c&&c.outcome==="accepted")markInstalled();else window.bmPwaDismiss();
    }).catch(function(){});
  }else if(isIOS()){
    showPopup(true);
  }else if(typeof toast==="function"){
    toast(L3("Browser menu (⋮) → Install app / Add to Home screen",
      "ব্রাউজার মেনু (⋮) → Install app / Add to Home screen",
      "Browser menu (⋮) → Install app"));
  }
};
function showPopup(iosHelp){
  if(shown&&!iosHelp)return;shown=true;
  var el=popupEl();
  el.innerHTML='<div style="display:flex;gap:12px;align-items:center">'
    +'<img src="/icon-192.png" alt="" style="width:52px;height:52px;border-radius:14px;flex:none">'
    +'<div style="flex:1;min-width:0"><b style="font-size:16px">📲 '
    +L3("Install Fantasy BD","Fantasy BD ইনস্টল করুন","Fantasy BD install karo")+'</b>'
    +'<div style="font-size:13px;opacity:.75">'
    +(iosHelp
      ?L3("Tap Share ⬆️ below, then “Add to Home Screen”.","নিচে Share ⬆️ চাপুন, তারপর “Add to Home Screen”।","Share ⬆️ dabao, phir “Add to Home Screen”.")
      :L3("Phone e app er moto rakho — new post/message notification pao.",
          "ফোনে অ্যাপের মতো রাখুন — নতুন পোস্ট/মেসেজের নোটিফিকেশন পান।",
          "Phone mein app jaisa rakho — naye post/message notification pao."))
    +'</div></div>'
    +'<button onclick="bmPwaDismiss()" aria-label="Close" style="font-size:18px;opacity:.6">✕</button></div>'
    +(iosHelp?'<div style="display:flex;gap:8px;margin-top:12px">'
      +'<button onclick="bmPwaInstalled()" style="flex:1;background:linear-gradient(135deg,#e8365d,#a4134c);color:#fff;'
      +'font-weight:800;border-radius:14px;padding:12px">✅ '
      +L3("I installed it","ইনস্টল করেছি","Install kar liya")+'</button>'
      +'<button onclick="bmPwaDismiss()" style="flex:1;background:var(--soft,#fdeef3);font-weight:700;border-radius:14px;padding:12px">'
      +L3("Later","পরে","Baad mein")+'</button></div>'
      :'<div style="display:flex;gap:8px;margin-top:12px">'
      +'<button onclick="bmPwaInstall()" style="flex:1;background:linear-gradient(135deg,#e8365d,#a4134c);color:#fff;'
      +'font-weight:800;border-radius:14px;padding:12px">📲 '
      +L3("Install now","এখনই ইনস্টল","Abhi install")+'</button>'
      +'<button onclick="bmPwaDismiss()" style="flex:1;background:var(--soft,#fdeef3);font-weight:700;border-radius:14px;padding:12px">'
      +L3("Later","পরে","Baad mein")+'</button></div>');
  el.style.display="block";
}
function maybeShow(){
  if(shown||waiting)return;
  if(!cfg().install||installed()||dismissed())return;
  if(!deferredPrompt&&!isIOS())return;
  /* login/feed kholar por dekhao, auth page e na; show er muhurte
     abar check — er moddhe install/dismiss/settings-off hole na */
  waiting=true;
  var iv=setInterval(function(){
    if(installed()||dismissed()||!cfg().install){
      clearInterval(iv);waiting=false;return;}
    if(appOpen()){
      clearInterval(iv);
      setTimeout(function(){
        waiting=false;
        if(cfg().install&&!installed()&&!dismissed()&&appOpen()
           &&(deferredPrompt||isIOS()))showPopup(isIOS()&&!deferredPrompt);
      },2500);
    }
  },700);
  setTimeout(function(){clearInterval(iv);waiting=false;},10*60*1000);
}
checkRelatedApps();
if(installed())hidePopup();else if(isIOS())maybeShow();

/* ---------- notifications ---------- */
function notifSupported(){return "Notification" in window;}
window.bmNotifPermission=function(){return notifSupported()?Notification.permission:"unsupported";};
window.bmEnableNotifications=function(){
  if(!notifSupported()){
    if(typeof toast==="function")toast(L3("This browser does not support notifications",
      "এই ব্রাউজারে নোটিফিকেশন নেই","Is browser mein notification nahi"));
    return Promise.resolve("unsupported");
  }
  return Notification.requestPermission().then(function(p){
    if(p==="granted"){
      window.bmPwaNotify("Fantasy BD 💘",
        L3("Notifications on! New post/message alert paba.",
           "নোটিফিকেশন চালু! নতুন পোস্ট/মেসেজের অ্যালার্ট পাবেন।",
           "Notification on! Naye post/message alert milega."),
        "/?source=pwa","welcome");
    }else if(typeof toast==="function"){
      toast(L3("Notification permission not given","নোটিফিকেশন পারমিশন দেওয়া হয়নি","Notification permission nahi di"));
    }
    renderPwaCard();
    return p;
  }).catch(function(){return "denied";});
};
window.bmPwaNotify=function(title,body,url,tag){
  if(!cfg().notif||!notifSupported()||Notification.permission!=="granted")return;
  /* app shamne khola thakle duplicate notification na */
  if(document.visibilityState==="visible"&&document.hasFocus())return;
  var opts={body:body||"",icon:"/icon-192.png",badge:"/icon-192.png",
    tag:tag||"fantasy-bd",renotify:true,data:{url:url||"/?source=pwa"}};
  if(swReg&&swReg.showNotification){swReg.showNotification(title,opts).catch(function(){});}
  else if(navigator.serviceWorker&&navigator.serviceWorker.ready){
    navigator.serviceWorker.ready.then(function(r){r.showNotification(title,opts);}).catch(function(){});
  }else{
    try{var n=new Notification(title,opts);
      n.onclick=function(){window.focus();n.close();};}catch(e){}
  }
};
function maybeNotifAsk(){
  if(!cfg().notif||!notifSupported()||Notification.permission!=="default")return;
  setTimeout(function(){
    if(!appOpen())return;
    var cur=document.getElementById("pwaPopup");
    if(cur&&cur.style.display!=="none")return; /* install popup thakle clash na */
    var el=popupEl();
    el.innerHTML='<div style="display:flex;gap:12px;align-items:center">'
      +'<div style="font-size:34px">🔔</div><div style="flex:1">'
      +'<b>'+L3("Turn on notifications?","নোটিফিকেশন চালু করবেন?","Notification on karo?")+'</b>'
      +'<div style="font-size:13px;opacity:.75">'
      +L3("New post (max 15/day), message and match alert.",
          "নতুন পোস্ট (দিনে সর্বোচ্চ ১৫টা), মেসেজ ও ম্যাচের অ্যালার্ট।",
          "Naya post (din mein max 15), message aur match alert.")+'</div></div></div>'
      +'<div style="display:flex;gap:8px;margin-top:12px">'
      +'<button onclick="bmEnableNotifications();bmPwaHide()" style="flex:1;background:linear-gradient(135deg,#e8365d,#a4134c);color:#fff;font-weight:800;border-radius:14px;padding:12px">🔔 '
      +L3("Turn on","চালু করুন","On karo")+'</button>'
      +'<button onclick="bmPwaHide()" style="flex:1;background:var(--soft,#fdeef3);font-weight:700;border-radius:14px;padding:12px">'
      +L3("Later","পরে","Baad mein")+'</button></div>';
    el.style.display="block";
  },1500);
}
/* login er por ekbar notification ask (install popup er sathe clash na kore) */
var askIv=setInterval(function(){
  if(appOpen()){
    clearInterval(askIv);
    setTimeout(function(){
      var el=document.getElementById("pwaPopup");
      if(!el||el.style.display==="none")maybeNotifAsk();
    },9000);
  }
},700);
setTimeout(function(){clearInterval(askIv);},10*60*1000);

/* ---------- profile card: install + notification status ---------- */
function renderPwaCard(){
  var host=document.getElementById("privacyBox");
  if(!host)return;
  var card=document.getElementById("pwaCard");
  if(!card){card=document.createElement("div");card.id="pwaCard";
    host.parentNode.insertBefore(card,host.nextSibling);}
  var perm=window.bmNotifPermission();
  var _key=perm+"|"+(installed()?"1":"0")+"|"+(typeof lang!=="undefined"?lang:"");
  if(card&&card._bmKey===_key)return;
  var notifBtn=perm==="granted"
    ?'<span style="color:#12b76a;font-weight:800">🔔 '+L3("Notifications ON","নোটিফিকেশন চালু","Notification ON")+'</span>'
    :(perm==="denied"
      ?'<span style="opacity:.7">🔕 '+L3("Notifications blocked — browser settings theke allow koro",
          "নোটিফিকেশন বন্ধ — ব্রাউজার সেটিংস থেকে allow করুন","Notification blocked — browser settings se allow karo")+'</span>'
      :'<button class="btn ghost" onclick="bmEnableNotifications()">🔔 '
        +L3("Turn on notifications","নোটিফিকেশন চালু করুন","Notification on karo")+'</button>');
  var installBtn=installed()
    ?'<span style="color:#12b76a;font-weight:800">📲 '+L3("App installed","অ্যাপ ইনস্টল করা","App installed")+'</span>'
    :'<button class="btn ghost" onclick="bmPwaInstall()">📲 '
      +L3("Install Fantasy BD app","Fantasy BD অ্যাপ ইনস্টল","Fantasy BD app install")+'</button>';
  card.innerHTML='<div style="background:var(--card,#fff);border:1px solid var(--line,#f0dde6);border-radius:18px;padding:14px;margin:12px 0">'
    +'<b>📲 '+L3("App & notifications","অ্যাপ ও নোটিফিকেশন","App aur notification")+'</b>'
    +'<p style="font-size:13px;opacity:.75;margin:6px 0 10px">'
    +L3("Install korle phone er home screen theke khulbe. App open/background e thakle new message/post notification asbe.",
        "ইনস্টল করলে ফোনের হোম স্ক্রিন থেকে খুলবে। অ্যাপ খোলা/ব্যাকগ্রাউন্ডে থাকলে নতুন মেসেজ/পোস্টের নোটিফিকেশন আসবে।",
        "Install karne par home screen se khulega. App open/background mein ho to naye message/post notification aayega.")
    +'</p><div style="display:grid;gap:8px">'+installBtn+notifBtn+'</div></div>';
  card._bmKey=_key;
}
window.bmPwaSettingsChanged=function(){
  if(!cfg().install||installed())hidePopup();else maybeShow();
  renderPwaCard();
};
setInterval(renderPwaCard,2500);
setTimeout(renderPwaCard,800);
})();
