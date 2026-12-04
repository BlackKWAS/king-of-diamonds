'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { PNG } = require('../.tools/chip-psd/node_modules/pngjs');
const { writePsdBuffer } = require('../.tools/chip-psd/node_modules/ag-psd');

const ROOT = path.resolve(__dirname, '..');
const OUTPUT = path.join(ROOT, 'artifacts', 'chip-template');
const LAYERS = path.join(OUTPUT, 'layers');

function readLayer(name, options = {}) {
  const file = path.join(LAYERS, name + '.png');
  const png = PNG.sync.read(fs.readFileSync(file));
  return {
    name,
    top: 0,
    left: 0,
    bottom: png.height,
    right: png.width,
    opacity: options.opacity == null ? 1 : options.opacity,
    blendMode: options.blendMode || 'normal',
    imageData: {
      width: png.width,
      height: png.height,
      data: new Uint8Array(png.data),
    },
  };
}

function main() {
  const preview = PNG.sync.read(
    fs.readFileSync(path.join(OUTPUT, 'chip-template-preview.png'))
  );
  const group = (name, children) => ({ name, opened: true, children });
  const spots = Array.from({ length: 8 }, (_, index) =>
    readLayer(`11_Edge_Spot_${String(index + 1).padStart(2, '0')}`)
  );
  const psd = {
    width: preview.width,
    height: preview.height,
    channels: 3,
    bitsPerChannel: 8,
    colorMode: 3,
    imageData: {
      width: preview.width,
      height: preview.height,
      data: new Uint8Array(preview.data),
    },
    children: [
      group('90_Effects', [
        readLayer('90_Soft_Highlight', { opacity: .35, blendMode: 'screen' }),
        readLayer('80_Clay_Texture', { opacity: .13, blendMode: 'overlay' }),
      ]),
      group('30_Center', [
        readLayer('30_Value_5'),
        readLayer('21_Inner_Ring_Gold'),
        readLayer('20_Inner_Face'),
      ]),
      group('11_Edge_Spots_8', spots),
      group('10_Base_And_Shadow', [
        readLayer('10_Base_Red'),
        readLayer('00_Shadow'),
      ]),
    ],
  };
  const buffer = writePsdBuffer(psd);
  const output = path.join(OUTPUT, 'Clay_Chip_1000_Red5_Editable.psd');
  fs.writeFileSync(output, buffer);
  console.log(`PSD=${output}`);
  console.log(`BYTES=${buffer.length}`);
}

main();
