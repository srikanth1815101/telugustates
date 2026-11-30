#!/usr/bin/env node
// A deployed stylesheet must not lag behind new HTML/JS for a whole launch.
// The same cached document and stylesheet must still work when offline.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
let version=1;
const sw=await readFile('Hugo-Project/static/sw.js');
const server=createServer((req,res)=>{
 if(req.url==='/sw.js')return res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'}).end(sw);
 if(req.url==='/lobby.css')return res.writeHead(200,{'Content-Type':'text/css','Cache-Control':'no-store'}).end(`body { background-color: ${version===1?'rgb(255, 0, 0)':'rgb(0, 0, 255)'}; }`);
 if(req.url==='/')return res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end(`<link rel="stylesheet" href="/lobby.css"><script>navigator.serviceWorker.register('/sw.js')</script>`);
 res.writeHead(404).end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const libDir='/tmp/atlas-al2023-lib';
if(!existsSync(`${libDir}/libnss3.so`)) {
 const {brotliDecompressSync}=await import('node:zlib');
 const {mkdir,writeFile}=await import('node:fs/promises');
 const {spawnSync}=await import('node:child_process');
 await mkdir(libDir,{recursive:true});
 await writeFile('/tmp/atlas-al2023.tar',brotliDecompressSync(await readFile('node_modules/@sparticuz/chromium/bin/al2023.tar.br')));
 if(spawnSync('tar',['-xf','/tmp/atlas-al2023.tar','-C',libDir,'--strip-components=1','lib']).status!==0)throw new Error('Cannot extract chromium libraries');
}
const browser=await puppeteer.launch({args:chromium.args,executablePath:await chromium.executablePath(),headless:'shell',env:{...process.env,LD_LIBRARY_PATH:libDir}});
try {
 const page=await browser.newPage(), base=`http://127.0.0.1:${server.address().port}/`;
 await page.goto(base);await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();
 assert.ok(await page.evaluate(()=>!!navigator.serviceWorker.controller),'service worker controls page');
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(255, 0, 0)');
 version=2;
 await page.reload();
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(0, 0, 255)','first launch after deploy must use current CSS');
 // Wait until the new stylesheet has actually been stored, rather than
 // racing the SW's asynchronous cache.put against offline mode.
 await page.waitForFunction(async()=>{const c=await caches.open('atlas-v10');const r=await c.match('/lobby.css');return r && (await r.text()).includes('0, 0, 255');});
 await page.setOfflineMode(true);
 await page.reload();
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(0, 0, 255)','offline launch keeps last successfully cached CSS');
 console.log('SERVICE WORKER UPDATE AND OFFLINE PASS');
} finally {await browser.close();await new Promise(r=>server.close(r));}
