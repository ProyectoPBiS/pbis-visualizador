// Called after the tests, exclusively by the original Pages workflow, once DNS and HTTPS work.
import {verifyRelease} from './verify-release.mjs';
import {origin} from './public-pages.mjs';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
export async function forwardPages(root){
 const pages=(await fs.readdir(root,{recursive:true})).filter(f=>f.endsWith('.html'));
 for(const f of pages){
  const route=f.split(path.sep).join('/').replace(/(^|\/)index\.html$/,'$1');
  if(!/^[a-zA-Z0-9._/-]*$/.test(route)||route.includes('..'))throw Error('Ruta no admitida');
  const target=origin+({'PBIS.html':'acceso/','DEMO.html':'demo/','medicion/':'','404.html':''}[route]??route);
  const html=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${target}"><link rel="canonical" href="${target}"><title>PBiS · Nueva dirección</title></head><body style="font:18px system-ui;color:#2b211d;background:#f7f2ec;padding:8%"><h1>PBiS</h1><a style="color:#963e25" href="${target}">Continuar en pbis.es</a></body></html>`;
  await fs.writeFile(path.join(root,f),html);
 }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.env.GITHUB_REPOSITORY!=='ProyectoPBiS/pbis-visualizador'||process.env.PBIS_DOMAIN_ACTIVE!=='true')throw Error('Reenvío no habilitado.');
 const release=verifyRelease();
 const get=async route=>{
  const r=await fetch(origin+route,{redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Destino no disponible: '+route);
  return r;
 };
 for(const route of ['','demo/','acceso/']){
  const body=await (await get(route)).text();
  if(!body.includes('rel="canonical" href="'+origin+route+'"'))throw Error('Comprueba la página de destino.');
 }
 if((await (await get('downloads/manifest.json')).json()).version!==release.version)throw Error('Publica primero la web principal de la misma versión.');
 await forwardPages('site');
}
