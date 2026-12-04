/* 用 Chromium 解码 OGG，并按指定增益/偏移混成微信兼容的 WAV。 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(
  'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
);

function parseTrack(value) {
  const [filePath, gainText, offsetText] = value.split('|');
  return {
    filePath,
    gain: gainText == null ? 1 : Number(gainText),
    offset: offsetText == null ? 0 : Number(offsetText),
  };
}

async function main() {
  const output = process.argv[2];
  const trackArgs = process.argv.slice(3);
  if (!output || !trackArgs.length) {
    throw new Error('用法: node convert-ogg-to-wav.js 输出.wav 输入.ogg|增益|偏移 ...');
  }
  const tracks = trackArgs.map(parseTrack).map(track => ({
    ...track,
    base64: fs.readFileSync(track.filePath).toString('base64'),
  }));

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    const base64 = await page.evaluate(async inputTracks => {
      const audioContext = new AudioContext();
      const decoded = [];
      for (const track of inputTracks) {
        const bytes = Uint8Array.from(atob(track.base64), char => char.charCodeAt(0));
        const buffer = await audioContext.decodeAudioData(bytes.buffer.slice(0));
        decoded.push({ ...track, buffer });
      }
      const sampleRate = Math.max(...decoded.map(track => track.buffer.sampleRate));
      const totalSamples = Math.max(...decoded.map(track =>
        Math.ceil((track.offset + track.buffer.duration) * sampleRate)
      ));
      const mixed = new Float32Array(totalSamples);
      for (const track of decoded) {
        const start = Math.round(track.offset * sampleRate);
        for (let channel = 0; channel < track.buffer.numberOfChannels; channel++) {
          const data = track.buffer.getChannelData(channel);
          const channelGain = track.gain / track.buffer.numberOfChannels;
          for (let index = 0; index < data.length; index++) {
            mixed[start + index] += data[index] * channelGain;
          }
        }
      }
      let peak = 0;
      for (const sample of mixed) peak = Math.max(peak, Math.abs(sample));
      const normalize = peak > 0 ? 0.9 / peak : 1;
      const bytesPerSample = 2;
      const buffer = new ArrayBuffer(44 + mixed.length * bytesPerSample);
      const view = new DataView(buffer);
      function writeText(offset, value) {
        for (let index = 0; index < value.length; index++) {
          view.setUint8(offset + index, value.charCodeAt(index));
        }
      }
      writeText(0, 'RIFF');
      view.setUint32(4, 36 + mixed.length * bytesPerSample, true);
      writeText(8, 'WAVE');
      writeText(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * bytesPerSample, true);
      view.setUint16(32, bytesPerSample, true);
      view.setUint16(34, 16, true);
      writeText(36, 'data');
      view.setUint32(40, mixed.length * bytesPerSample, true);
      for (let index = 0; index < mixed.length; index++) {
        const sample = Math.max(-1, Math.min(1, mixed[index] * normalize));
        view.setInt16(44 + index * bytesPerSample, sample * 0x7fff, true);
      }
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let index = 0; index < bytes.length; index += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
      }
      return btoa(binary);
    }, tracks);
    fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
    fs.writeFileSync(output, Buffer.from(base64, 'base64'));
    console.log('WAV WRITTEN ' + output);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
