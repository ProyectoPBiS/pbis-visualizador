# Comparación con Global PBiS · 0.14.1

Base: 0.14.0 (`f1a72b3`). Se conservan sus accesos, cifrado v2 y lectura v1,
recuperación por versión, Word individual por aula y protección de PDF.

## Alcance aprobado

La ficha de centro incorpora «Tu colegio» y «Global PBiS» en los dos recuadros
iniciales de bullying. Mantiene tamaños y enlaces a estudiantes. Una franja
indica inferior, superior o igualdad respecto a la referencia; no es un diagnóstico.
La comparación no aparece en las vistas de aula, tutor o estudiante.

El filtro de más de 15 compañeros se aplica **solo al titular inicial de dos o más
nominaciones del centro**, mediante una proyección temporal de sus respuestas.
No se alteran importación, dataset, fichas individuales, aula, redes, escalas,
PDF ni el contenido que se guarda en los proyectos .pbis. Los cuatro módulos
`core.js`, `raw-wave1.js`, `protected-project.js` y `class-network-arco.js`
permanecen idénticos a la versión de Antonio.

El enlace del titular selecciona los alumnos que componen ese recuento filtrado.
El listado conserva los valores individuales originales. El resto de enlaces y
filtros existentes conservan su funcionamiento.

## Cálculos

- Autorreporte: alumnos finalizados que se nombran, entre quienes finalizan.
- Dos o más: alumnos con al menos dos menciones, incluyendo la propia una vez,
  entre todo el alumnado registrado. Pueden recibir menciones quienes no terminan.
- Para este segundo titular y el reporte global se excluyen las nominaciones a
  otros de quien señala a más de 15 compañeros distintos. Con 15 se admiten;
  con 16 o más se descartan sus votos a otros. La propia nominación se conserva.
- No se restringe cuántas menciones puede recibir alguien. Respuestas parciales
  pueden emitir nominaciones. No se modifican amistad, rechazo ni mediación.
- El método del agregado es `two-including-self-max15-peers-v1`.
- La referencia global puede incluir al propio colegio. Es una proporción sobre
  el alumnado registrado/finalizado, no una media simple de porcentajes de colegios.
- Se compara a una décima, igual que los porcentajes mostrados. Verde/coral
  significa inferior/superior; crema significa igualdad o comparación no disponible.

Se exige un centro completo y respuestas originales coherentes para reconstruir
el titular filtrado. Los históricos acreditados como filtrados a15 pueden usar sus
recuentos. Si un archivo histórico carece de información para reconstruirlo,
conserva su cifra y la comparación queda neutra. Cero y ausencia no se confunden.
La explicación desplegable especifica que este filtro pertenece al titular inicial.

## Actualización y privacidad

El visualizador consulta `https://report.pbis.es/global-reference.json` una vez
por sesión al abrir una ficha de centro. Es un GET fijo sin cookies, credenciales,
referente, cuerpo, parámetros ni datos del colegio. El servidor recibe los
metadatos normales de conexión, como la dirección IP. Se valida el esquema exacto,
el método, las bases y un límite de tamaño. No se guarda en almacenamiento persistente.
La consulta pendiente se cancela al cerrar la sesión.

El productor genera y publica HTML y JSON juntos, desde la misma lectura de los
archivos. No se publican alumnos, nombres de colegios, claves ni desglose por centro.
La referencia incorpora su fecha en «Cómo se calculan ambos indicadores». Cada
sesión nueva consulta el agregado publicado más reciente.

La demo usa centros ficticios, lo indica y no consulta la referencia real. Las
copias `file://` funcionan sin esta consulta; los resultados locales siguen disponibles.
Un error o falta de JSON no bloquea la visualización ni inventa un cero global.

## Pruebas y vista previa

- `tests/global-reference.test.cjs`: contrato, red, privacidad, errores y comparación.
- `tests/bullying-max15.test.cjs`: proyección limitada al titular e invariancia del resto.
- `tests/e2e/global-reference.mjs`: recorrido real, selección del titular, históricos,
  v1/v2, tutor, recuperación, móvil y coherencia de los recuentos originales.
- `node tools/run-tests.mjs`, `node tools/validate-data.mjs`,
  `node tools/check-private-files.mjs` y `node tools/verify-release.mjs`.

Vista previa local: `http://127.0.0.1:8899/PBIS.html`. El servidor admite
`PBIS_GLOBAL_REFERENCE_FILE` para servir únicamente un agregado validado en
`/global-reference.json`; no expone su carpeta ni incluye el snapshot en las descargas.

Cierre de la versión0.14.1: **393/393 pruebas** y **27 recorridos Edge** correctos.
Los porcentajes se adaptan al ancho de su recuadro; se comprueban también con una
fuente más ancha a320/360/375/390px, incluidos decimales y100%, sin recortes.
Las pruebas del titular acreditan que solo cambia su proyección: las fichas, la red,
los listados y los nuevos .pbis conservan los datos originales. Comparación de
fuentes contra0.14.0 sin diferencias en los módulos de cálculo, importación,
cuentas, cifrado, administración, red y PDF. Las diferencias de feedback se limitan
al número de versión. Catálogo sintético1512/12perfiles y cuatro descargas válidos.

El productor original pasa18pruebas y actualiza HTML/JSON en el mismo commit.
Registro, Excel y credenciales intactos, con backup del código previo. La referencia
publicada del14/12/2026 contiene291/4634autorreporte y851/4911dos o más nominaciones.

Evidencias locales: `test-results/release-0141-final.log`,
`test-results/global-reference/results.json` y capturas de escritorio/320/390px.
Límite: datos ficticios y Edge/Windows; no sustituyen una auditoría externa ni
pruebas físicas Safari/iOS.
