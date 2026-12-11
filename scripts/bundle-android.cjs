const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'android/app/build/generated/offline-assets/web');
const files = [
  'examples/index.html', 'examples/reference.js', 'examples/reference.css',
  'examples/shooting.js', 'examples/shooting.css', 'examples/shooting-data.js', 'examples/plan-schema.js',
  'examples/android-offline.js', 'examples/android-offline.css', 'design-system/tokens.css',
  'examples/assets/community-volunteers-900.webp', 'examples/assets/community-volunteers-1800.webp',
  'examples/assets/foundation-home-900.webp', 'examples/assets/foundation-home-1800.webp',
];
for (const file of files) {
  const destination = path.join(target, file);
  fs.mkdirSync(path.dirname(destination), { recursive:true });
  let content = fs.readFileSync(path.join(root, file));
  if (file.endsWith('index.html')) {
    content = Buffer.from(content.toString('utf8')
      .replace('<title>北京杨帆基金会 · 内容生产工作台</title>', '<title>北京杨帆基金会拍摄助手 · 离线版</title>')
      .replace('<body>', '<body class="app-offline">')
      .replace('<script src="shooting.js" defer></script>', '<script src="android-offline.js" defer></script>\n  <script src="shooting.js" defer></script>')
      .replace('<link rel="stylesheet" href="shooting.css">', '<link rel="stylesheet" href="shooting.css">\n  <link rel="stylesheet" href="android-offline.css">')
      .replace('href="../docs/使用说明.md"', 'href="../docs/offline-help.html"')
      .replace('<a href="#workflow">文稿创作</a>', '')
      .replace('<button type="button" class="button primary" id="shoot-write">继续写文稿</button>', '')
      .replace('<a href="#video-library">搜视频</a>', '')
      .replace(/  <script src="(?:document-import|video-score|video-library|writing)\.js" defer><\/script>\r?\n/g, '')
      .replaceAll('内容生产工作台', '拍摄助手 · 离线版'));
  }
  fs.writeFileSync(destination, content);
}
const esc = value => value.replace(/[&<>"']/g, char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const manual = fs.readFileSync(path.join(root, 'docs/现场拍摄手册.md'),'utf8');
const help = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>离线使用说明</title><style>body{background:#f7f4ec;color:#233c31;font:16px/1.8 sans-serif;padding:20px;max-width:760px;margin:auto}a{display:inline-block;padding:12px;color:#245744}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}</style><a href="../examples/index.html#shooting">返回拍摄助手</a><h1>北京杨帆基金会拍摄助手 · 离线版</h1><p>无须联网。填写本次对象资料，选择互动并生成本地规则清单。草稿、备注存于这台手机；卸载应用会清除。切换到后台时尝试自动保存，也可点击保存草稿。</p><p>下载清单会打开系统文件保存器。打印可选择系统“保存为 PDF”；取消导出不会删除清单。应用不包含 AI 密钥、真实家庭训练文件，也没有互联网权限。建议使用已更新的 Android System WebView。</p><pre>${esc(manual)}</pre></html>`;
fs.mkdirSync(path.join(target,'docs'),{recursive:true});
fs.writeFileSync(path.join(target,'docs/offline-help.html'),help);
const all = [];
function walk(dir) {for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else all.push(path.relative(target,file).replaceAll('\\','/'));}}
walk(target);
const allowed = new Set([...files,'docs/offline-help.html']);
if(all.some(file=>!allowed.has(file))) throw new Error('Unexpected file in generated Android assets; inspect before building.');
console.log(`Bundled ${all.length} allowlisted offline files.`);
