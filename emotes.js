/*
 * 7TV, BetterTTV ve FrankerFaceZ emote'ları
 * herkese açık apilerden çekiyoz, giriş ya da anahtar lazım değil
 *
 *   loadGlobal()                  -> { emoteAdı: { u: resimAdresi, z: sıfırGenişlikMi } }
 *   loadChannel('twitch', id)     -> aynı şekil, o kanala özel emote'lar
 *   loadChannel('kick', userId)   -> sadece 7TV kick'i destekliyo
 *
 * resim adreslerini apiden gelen id'lerden biz kuruyoz (gelen adrese güvenmiyoruz)
 * bi api bozulursa o sağlayıcı boş döner, diğerleri çalışmaya devam eder
 */

const TIMEOUT_MS = 8000;

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const okId = (x) => typeof x === 'string' || typeof x === 'number' ? /^[A-Za-z0-9]{1,40}$/.test(String(x)) : false;
// chatte tek kelime olarak yazılabilen, etiket bozmayan adlar
const okName = (n) => typeof n === 'string' && /^[^\s\[\]:]{1,50}$/.test(n);

function add(map, name, url, z = false) {
  if (okName(name)) map[name] = z ? { u: url, z: true } : { u: url };
}

// ---- 7TV ----
function fromSevenTv(list) {
  const map = {};
  for (const e of Array.isArray(list) ? list : []) {
    if (!okId(e?.id)) continue;
    const zeroWidth = ((e.flags ?? 0) & 1) === 1 || ((e.data?.flags ?? 0) & 256) === 256;
    add(map, e.name, `https://cdn.7tv.app/emote/${e.id}/2x.webp`, zeroWidth);
  }
  return map;
}
const sevenGlobal = async () => fromSevenTv((await getJson('https://7tv.io/v3/emote-sets/global')).emotes);
const sevenChannel = async (platform, id) =>
  fromSevenTv((await getJson(`https://7tv.io/v3/users/${platform}/${encodeURIComponent(id)}`)).emote_set?.emotes);

// ---- BetterTTV (kick desteklemiyo) ----
function fromBttv(list) {
  const map = {};
  for (const e of Array.isArray(list) ? list : []) {
    if (okId(e?.id)) add(map, e.code, `https://cdn.betterttv.net/emote/${e.id}/2x.webp`);
  }
  return map;
}
const bttvGlobal = async () => fromBttv(await getJson('https://api.betterttv.net/3/cached/emotes/global'));
async function bttvChannel(id) {
  const d = await getJson(`https://api.betterttv.net/3/cached/users/twitch/${encodeURIComponent(id)}`);
  return fromBttv([...(d.channelEmotes ?? []), ...(d.sharedEmotes ?? [])]);
}

// ---- FrankerFaceZ (kick desteklemiyo) ----
function fromFfz(list) {
  const map = {};
  for (const e of Array.isArray(list) ? list : []) {
    if (okId(e?.id)) add(map, e.name, `https://cdn.frankerfacez.com/emote/${e.id}/2`);
  }
  return map;
}
async function ffzGlobal() {
  const d = await getJson('https://api.frankerfacez.com/v1/set/global');
  const out = {};
  for (const sid of d.default_sets ?? []) Object.assign(out, fromFfz(d.sets?.[sid]?.emoticons));
  return out;
}
async function ffzChannel(id) {
  const d = await getJson(`https://api.frankerfacez.com/v1/room/id/${encodeURIComponent(id)}`);
  return fromFfz(d.sets?.[d.room?.set]?.emoticons);
}

// sağlayıcıları sırayla birleştiriyoz, sonrakiler öncekini ezer (7TV en öncelikli)
async function merge(jobs) {
  const results = await Promise.allSettled(jobs.map((j) => j()));
  const out = {};
  for (const r of results) {
    if (r.status === 'fulfilled') Object.assign(out, r.value);
    else console.warn('[emote]', r.reason?.message || r.reason);
  }
  return out;
}

const loadGlobal = () => merge([ffzGlobal, bttvGlobal, sevenGlobal]);

function loadChannel(platform, id) {
  if (!okId(id)) return Promise.resolve({});
  if (platform === 'twitch') return merge([() => ffzChannel(id), () => bttvChannel(id), () => sevenChannel('twitch', id)]);
  if (platform === 'kick') return merge([() => sevenChannel('kick', id)]);
  return Promise.resolve({});
}

module.exports = { loadGlobal, loadChannel, fromSevenTv, fromBttv, fromFfz };
