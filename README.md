# Fantasy BD — LIVE

Dating + social app (18+): gallery photo posts (multi-photo slider), discover/swipe,
match, chat with message limit + refer unlock, notifications, report/block.
Built from the demo in `~/workspace/your_files/bondhu-match/index.html` — same UI,
now backed by Firebase (project **ns-it-student-platform**, shared with NS IT
student platform + Sheru game; all Fantasy BD data is in `bondhu_*` collections).

## Guest post gate

Shared post link logged-out khulle oi post tai clear dekhabe (public `bondhu_share` card theke title/caption/photo shudhu — owner/private data na), scroll korle porer picture blurred locked + boro Google login button (18+ confirm shoho). Login/setup hole gate sore jay, deep-link feed e oi post ei continue kore. `api/share.js` human redirect e `post/doc/t/d/img` sob pathay.

## Files

| File | What |
|---|---|
| `index.html` | Main app (demo UI, admin view removed — admin is separate) |
| `live.js` | Firebase live layer: auth, feed, swipe/match, chat, refer, report/block |
| `live.css` | Live-layer styles (live pill, refer banner, badges) |
| `config.js` | Firebase web config (copied from sheru-boss-game) |
| `admin.html` | Separate admin panel (login: quicksolutionns@gmail.com or `admins/{uid}`) |
| `firestore.rules` | **Merged** rules: student platform + Sheru + Fantasy BD |

## Deploy steps (do in this order)

1. **Publish Firestore rules** — Firebase Console → project `ns-it-student-platform`
   → Firestore → Rules → paste the whole `firestore.rules` from this folder → Publish.
   ⚠️ This file already contains the student-platform and Sheru rules — do not
   publish a Fantasy BD-only file, or those apps break. Until rules are published,
   live login works but profile/feed reads will say "permission denied".
2. **Enable sign-in methods** — Console → Authentication → Sign-in method:
   enable **Email/Password** and **Google** (if not already on).
3. **Authorized domains** — Authentication → Settings → Authorized domains:
   add your deploy domain (e.g. `bondhu-match.vercel.app`) or Google login fails.
4. **Deploy the folder** as a static site (Vercel / Netlify / Firebase Hosting):
   `index.html`, `admin.html`, `live.js`, `live.css`, `config.js`.
   Main app = `/`, admin = `/admin.html`.
5. **First admin login** — open `/admin.html`, log in with
   **quicksolutionns@gmail.com** (same Firebase account as the shop Gmail).
   If that account has no password yet, create it once via the main app
   Register, then use it in admin. Extra admins: create doc `admins/{uid}`.
6. **Settings (optional, in admin → ⚙️ Settings)** — message limit, announcement,
   Cloudinary. Defaults work without touching anything: **50 free messages,
   +100 per refer**.

## How it works

- **Auth**: email/password register+login and Google, with 18+ checkbox.
  Profile setup enforces age ≥ 18. Banned accounts are signed out.
- **Profile**: `bondhu_users/{uid}` — name, age, city, bio, photo, interests,
  `referCode`, `referredBy`, `referCount`, `msgUsed`, `msgAllowance`,
  `premium`, `verified`, `banned`, `status`, `blocked[]`.
- **Feed**: `bondhu_posts` realtime, infinite scroll — first page newest 60, niche scroll korle +60 kore purono post o load hoy jotokkhon sob sesh na hoy (tail slide e "sob post dekha sesh" + count). Page er beshir bhag pending/hidden/blocked hole visible kom thakay nije thekei porer page ane. Re-render (like/comment/notun post) e scroll position + open comment/draft dhore rakhe, top e laf dey na. Pending (`approved:false`, postApproval on thakle) ar admin-hidden post onno user dekhbe na — author nijer ta badge shoho dekhbe; blocked author er post o na. Multi-photo posts (max 5,
  slider). Like/comment update Firestore and notify the author.
  Admin can turn on "posts need approval" in Settings; otherwise posts are live
  immediately and admin can hide/delete.
- **Photos**: if Cloudinary cloud name + unsigned preset are set in admin
  Settings, photos upload there. Otherwise each photo is compressed in the
  browser (max ~700px JPEG) and stored as a data URL in Firestore.
- **Discover/swipe**: profiles from `bondhu_users` (approved, 18+, not blocked).
  Like/super/pass → `bondhu_likes/{from}_{to}`. Mutual like →
  `bondhu_matches/{uidA_uidB}` + match sheet + notification.
- **Match section — sob account**: deck er niche "👥 Sob account" grid e website
  er total sob approved account dekhay (matched/swiped shoho; banned/pending/
  blocked/setup-baki baad). Age `limit(300)` chilo bole 300 er beshi account
  asto na — ekhon 60 kore page page infinite scroll e sob ashe, count e total
  dekhay. Grid search (name/city/interest) + purono Discover filter — dutai
  age sob page load kore complete result dekhay.
- **Own profile edit**: Profile e photo/name tap ba "✏️ Edit photo, name, bio,
  city" button → photo (gallery, auto-crop), name, age, city (list er baire
  city holeo thake), bio, interests edit → Save profile (Firestore
  `bondhu_users` own doc, rules allow) → profile ei fire ashe. Cancel o ache,
  unsaved photo baad jay.
- **Chat**: `bondhu_messages` (matchId, participants, sender, text, ts).
  Only matched users can chat. **Message limit = 50 free + 100 per refer**
  (admin-editable); counter shows in chat, limit popup offers refer/premium.
  Premium (admin-granted, or 5 refers) = unlimited.
- **Refer**: share link `?ref=BM-XXXXXX`. When a referred friend finishes
  profile setup, the referrer gets `msgAllowance +100`, `referCount +1` and a
  notification (rules allow exactly that credit, nothing else).
  Unlock tiers are computed from refer count: 1 frame/likes, 3 see-who-liked,
  5 Premium, 10 Verified, 20 VIP.
- **Notifications**: `bondhu_notifications` (match, like, comment, refer).
- **Report/block**: reports → `bondhu_reports` (admin resolves/bans);
  block adds to own `blocked[]` and hides them everywhere.
- **Admin** (`admin.html`): stats, admin picture post to feed, announcement,
  users approve/ban/unban/premium/+100 msgs/delete, posts approve/hide/delete,
  reports resolve/ban, settings (msg free/per-refer, premium price text,
  post approval, Cloudinary cloud+preset, announcement) saved to
  `bondhu_settings/config`.
- **Offline fallback**: if Firebase/CDN fails, a toast says so and the demo
  mode (sample profiles, on-device only) keeps working via "Try demo (offline)".

## Cloudinary (optional, recommended for many photos)

1. Free account at cloudinary.com → note your **cloud name**.
2. Settings → Upload → add an **unsigned** upload preset (e.g. `bondhu_unsigned`).
3. Admin → ⚙️ Settings → paste cloud name + preset → Save.
   New post/profile/admin photos then upload to Cloudinary automatically.

## Test checklist after deploy

- [ ] Register with email (18+ ticked) → profile setup → feed opens
- [ ] Google login works on the deploy domain
- [ ] Post 2–5 photos → slider shows; second account sees it realtime
- [ ] Like + comment from second account → author gets notification
- [ ] Both accounts like each other in Discover → match → chat both ways
- [ ] Send messages → counter decreases; at 0 the refer popup appears
- [ ] Open refer link in a fresh browser, register → referrer +100 msgs, +1 refer
- [ ] Report + block a user → they disappear; report shows in admin
- [ ] Admin: post a picture, set announcement, change msg limit, ban/unban
- [ ] Under-18 age in setup is rejected

## Notes / honest limits

- Message-limit and refer credit are enforced in app + rules (a user cannot
  inflate their own allowance; refer credit is exactly +msgRefer/+1), but a
  determined user with direct API access could still send messages past the
  limit — the counter is a product limit, not a hard server quota.
- Without Cloudinary, photos live inside Firestore documents (~700px JPEG).
  Fine for launch; switch Cloudinary on before heavy photo traffic.
- Coins/gifts/contest in the profile hub are still local demo features
  (not stored in Firestore); premium activation is admin-granted or via
  5 refers — there is no payment gateway wired yet.

## v5 interest features
Interest wishlist (public/private), interest match %, anonymous interest posts
(Soft/Adventurous/Creative/Outdoor/Couple/Solo + city filter, reactions,
private reply, report), Daily Prompt + points, streak/badge, Trending,
Telegram link code + notification prefs + Continue on Website (admin sets bot
username in Settings; bot token must stay on a server bot, never in website),
couple/group plans, weekly leaderboard. New collections: bondhu_anon_posts,
bondhu_private_replies, bondhu_prompt_answers, bondhu_plans. Publish updated
firestore.rules before live use.

## Post share (big picture preview)
Feed/Discover/profile post e ↗ Share: WhatsApp/Facebook/Telegram/copy/native share.
Share link `https://bondhu-match.vercel.app/share?post=ID&t=...&d=...&doc=...`
(`api/share.js` + `vercel.json` rewrite): crawler ke per-post Open Graph big
image dey, manush click korle `/?post=ID` te giye post highlight hoy.
Post photo public https URL (Cloudinary) hole `img=` diye sei chobitai preview.
Cloudinary na thakle photo data-URL hishebe Firestore e thake, crawler sheta
porte pare na (age landing banner preview asto) — tai share/post er somoy
photo ta public `bondhu_share/{postId}_{sharerUid}` card e copy hoy
(title/desc/photo shudhu; rules: get public, list admin, write shudhu nijer
suffix doc e), ar `api/share-img.js` (`/share-img?doc=...`) Firestore REST
diye shei card theke asol post chobita og:image hishebe serve kore.
**Deploy te firestore.rules publish na korle share card toiri hobe na,
preview abar banner e fallback korbe.**

## Ad reward: 1 ad = +5 messages (Monetag + Adsterra rotation)
Message-limit popup + profile/feed hub "📺 Watch ad" button. Voluntary tap
opens the direct link in a NEW TAB; after the wait timer (default 15s) the
user returns and taps Claim for +5 messages (admin-editable reward).
Rotation is automatic by total claims: 1st ad Monetag
(https://uplcm.com/4/12546147), next Adsterra
(https://asiaso.org/4/22083a58cf979b576ea12000ab19574f), then Monetag…
Admin Settings edits both links + reward + daily cap (default 10/day) +
wait seconds. Honest limit: direct links give no callback, so watching
cannot be verified — anti-abuse is timer + daily cap + 60s cooldown,
enforced in app AND firestore.rules (`isAdClaim`: exactly +adReward,
count+1/day-reset, cap, cooldown). **Publish updated firestore.rules
or live claim will be rejected.**

## Adsterra display ads (feed)
Native Banner (`brijmohan.org/21/aeecfe68560fc58162187a5fc43c44e3`,
container `container-aeecfe68560fc58162187a5fc43c44e3`) sits above the
feed posts; Banner 160x600 (key `7ca5cbd2b589d16d545d5b3b854f35e1`,
`brijmohan.org/22/...`) is centered below the feed, mobile-safe
(160px wide, no horizontal overflow, isolated iframe so its
script cannot disturb the app page). Both are labelled "Sponsored",
live in static slots outside `#feedList` (feed re-renders never reload
them), and scripts inject once only after login when the feed is
visible — no impressions on the auth page. Adsterra Smartlink
(https://asiaso.org/4/22083a58cf979b576ea12000ab19574f) is the 2nd
rotation link for the ad-reward button (admin-editable; a saved old
direct link is auto-migrated to it).

## Adsterra Social Bar
Script `brijmohan.org/14/7ba0b8f1e8c1ec1a7bab5440705d4efc` loads once per
open, 10 seconds after the logged-in feed first opens (no auth-page
impression), max 4 shows per device in any rolling 24 hours
(`localStorage` timestamps `bmSocialBarShows`, recorded before the
script injects). Admin Settings: on/off + delay seconds + 24h cap
(`socialBarOn` / `socialBarDelaySec` / `socialBarCap24h` in
`bondhu_settings/config`; defaults on / 10 / 4). Settings arriving
after login reschedule the pending timer from the original feed-open
time. Note: cap is per device/browser — clearing site data resets it.

- Popunder (Adsterra ahuramazda.org/1/5058...): login/feed er por random 30s-5min e, 24h te max 1 bar/device (admin on/off+cap, localStorage bmPopunderShows).

## PWA install + notifications
- `manifest.json` + icons (192/512/maskable/apple-touch) + `sw.js` (app-shell cache, offline fallback) + `pwa.js`.
- Install popup: `beforeinstallprompt` (Android/Chrome) login/feed kholar ~2.5s por; iOS e Share → Add to Home Screen guide (guide e "ইনস্টল করেছি" button o ache). Dismiss/Later korle 7 din snooze, tarpor abar ashte pare.
- **Install korle popup permanent off:** `appinstalled` event, install prompt accept, home-screen/standalone theke khula, ba `getInstalledRelatedApps` e paoa — jekono ekta holei `bmInstalled=1` (localStorage) boshe, pore browser tab e khulleo install popup ar asbe na, Profile card eo "App installed" dekhabe. Shudhu site data clear korle flag jabe (tokhn popup abar ashte pare). Notification ask alada — oita dismiss korle install snooze boshe na.
- Browser notification: user permission dile, app open/background e thakle new message, follow/match/like notification, follow kora/official new post — service worker diye alert asbe. App shamne khola thakle duplicate na.
- ⚠️ Honest limit: app puropuri bondho (tab/app closed) thakle push asbe na — setar jonno FCM server + VAPID key lagbe. `sw.js` te push handler ready ache, server bosalei kaj korbe.
- Admin Settings: Install popup on/off + Browser notification on/off (`pwaInstallOn` / `browserNotifOn`).
- Deploy: `manifest.json`, `sw.js`, `pwa.js`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` shoho upload korte hobe.

## Reel home feed
- Home feed full-screen vertical snap scroll (reel style), picture Fit (full, no crop, blurred bg) / Fill toggle saved per device
- Multi-photo horizontal swipe + dots/count, double-tap like
- Overlay: profile, like, comment (bottom sheet), share, message, follow/favorite, report
- Stories overlay, Post/Search/Fit/Daily chips; Daily prompt/interest/trending in ⭐ Daily overlay, composer in ➕ Post overlay
- Native ad slide after 3rd post, banner ad slide at end; bottom tabs + Discover search unchanged

## Timer photo (disappearing)
Chat 📷 button: pick photo, timer 5/10/30s. Receiver sees blurred
preview, tap opens fullscreen with countdown; timer end / close /
app hidden deletes the photo for both (Firestore photo cleared).
Screenshot cannot be fully prevented on any phone — warning shown
before sending and viewing. Counts as 1 message.


## Message everywhere + story + refer unlimited (2026-12-22)
- **Message button sob jaygay:** reel feed, Discover card, profile sheet, match/chat list, interest-match row, Following/Followers list, story viewer.
- **Direct message (accept nai):** Message button chaplei direct chat khule — match/accept lagbe na. Chat doc `bondhu_matches` ei thake (`direct:true`, mutual match e `matched:true`), message `bondhu_messages` e. Message limit ager tai (50 free, 1 refer = +100, 6 refer/premium = unlimited, ad reward).
- **Message restriction nai (2026-12-22 night):** sobai sobaire direct message korte pare — match/accept lagbe na, "not available for message" dekhabe na. Purono `msgPrivacy` `matches`/`nobody` value client + Firestore rules duijaygay ignore hoy, login e nijer doc `everyone` e migrate hoy. Shudhu block/ban safety thake: recipient er blocked list ba banned account hole chat/message rules diye bondho. Chat header e Report/Block (⚠️) sobsomoy ache.
- Purono `bondhu_msg_requests` legacy: notun request create rules e bondho, pending request chat list e direct chat row hishebe dekhabe, khulle request text chat e seed hobe.
- **Story:** Your story / New story theke photo ba text story, gradient color, **24 ghonta por expire** (listener filter + `expiresAt`), viewer e progress bar, prev/next tap, seen ring, reply box — reply direct message hishebe chat e jay. Nijer story delete kora jay. Collection `bondhu_stories`.
- **Refer:** total **6 refer = unlimited message** (default). Admin Settings e `referUnlimited` threshold editable, `referPopupHours` diye majhe majhe progress popup (default 6 ghonta, 0 = off; login er 45s por first check, chat/sheet khola thakle popup asbe na). 1 refer = +100 message ager tai.
- Deploy: `index.html`, `live.js`, `firestore.rules` (rules publish na korle privacy/block server-side enforce hobe na), `README.md`.

## Scroll ad popup (5 scroll Adsterra, 20 scroll Monetag)
Reel feed scroll count (settled post index advances, per cycle):
**5 scrolls → Adsterra Smartlink popup, 20 scrolls → Monetag direct
link popup**, then the cycle resets. Voluntary only — popup offers,
user taps **"Watch ad for scrolling"** (network name user ke dekhano hoy na — popup e "Scrolling bonus", ad-reward popup e "Watch ad for messages"; direct link opens in a NEW TAB), instruction says
stay on the ad page **40 seconds**, then return and Claim **+20
messages**. No big "Not now" button — a small ✕ at the top-right
appears after **10 seconds**; before that the popup cannot be closed
(backdrop tap included). Claim closes it immediately. No forced
redirect. **Pull-to-refresh:** pulling down at the very top of the
reel feed shows a spinner and reloads the newest posts from Firestore
(same loaded limit, so older posts stay).
Popup does not show on auth/guest gate, other tabs, while a sheet/chat
is open, or for premium/unlimited users. Daily cap default **4/day**
per user: popup shows counted per device (`bmScrollAdShows`,
Asia/Dhaka day) and claims enforced in app + firestore.rules
(`isScrollAdClaim`: exactly +scrollAdReward, count+1/day-reset, cap,
60s cooldown; own-profile edits cannot reset ad/scroll counters).
Admin Settings edits on/off + first/second scroll thresholds + reward
+ wait seconds + daily cap (`scrollAdOn` / `scrollAdFirstAt` /
`scrollAdSecondAt` / `scrollAdReward` / `scrollAdWaitSec` /
`scrollAdDailyCap` in `bondhu_settings/config`; defaults on / 5 / 20 /
20 / 40 / 4; backup/restore included). Links reuse the ad-reward
Monetag/Adsterra fields above. Honest limit: direct links give no
callback, so watching cannot be verified — timer + cap + cooldown cap
abuse. **Publish updated firestore.rules or live claim will be
rejected.**

## Advanced admin (2026-12-22)
- **🛡️ Moderation tab:** public posts, stories (24h) and anonymous posts
  in one place — **pin** (feed first), **hide/unhide** (users cannot
  see it, not deleted), **delete**, author User 360°. Posts tab has
  the same pin/hide/delete + share count.
- **🚨 Report queue:** filter All / Open / 📷 Timer photo / 🚩 flagged.
  Each row shows kind, reporter, total reports against that user and
  history (360°); ban/dismiss, delete reported anon post/post/story.
- **Timer photo report:** receiver can report from the blurred preview
  (without viewing) or inside the viewer. Report doc carries metadata
  only (`kind:"timer_photo"`, messageId, sender) — **the private photo
  is never sent to admin**, and firestore.rules now deny admin read of
  `bondhu_messages` entirely (participants only) and reject any report
  containing a `photo` field. Reporting also deletes the photo.
- **🚩 Auto-flag:** user with >= `reportFlagThreshold` reports
  (admin Settings, default 3) is flagged in Control Center,
  Moderation, Reports and Fraud; ban is still admin's decision.
  Spam flags: new account + many messages, 10+ posts/anon posts,
  timer-photo reports, duplicate email, 20+ refer, limit cross.
- **User 360°:** status, refer, messages, posts/stories/anon counts,
  reports against/by, joined, last active/online, login count,
  points/streak, premium/verified + all actions.
- **📈 Growth tab:** users/posts/matches/messages, new today/7 days,
  active 24h, total logins (`loginCount`, counted once per session),
  post shares (`shareCount`, +1 per share tap, rules-enforced),
  premium list, refer + points leaderboards, top shared posts.
  Login/share counting starts with this update (old data may show 0).
- **Settings:** message limit, refer, all ad controls (existing) +
  **daily prompt override** (`dailyPrompt`, empty = auto rotation),
  **report flag threshold**, **maintenance mode**
  (`maintenanceOn`/`maintenanceMsg` — users see a maintenance screen,
  admin email bypasses), notice/announcement (existing).
- Deploy: `index.html`, `live.js`, `admin.html`, `firestore.rules`
  (**publish rules** or pin/hide protection, share count, report
  validation and private-message admin block will not enforce),
  `README.md`.


## Feed sob post fix (2026-12-22 night)
Live check: `bondhu_settings/config` doc does not exist yet, so defaults
apply — **postApproval is OFF** — but 1 older pending post was still
hidden from everyone except its author, so the feed looked incomplete.
Fixes: (1) approval OFF thakle pending post-o feed e sobai dekhe
(approval ON korle pending abar author-only, admin approve korle live);
(2) feed query theke `orderBy(createdAt)` sorano — createdAt-field chara
purono post query thekei baad porto, ekhn client-side sort; (3) scroll
sentinel er opekkha na kore feed nijei page page kore **sob post**
load kore (aktar por akta scroll); (4) cache-bust `live.js?v=...` +
service worker v2 network-first for app code, purono cached live.js
diye feed atke thakbe na; (5) admin posts list-o orderBy chara
limit 1000, createdAt chara post admin-eo dekhabe. Deploy:
`index.html`, `live.js`, `admin.html`, `sw.js`, `README.md`.
Rules publish lagbe na.

## Sob account + sob post fix (2026-12-22 night)
- Match "Sob account" grid: setup-baki / pending / age-nai account-o dekhabe ("New account" badge); shudhu banned + explicit 18-er-niche baad. Deck e shudhu complete approved profile.
- Feed: post field variant (photos string, img/image field, likes number, comments kharap) holeo render hobe; ekta kharap post e puro feed atkabe na.
- Cache-bust live.js?v=20261222sobfix, service worker v3.

## Post publish fix (2026-12-22 night)
Karon: (1) 5 photo dataURL mile Firestore 1MB doc limit par hole post
reject hoto, chhoto toast miss hoye "post hoyeche kintu show hoy na"
mone hoto; (2) live na thakle (demo/Firebase fail/setup baki) demo
publishPost "Posted" dekhaito kintu Firestore e save hoto na.
Fix: photo budget (mot ~760k char, prottek photo auto chhoto hoy),
authorPhoto chhoto, caption 2000, double-tap guard, demo post e clear
warning, live na hole fake success na diye karon shoho error sheet
(caption/photo thake, retry kora jay), HEIC/kharap photo clear error.
Admin post eo eki budget. Rules: caption/photos/likes/comments
create validation — **firestore.rules publish korte hobe**.
Deploy: index.html, live.js, admin.html, sw.js, firestore.rules, README.md.


## Login / account / post persistence fix (2026-12-22 night)
- Explicit Firebase LOCAL persistence + duplicate auth-callback guard: reload/PWA reopen e same account, abar setup na.
- Profile create ekhn transaction create-if-absent — blind set() overwrite bondho, tai setupDone/name/photo muche "notun account" hobe na.
- Google vs password same email: account-exists hole password login e Google SAME account e link hoy. Alada UID hoye gele verified email er purono complete profile inherit hoy (setup abar na).
- Live connect fail hole real login demo te jabe na (age demo post hariye jeto). Demo shudhu explicit button e, live session sign-out kore alada chole. Logout sobsomoy signOut.
- Feed: nijer post pending/hidden/blocked filter e kokhonoi baad na; render error holeo auto-load porer page ane — sob post asbe.
- SW v5: live.js response bhul kore /index.html cache key te jeto, fix.
- Note: age demo mode e kora post Firestore e kokhonoi save hoy nai — segula ferot ana jabe na, live login kore abar post korte hobe. Live e save howa post delete hoy nai.
- Deploy: index.html, live.js, sw.js, README.md. Rules publish lagbe na.

## Full audit fix (2026-12-22 night, loginfix shoho)
Auth/profile/feed/discover/post/story/anon/chat/timer/refer/ad/admin/
share/PWA/rules full audit kore fix:
- **Message limit ekhn server-enforced:** message + msgUsed count ek
  atomic batch e; rules allowance/premium/6-refer, sender banned/18+/
  setup check kore. Private reply-o counted. Timer photo-o atomic.
- **Refer farm bondho:** one-time claim doc (batch) chara credit nai,
  code doc profile er random referCode er sathe milte hobe, claim e
  code->referrer + referredBy faka check. Self/repeat credit hobe na.
- **Ad cap bypass bondho:** adDay/scrollAdDay Dhaka-r ajker date hote
  hobe, own-update e adDay/adLastAt/scroll field freeze. Popup blocked
  hole claim hobe na, cap 0 mane 0.
- **Notun account e fake counter na:** create e referCount/msgUsed 0,
  allowance <= free, coins <=120, verified false (verified-email
  inherited profile exception ache). Own update e verified/status/
  coins/email/referCode freeze, points/streak/loginCount cap.
- **XSS fix:** avatar photo escape, photo URL validate (data/https),
  numeric field coercion, ID validate, CSS url quote, admin numeric
  escape, CSV formula guard.
- **Feed/discover:** toolbar duplicate fix, merged-account nijer post
  filter hobe na, filter/BM5/admin typing er lekha re-render e muche
  na, malformed profile (tags string) crash korbe na, like rollback,
  comment draft ferot + 500 limit, photo budget loop (Cloudinary fail
  holeo), composer crop race/HEIC error, deep-link sanitize, guest
  gate email eo 18+ check + gate atke thakbe na, profile sheet race,
  story phantom duplicate + double-tap guard + photo budget, anon/
  plan list faka hole purono dekhabe na.
- **Chat/timer:** preview te timer photo, lastRead viewing e update,
  vanish send fail hole rollback, rules e timer photo restore/replace
  hobe na (shudhu viewed/delete transition), match doc participant
  delete korte parbe na.
- **Report spam:** din e ekjon er against e ek kind e ekta report
  (deterministic doc id, rules eo). Notification fromName/type check.
- **Admin:** typing er somoy snapshot re-render na, settings clamp
  (rules range), restore JSON type coerce, user delete = permanent
  ban (delete korle abar notun profile khule ban faki dito).
- **PWA/SW:** SW v6, offline e live.js er bodle index.html asbe na,
  cache-bust sob app code e, notification click/shortcut view param,
  demo mode e ad impression na, maintenance screen proti second
  rebuild na, refer popup login screen e asbe na.
- Deploy: index.html, live.js, admin.html, sw.js, pwa.js,
  firestore.rules (**publish korte hobe**), README.md.
- Honest limit: timer photo blurred preview te asol photo tai CSS
  blur diye dekhay — screenshot/save puropuri atkay na (warning ache);
  Cloudinary URL delete hoy na, Firestore field clear hoy. Anon post
  er author uid Firestore doc e thake (UI te lukano, data te na) —
  puropuri anonymous korte server lagbe. Feed/people sob load kore
  (user er chawa) — boro hole read cost barbe. Message/notification
  history limit 400/60 (orderBy+index chara purono age aste pare).
  Closed-app push FCM chara hobe na, Telegram notification server
  bot chara hobe na.

## New post notification — sob user + install popup repeat (2026-12-22 night)
- Notun post hole **sob user** notification pabe: ekta post =
  `bondhu_post_alerts/{postId}` ekta broadcast doc (fan-out na).
  In-app Alerts list e merge hoy, click korle feed e oi post khule
  (scroll + highlight). Browser permission thakle phone notification
  o asbe, click e post khulbe.
- **Dine max 15** (admin Settings e 10–15 editable, on/off +
  browser cooldown minutes o ache, default cooldown 10 min).
  Ek author theke dine max 3 alert — spam post e flood hobe na.
  Nijer post e nije notification pabe na, blocked author er tao na.
  User Profile privacy theke off korte parbe.
- Post approval ON thakle pending post e alert jabe na — admin
  approve korle tokhn sob user pabe. Admin official post eo jabe.
  Post delete/hide korle alert doc o delete hoy.
- Age follower-only alert chilo, ekhn broadcast diye replace
  (duplicate nai).
- **Install popup:** install na kora porjonto **proti visit e**
  asbe (Later chaple shudhu oi visit e hide, 7-din snooze nai).
  Install hole permanent off (age tai chilo).
- Deploy: index.html, live.js, admin.html, pwa.js, sw.js (v9),
  firestore.rules (**publish korte hobe** — notun
  `bondhu_post_alerts` block), README.md.
- Honest limit: app puropuri bondho thakle closed-app push FCM
  server + VAPID chara hobe na — app khulle Alerts e dekhabe,
  app open/background e thakle browser notification asbe.
  Android e native install prompt kokhn asbe Chrome er rule er
  upor; prompt na ele Profile card theke install guide ache.

## Message fix (2026-12-22 msgfix)
- Notun chat: age `bondhu_matches` doc `get()` korto — doc na thakle participant rule e permission-denied, tai "Chat could not be opened — blocked or banned" asto sob notun chat e. Ekhon create try age, doc thakle get kore confirm (overwrite na). Match (like) path eo same.
- Send batch e shudhu message + msgUsed count atomic; lastText pore best-effort (update fail hole message atke na). Permission fail hole match doc baniye ekbar retry, lekha input e ferot, exact error code toast e.
- Rules: `bondhuSenderOk` config ekbar pore (access-call limit), type-safe number check, setupDone/age check bad (client 18+ gate ache), msgUsed-only update alada allow, blocked/participants type guard. **firestore.rules publish lagbe.**
- Cache-bust `live.js?v=20261222msgfix`, SW v11.

## Admin alada PWA (2026-12-22)
- admin.html er nijer manifest: `admin-manifest.json` (name Fantasy BD Admin, id/start_url /admin.html, scope /admin.html) — main Fantasy BD app theke alada install hobe, alada icon (shield+heart, admin-icon-*.png).
- `admin-pwa.js`: floating "📲 Admin App Install" button + install popup; install hole (appinstalled/standalone) button/popup permanent off. iOS e Share → Add to Home Screen guide.
- SW v13: admin shell cache, offline e admin.html-i asbe (index na).

## Landing page (marketing link, 2026-12-22 night)

`landing.html` — alada attractive marketing page: hero + phone mockup,
features, 3-step join, Free Join (main site `/`) + App Install button
(main manifest, tai install hole Fantasy BD app-i install hobe; iOS e
Share guide, install hole button "App Installed"). OG/Twitter share
preview (`og-image.png` 1200×630, url `/landing.html`) — Facebook/
WhatsApp/Telegram e share korle boro picture dekhabe. `?ref=CODE`
dile join link e ref pass hoy, refer credit hare na. Mobile e niche
sticky Free Join + Install bar. Marketing link:
https://bondhu-match.vercel.app/landing.html
