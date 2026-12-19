// Render a standalone link preview with the project's own typeface and wordmark.
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
const source=await fs.readFile('site-src/index.html','utf8');
const logo=source.match(/<svg id="logoTipo"[\s\S]*?<\/svg>/)[0];
const fonts=(await fs.readFile('site/site.css','utf8')).split(':root{')[0];
const browser=await chromium.launch({executablePath:process.env.PBIS_BROWSER_PATH||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined)});
try{
 const page=await browser.newPage({viewport:{width:1200,height:630}});
 await page.setContent(`<!doctype html><meta charset="utf-8"><style>${fonts}
 body{margin:0;background:#f7f2ec;color:#2b211d;font:600 27px "Space Grotesk",sans-serif}main{padding:68px 74px}header{display:flex;align-items:center;gap:22px;font-size:64px;font-weight:700;letter-spacing:-.05em}
 #logoTipo{width:85px;display:block}.lgt1{fill:#df7153}.net{position:absolute;right:-58px;top:-40px;width:536px}
 h1{font-size:76px;letter-spacing:-.052em;line-height:1.04;margin:64px 0 52px;font-weight:700}
 span{color:#b4492a}p{margin:0;color:#6b5348}b{color:#b4492a}</style>
 <main><header>${logo}PBiS</header><h1>Convivencia y<br>prevención del<br><span>acoso escolar</span></h1><p>Gratis para centros &nbsp; · &nbsp; <b>pbis.es</b></p></main>
 <svg class="net" viewBox="0 0 540 710" fill="none" xmlns="http://www.w3.org/2000/svg">
 <circle cx="345" cy="340" r="330" fill="#fae3da"/><circle cx="345" cy="340" r="262" stroke="#f3b5a0" stroke-width="2"/>
 <g stroke="#d5694b" stroke-width="8"><path d="M92 336 200 160 440 171 314 347 200 160M92 336 314 347 179 520 92 336M179 520 428 565 314 347 530 342 440 171M530 342 428 565"/></g>
 <g fill="#ea8366"><circle cx="200" cy="160" r="39"/><circle cx="530" cy="342" r="39"/><circle cx="179" cy="520" r="51"/><circle cx="440" cy="171" r="27"/></g>
 <g fill="#2b211d"><circle cx="92" cy="336" r="29"/><circle cx="428" cy="565" r="34"/></g>
 <circle cx="314" cy="347" r="65" fill="#f7f2ec"/><circle cx="314" cy="347" r="48" fill="#d5694b"/></svg>`);
 await page.evaluate(()=>document.fonts.ready);
 await page.screenshot({path:'site-src/assets/pbis-social.png'});
}finally{await browser.close()}
