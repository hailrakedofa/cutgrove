import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const get=(p)=>readFile(new URL('../'+p,import.meta.url),'utf8');
const [page,css,core,ui]=await Promise.all(['src/page.html','src/style.css','src/core.mjs','src/ui.js'].map(get));
const js=(core.replace(/^export /gm,'')+'\n'+ui).replace(/\r\n/g,'\n').trim();
if(/<\/script/i.test(js)) throw Error('Inline script contains an HTML script closer.');
const hash=createHash('sha256').update(js).digest('base64');
const bundle=page.replace('{{HASH}}',()=>hash).replace('{{CSS}}',()=>css).replace('{{JS}}',()=>js);
await writeFile(new URL('../Cutgrove.html',import.meta.url),bundle);
