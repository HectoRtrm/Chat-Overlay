/*
 * kurulum: paketleri indirirken ilerleme çubuğu gösteriyo
 *   1) npm paketleri  -> çubuk, indirilen paket sayısına göre doluyo
 *   2) electron dosyası (~100 MB) -> electron'un kendi indirme çubuğu
 * çalıştırmak için:  node scripts/kur.js   (ya da kur.bat'a çift tıkla)
 */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
process.chdir(root);

const tty = !!process.stdout.isTTY;
const BAR = 30;

// toplam paket sayısı kilit dosyasından, çubuğun yüzdesi buna göre
let total = 0;
try { total = Object.keys(JSON.parse(fs.readFileSync('package-lock.json', 'utf8')).packages).length - 1; } catch {}

const seen = new Set();
let lastName = '';
let lastTenth = -1;

function draw(final = false) {
  const done = seen.size;
  const pct = final ? 100 : total ? Math.min(99, Math.floor((done / total) * 100)) : 0;
  const filled = Math.round((pct / 100) * BAR);
  const bar = '█'.repeat(filled) + '░'.repeat(BAR - filled);
  // bitince gerçek sayıyı yaz (kilit dosyası başka işletim sistemlerinin paketlerini de sayıyo)
  const count = final ? `${done}/${done}` : total ? `${Math.min(done, total)}/${total}` : String(done);
  const head = `  [${bar}] ${String(pct).padStart(3)}%  ${count}  `;
  if (tty) {
    const room = Math.max(10, Math.min(process.stdout.columns || 80, 100) - head.length - 1);
    const line = head + lastName.slice(0, room);
    process.stdout.write('\r' + line.padEnd(Math.min(process.stdout.columns || 80, 100) - 1));
  } else if (final || Math.floor(pct / 10) > lastTenth) {   // terminal değilse (log dosyası) her %10'da bi satır
    lastTenth = Math.floor(pct / 10);
    console.log(head.trimEnd());
  }
}

function onLine(line) {
  const m = /(https?:\/\/\S+?\.tgz)/.exec(line);
  if (!m || seen.has(m[1])) return;
  seen.add(m[1]);
  lastName = path.basename(m[1]).replace(/\.tgz$/, '');
  draw();
}

function installPackages() {
  return new Promise((resolve) => {
    // scriptleri kapatıyoz, electron'u ikinci adımda kendimiz indiriyoz (kendi çubuğu görünsün diye)
    const child = spawn('npm', ['install', '--ignore-scripts', '--loglevel=http', '--progress=false', '--no-audit', '--no-fund'], {
      shell: true, cwd: root
    });
    const tail = [];
    let buf = '';
    const feed = (chunk) => {
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const l of lines) {
        tail.push(l);
        if (tail.length > 25) tail.shift();
        onLine(l);
      }
    };
    child.stdout.on('data', feed);
    child.stderr.on('data', feed);
    child.on('error', (e) => { console.error('\nnpm başlatılamadı:', e.message); resolve(1); });
    child.on('close', (code) => {
      if (code === 0) { draw(true); if (tty) process.stdout.write('\n'); }
      else {
        if (tty) process.stdout.write('\n');
        console.error('\nKurulum hata verdi, son satırlar:\n' + tail.filter((l) => !/npm http|deprecated/.test(l)).join('\n'));
      }
      resolve(code);
    });
  });
}

(async () => {
  console.log('\n========================================================');
  console.log('  Chat Overlay kuruluyor');
  console.log('========================================================\n');

  console.log('  1/2  Paketler indiriliyor\n');
  draw();
  const code = await installPackages();
  if (code !== 0) process.exit(code || 1);

  console.log('\n  2/2  Electron indiriliyor (yaklaşık 100 MB, ilk seferde biraz sürer)\n');
  const installJs = path.join(root, 'node_modules', 'electron', 'install.js');
  if (fs.existsSync(path.join(root, 'node_modules', 'electron', 'path.txt'))) {
    console.log('  zaten indirilmiş, atlandı');
  } else if (fs.existsSync(installJs)) {
    const r = spawnSync(process.execPath, [installJs], { stdio: 'inherit' });   // electron'un kendi çubuğu burda görünür
    if (r.status !== 0) { console.error('\nElectron indirilemedi. İnternetini kontrol edip tekrar dene.'); process.exit(r.status || 1); }
  }

  console.log('\n========================================================');
  console.log('  KURULUM BİTTİ');
  console.log('  başlatmak için:  npm start');
  console.log('');
  console.log('  Geliştirici: HectoRtrm  Saygılar');
  console.log('========================================================\n');
})();
