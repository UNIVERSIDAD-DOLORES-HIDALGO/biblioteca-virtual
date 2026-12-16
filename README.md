# biblioteca-virtual

Pantalla de acceso de la Biblioteca Virtual UDHI (`biblioteca.udhi.edu.mx`).

- `index.html` — pide el correo institucional y manda al inicio de sesión de Google; solo pasan cuentas `@udhi.edu.mx`.
- `apps-script/` — código de la web app que muestra el catálogo (copia de lo publicado en Apps Script, proyecto
  "Biblioteca Virtual UDHI · Acceso @udhi.edu.mx", cuenta auxiliar.sistemas@udhi.edu.mx).
- Los PDFs viven en la unidad compartida **Biblioteca Virtual UDHI** de Google Drive, compartidos solo con el dominio.
  Para agregar un libro: subir el PDF a la carpeta de su categoría; el catálogo lo protege solo al reconstruirse (≤50 min) o al correr `refrescar()`.
- `pruebas/` — pruebas de `apps-script/Code.gs` con Google simulado: `node --test` desde la raíz (sin dependencias).
  Un cambio en `apps-script/` no llega solo a la web app: hay que pegarlo en el proyecto de Apps Script y publicar una
  versión nueva del despliegue.
