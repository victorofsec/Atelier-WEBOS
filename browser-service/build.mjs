import fs from 'node:fs/promises';
import {build} from 'esbuild';
await fs.mkdir('dist',{recursive:true});
await fs.cp('src/public','dist',{recursive:true});
await fs.copyFile('src/index.html','dist/index.html');
await fs.mkdir('dist/scramjet',{recursive:true});
for(const file of ['scramjet.js','scramjet.wasm'])await fs.copyFile('node_modules/@mercuryworkshop/scramjet/dist/'+file,'dist/scramjet/'+file);
await fs.cp('node_modules/@mercuryworkshop/scramjet-controller/dist','dist/controller',{recursive:true});
await build({entryPoints:['src/app.js'],bundle:true,format:'esm',platform:'browser',target:'esnext',minify:true,outfile:'dist/app.js'});
