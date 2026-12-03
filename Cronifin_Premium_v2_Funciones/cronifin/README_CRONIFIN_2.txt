CRONIFIN 2.0 — actualización funcional de la PWA

Incluye:
- Mantiene localStorage "cronifin.entries" para conservar los datos existentes en el mismo navegador/dispositivo.
- Generación automática de instancias de pagos mensuales recurrentes (12 meses por adelantado, evitando duplicados).
- Edición y eliminación de movimientos.
- Búsqueda de movimientos en Inicio.
- Exportación e importación de respaldos JSON.
- Exportación de calendario ICS con alarma de un día.
- Service worker con recepción de eventos push preparada.
- Caché versionada para forzar actualización de archivos.

LÍMITES QUE AÚN REQUIEREN SERVIDOR / APP NATIVA:
1) Web Push real: falta un servidor HTTPS que guarde las suscripciones Push, genere claves VAPID y envíe los mensajes. El Service Worker puede recibirlos, pero GitHub Pages no puede enviarlos.
2) Sincronización bidireccional con Apple Calendar: requiere app nativa iOS con EventKit y autorización de acceso completo, o un servicio CalDAV seguro. La exportación ICS no es sincronización bidireccional.
3) Las instancias recurrentes se crean localmente al abrir la app; para generación puntual aunque la app esté cerrada y sincronización entre dispositivos hace falta backend.

Publicación:
Sube el CONTENIDO de esta carpeta a la carpeta cronifin que ya existe dentro del repositorio. No subas esta carpeta contenedora para evitar anidar carpetas.
