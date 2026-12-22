/* BondhuMatch share picture: serves the actual POST photo as a real
   image file for og:image, so Facebook/WhatsApp/Telegram previews show
   the shared post's picture instead of the site landing banner.
   Post photos are data-URLs in Firestore (no Cloudinary configured),
   so on share the app copies title/desc/photo into a public
   bondhu_share/{doc} card; this endpoint reads that one card through
   the Firestore REST API (rules: get = public, list = admin only)
   and returns the decoded JPEG/PNG/WebP bytes.
   Missing/invalid card -> redirect to the BondhuMatch banner. */
const SITE = "https://bondhu-match.vercel.app";
const PROJECT = "ns-it-student-platform";
function banner(res){
  res.writeHead(302, { Location: SITE + "/og-image.png",
    "Cache-Control": "public, max-age=300" });
  res.end();
}
module.exports = async (req, res) => {
  try {
    const doc = String((req.query || {}).doc || "");
    if (!/^[A-Za-z0-9_-]{3,200}$/.test(doc)) return banner(res);
    const url = "https://firestore.googleapis.com/v1/projects/" + PROJECT
      + "/databases/(default)/documents/bondhu_share/"
      + encodeURIComponent(doc);
    const r = await fetch(url);
    if (!r.ok) return banner(res);
    const j = await r.json();
    const img = j && j.fields && j.fields.img && j.fields.img.stringValue;
    if (!img) return banner(res);
    if (/^https:\/\/[^\s"'<>]+$/i.test(img)) {
      res.writeHead(302, { Location: img,
        "Cache-Control": "public, max-age=86400" });
      return res.end();
    }
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/
      .exec(img);
    if (!m) return banner(res);
    const buf = Buffer.from(m[2], "base64");
    if (!buf.length || buf.length > 2 * 1024 * 1024) return banner(res);
    res.setHeader("Content-Type", m[1]);
    res.setHeader("Content-Length", buf.length);
    res.setHeader("Cache-Control",
      "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800");
    res.status(200).send(buf);
  } catch (e) {
    return banner(res);
  }
};
