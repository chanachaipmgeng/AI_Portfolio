/**
 * Fetch MediaPipe HandLandmarker .task into apps/web/public/models (gitignored).
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const outDir = path.join(__dirname, '..', 'apps', 'web', 'public', 'models');
fs.mkdirSync(outDir, { recursive: true });

const MODEL = {
  file: 'hand_landmarker.task',
  url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
};

function get(target, file, redirects = 0) {
  return new Promise((resolve, reject) => {
    https
      .get(target, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          if (redirects > 5) {
            reject(new Error('Too many redirects'));
            return;
          }
          get(res.headers.location, file, redirects + 1).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode} for ${target}`));
          return;
        }
        const stream = fs.createWriteStream(file);
        res.pipe(stream);
        stream.on('finish', () => {
          stream.close();
          resolve();
        });
      })
      .on('error', reject);
  });
}

(async () => {
  const outFile = path.join(outDir, MODEL.file);
  if (fs.existsSync(outFile) && fs.statSync(outFile).size > 100_000) {
    console.log('Hand landmarker already present:', outFile, fs.statSync(outFile).size, 'bytes');
    return;
  }
  console.log('Downloading', MODEL.url);
  await get(MODEL.url, outFile);
  console.log('Saved', outFile, fs.statSync(outFile).size, 'bytes');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
