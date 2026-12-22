/* BondhuMatch share landing: crawlers (Facebook/WhatsApp/Telegram) get
   big-image Open Graph tags for THIS post; humans are sent into the app
   at /?post=ID.
   og:image priority:
   1. img= public https photo (Cloudinary) — that photo itself.
   2. doc= bondhu_share card id — /share-img serves the actual post
      photo stored there (post photos are data-URLs in Firestore when
      Cloudinary is not configured, and crawlers cannot read those).
   3. BondhuMatch landing banner (text-only post / old links). */
const SITE = "https://bondhu-match.vercel.app";
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function clean(s,max){return String(s||"").replace(/[\u0000-\u001f<>]/g," ").trim().slice(0,max);}
module.exports = (req,res)=>{
  const q = req.query || {};
  const post = clean(q.post,80).replace(/[^A-Za-z0-9_-]/g,"");
  const profile = clean(q.profile,80).replace(/[^A-Za-z0-9_-]/g,"");
  const doc = /^[A-Za-z0-9_-]{3,200}$/.test(String(q.doc||"")) ? String(q.doc) : "";
  const title = clean(q.t,90) || "BondhuMatch — 18+ Dating & Social";
  const desc = clean(q.d,180) || "Milo, match karo, chat karo 💘 BondhuMatch e post dekho, match koro, message koro. 18+ only.";
  let img = clean(q.img,600);
  const httpsImg = /^https:\/\/[^\s"'<>]+$/i.test(img) ? img : "";
  let imgType = "", imgDims = "";
  if (httpsImg) {
    img = httpsImg;
  } else if (doc) {
    img = SITE + "/share-img?doc=" + encodeURIComponent(doc);
    imgType = '<meta property="og:image:type" content="image/jpeg">';
  } else {
    img = SITE + "/og-image.png";
    imgType = '<meta property="og:image:type" content="image/png">';
    imgDims = '<meta property="og:image:width" content="1200">\n'
            + '<meta property="og:image:height" content="630">';
  }
  const dest = SITE + "/?" + (post ? "post="+encodeURIComponent(post)
    : profile ? "profile="+encodeURIComponent(profile) : "");
  const self = SITE + "/share?" + new URLSearchParams(
    Object.fromEntries(Object.entries({post,profile,doc,t:title,d:desc,img:httpsImg})
      .filter(([,v])=>v))).toString();
  res.setHeader("Content-Type","text/html; charset=utf-8");
  res.setHeader("Cache-Control","public, max-age=300");
  res.status(200).send(`<!doctype html><html lang="bn"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="BondhuMatch">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(self)}">
<meta property="og:image" content="${esc(img)}">
${imgType}
${imgDims}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0;url=${esc(dest)}">
</head><body style="font-family:sans-serif;background:#4a1030;color:#fff;text-align:center;padding:40px">
<h1>💘 BondhuMatch</h1><p>${esc(desc)}</p>
<p><a style="color:#ffb3c6;font-size:20px" href="${esc(dest)}">BondhuMatch e post ta dekho →</a></p>
<script>location.replace(${JSON.stringify(dest)});</script>
</body></html>`);
};
