# Chat Overlay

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

<img src="renderer/icons/imza.png" alt="HectoRtrm" height="40">

## Lisans

MIT
