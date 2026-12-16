import test from 'node:test';
import assert from 'node:assert/strict';
import {checkAnalyticsIsolation} from '../tools/verify-release.mjs';

const viewer='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; frame-src \'none\'">';
test('La verificación bloquea Google Analytics en los visores y las copias locales',()=>{
  for(const name of ['site/DEMO.html','site/PBIS.html','release/index.html','release/PBIS.html','direccion-local/PBIS.html','worker.js']){
    assert.doesNotThrow(()=>checkAnalyticsIsolation(name,viewer));
    for(const injection of [
      '<script src="analytics.js?v=123"></script>',
      '<script src="https://www.googletagmanager.com/gtag/js"></script>',
      '<iframe src="/medicion/index.html"></iframe>',
      'window.dataLayer = [];',
      "gtag('event','page_view')",
      'https://region1.google-analytics.com/g/collect'
    ])assert.throws(()=>checkAnalyticsIsolation(name,Buffer.from(viewer+injection)),/Google Analytics/);
  }
});
test('El visualizador bloquea la inserción de marcos de medición incluso del mismo sitio',()=>{
  for(const source of ['',viewer.replace("frame-src 'none'","frame-src 'self'")])
    assert.throws(()=>checkAnalyticsIsolation('site/PBIS.html',source),/bloquear marcos/);
});
