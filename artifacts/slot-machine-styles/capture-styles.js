/* 老虎机外观方向预览：只改视觉样式，不改已经确认的转轮动画。 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const outputDir = __dirname;
const python = 'C:/Users/35314/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe';

const styles = [
  {
    key: 'obsidian',
    name: 'A · 黑曜石黄铜',
    css: `
      .desktop-slot-loader.style-obsidian .desktop-slot-loader__machine {
        width: 420px;
        padding: 48px 25px 20px;
        border-radius: 5px;
        border-color: rgba(205, 166, 82, .66);
        background:
          linear-gradient(135deg, rgba(255,255,255,.055), transparent 24%),
          linear-gradient(180deg, #191711 0%, #090907 58%, #050505 100%);
        box-shadow:
          inset 0 1px 0 rgba(255, 239, 183, .2),
          inset 0 -10px 24px rgba(0,0,0,.7),
          0 30px 80px rgba(0,0,0,.78),
          0 0 46px rgba(185,132,39,.12);
      }
      .style-obsidian .desktop-slot-loader__machine::before,
      .style-obsidian .desktop-slot-loader__machine::after {
        width: 3px;
        border-radius: 0;
        background: linear-gradient(#725217, #d8b55c 45%, #4d3510);
      }
      .style-obsidian .desktop-slot-loader__crown {
        left: 16px; right: 16px; top: 10px; height: 30px;
        border: 0; background: rgba(0,0,0,.34);
        color: #d9c181; letter-spacing: 4px;
      }
      .style-obsidian .desktop-slot-loader__crown i {
        width: 3px; height: 3px; animation: none; opacity: .72;
        box-shadow: none;
      }
      .style-obsidian .desktop-slot-loader__window {
        gap: 7px; padding: 8px; border-radius: 3px;
        border-color: #8e6b2d; background: #030303;
      }
      .style-obsidian .desktop-slot-loader__reel { border-radius: 2px; }
      .style-obsidian .desktop-slot-loader__console {
        min-height: 52px; margin-top: 8px; padding: 8px 12px;
        border-radius: 2px;
        border-color: rgba(174,132,48,.42);
        background: linear-gradient(180deg, #14231c, #08110d);
      }
      .style-obsidian .desktop-slot-loader__lever {
        right: -18px; top: 137px; width: 28px;
      }
    `,
  },
  {
    key: 'navy',
    name: 'B · 海军蓝烟熏银',
    css: `
      .desktop-slot-loader.style-navy .desktop-slot-loader__machine {
        width: 430px;
        padding: 50px 28px 22px;
        border-radius: 22px;
        border-color: rgba(168, 195, 203, .72);
        background:
          linear-gradient(120deg, rgba(180,214,221,.08), transparent 34%),
          linear-gradient(180deg, #173545 0%, #0a1b26 54%, #040b11 100%);
        box-shadow:
          inset 0 1px 0 rgba(236,249,250,.13),
          inset 0 -12px 28px rgba(0,0,0,.62),
          0 30px 80px rgba(0,0,0,.76);
      }
      .style-navy .desktop-slot-loader__machine::before,
      .style-navy .desktop-slot-loader__machine::after {
        width: 5px; border-radius: 5px;
        background: linear-gradient(#607e87, #dcebed 46%, #38515a);
      }
      .style-navy .desktop-slot-loader__crown {
        inset-inline: 23px; top: 13px;
        color: #b8ced3; border-color: rgba(184,206,211,.27);
      }
      .style-navy .desktop-slot-loader__crown i {
        background: #c7e3e8; animation-duration: 2.1s;
        box-shadow: 0 0 7px rgba(190,225,232,.44);
      }
      .style-navy .desktop-slot-loader__window {
        border-color: #9eb4ba; border-radius: 15px;
        background: #061016;
        box-shadow: inset 0 0 24px rgba(0,0,0,.92), 0 0 0 1px rgba(220,240,243,.1);
      }
      .style-navy .desktop-slot-loader__reel {
        border-color: rgba(196,218,222,.42); border-radius: 9px;
      }
      .style-navy .desktop-slot-loader__console {
        min-height: 58px; border-radius: 8px 8px 14px 14px;
        border-color: rgba(161,193,200,.38);
        background: linear-gradient(180deg, #102b37, #06131b);
      }
      .style-navy .desktop-slot-loader__lever {
        right: -20px; top: 142px; width: 30px;
        filter: saturate(.15) brightness(1.25);
      }
      .style-navy .desktop-slot-loader__lever-stem {
        background: linear-gradient(90deg, #405b63, #d5e5e7, #516a70);
      }
    `,
  },
  {
    key: 'walnut',
    name: 'C · 酒红胡桃木',
    css: `
      .desktop-slot-loader.style-walnut .desktop-slot-loader__machine {
        width: 430px;
        padding: 55px 30px 24px;
        border-radius: 34px 34px 16px 16px;
        border-color: rgba(214, 177, 91, .68);
        background:
          repeating-linear-gradient(93deg, rgba(255,255,255,.025) 0 1px, transparent 1px 18px),
          linear-gradient(180deg, #471a1b 0%, #27100f 55%, #100706 100%);
        box-shadow:
          inset 0 2px 0 rgba(255,225,157,.17),
          inset 0 -14px 30px rgba(0,0,0,.58),
          0 32px 84px rgba(0,0,0,.76);
      }
      .style-walnut .desktop-slot-loader__machine::before,
      .style-walnut .desktop-slot-loader__machine::after {
        width: 8px; border-radius: 12px;
        background: linear-gradient(90deg, #4f2b0d, #d4ad4d 42%, #6f4314);
      }
      .style-walnut .desktop-slot-loader__crown {
        top: 17px; color: #eddba9; border-color: rgba(222,192,113,.36);
      }
      .style-walnut .desktop-slot-loader__window {
        border-color: #b78b3a; border-radius: 12px; background: #080404;
      }
      .style-walnut .desktop-slot-loader__reel {
        border-color: rgba(225,190,102,.42); border-radius: 7px;
      }
      .style-walnut .desktop-slot-loader__console {
        border-radius: 5px 5px 14px 14px;
        border-color: rgba(211,172,77,.5);
        background: linear-gradient(180deg, #2e1914, #130b09);
      }
      .style-walnut .desktop-slot-loader__lever {
        right: -27px; top: 145px;
      }
    `,
  },
  {
    key: 'ivory',
    name: 'D · 象牙珐琅',
    css: `
      .desktop-slot-loader.style-ivory .desktop-slot-loader__machine {
        width: 385px;
        padding: 48px 24px 20px;
        border-radius: 8px;
        border-color: rgba(118, 94, 52, .84);
        background:
          linear-gradient(135deg, rgba(255,255,255,.38), transparent 30%),
          linear-gradient(180deg, #eee3c9 0%, #cbb98f 58%, #a58c5a 100%);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.88),
          inset 0 -9px 20px rgba(62,43,17,.23),
          0 28px 74px rgba(0,0,0,.66);
      }
      .style-ivory .desktop-slot-loader__machine::before,
      .style-ivory .desktop-slot-loader__machine::after {
        width: 4px;
        background: linear-gradient(#6c4c1e, #d7b659 46%, #71501e);
      }
      .style-ivory .desktop-slot-loader__crown {
        left: 14px; right: 14px; top: 10px; height: 28px;
        color: #4e3517; border-color: rgba(80,54,20,.32);
        background: rgba(255,250,231,.26);
      }
      .style-ivory .desktop-slot-loader__crown i {
        background: #75511c; box-shadow: none; animation: none;
      }
      .style-ivory .desktop-slot-loader__window {
        border-color: #67491c; border-radius: 4px; background: #0c0d0b;
      }
      .style-ivory .desktop-slot-loader__reel {
        border-color: rgba(237,216,163,.5); border-radius: 2px;
      }
      .style-ivory .desktop-slot-loader__console {
        min-height: 52px; border-radius: 2px;
        border-color: rgba(91,65,25,.45);
        background: linear-gradient(180deg, #18221c, #0a100c);
      }
      .style-ivory .desktop-slot-loader__lever {
        right: -22px; top: 133px;
        filter: saturate(.5) brightness(.88);
      }
      .style-ivory .desktop-slot-loader__lever-knob {
        background: radial-gradient(circle at 34% 28%, #f0d99c, #8c6a26 48%, #3f2a0b 80%);
      }
    `,
  },
];

(async () => {
  fs.mkdirSync(outputDir, { recursive: true });
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: [
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
    ],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => {
    sessionStorage.setItem('night-card-room-profile-picked-session', '1');
  });

  for (const style of styles) {
    await page.goto(pathToFileURL(
      path.resolve('game/5-card-draw/index.html')
    ).href, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.desktop-slot-loader.is-visible');
    await page.addStyleTag({ content: style.css });
    await page.evaluate(key => {
      document.querySelector('.desktop-slot-loader')
        ?.classList.add('style-' + key);
    }, style.key);
    await page.waitForSelector('.desktop-slot-loader.is-settling');
    await page.waitForTimeout(160);
    await page.screenshot({
      path: path.join(outputDir, style.key + '.png'),
      clip: { x: 250, y: 70, width: 780, height: 660 },
    });
    console.log('captured:', style.name);
  }
  await browser.close();

  const combine = spawnSync(python, [
    path.join(outputDir, 'make-contact-sheet.py'),
    outputDir,
  ], {
    encoding: 'utf8',
    stdio: 'inherit',
  });
  if (combine.status !== 0) process.exit(combine.status || 1);
})().catch(error => {
  console.error(error);
  process.exit(1);
});
