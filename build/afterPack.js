// signAndEditExecutable kapalı olduğu için electron-builder exe'nin ikonunu değiştirmiyo
// burda paketlemeden hemen sonra rcedit ile kendimiz yazıyoruz
const path = require('path');
const fs = require('fs');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const exe = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const icon = path.join(context.packager.projectDir, 'build', 'icon.ico');
  if (!fs.existsSync(exe) || !fs.existsSync(icon)) return;
  const mod = require('rcedit');
  const rcedit = mod.rcedit || mod.default || mod;
  await rcedit(exe, { icon });
  console.log('  • exe ikonu değiştirildi');
};
