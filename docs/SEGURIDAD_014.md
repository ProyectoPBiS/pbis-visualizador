# PBiS 0.14.0 · Revisión local y actualización de las copias

13 de diciembre de 2026 · Base 0.13.0, revisión e7340d5. Trabajo en una copia independiente. La publicación y los servicios externos siguen intactos.

## Para probar la copia

1. Abre la [portada local](../release/index.html) o el [visor local](../release/PBIS.html). Si utilizas el [ZIP universal](../site/downloads/PBIS-Universal.zip), extrae primero la carpeta completa.
2. En cada apertura aparece la pregunta sobre actualizaciones. Pulsa **Comprobar ahora** para consultar la versión publicada o **Seguir sin conexión** para omitir la consulta. Si la omites, puedes usar **Buscar actualizaciones** cuando quieras. La elección dura solo esa apertura.
3. Si hay una edición posterior, **Descargar actualización** enlaza con el ZIP universal oficial. Extrae la nueva edición en otra carpeta. No se sobrescriben el programa, los proyectos ni las contraseñas. Un error de conexión permite seguir trabajando y reintentar.
4. Abre el proyecto que ya utilizabas con su usuario y contraseña originales. No necesitas volver a crearlo.

La consulta de versión pide exclusivamente el [manifiesto público](https://proyectopbis.github.io/pbis-visualizador/downloads/manifest.json) por HTTPS, sin cookies, cuerpo de petición, ruta de origen ni información del proyecto. Como cualquier conexión web, comunica información de red al alojamiento. El destino de descarga está fijado en el programa. La comprobación de versiones no instala código ni valida por sí sola el ZIP que guarde la persona usuaria. Los hashes de la edición están en [SHA256SUMS.txt](../site/downloads/SHA256SUMS.txt).

Las copias antiguas necesitan una primera sustitución manual para disponer del botón. La versión web no muestra este aviso. Si abres primero la portada local y después el visor local, ambos ofrecen la comprobación al cargar.

## Migración para coordinación

**Actualizar el visor y generar otro proyecto son operaciones distintas.** Actualizar el visor conserva las claves de los archivos ya entregados. Generar una nueva versión de un proyecto renueva los accesos de aula y la recuperación para esa versión. Conserva el archivo anterior y los accesos correspondientes por separado hasta validar el cambio.

- Los proyectos antiguos conservan su mecanismo original de recuperación. Si era compartido, el riesgo continúa en esas copias. Para retirarlo, prepara una nueva versión, verifica sus permisos y organiza la retirada de la anterior. No hay revocación remota de un archivo sin conexión.
- Antes de repartir un proyecto nuevo, actualiza el visor de las personas destinatarias. No cuentes con que la edición 0.13 pueda leer el formato nuevo.
- Guarda la clave de recuperación de cada nueva versión en un gestor separado del proyecto. Si se pierden las dos vías de coordinación del formato nuevo, se necesita el Excel custodiado.
- Los Word de aula siguen siendo legibles. Entrega solo el documento correspondiente a cada aula por un canal distinto al del archivo. Los informes nuevos tienen una clave independiente por exportación. Los PDF que ya existían mantienen su contraseña original.

Consulta los pasos de [administración](PROYECTOS_PROTEGIDOS.md), [exportación](EXPORTACION_PDF.md) y [privacidad](PRIVACIDAD.md).

## Alcance de las mejoras de la auditoría

| Punto | Antes | Cambio y comprobación local |
| --- | --- | --- |
| H01 | Recuperación compartida | Recuperación exclusiva por versión nueva. Se ensayaron los dos accesos históricos de coordinación y las claves de dos aulas de la edición anterior con un proyecto sintético. |
| H02 | Un borrador o un envío fallido podía dejar la ficha abierta | La caducidad tras 15 minutos de inactividad retira las fichas incluso si el envío falla. Se simularon inactividad, borrador, error, confirmación y cierre manual. Las opiniones pendientes se pueden perder al caducar. |
| H03 | Claves nuevas predecibles | Generación aleatoria y requisito de 15 a 100 caracteres para la clave nueva de coordinación. Los requisitos de creación quedan separados de la apertura de archivos antiguos. |
| H04 | Un Word reunía varias aulas | Un documento por aula, sin incluir las claves de coordinación o recuperación. Pruebas de administración y revisión del contenido. |
| H05 | El DNI servía de contraseña del informe | Clave aleatoria por exportación y confirmación de custodia. Se abrieron informes cifrados de ambos perfiles y se comprobó AES-256, rechazo de la contraseña incorrecta y cancelación ante fallos. |
| H06 | Nombres identificables fuera del documento | Nombres de PDF neutros y distintos. El registro sustituye el nombre del archivo por «No enviado». Se verificaron descargas y peticiones simuladas. |
| H07 | Registro parcial y posibles interpretaciones erróneas | Se distinguen el registro opcional y la confirmación del receptor. Se probaron duplicados, límites por cuenta y centro, reintentos y desconexión mediante simulación. Sigue pendiente verificar la instalación real. |
| H08 | Discrepancias entre formularios y avisos | Separación de contacto y opiniones, aclaración de datos enviados y exclusión de anotaciones educativas del envío de opiniones. Pruebas sin correo real. |
| H09 | Faltaban cabeceras contra la incrustación | [Política de cabeceras](../site-src/_headers) y servidor de ensayo. Edge abrió el visor directamente y bloqueó su carga en un marco de otro origen local. Aplicación pública pendiente. |
| H10 | Motor PDF anterior | qpdf 12.4.2, procedencia y hashes comprobables en [el registro del componente](../vendor/qpdf-provenance.json). Se probó el cifrado en el navegador. |
| H11 | Dependencia de desarrollo fast-uri 3.1.8 | Versión 3.1.9 fijada en el bloqueo. La auditoría de npm no notificó avisos en el conjunto instalado al revisar la copia. |
| H12 | Controles de publicación incompletos | Acciones de CI fijadas por revisión, control de archivos privados en el índice y antes de publicar, validación de los cuatro ZIP y de sus dos puntos de entrada. La detección por formato y huella no sustituye la revisión de lo que se comparte. |

## Validación reproducible

Utilizar datos ficticios en un entorno de desarrollo aislado. Las pruebas de navegador requieren Playwright y un navegador disponible. Algunas pruebas Python utilizan Edge en Windows y PyMuPDF.

- Preparación y controles principales — npm ci --ignore-scripts, npm run build, npm test, npm run validate:data, npm run verify:release, npm run check:private y npm audit.
- Empaquetado e importación — python -m unittest discover -s tests -p "test_*.py".
- Ejecutar con Node los recorridos de [la automatización](../.github/workflows/pages.yml). Las pruebas [offline-update](../tests/e2e/offline-update.mjs), [legacy-access](../tests/e2e/legacy-access.mjs) y [response-headers](../tests/e2e/response-headers.mjs) comprueban los cambios de distribución. Para comprobar internamente el PDF en pdf-password.mjs, usar PBIS_VERIFY_PDF=1.
- Otras pruebas en tests/e2e — caducidad.py, empty-cards.py y optional-integrations.py. Las dos últimas admiten --url con el origen del servidor local.
- Para otras copias de desarrollo, activar el control local mediante git config core.hooksPath .githooks. El flujo de CI también ejecuta el control.

## Antes de publicar

1. Revisar la distribución de los proyectos antiguos y quién custodia las nuevas claves. Una cuenta de aula puede ser compartida. Los accesos locales no prueban identidad personal ni incorporan MFA.
2. Activar las cabeceras en un alojamiento compatible o un proxy y comprobar las respuestas reales del dominio. El archivo de configuración por sí solo no cambia las respuestas de GitHub Pages. Véase [configuración de Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/headers/).
3. En el entorno privado de dirección, actualizar el [receptor](../audit-service/README.md) si se utiliza, verificar destinatarios, permisos, conservación y una sesión de prueba. Ni la conexión privada ni credenciales de centros se distribuyen en los ZIP. Sin conexión no existe garantía de registro.
4. Probar en dispositivos macOS y Linux. Los cuatro paquetes contienen el mismo visor, probado en Edge sobre Windows. Confirmar el manifiesto y la descarga en el destino público después del despliegue.
