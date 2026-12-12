# Chat Overlay

**Stop alt-tabbing. Read your stream chat right over your game.**

A small Windows app that shows Kick, Twitch, YouTube and X (Twitter) live chat as a transparent, always-on-top, click-through overlay. Clicks go straight to the game underneath, and if you stream, the overlay does not show up in OBS.

🇹🇷 [Türkçe açıklama aşağıda](#türkçe)

▶ **Setup video:** https://youtu.be/zyB9W7YXkYo

## Download

**[⬇ Download the latest installer](https://github.com/HectoRtrm/Chat-Overlay/releases/latest)**

Open the release page and download **Chat Overlay Setup** from *Assets*, then run it.

## How to use

1. Press `Ctrl+Shift+L` to open edit mode (settings panel, window can be dragged).
2. Type the channel for each platform you want, then press **Bağlan** (Connect). You can fill in all four, and they all flow into one chat.
3. Press `Ctrl+Shift+L` again to lock it. Clicks now pass through to your game.

| Platform | What to enter |
|---|---|
| Kick | channel name (e.g. `xqc`) |
| Twitch | channel name (e.g. `shroud`) |
| YouTube | `@handle`, channel name, or the live stream link. The stream must be live |
| X | live broadcast link (e.g. `https://x.com/i/broadcasts/1AbCdEfGhIjKl`), from the stream's share menu |

| Shortcut | Action |
|---|---|
| `Ctrl+Shift+L` | edit mode on/off |
| `Ctrl+Shift+K` | show / hide chat |
| Tray icon | left click: settings, right click: menu and quit |

> **Important:** your game must run in **borderless windowed** mode. Overlays can't appear over exclusive fullscreen.

## Features

- Transparent, always-on-top, click-through window
- Kick, Twitch, YouTube and X support, all in one chat at the same time
- Platform logo on every message (can be turned off)
- Messages fade after a set time (adjustable)
- Emote support
- Hide `!commands` and bot messages
- Mod and subscriber badges
- Adjustable font size, opacity, width and height (saved automatically)
- Optional start with Windows

## About the platforms

This is an unofficial app. It is not affiliated with Kick, Twitch, YouTube or X. It only **reads** chat: it can't send messages and needs no login.

- **Twitch:** uses the public chat connection, no login.
- **Kick and YouTube:** use undocumented, unofficial connections. If the sites change something, the app may stop working on that platform until it's fixed (code is in `kick.js` and `youtube.js`).
- **X:** has no official chat API, so the app uses the public endpoints of X live broadcasts. You must paste the broadcast link. If the broadcast isn't found, it retries every 20 seconds. Code is in `x.js`.

## Troubleshooting

- **Kick says "Kanal bilgisi alınamadı":** Kick may be blocking the request. Put `chatroomId` and `channelId` into `%APPDATA%/chat-overlay/config.json` by hand.
- **Kick connects but no messages:** run with `DEBUG_RAW=1 npm start` and check the raw events in the console.
- **YouTube can't find the stream:** make sure it is live. Try the direct stream link, or use the exact `@handle` from the channel page.
- **YouTube chat is late:** lower `POLL_MAX_MS` at the top of `youtube.js` (ms). Too low may make YouTube slow your requests.
- **Twitch won't connect:** check the channel name (pasting the link also works).

## Run from source

Requires [Node.js](https://nodejs.org) 18 or newer.

```bash
npm install
npm start
```

To build the installer: `npm run dist`

## About

I made this myself while learning to code, so there may be bugs. Issues and feedback are welcome.

<img src="renderer/icons/imza.png" alt="HectoRtrm" height="40">

## License

MIT

---

<a id="türkçe"></a>

# Türkçe

**Alt-tab yapmayı bırak. Yayın chatini direkt oyunun üstünde oku.**

Kick, Twitch, YouTube ve X (Twitter) canlı yayın chatini ekranın üstünde şeffaf gösteren küçük bir Windows programı. Tıklamalar altındaki oyuna geçer. Yayıncıysan overlay OBS'e yansımaz.

▶ **Kurulum videosu:** https://youtu.be/zyB9W7YXkYo

## İndir

**[⬇ En son kurulum dosyasını indir](https://github.com/HectoRtrm/Chat-Overlay/releases/latest)**

Sürüm sayfasında *Assets* altındaki **Chat Overlay Setup** dosyasını indirip çalıştır.

## Kullanım

1. `Ctrl+Shift+L` ile düzenleme modunu aç (ayar paneli açılır, pencereyi sürükleyebilirsin).
2. Kullanmak istediğin platformların kanalını yaz, **Bağlan**'a bas. Dördünü birden doldurabilirsin, hepsi aynı chatte akar.
3. `Ctrl+Shift+L`'ye tekrar bas, kilitlenir ve tıklamalar oyuna geçer.

| Platform | Ne yazacaksın |
|---|---|
| Kick | kanal adı (örn. `xqc`) |
| Twitch | kanal adı (örn. `shroud`) |
| YouTube | `@kanaladı`, kanal adı ya da yayın linki. Yayın canlı olmalı |
| X | canlı yayın linki (örn. `https://x.com/i/broadcasts/1AbCdEfGhIjKl`), yayının paylaş menüsünden alabilirsin |

| Kısayol | Ne yapar |
|---|---|
| `Ctrl+Shift+L` | düzenleme modu aç/kapat |
| `Ctrl+Shift+K` | chati göster / gizle |
| Tepsi simgesi | sol tık: ayarlar, sağ tık: menü ve çıkış |

> **Önemli:** oyun **kenarlıksız pencere (borderless windowed)** modunda olmalı. Tam ekran (exclusive fullscreen) modunda hiçbir overlay görünmez.

## Neler var

- Şeffaf, her zaman üstte, tıklamayı geçiren pencere
- Kick, Twitch, YouTube ve X desteği, hepsi aynı anda tek chatte
- Her mesajda platform logosu (kapatılabilir)
- Mesajlar belli süre sonra kaybolur (ayarlanabilir)
- Emote desteği
- `!komut` ve bot mesajlarını gizleme
- Mod ve abone etiketi
- Yazı boyutu, opaklık, genişlik, yükseklik ayarı (kaydedilir)
- İstersen Windows ile birlikte başlatma

## Platformlar hakkında

Resmi bir uygulama değil, Kick, Twitch, YouTube ya da X ile bağlantısı yok. Sadece chati **okur**, mesaj yazamaz, giriş istemez.

- **Twitch:** giriş yapmadan herkese açık chat bağlantısını kullanır.
- **Kick ve YouTube:** sitelerin resmi olmayan, belgelenmemiş bağlantılarını kullanır. Bir şeyi değiştirirlerse program o platformda çalışmayı bırakabilir (kodlar `kick.js` ve `youtube.js` dosyalarında).
- **X:** resmi chat API'si yok, canlı yayınların herkese açık uçlarını kullanır. Yayın linkini yapıştırman gerekir. Yayın bulunamazsa 20 saniyede bir tekrar dener. Kod `x.js` dosyasında.

## Sorun çıkarsa

- **Kick'te "Kanal bilgisi alınamadı":** Kick isteği engellemiş olabilir. `%APPDATA%/chat-overlay/config.json` içine `chatroomId` ve `channelId` değerlerini elle yaz.
- **Kick'te bağlanıyor ama mesaj gelmiyor:** `DEBUG_RAW=1 npm start` ile açıp konsoldaki ham olaylara bak.
- **YouTube'da yayın bulunamadı:** yayının canlı olduğundan emin ol. Direkt yayın linkini dene ya da kanal sayfasındaki tam `@adını` yaz.
- **YouTube chat geç geliyor:** `youtube.js` başındaki `POLL_MAX_MS` değerini küçült (ms). Çok küçültürsen YouTube istekleri yavaşlatabilir.
- **Twitch'te bağlanamıyor:** kanal adını doğru yazdığına bak (link yapıştırsan da olur).

## Kaynaktan çalıştırma

[Node.js](https://nodejs.org) 18 ya da üstü gerekir.

```bash
npm install
npm start
```

Kurulum dosyasını derlemek için: `npm run dist`

## Yapan

Kendim yaptım, yazılım öğreniyorum, o yüzden hata olabilir. Sorun ve önerilerini Issues kısmından yazabilirsin.

## Lisans

MIT
