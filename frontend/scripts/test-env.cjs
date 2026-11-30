const { existsSync, readdirSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(os.homedir(), process.platform === 'win32' ? 'AppData/Local/ms-playwright' : '.cache/ms-playwright');
  if (existsSync(root)) for (const name of readdirSync(root).filter(n => /^chromium-/.test(n)).sort().reverse()) {
    for (const file of ['chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
      const target = path.join(root, name, file); if (existsSync(target)) return target;
    }
  }
  const systemBrowsers = process.platform === 'win32' ? [
    path.join(process.env.ProgramFiles || 'C:/Program Files', 'Google/Chrome/Application/chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
    path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData/Local'), 'Google/Chrome/Application/chrome.exe'),
  ] : ['/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  for (const browser of systemBrowsers) if (existsSync(browser)) return browser;
  throw new Error('未找到 Chromium。请设置 CHROME 环境变量为浏览器可执行文件路径。');
}
module.exports = { CHROME: findChrome(), BASE: process.env.BASE || 'http://127.0.0.1:5173', OUT: path.resolve(__dirname, '../../_ui_shots') };
