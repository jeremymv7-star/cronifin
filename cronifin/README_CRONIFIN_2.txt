CRONIFIN 2.1 — Pagos inteligentes y agenda personal

CAMBIOS PRINCIPALES
- Pagos recurrentes mensuales con dos reglas de fecha: mantener el mismo día o usar el último día de cada mes.
- Los meses cortos se calculan correctamente (por ejemplo, 31 de enero → 28/29 de febrero → 31 de marzo).
- Los pagos recurrentes admiten monto fijo o variable. En el modo variable, cada vencimiento futuro queda como "Monto por definir" y puedes escribir su importe mensual sin cambiar otros meses.
- Solo el pago original funciona como plantilla de recurrencia. Las cuotas creadas no vuelven a generar otras series, evitando duplicados.
- Los próximos vencimientos se preparan al abrir Cronifin, desde el siguiente vencimiento futuro y hasta un horizonte de 12 meses.
- Buscador de categorías, categorías financieras con emojis y categorías personalizadas guardadas para reutilizar.
- Los eventos no tienen monto. Incluyen categorías, fecha, hora opcional, opción "Todo el día" y selección de aviso previo.
- Se elimina el tipo independiente "Recordatorio". Los recordatorios de versiones anteriores se convierten en eventos durante la actualización, conservando nombre y fecha.
- Exportación e importación de respaldos JSON, exportación del calendario ICS con avisos y calendario.
- Mantiene la clave localStorage "cronifin.entries" para conservar los datos existentes de este navegador/dispositivo.
- Conserva los modos claro y oscuro, y renueva el formulario con superficies Liquid Glass, desenfoque y animaciones.

NOTAS IMPORTANTES
1. Los datos se guardan localmente en cada dispositivo. Esta actualización no sincroniza automáticamente entre el iPhone y otros equipos.
2. Las cuotas futuras se generan cuando abres Cronifin; GitHub Pages no ejecuta tareas en segundo plano.
3. La elección "Avisarme antes" se guarda en el evento y se incluye al exportar el archivo .ics. La notificación push dentro de Cronifin aún requiere configurar un servicio de envío (backend) y activar permisos en el iPhone.
4. La exportación ICS permite importar la agenda a Apple Calendar, pero no es sincronización bidireccional.

PUBLICACIÓN EN GITHUB PAGES
- Descomprime este ZIP.
- En tu repositorio, abre la carpeta cronifin que ya contiene index.html.
- Sube y reemplaza el CONTENIDO de la carpeta cronifin de este ZIP (index.html, styles.css, app.js, sw.js, manifest.webmanifest, README y icons).
- Confirma el cambio con Commit changes.
- Cuando GitHub Pages termine de publicar, abre la app y recarga. El service worker cambió de versión para solicitar los archivos nuevos.
- Tus datos locales no se incluyen en el ZIP y no se borran al reemplazar los archivos del sitio.


ACTUALIZACIÓN 2.2
- Inicio y resumen superior usan el mes calendario actual.
- La agenda del calendario muestra todos los movimientos del mes seleccionado, agrupados por fecha.
- Un toque abre detalle Liquid Glass; doble toque abre edición.
- El panel superior se oculta al bajar y reaparece al subir en Inicio; queda oculto en otras secciones.
- Ajustes responsive para evitar desbordamientos horizontales y centrar el botón flotante.


CRONIFIN 2.3.1: ajuste correctivo del formulario móvil: monto y fecha en una fila, reset de márgenes de etiquetas, campos con box-sizing y límites de ancho, y corrección del buscador de categorías para Safari iOS.
