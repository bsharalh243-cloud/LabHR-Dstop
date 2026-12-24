import fs from 'node:fs';
import path from 'node:path';
import { transform } from 'lightningcss';
import { transformSync } from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const WEB_APP = path.join(ROOT, 'windows-offline', 'web-app');

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[ERROR] dist/index.html not found. Run npm run build first.');
  process.exit(1);
}

/**
 * Unwraps top-level CSS @layer blocks (and removes @layer ordering statements)
 * while preserving the declared layer cascade order so older browsers
 * (Chrome/Edge < 99) still apply 100% of Tailwind v4 rules.
 */
function unwrapCssLayers(cssText) {
  const layerOrder = [];
  const layerBuckets = new Map();
  const nonLayerChunks = [];

  let i = 0;
  const len = cssText.length;

  function findMatchingBrace(startIdx) {
    let depth = 0;
    let inStr = null;
    for (let j = startIdx; j < len; j++) {
      const ch = cssText[j];
      if (inStr) {
        if (ch === '\\') {
          j++;
        } else if (ch === inStr) {
          inStr = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = ch;
      } else if (ch === '/' && cssText[j + 1] === '*') {
        const end = cssText.indexOf('*/', j + 2);
        if (end === -1) return len - 1;
        j = end + 1;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) return j;
      }
    }
    return len - 1;
  }

  let chunkStart = 0;
  while (i < len) {
    if (cssText[i] === '"' || cssText[i] === "'") {
      const q = cssText[i++];
      while (i < len && cssText[i] !== q) {
        if (cssText[i] === '\\') i++;
        i++;
      }
      i++;
      continue;
    }
    if (cssText[i] === '/' && cssText[i + 1] === '*') {
      const end = cssText.indexOf('*/', i + 2);
      i = end === -1 ? len : end + 2;
      continue;
    }

    if (cssText.startsWith('@layer', i)) {
      const nextChar = cssText[i + 6];
      if (nextChar === ' ' || nextChar === '\t' || nextChar === '\n' || nextChar === '{' || nextChar === ';') {
        if (i > chunkStart) {
          nonLayerChunks.push(cssText.slice(chunkStart, i));
        }
        // Find either ';' (layer statement) or '{' (layer block)
        let k = i + 6;
        while (k < len && cssText[k] !== ';' && cssText[k] !== '{') k++;
        const header = cssText.slice(i + 6, k).trim();
        if (cssText[k] === ';') {
          for (const name of header.split(',').map((s) => s.trim()).filter(Boolean)) {
            if (!layerOrder.includes(name)) layerOrder.push(name);
          }
          i = k + 1;
          chunkStart = i;
          continue;
        }
        if (cssText[k] === '{') {
          const closeIdx = findMatchingBrace(k);
          const body = cssText.slice(k + 1, closeIdx);
          const name = header || '__anon__';
          if (!layerOrder.includes(name)) layerOrder.push(name);
          if (!layerBuckets.has(name)) layerBuckets.set(name, []);
          layerBuckets.get(name).push(body);
          i = closeIdx + 1;
          chunkStart = i;
          continue;
        }
      }
    }

    // Skip over non-@layer blocks verbatim so nested @layer inside @media isn't misparsed
    if (cssText[i] === '{') {
      i = findMatchingBrace(i) + 1;
      continue;
    }
    i++;
  }

  if (chunkStart < len) {
    nonLayerChunks.push(cssText.slice(chunkStart));
  }

  const orderedLayers = layerOrder
    .map((name) => (layerBuckets.get(name) || []).join('\n'))
    .filter(Boolean);

  return [...orderedLayers, ...nonLayerChunks].join('\n');
}

/**
 * Make compiled CSS compatible with older offline Windows browsers (Chrome/Edge 80+):
 * 1. Convert oklch()/oklab() colors to standard hex/rgb via lightningcss.
 * 2. Unwrap top-level @layer blocks in exact cascade order.
 */
function downlevelCssForOfflineBrowsers(rawCss, filename) {
  const firstPass = transform({
    filename,
    code: Buffer.from(rawCss),
    minify: false,
    targets: {
      chrome: 80 << 16,
      edge: 80 << 16,
      firefox: 78 << 16,
    },
  });

  const unwrapped = unwrapCssLayers(firstPass.code.toString('utf8'));

  const finalPass = transform({
    filename,
    code: Buffer.from(unwrapped),
    minify: true,
    targets: {
      chrome: 80 << 16,
      edge: 80 << 16,
      firefox: 78 << 16,
    },
  });

  return finalPass.code.toString('utf8');
}

/**
 * Cleanly enhance offline web-app/index.html ONLY with:
 * - Object.hasOwn polyfill for older Chrome/Edge (79-92)
 * - Friendly Arabic notice ONLY if someone double-clicks index.html via file://
 *   (completely inactive when served properly over http://127.0.0.1:4173/).
 */
function patchOfflineIndexHtml(html) {
  const compatScript = `<script>if(!Object.hasOwn){Object.hasOwn=function(o,k){return Object.prototype.hasOwnProperty.call(o,k);};}if(location.protocol==="file:"){document.addEventListener("DOMContentLoaded",function(){var r=document.getElementById("root");if(r){r.innerHTML='<div dir="rtl" style="font-family:Segoe UI,Tahoma,Arial,sans-serif;max-width:620px;margin:60px auto;padding:28px;background:#fff;border:1px solid #cbd5e1;border-radius:12px;color:#0f172a;line-height:1.9"><h1 style="margin:0 0 12px;font-size:20px;color:#0f766e">لا تفتح ملف index.html مباشرةً</h1><p style="margin:0 0 10px;font-size:14px">يمنع المتصفح تحميل التصميم والخطوط والبيانات عند فتح الصفحة مباشرةً من المجلد (file://).</p><p style="margin:0;font-size:14px"><strong>للتشغيل الصحيح بنفس شكل المعاينة:</strong><br>ارجع خطوة واحدة إلى مجلد <b>windows-offline</b> وشغّل <b>Install-LabHR.bat</b> (مرة واحدة) أو أيقونة <b>نظام شؤون أفراد المعمل</b> على سطح المكتب ليفتح تلقائياً داخل المتصفح.</p></div>';}});}</script>`;
  return html.replace('</head>', `${compatScript}\n  </head>`);
}

// Recreate windows-offline/web-app cleanly
fs.rmSync(WEB_APP, { recursive: true, force: true });
fs.mkdirSync(path.join(WEB_APP, 'assets'), { recursive: true });
fs.mkdirSync(path.join(WEB_APP, 'src', 'assets', 'images'), { recursive: true });

// 1. Copy patched index.html
const rawHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
fs.writeFileSync(path.join(WEB_APP, 'index.html'), patchOfflineIndexHtml(rawHtml), 'utf8');

// 2. Copy assets (with universal CSS downleveling)
let assetsCount = 0;
let cssSummary = [];
let jsSummary = [];
for (const fname of fs.readdirSync(path.join(DIST, 'assets')).sort()) {
  const src = path.join(DIST, 'assets', fname);
  if (!fs.statSync(src).isFile()) continue;
  if (!/\.(js|css|woff2|woff)$/.test(fname)) continue;
  const dest = path.join(WEB_APP, 'assets', fname);
  if (fname.endsWith('.css')) {
    const rawCss = fs.readFileSync(src);
    const compatCss = downlevelCssForOfflineBrowsers(rawCss, fname);
    fs.writeFileSync(dest, compatCss, 'utf8');
    cssSummary.push({
      file: fname,
      rawBytes: rawCss.length,
      compatBytes: Buffer.byteLength(compatCss, 'utf8'),
      oklchLeft: (compatCss.match(/oklch\(/g) || []).length,
      layersLeft: (compatCss.match(/@layer\b/g) || []).length,
    });
  } else if (fname.endsWith('.js')) {
    const rawJs = fs.readFileSync(src, 'utf8');
    const minified = transformSync(rawJs, {
      minify: true,
      target: 'es2018',
      loader: 'js',
      charset: 'utf8',
    });
    fs.writeFileSync(dest, minified.code, 'utf8');
    jsSummary.push({
      file: fname,
      rawBytes: Buffer.byteLength(rawJs, 'utf8'),
      minBytes: Buffer.byteLength(minified.code, 'utf8'),
    });
  } else {
    fs.copyFileSync(src, dest);
  }
  assetsCount++;
}

// 3. Copy generated employee avatar images
let imagesCount = 0;
const distImgs = path.join(DIST, 'src', 'assets', 'images');
if (fs.existsSync(distImgs)) {
  for (const fname of fs.readdirSync(distImgs).sort()) {
    const src = path.join(distImgs, fname);
    if (!fs.statSync(src).isFile()) continue;
    fs.copyFileSync(src, path.join(WEB_APP, 'src', 'assets', 'images', fname));
    imagesCount++;
  }
}

console.log('SYNC_OK', { assetsCount, imagesCount, cssSummary, jsSummary });
