/**
 * Fetch YOLOv8n detect + pose ONNX into apps/web/public/models.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const outDir = path.join(__dirname, '..', 'apps', 'web', 'public', 'models');
fs.mkdirSync(outDir, { recursive: true });

const models = [
  {
    id: 'yolov8n',
    task: 'detect',
    file: 'yolov8n.onnx',
    label: 'YOLOv8n',
    url: 'https://huggingface.co/Kalray/yolov8/resolve/main/yolov8n.onnx',
  },
  {
    id: 'yolov8n-pose',
    task: 'pose',
    file: 'yolov8n-pose.onnx',
    label: 'YOLOv8n pose',
    url: 'https://huggingface.co/Xenova/yolov8-pose-onnx/resolve/main/yolov8n-pose.onnx',
  },
];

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
  for (const model of models) {
    const outFile = path.join(outDir, model.file);
    if (fs.existsSync(outFile) && fs.statSync(outFile).size > 1_000_000) {
      console.log('Model already present:', outFile);
      continue;
    }
    console.log('Downloading', model.url);
    await get(model.url, outFile);
    console.log('Saved', outFile, fs.statSync(outFile).size, 'bytes');
  }
  const manifest = {
    models: models.map((model) => ({
      id: model.id,
      task: model.task,
      url: `/models/${model.file}`,
      bytes: fs.statSync(path.join(outDir, model.file)).size,
      label: model.label,
    })),
  };
  const manifestPath = path.join(outDir, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log('Wrote', manifestPath);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
