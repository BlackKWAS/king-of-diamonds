'use strict';

const {
  app, BrowserWindow, Menu, dialog, session, screen, ipcMain,
} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const APP_ID = 'com.privatecardroom.fivecarddraw';
const isTest = process.env.CARDROOM_TEST === '1';
// 桌面测试使用独立 userData，避免被正式版单实例锁唤醒，也避免污染本地档案。
if (isTest) {
  app.setPath('userData',
    path.join(app.getPath('temp'), 'king-of-diamonds-desktop-smoke'));
}
const hasBundledContent = fs.existsSync(path.join(__dirname, 'game'));
const sourceRoot = hasBundledContent ? __dirname : path.resolve(__dirname, '..');
const gameRoot = path.join(sourceRoot, 'game');
const entryFile = path.join(gameRoot, 'index.html');
const BASE_WIDTH = 1600;
const BASE_HEIGHT = 1000;
const ASPECT_RATIO = BASE_WIDTH / BASE_HEIGHT;
let mainWindow = null;
let scaleTimer = null;
let testFullscreen = false;

app.setName('方块K');
app.setAppUserModelId(APP_ID);
// 默认使用硬件合成保证界面流畅；实时动画诊断时可显式启用软件渲染。
if (process.env.CARDROOM_SOFTWARE_RENDERING === '1') {
  app.disableHardwareAcceleration();
}
app.commandLine.appendSwitch('force-color-profile', 'srgb');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function createWindow() {
  const iconPath = path.join(__dirname, 'app-icon.png');
  mainWindow = new BrowserWindow({
    width: BASE_WIDTH,
    height: BASE_HEIGHT,
    useContentSize: true,
    minWidth: 960,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#071b12',
    title: '方块K · KING OF DIAMONDS',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged || process.env.CARDROOM_DEVTOOLS === '1',
      backgroundThrottling: false,
      spellcheck: false,
      // 进入牌桌后会自动发牌，必须允许首轮洗牌/发牌声音在无额外点击时播放。
      autoplayPolicy: 'no-user-gesture-required',
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.setAspectRatio(ASPECT_RATIO);
  if (isTest) {
    // 测试窗口必须完全不可见，且不得抢焦点或出现在任务栏。
    mainWindow.setOpacity(0);
    mainWindow.setSkipTaskbar(true);
    mainWindow.setFocusable(false);
    mainWindow.webContents.setAudioMuted(true);
  }

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowed = pathToFileURL(gameRoot + path.sep).href;
    if (!targetUrl.startsWith(allowed)) event.preventDefault();
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const key = String(input.key || '').toLowerCase();
    const modifier = input.control || input.meta;
    // 桌面应用不响应浏览器的刷新、缩放、打印和保存快捷键。
    if (modifier && ['+', '=', '-', '0', 'r', 'p', 's'].includes(key)) {
      event.preventDefault();
      return;
    }
    if (input.key === 'F5' ||
        (input.alt && (input.key === 'ArrowLeft' ||
          input.key === 'ArrowRight'))) {
      event.preventDefault();
      return;
    }
    if (input.type === 'keyDown' && input.key === 'F11') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      event.preventDefault();
    }
  });

  mainWindow.once('ready-to-show', () => {
    if (!isTest) {
      const area = screen.getPrimaryDisplay().workAreaSize;
      let width = Math.min(BASE_WIDTH, Math.floor(area.width * .94));
      let height = Math.round(width / ASPECT_RATIO);
      if (height > area.height * .9) {
        height = Math.floor(area.height * .9);
        width = Math.round(height * ASPECT_RATIO);
      }
      mainWindow.setContentSize(width, height, true);
      mainWindow.center();
      mainWindow.show();
    }
    applyDesktopScale();
  });

  mainWindow.on('resize', () => {
    if (scaleTimer) clearTimeout(scaleTimer);
    scaleTimer = setTimeout(() => {
      scaleTimer = null;
      applyDesktopScale();
    }, 35);
  });

  const sendFullscreenState = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send(
      'window:fullscreen-changed',
      mainWindow.isFullScreen()
    );
  };
  mainWindow.on('enter-full-screen', sendFullscreenState);
  mainWindow.on('leave-full-screen', sendFullscreenState);

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
    applyDesktopScale();
  });

  mainWindow.webContents.on('did-fail-load', (_event, code, description) => {
    dialog.showErrorBox(
      '牌室加载失败',
      '无法打开游戏页面。\n错误码：' + code + '\n' + description
    );
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadFile(entryFile);
}

function applyDesktopScale() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = mainWindow.getContentBounds();
  const factor = Math.max(.5, Math.min(1.5,
    Math.min(bounds.width / BASE_WIDTH, bounds.height / BASE_HEIGHT)
  ));
  mainWindow.webContents.setZoomFactor(factor);
  mainWindow.webContents.executeJavaScript(
    'window.__desktopZoom=' + factor.toFixed(4) + ';',
    true
  ).catch(() => {});
}

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false);
    });
    session.defaultSession.setPermissionCheckHandler(() => false);
    ipcMain.handle('window:is-fullscreen', () => {
      if (isTest) return testFullscreen;
      return !!mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen();
    });
    ipcMain.handle('window:toggle-fullscreen', () => {
      // 隐藏窗口进入真实全屏会被 Windows 强制显示。自动测试只验证 IPC 状态；
      // 正式窗口仍走下面的真实 BrowserWindow 全屏切换。
      if (isTest) {
        testFullscreen = !testFullscreen;
        return testFullscreen;
      }
      if (!mainWindow || mainWindow.isDestroyed()) return false;
      const next = !mainWindow.isFullScreen();
      mainWindow.setFullScreen(next);
      return next;
    });
    ipcMain.handle('app:quit', () => {
      // 冒烟测试只确认 IPC 可用，不在隐藏测试窗口里真的结束应用。
      if (isTest) return true;
      setImmediate(() => app.quit());
      return true;
    });
    // 仅供桌面冒烟测试使用：直接驱动真实 BrowserWindow 缩放，
    // 避免隐藏窗口里 window.resizeTo 被 Chromium 忽略。
    ipcMain.handle('window:resize-content', (_event, width, height) => {
      if (!isTest || !mainWindow || mainWindow.isDestroyed()) return null;
      const nextWidth = Math.max(960, Math.round(Number(width) || 0));
      const nextHeight = Math.max(600, Math.round(Number(height) || 0));
      mainWindow.setContentSize(nextWidth, nextHeight, false);
      const [actualWidth, actualHeight] = mainWindow.getContentSize();
      return { width: actualWidth, height: actualHeight };
    });
    createWindow();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
