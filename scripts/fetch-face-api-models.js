/**
 * Sync face-api.js weights into apps/web/public/models/face-api.
 * Prefers copying from node_modules/@vladmandic/face-api/model after npm install.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const outDir = path.join(__dirname, '..', 'apps', 'web', 'public', 'models', 'face-api');
const localDir = path.join(
  __dirname,
  '..',
  'apps',
  'web',
  'node_modules',
  '@vladmandic',
  'face-api',
  'model',
);

const files = [
  'tiny_face_detector_model-weights_manifest.json',
  'tiny_face_detector_model.bin',
  'face_landmark_68_tiny_model-weights_manifest.json',
  'face_landmark_68_tiny_model.bin',
  'face_recognition_model-weights_manifest.json',
  'face_recognition_model.bin',
];

const cdnBase = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';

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
  fs.mkdirSync(outDir, { recursive: true });
  for (const file of files) {
    const dest = path.join(outDir, file);
    const src = path.join(localDir, file);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
      console.log('Face model already present:', dest);
      continue;
    }
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dest);
      console.log('Copied', dest, fs.statSync(dest).size, 'bytes');
      continue;
    }
    console.log('Downloading', cdnBase + file);
    await get(cdnBase + file, dest);
    console.log('Saved', dest, fs.statSync(dest).size, 'bytes');
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
