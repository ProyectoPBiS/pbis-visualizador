// Public metadata is shared by the two hosting paths. Keep URLs relative for navigation.
export const origin='https://pbis.es/';
export const legacy='https://proyectopbis.github.io/pbis-visualizador/';
export const canonical=route=>' <link rel="canonical" href="'+origin+route+'">';
export const noindex='<meta name="robots" content="noindex, nofollow">';
export const articles=[
 ['aislamiento-en-el-aula','Cómo detectar el aislamiento en el aula','Preguntas para distinguir una señal de una conclusión y preparar una conversación.'],
 ['como-leer-un-sociograma','Cómo leer un sociograma escolar','Qué representan las líneas, cómo reconocer la reciprocidad y qué puede faltar en el dibujo.']
];
export function faqMarkup(questions){
 const items=questions.map(([q,a],i)=>i<2
  ? `<section class="faq-item faq-featured"><h3 class="faq-q">${q}</h3><div class="faq-a"><p>${a}</p></div></section>`
  : `<details class="faq-item"><summary class="faq-q">${q}</summary><div class="faq-a"><p>${a}</p></div></details>`);
 return items.slice(0,2).join('')+'<details class="faq-more"><summary><span class="faq-more-open">Ver más</span><span class="faq-more-close">Ver menos</span></summary>'+items.slice(2).join('')+'</details>';
}
export function structuredData(questions){
 const [about,...practical]=questions;
 const graph=[
  {'@type':'ResearchProject','@id':origin+'#proyecto',url:origin,name:'PBiS',description:about[1],
   funder:{'@type':'Organization',name:'Agencia Estatal de Investigación',alternateName:'AEI',url:'https://www.aei.gob.es/'}},
  {'@type':'FAQPage','@id':origin+'#faqs',inLanguage:'es-ES',about:{'@id':origin+'#proyecto'},
   mainEntity:practical.map(([name,answer])=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text:answer.replace(/<[^>]*>/g,'')}}))}
 ];
 return '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')+'</script>';
}
export function homeOnline(html,questions){
 const links=articles.map(([slug,name,description])=>`<a class="art" href="${slug}/"><div class="k">Orientación</div><h4>${name}</h4><p>${description}</p></a>`).join('');
 return html.replace('</head>',()=>structuredData(questions)+'</head>')
  .replace('href="PBIS.html"','href="acceso/"').replace('href="DEMO.html#demo"','href="demo/"')
  .replace('<h3>Para profundizar</h3>','<h3>Para profundizar</h3>'+links);
}
export function documentPage(body,title,route,css){
 const missing=route==='404.html';
 const prefix=missing?origin:'../';
 return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline' https://pbis.es; font-src data:; base-uri 'none'; form-action 'none'">
 <title>${title} · PBiS</title>${missing?noindex:canonical(route)}
 <link rel="stylesheet" href="${prefix}${css}"><style>
 body{background:#f7f2ec;color:#2b211d;font:18px/1.58 "Space Grotesk",system-ui,sans-serif;margin:0}
 main{max-width:740px;padding:clamp(22px,6vw,65px) 24px 60px;margin:auto;overflow-wrap:anywhere}
 main a{color:#8e341c;text-decoration:underline;text-underline-offset:4px}main a:focus-visible{outline:3px solid #a7482f;outline-offset:5px}
 .project{font-weight:700;font-size:23px;text-decoration:none}h1{font-size:clamp(34px,6vw,54px);line-height:1.04;letter-spacing:-.04em;margin:28px 0}
 h2{font-size:25px;line-height:1.2;margin:32px 0 10px}p{margin:12px 0}main aside{padding:18px 22px;background:#fff;border-left:4px solid #ea8366;margin:24px 0;border-radius:4px 14px 14px 4px}
 .start{display:inline-block;background:#90381f;color:white;font-weight:600;padding:12px 20px;border-radius:28px;text-decoration:none;margin:20px 10px 0 0}
 </style></head><body><main><a href="${prefix}" class="project">PBiS</a><h1>${title}</h1>${body}
 <a class="start" href="${prefix}${missing?'':'demo/'}">${missing?'Volver a la portada':'Explorar la demo'}</a>
 <a href="${prefix}${missing?'acceso/':'guia.html'}">${missing?'Área privada':'Guía de uso'}</a></main></body></html>`;
}
export async function publishPages({read,put,css,docs}){
 for(const [slug,title] of articles)await put('site/'+slug+'/index.html',documentPage(await read('site-src/'+slug+'.html'),title,slug+'/',css));
 await put('site/404.html',documentPage('<p>El enlace puede haber cambiado. Puedes volver a la portada o entrar en tu área privada.</p>','No encontramos esta página','404.html',css));
 for(const name of docs){
  const html=await read('site/'+name);
  await put('site/'+name,html.replace('</title>','</title>'+canonical(name)));
 }
 const routes=['','guia.html','privacidad.html','condiciones.html','metodologia.html','demo/',...articles.map(([slug])=>slug+'/')];
 await put('site/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+routes.map(path=>'  <url><loc>'+origin+path+'</loc></url>').join('\n')+'\n</urlset>\n');
 // The public login must remain crawlable for its noindex tag to be read.
 await put('site/robots.txt',`User-agent: *
Disallow: /acceso/
Allow: /acceso/$
Allow: /acceso/index.html$
Disallow: /medicion/
Disallow: /downloads/
Disallow: /demo-data.json
Sitemap: ${origin}sitemap.xml
`);
}
