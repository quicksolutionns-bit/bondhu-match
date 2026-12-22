/* BondhuMatch share landing: crawlers (Facebook/WhatsApp/Telegram) get
   big-image Open Graph tags for THIS post; humans are sent into the app
   at /?post=ID. Post title/text/photo arrive as query params from the
   sharer's app (Firestore posts are signed-in only, so a crawler cannot
   read them directly). Photo must be a public https URL (e.g. Cloudinary);
   data-URL photos fall back to the BondhuMatch banner. */
const SITE = "https://bondhu-match.vercel.app";
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function clean(s,max){return String(s||"").replace(/[\u0000-\u001f<>]/g," ").trim().slice(0,max);}
module.exports = (req,res)=>{
  const q = req.query || {};
  const post = clean(q.post,80).replace(/[^A-Za-z0-9_-]/g,"");
  const profile = clean(q.profile,80).replace(/[^A-Za-z0-9_-]/g,"");
  const title = clean(q.t,90) || "BondhuMatch — 18+ Dating & Social";
  const desc = clean(q.d,180) || "Milo, match karo, chat karo 💘 BondhuMatch e post dekho, match koro, message koro. 18+ only.";
  let img = clean(q.img,600);
  if(!/^https:\/\/[^\s"'<>]+$/i.test(img)) img = SITE + "/og-image.png";
  const dest = SITE + "/?" + (post ? "post="+encodeURIComponent(post)
    : profile ? "profile="+encodeURIComponent(profile) : "");
  const self = SITE + "/share?" + new URLSearchParams(
    Object.fromEntries(Object.entries({post,profile,t:title,d:desc,img:img===SITE+"/og-image.png"?"":img})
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
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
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
