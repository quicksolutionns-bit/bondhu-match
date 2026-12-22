/* Fantasy BD service worker: app shell cache + notifications.
   NOTE: real push when the app is fully closed needs FCM (server +
   VAPID key). The 'push' handler below is ready for that payload. */
var CACHE="fantasy-bd-v13";
var SHELL=["/","/index.html","/manifest.json","/icon-192.png","/icon-512.png","/icon-maskable-512.png","/apple-touch-icon.png","/og-image.png","/admin.html","/admin-manifest.json","/admin-pwa.js","/admin-icon-192.png","/admin-icon-512.png","/admin-icon-maskable-512.png","/admin-apple-touch-icon.png"];
self.addEventListener("install",function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(SHELL);}).then(function(){return self.skipWaiting();}));
});
self.addEventListener("activate",function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){return k!==CACHE;}).map(function(k){return caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener("fetch",function(e){
  var req=e.request;
  if(req.method!=="GET")return;
  var url=new URL(req.url);
  if(url.origin!==self.location.origin)return; /* Firebase/ads: network only */
  if(url.pathname.indexOf("/api/")===0||url.pathname==="/share"||url.pathname==="/share-img")return;
  if(req.mode==="navigate"||url.pathname==="/"||url.pathname==="/index.html"
     ||url.pathname==="/live.js"||url.pathname==="/live.css"
     ||url.pathname==="/config.js"||url.pathname==="/pwa.js"
     ||url.pathname==="/admin.html"||url.pathname==="/admin-pwa.js"){
    /* app code network-first: purono cached live.js diye feed atke thakbe na */
    /* network-first so new deploys show, cache fallback offline */
    e.respondWith(fetch(req).then(function(r){
      if(r&&r.ok){var copy=r.clone();caches.open(CACHE).then(function(c){c.put(req,copy);});}
      return r;
    }).catch(function(){
      /* offline: page hole index, code file hole nijer cached copy —
         live.js er bodle index.html dile app bhenge jeto */
      if(url.pathname==="/admin.html")return caches.match("/admin.html");
      if(req.mode==="navigate"||url.pathname==="/"||url.pathname==="/index.html")
        return caches.match("/index.html");
      return caches.match(req);
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function(hit){
    var net=fetch(req).then(function(r){
      if(r&&r.ok){var copy=r.clone();caches.open(CACHE).then(function(c){c.put(req,copy);});}
      return r;
    }).catch(function(){return hit;});
    return hit||net;
  }));
});
function showNotif(title,body,url,tag){
  return self.registration.showNotification(title||"Fantasy BD 💘",{
    body:body||"",icon:"/icon-192.png",badge:"/icon-192.png",
    tag:tag||"fantasy-bd",renotify:true,
    data:{url:url||"/?source=pwa"}
  });
}
self.addEventListener("message",function(e){
  var d=e.data||{};
  if(d.type==="SHOW_NOTIFICATION")e.waitUntil(showNotif(d.title,d.body,d.url,d.tag));
});
/* Ready for FCM/Web Push payloads once a server sends them. */
self.addEventListener("push",function(e){
  var d={};
  try{d=e.data?e.data.json():{};}catch(err){d={body:e.data?e.data.text():""};}
  var n=d.notification||d;
  e.waitUntil(showNotif(n.title,n.body,(d.data&&d.data.url)||n.url,d.tag));
});
self.addEventListener("notificationclick",function(e){
  e.notification.close();
  var url=(e.notification.data&&e.notification.data.url)||"/?source=pwa";
  e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(function(list){
    for(var i=0;i<list.length;i++){
      if("focus" in list[i]){list[i].postMessage({type:"NOTIF_CLICK",url:url});return list[i].focus();}
    }
    return clients.openWindow(url);
  }));
});
