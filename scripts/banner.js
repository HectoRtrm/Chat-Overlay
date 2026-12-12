// npm install'ın başında ve sonunda cmd'ye bilgi yazıyo
const step = process.argv[2];
const line = '='.repeat(56);

if (step === 'post') {
  console.log(`\n${line}\n  KURULUM BİTTİ\n  başlatmak için:  npm start\n  (bi dahaki sefere ilerleme çubuğu için: npm run kur)\n\n  Geliştirici: HectoRtrm  Saygılar\n${line}\n`);
}
