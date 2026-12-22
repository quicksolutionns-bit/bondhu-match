/* Fantasy BD share landing: crawlers (Facebook/WhatsApp/Telegram) get
   big-image Open Graph tags for THIS post; humans are sent into the app
   at /?post=ID.
   og:image priority:
   1. img= public https photo (Cloudinary) — that photo itself.
   2. doc= bondhu_share card id — /share-img serves the actual post
      photo stored there (post photos are data-URLs in Firestore when
      Cloudinary is not configured, and crawlers cannot read those).
   3. Fantasy BD landing banner (text-only post / old links). */
const SITE = "https://bondhu-match.vercel.app";
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function clean(s,max){return String(s||"").replace(/[\u0000-\u001f<>]/g," ").trim().slice(0,max);}
async function jpegDims(doc){
  try{
    const r=await fetch("https://firestore.googleapis.com/v1/projects/ns-it-student-platform/databases/(default)/documents/bondhu_share/"+encodeURIComponent(doc));
    if(!r.ok)return null; const j=await r.json();
    const img=j&&j.fields&&j.fields.img&&j.fields.img.stringValue||"";
    const m=/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(img); if(!m)return null;
    const b=Buffer.from(m[2],"base64");
    if(m[1]==="png"&&b.length>24)return{w:b.readUInt32BE(16),h:b.readUInt32BE(20),type:"image/png"};
    let i=2; while(i+9<b.length){ if(b[i]!==0xFF){i++;continue;} const mk=b[i+1];
      if(mk>=0xC0&&mk<=0xCF&&mk!==0xC4&&mk!==0xC8&&mk!==0xCC)
        return{h:b.readUInt16BE(i+5),w:b.readUInt16BE(i+7),type:"image/jpeg"};
      i+=2+b.readUInt16BE(i+2); }
  }catch(e){} return null;
}
module.exports = async (req,res)=>{
  const q = req.query || {};
  const post = clean(q.post,80).replace(/[^A-Za-z0-9_-]/g,"");
  const profile = clean(q.profile,80).replace(/[^A-Za-z0-9_-]/g,"");
  const doc = /^[A-Za-z0-9_-]{3,200}$/.test(String(q.doc||"")) ? String(q.doc) : "";
  const title = clean(q.t,90) || "Fantasy BD — 18+ Dating & Social";
  const desc = clean(q.d,180) || "Milo, match karo, chat karo 💘 Fantasy BD e post dekho, match koro, message koro. 18+ only.";
  let img = clean(q.img,600);
  const httpsImg = /^https:\/\/[^\s"'<>]+$/i.test(img) ? img : "";
  let imgType = "", imgDims = "";
  const v = /^[0-9]{6,20}$/.test(String(q.v||"")) ? String(q.v) : String(Date.now());
  if (httpsImg) {
    img = httpsImg;
  } else if (doc) {
    img = SITE + "/share-img?doc=" + encodeURIComponent(doc) + "&v=" + v;
    const dims = await jpegDims(doc);
    imgType = '<meta property="og:image:type" content="'+(dims?dims.type:"image/jpeg")+'">';
    if(dims&&dims.w&&dims.h) imgDims = '<meta property="og:image:width" content="'+dims.w+'">\n'
      + '<meta property="og:image:height" content="'+dims.h+'">';
  } else {
    img = SITE + "/og-image.png?v=" + v;
    imgType = '<meta property="og:image:type" content="image/png">';
    imgDims = '<meta property="og:image:width" content="1200">\n'
            + '<meta property="og:image:height" content="630">';
  }
  /* guest gate er jonno doc/t/d/img o app e pathano hoy — logged-out
     visitor oi post tai dekhbe, porer picture locked thakbe */
  const destQ = new URLSearchParams(Object.fromEntries(Object.entries(
    post ? {post,doc,t:title,d:desc,img:httpsImg}
         : profile ? {profile,doc,t:title,d:desc,img:httpsImg} : {})
    .filter(([,x])=>x)));
  const dest = SITE + "/?" + destQ.toString();
  const self = SITE + "/share?" + new URLSearchParams(
    Object.fromEntries(Object.entries({post,profile,doc,t:title,d:desc,img:httpsImg,v})
      .filter(([,x])=>x))).toString();
  res.setHeader("Content-Type","text/html; charset=utf-8");
  const ua=String((req.headers&&req.headers["user-agent"])||"");
  const isBot=/bot|crawler|spider|facebookexternalhit|whatsapp|telegram|twitter|slack|discord|linkedin|preview/i.test(ua);
  res.setHeader("Cache-Control","public, max-age=0, must-revalidate");
  res.status(200).send(`<!doctype html><html lang="bn"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Fantasy BD">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(self)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:secure_url" content="${esc(img)}">
<meta property="og:image:alt" content="${esc(title)}">
${imgType}
${imgDims}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
${isBot?"":'<meta http-equiv="refresh" content="0;url='+esc(dest)+'">'}
</head><body style="font-family:sans-serif;background:#4a1030;color:#fff;text-align:center;padding:40px">
<h1>💘 Fantasy BD</h1><p>${esc(desc)}</p>
<p><a style="color:#ffb3c6;font-size:20px" href="${esc(dest)}">Fantasy BD e post ta dekho →</a></p>
${isBot?"":"<script>location.replace("+JSON.stringify(dest)+");</"+"script>"}
</body></html>`);
};
