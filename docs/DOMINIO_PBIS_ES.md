# Publicación y cambio de dominio de PBiS

## Dos repositorios, una sola versión

- **ProyectoPBiS/pbis-visualizador** conserva el código, las pruebas y las descargas que consultan las copias anteriores. No le asignes un dominio personalizado. Las versiones 0.14.0 y 0.14.1 requieren una respuesta directa de su manifiesto de GitHub.
- **ProyectoPBiS/pbis-es** publica en la raíz de la rama main únicamente los archivos públicos generados en site, con .nojekyll. No copies el proyecto completo, los resultados de las pruebas, las conexiones privadas o los Excel de los centros. El directorio local PBIS_ES_PUBLICADO está separado de las fuentes.
- Las nuevas copias consultan el manifiesto de pbis.es al solicitarlo y prueban la ruta anterior si la consulta falla. Solo se admiten las dos ubicaciones fijas y no se siguen redirecciones.

## Activación y comprobación

1. Revisa la publicación del segundo repositorio en su dirección temporal. Prueba /acceso/, /demo/, el 404, el formulario sin enviarlo, las ocho entradas del sitemap y los ZIP. Comprueba el acceso de tutoría y coordinación con el proyecto sintético.
2. En la configuración de Pages del segundo repositorio, añade pbis.es como dominio personalizado antes de modificar el destino en Hostalia. Si se solicita verificar la propiedad del dominio, utiliza el TXT proporcionado por GitHub. Mantén el archivo CNAME creado por Pages al actualizar esa rama.
3. En Hostalia guarda una copia de la zona y del destino anterior. Sustituye la redirección web y los registros web por las cuatro direcciones A de GitHub Pages y el CNAME www a proyectopbis.github.io. Conserva los servidores de nombres, el correo, los TXT y report.pbis.es. Sigue las instrucciones vigentes en https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site.
4. Activa Enforce HTTPS cuando el certificado esté emitido. Verifica las cuatro combinaciones de esquema y nombre, el acceso a los sitios reales, las descargas y el manifiesto desde una copia local. GitHub Pages no aplica el archivo _headers.
5. Únicamente tras la comprobación anterior, activa la variable de Actions PBIS_DOMAIN_ACTIVE con valor true en el repositorio original y ejecuta el flujo de publicación. El paso de compatibilidad comprueba el dominio, las rutas y la versión antes de reenviar las páginas. Nunca redirige downloads. Si el dominio falla, desactiva la variable, relanza el flujo y comprueba la copia de GitHub antes de restaurar los registros anteriores. Evita cualquier bucle de redirección.
6. Para cada versión posterior, ejecuta npm ci --ignore-scripts y npm run check en el repositorio de fuentes. Actualiza primero la publicación del segundo repositorio con los archivos comprobados, conservando el CNAME y .nojekyll. Espera la validación del dominio y después actualiza el repositorio original. Comprueba los dos manifiestos y los cuatro hashes. No uses una copia local antigua para sobrescribir cambios remotos.

## Visibilidad en buscadores

La portada identifica al proyecto y su financiador. De las 17 preguntas, la primera aporta la descripción del proyecto y las 16 prácticas se incluyen en FAQPage. El acceso admite la lectura de la etiqueta noindex por los buscadores. La aplicación controla los permisos de consulta. La etiqueta de indexación no confiere privacidad.
