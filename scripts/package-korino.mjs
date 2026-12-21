// Build the same UI and inference worker without bundling the other experiments.
// The guided tour, SDK, logos and poster are available without network access.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { tour } from '../src/lib/korino.ts';

const read = path => readFileSync(path, 'utf8');
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const script = text => '<script>' + text.replace(/<\/script/gi, '<\\/script') + '\n</script>';
// ONNX Runtime's two relative fallback URLs would each inline the same
// 27 MB binary in library mode. Match the CDN and exact installed version
// used by Transformers.js. Fetch only after the visitor asks to load a model.
const { version } = JSON.parse(read('package.json'));
const ort = JSON.parse(read('node_modules/onnxruntime-web/package.json'));
const wasm = 'ort-wasm-simd-threaded.asyncify.wasm';
const wasmURL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@' + ort.version + '/dist/' + wasm;
const built = await build({
  configFile: false, publicDir: false, base: './',
  plugins: [react(), {
    name: 'korino-portable-worker', enforce: 'pre',
    transform(source, id) {
      if (id.endsWith('/useKorinoChat.ts')) return source.replace('inference.worker.ts?worker', 'inference.worker.ts?worker&inline');
    },
  }],
  define: { 'process.env.NODE_ENV': '"production"' },
  worker: { format: 'es', plugins: () => [{
    name: 'korino-portable-wasm', enforce: 'pre',
    transform(source, id) {
      if (id.endsWith('/ort.webgpu.bundle.min.mjs'))
        return source.replaceAll('new URL("' + wasm + '",import.meta.url)', 'new URL("' + wasmURL + '")');
    },
  }] },
  build: {
    write: false, target: 'es2022',
    lib: {entry: 'src/korino-standalone.tsx', name: 'KorinoLab', formats: ['iife']},
  },
});
const files = [built].flat().flatMap(bundle => bundle.output);
const js = files.find(f => f.type === 'chunk' && f.isEntry);
const css = files.find(f => f.fileName.endsWith('.css'));
if (!js || !css || files.length !== 2) throw Error('Arquivos inesperados no pacote do Korino: ' + files.map(f => f.fileName));
if (js.code.includes('data:application/wasm') || !js.code.includes(wasmURL)) throw Error('Verifique o empacotamento do runtime WebGPU.');
const base = read('src/styles.css').replace(/^@import .*$/m, '');
const licenses = ['korino/LICENSE','korino/CREDITOS.md','korino/THREE-LICENSE.txt',
  ...['react','react-dom','transformers','onnxruntime'].map(name => 'licenses/' + name + '-LICENSE.txt')];
const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Korino flutuante | KeyCore IA Lab v${esc(version)}</title>
<style>${base}\n${css.source}
:root {font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif}
main,.topbar{max-width:1240px}main{padding-top:clamp(18px,4vh,48px)}
.kr-reading{max-width:760px;margin:0 auto;padding:24px;font-size:17px;line-height:1.65}
.kr-reading p{margin:14px 0}.topbar .theme-switch button{width:auto;padding:0 10px}
@media(max-width:374px){.topbar .theme-switch button{padding:0 6px;font-size:11px}}
</style></head><body><div id="root">
<article class="kr-reading"><img alt="Korino" width="124" height="124" src="data:image/png;base64,${readFileSync('src/assets/korino.png').toString('base64')}"><h1>Converse com o Korino</h1><p>Abra este HTML no navegador para interagir com o Korino no canto inferior direito.</p><p>KeyCore IA Lab v${esc(version)} · Conversa simulada</p>
${tour.map(t => '<p><b>Você</b> ' + esc(t.question) + '</p><p><b>Korino</b> ' + esc(t.answer) + '</p>').join('\n')}
</article></div>
${script(read('public/korino/corino.min.js'))}
${script(js.code)}
<template id="licencas"><pre>${esc(licenses.map(p=>read('public/'+p)).join('\n\n'))}</pre></template>
</body></html>`;
mkdirSync('dist', {recursive:true});
writeFileSync('dist/Korino-Flutuante.html', html);
console.log('Korino-Flutuante.html', (Buffer.byteLength(html)/1e6).toFixed(2), 'MB');
