/**
 * ClipBridge Desktop Main Process (Electron)
 * システムトレイ常駐 ＆ グローバルショートカット (Ctrl+Shift+V / Cmd+Shift+V) ＆ クリップボード監視対応
 */
const { app, BrowserWindow, session, Tray, Menu, globalShortcut, nativeImage, clipboard } = require('electron');
const path = require('path');

let mainWindow = null;
let tray = null;
let isQuitting = false;
let lastNativeClipboard = '';

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1060,
        height: 780,
        minWidth: 420,
        minHeight: 600,
        title: 'ClipBridge - クリップボード共有',
        autoHideMenuBar: true,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    // クリップボードおよびカメラ（QRスキャン）権限の自動許可
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        const allowedPermissions = ['clipboard-read', 'clipboard-sanitized-write', 'media'];
        if (allowedPermissions.includes(permission)) {
            callback(true);
        } else {
            callback(false);
        }
    });

    mainWindow.loadFile(path.join(__dirname, 'index.html'));

    // ウィンドウを閉じても終了せずシステムトレイに常駐
    mainWindow.on('close', (event) => {
        if (!isQuitting) {
            event.preventDefault();
            mainWindow.hide();
        }
    });
}

function createTray() {
    const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
        <rect width="32" height="32" rx="8" fill="#6366f1"/>
        <path d="M9 12h14m0 0l-3.5-3.5M23 12l-3.5 3.5M23 20H9m0 0l3.5-3.5M9 20l3.5 3.5" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    </svg>`;
    const icon = nativeImage.createFromDataURL('data:image/svg+xml;base64,' + Buffer.from(svgIcon).toString('base64'));
    tray = new Tray(icon.resize({ width: 18, height: 18 }));

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'ClipBridge を開く (Ctrl+Shift+V)',
            click: () => {
                if (mainWindow) {
                    mainWindow.show();
                    mainWindow.focus();
                }
            }
        },
        { type: 'separator' },
        {
            label: '完全に終了',
            click: () => {
                isQuitting = true;
                app.quit();
            }
        }
    ]);

    tray.setToolTip('ClipBridge - クロスOS クリップボード共有');
    tray.setContextMenu(contextMenu);
    tray.on('click', () => {
        if (mainWindow) {
            mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
        }
    });
}

app.whenReady().then(() => {
    createWindow();
    createTray();

    // どこからでも呼び出せるグローバルショートカット登録
    globalShortcut.register('CommandOrControl+Shift+V', () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible() && mainWindow.isFocused()) {
            mainWindow.hide();
        } else {
            mainWindow.show();
            mainWindow.focus();
        }
    });

    // デスクトップバックグラウンドでのクリップボード変化検知（Auto-Push連携）
    lastNativeClipboard = clipboard.readText() || '';
    setInterval(() => {
        if (!mainWindow) return;
        const current = clipboard.readText() || '';
        if (current && current !== lastNativeClipboard) {
            lastNativeClipboard = current;
            mainWindow.webContents.executeJavaScript(
                `if (typeof checkClipboardAndAutoPush === 'function') { checkClipboardAndAutoPush(); }`
            ).catch(() => {});
        }
    }, 1000);

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        } else if (mainWindow) {
            mainWindow.show();
        }
    });
});

app.on('will-quit', () => {
    globalShortcut.unregisterAll();
});