// Package static web assets (GitHub Pages / Cloudflare Pages / any static host).
import {mkdirSync,cpSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const target=resolve(process.argv[2]||'pages-build');
mkdirSync(target,{recursive:true});
cpSync('dist',target,{recursive:true});
writeFileSync(target+'/.nojekyll','');
console.log('Statik yayın paketi hazır:',target);
