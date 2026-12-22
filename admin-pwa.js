/* Fantasy BD Admin — alada PWA install (main app theke alada) */
(function(){
  "use strict";
  var KEY="bmAdminInstalled";
  function installed(){
    try{if(localStorage.getItem(KEY)==="1")return true;}catch(e){}
    if(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)return true;
    if(window.navigator.standalone)return true;
    return false;
  }
  function mark(){try{localStorage.setItem(KEY,"1");}catch(e){} hideAll();}
  if("serviceWorker" in navigator){
    window.addEventListener("load",function(){
      navigator.serviceWorker.register("/sw.js").catch(function(){});
    });
  }
  var deferred=null, btn=null, pop=null;
  function hideAll(){if(btn)btn.style.display="none";if(pop)pop.style.display="none";}
  function isIOS(){return /iphone|ipad|ipod/i.test(navigator.userAgent);}
  function showBtn(){
    if(installed()||btn)return;
    btn=document.createElement("button");
    btn.id="adminInstallBtn";
    btn.textContent="📲 Admin App Install";
    btn.style.cssText="position:fixed;right:16px;bottom:16px;z-index:9999;border:0;border-radius:99px;padding:14px 20px;font-weight:900;font-size:15px;color:#fff;background:linear-gradient(135deg,#4a1030,#e8365d);box-shadow:0 10px 28px rgba(74,16,48,.4);cursor:pointer";
    btn.onclick=install;
    document.body.appendChild(btn);
  }
  function showPop(){
    if(installed()||pop||sessionStorage.getItem("bmAdminPopOff")==="1")return;
    pop=document.createElement("div");
    pop.style.cssText="position:fixed;inset:0;z-index:10000;background:rgba(26,10,46,.55);display:flex;align-items:center;justify-content:center;padding:20px";
    var ios=isIOS()&&!deferred;
    pop.innerHTML='<div style="background:#fff;border-radius:24px;max-width:380px;width:100%;padding:26px;text-align:center;font-family:system-ui,sans-serif">'
      +'<img src="/admin-icon-192.png" style="width:84px;height:84px;border-radius:20px">'
      +'<h2 style="margin:12px 0 6px;color:#2b1220">Fantasy BD Admin</h2>'
      +'<p style="color:#7d6470;line-height:1.55;margin:0 0 18px">'
      +(ios?"Share button chap diye <b>Add to Home Screen</b> select koro — admin panel alada app hoye jabe."
           :"Admin panel ta phone e alada app hishebe install koro — main Fantasy BD app theke alada thakbe.")
      +'</p>'
      +(ios?'<button id="adminPopDone" style="width:100%;border:0;border-radius:14px;padding:14px;font-weight:900;font-size:15px;color:#fff;background:linear-gradient(135deg,#4a1030,#e8365d);cursor:pointer">✅ Install korechi</button>'
           :'<button id="adminPopInstall" style="width:100%;border:0;border-radius:14px;padding:14px;font-weight:900;font-size:15px;color:#fff;background:linear-gradient(135deg,#4a1030,#e8365d);cursor:pointer">📲 Install Admin App</button>')
      +'<button id="adminPopLater" style="width:100%;border:0;border-radius:14px;padding:12px;margin-top:9px;font-weight:800;font-size:14px;color:#c21847;background:#fdeef3;cursor:pointer">Pore</button></div>';
    document.body.appendChild(pop);
    var later=document.getElementById("adminPopLater");
    later.onclick=function(){sessionStorage.setItem("bmAdminPopOff","1");pop.style.display="none";};
    var ib=document.getElementById("adminPopInstall");
    if(ib)ib.onclick=install;
    var dn=document.getElementById("adminPopDone");
    if(dn)dn.onclick=mark;
  }
  function install(){
    if(!deferred){showPop();return;}
    deferred.prompt();
    deferred.userChoice.then(function(c){
      if(c&&c.outcome==="accepted")mark();
      deferred=null;
    }).catch(function(){});
  }
  window.addEventListener("beforeinstallprompt",function(e){
    e.preventDefault();deferred=e;
    if(!installed()){showBtn();setTimeout(showPop,1200);}
  });
  window.addEventListener("appinstalled",mark);
  document.addEventListener("DOMContentLoaded",function(){
    if(installed()){mark();return;}
    showBtn();
    if(isIOS())setTimeout(showPop,1500);
  });
})();
