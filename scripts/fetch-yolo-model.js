#!/usr/bin/env node
/**
 * Fetch YOLOv8n ONNX into apps/web/public/models for the edge vision playground.
 */
const fs = require('fs');
const path = require('path');
const https = require('https');

const outDir = path.join(__dirname, '..', 'apps', 'web', 'public', 'models');
const outFile = path.join(outDir, 'yolov8n.onnx');
const url = 'https://huggingface.co/Kalray/yolov8/resolve/main/yolov8n.onnx';

fs.mkdirSync(outDir, { recursive: true });
if (fs.existsSync(outFile) && fs.statSync(outFile).size > 1_000_000) {
  console.log('Model already present:', outFile);
  process.exit(0);
}

console.log('Downloading', url);
const file = fs.createWriteStream(outFile);

function get(target, redirects = 0) {
  https
    .get(target, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        if (redirects > 5) {
          throw new Error('Too many redirects');
        }
        get(res.headers.location, redirects + 1);
        return;
      }
      if (res.statusCode !== 200) {
        throw new Error(`HTTP ${res.statusCode}`);
      }
      res.pipe(file);
      file.on('finish', () => {
        file.close();
        console.log('Saved', outFile, fs.statSync(outFile).size, 'bytes');
      });
    })
    .on('error', (err) => {
      fs.unlink(outFile, () => undefined);
      console.error(err);
      process.exit(1);
    });
}

get(url);
