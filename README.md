# Chat Overlay

kick, twitch, youtube ve x (twitter) chatini ekranın üstünde şeffaf gösteren küçük bir program. kanal adını yazıyosun, chat oyunun ya da videonun üstünde akıyor, alt tab yapmana gerek kalmıyor. tıklamalar altındaki pencereye geçiyor. yayıncıysan tek monitörde chati okuma derdi bitiyor

kendim yaptım, yazılım öğreniyorum o yüzden hata olabilir

## Neler var

- 4 platform aynı anda (kick, twitch, youtube, x), her mesajda platform rozeti
- 7TV, BetterTTV ve FrankerFaceZ emote'ları (kick'te sadece 7TV çalışıyo, bttv ve ffz kick'i desteklemiyo)
- abonelik, hediye, baskın, bits, bağış ve üyelik bildirimleri (kick, twitch, youtube)
- silinen / banlanan mesajlar ekrandan kalkar
- engelli kelime ve kullanıcı, vurgulanacak kelimeler, bot ve `!komut` gizleme
- profiller: oyuna göre ayar kaydet / yükle
- sesli okuma (tümü, sadece vurgulananlar ya da sadece bildirimler)
- OBS tarayıcı kaynağı
- ekran kaydında gizleme seçeneği
- Türkçe / İngilizce arayüz
- şeffaf, her zaman üstte, tıklamayı geçiren pencere
- mesajlar belli süre sonra kayboluyo, mod ve abone etiketi
- yazı boyutu, opaklık, genişlik, yükseklik ayarı (hepsi kaydediliyor)

## Kurulum

önce [Node.js](https://nodejs.org) kurman lazım (18 ya da üstü)

1. bu sayfada yeşil **Code** butonuna bas, sonra **Download ZIP** de
2. zipi bi klasöre çıkar
3. klasördeki **`kur.bat`** dosyasına çift tıkla

`kur.bat` paketleri ilerleme çubuğuyla indirir, sonra electron'u indirir ve programı açar. komutla yapmak istersen o klasörde cmd ya da terminal açıp:

```bash
npm run kur
npm start
```

düz `npm install` de çalışır ama ilerleme çubuğu göstermez, sadece uzun bi yazı akar. sarı `deprecated` uyarıları çıkabilir, normal

## Kullanım

ilk açılışta ayar paneli kendiliğinden açılır. sonra istediğin zaman `Ctrl+Shift+L` ile açıp kapatabilirsin. kullanmak istediğin platformların kanalını yaz, **Bağlan**'a bas. istersen hepsini doldur, hepsi aynı chatte akar. boş bıraktığın platforma bağlanmaz

| Platform | Ne yazacaksın |
|---|---|
| Kick | kanal adı (örn. `xqc`) |
| Twitch | kanal adı (örn. `shroud`) |
| YouTube | `@kanaladı`, kanalın görünen adı ya da yayın linki. yayın şu an canlı olmalı |
| X | canlı yayın linki (örn. `https://x.com/i/broadcasts/1AbCdEfGhIjKl`) |

| Kısayol | Ne yapar |
|---|---|
| `Ctrl+Shift+L` | düzenleme modu. ayar paneli açılır, pencereyi sürükleyebilirsin. tekrar basınca kilitlenir ve tıklamalar oyuna geçer |
| `Ctrl+Shift+K` | chati göster / gizle |
| tepsi simgesi | sol tık ayarlar, sağ tık menü ve çıkış |

## Önemli: oyun modu

oyun **kenarlıksız pencere (borderless windowed)** modunda olmalı. tam ekran (exclusive fullscreen) modunda hiçbir overlay görünmez

## Ayar paneli

panelde bölümler var, tıklayınca açılıyo.

- **Görünüm:** yazı boyutu, opaklık, kaybolma süresi, genişlik, yükseklik, platform rozeti, emote'lar, bildirimler
- **Filtreler:** `!komut` ve bot gizleme. engelli kelime, engelli kullanıcı ve vurgulanacak kelimeleri virgülle ayırıp yaz. engelli kelime geçen mesaj hiç gösterilmez, vurgulanacak kelime geçen mesaj sarı çerçeveyle çıkar
- **Sesli okuma:** windowsun kendi sesiyle okur. modu seç (kapalı, tümü, sadece vurgulananlar, sadece bildirimler), ses ve hızı ayarla. okuma birikirse yeni mesajları atlar ki geriden gelmesin
- **Profiller:** bi ad yazıp Kaydet'e bas (örn. Valorant), sonra listeden seçince o ayarlar yüklenir. görünüm, filtre, ses ve pencere yeri/boyutu profile girer, kanal adları girmez
- **OBS ve gizlilik:** aşağıda
- **Dil:** Türkçe / English, anında değişir

## OBS

1. panelde **OBS tarayıcı kaynağını aç**ı işaretle
2. altta çıkan adresi kopyala (örn. `http://127.0.0.1:7878`)
3. OBS'te **Kaynak ekle → Tarayıcı**, adresi yapıştır, genişlik ve yüksekliği istediğin gibi ayarla

ayar panelinden yaptığın değişiklikler OBS'e de anında yansır. adres sadece bu bilgisayardan açılır, başka bilgisayar ya da internet erişemez. port doluysa panelden değiştirebilirsin. obs sayfası sesli okumaz, yoksa iki kere duyarsın

**Ekran kaydında gizle:** işaretlersen overlay penceresi ekran kaydında ve yayında görünmez olur (OBS tarayıcı kaynağı etkilenmez). windows 10 (2004) ve üstünde çalışır. yayına başlamadan önce kendin dene

## Platformlar hakkında

resmi bi uygulama değil, kick twitch youtube ya da x ile bi bağlantısı yok. sadece chati okuyo, mesaj yazamaz, giriş de istemiyo

- **Twitch:** giriş yapmadan herkese açık chat bağlantısı kullanıyo. abonelik, hediye, baskın ve bits bildirimleri de aynı bağlantıdan geliyo
- **Kick ve YouTube:** siteleri resmi olmayan belgelenmemiş bağlantılar kullanıyo. bi şeyi değiştirirlerse program o platformda çalışmayı bırakabilir. kodları ayrı dosyalarda (`kick.js`, `youtube.js`), bi şey bozulursa sadece orayı düzeltmek yetiyo
- **X:** x'in resmi bi chat apisi yok, x canlı yayınları eski periscope altyapısını kullanıyo, program onun herkese açık uçlarını kullanıyo. kullanıcı adı yetmiyo, yayın linkini yapıştırman lazım (yayının paylaş menüsünden alabilirsin). yayın bitince ya da bulunamayınca 20 saniyede bi tekrar dener. kodu `x.js` dosyasında
- **Bildirimler:** abonelik, hediye, baskın, bits, bağış ve üyelik olayları kick ve youtube'da resmi olmayan bağlantılardan geldiği için bozulabilir. x'te bildirim yok
- **Emote'lar:** 7TV, BTTV ve FFZ herkese açık apilerinden çekiliyo. internet yoksa ya da api kapalıysa o emote'lar yazı olarak görünür, geri kalan çalışmaya devam eder

şimdilik başka platform yok (trovo vs.)

## Sorun çıkarsa

- **Kick'te "Kanal bilgisi alınamadı"** yazıyosa: kick isteği engellemiş olabilir. `config.json` içine `chatroomId` ve `channelId` değerlerini elle yaz. dosya windowsta `%APPDATA%/chat-overlay/config.json` konumunda
- **Kick'te bağlanıyo ama mesaj gelmiyo ya da bildirimler çıkmıyo**: `DEBUG_RAW=1 npm start` ile açıp konsoldaki ham olaylara bak
- **YouTube'da "canlı yayın bulunamadı"** yazıyosa: yayın canlı mı bak, kanal adı yerine direkt yayın linkini dene
- **YouTube'da "404" / "bulunamadı"** yazıyosa: kanalın tam `@adını` yaz (ekrandaki isim değil, kanal sayfasındaki @ ile başlayan ad) ya da direkt yayın linkini yapıştır
- **YouTube chat geç geliyosa**: `youtube.js` başındaki `POLL_MAX_MS` değerini küçült (ms). çok küçültürsen YouTube istekleri yavaşlatabilir
- **Twitch'te bağlanamıyo**: kanal adını doğru yazdığına bak (link yapıştırsan da olur)
- **OBS adresi açılmıyo**: panelde hata yazıyosa port doludur, başka bi port yaz. adresi `localhost` ya da `127.0.0.1` ile aç, başka bi adres çalışmaz
- **Sesli okuma çalışmıyo**: windows ayarlarında seçtiğin dilin sesi kurulu mu bak (Türkçe için Türkçe ses paketi)
- **Kurulum çubuğu çıkmıyo**: `npm install` değil `npm run kur` ya da `kur.bat` kullan

## Exe yapmak

kurulum dosyası (`.exe`) üretmek için:

```bash
npm run dist
```

çıktı `dist` klasörüne düşer. github'a `v` ile başlayan bi etiket (örn. `v0.4.0`) atınca `.github/workflows/build.yml` da aynısını otomatik yapıp release'e ekler

## Yapan

<img src="renderer/icons/imza.png" alt="HectoRtrm" height="40">

Geliştirici: HectoRtrm

## Lisans

MIT
