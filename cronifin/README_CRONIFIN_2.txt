CRONIFIN PREMIUM 2.10 — CALENDAR ZOOM TRANSITION

Base: Cronifin Premium 2.9 Shared Element Transition.

Calendar Zoom:
- Mantiene únicamente la vista mensual existente.
- Al seleccionar una fecha sin movimientos, el indicador verde seleccionado viaja entre la celda anterior y la nueva en 450 ms.
- Si la fecha tiene pagos o eventos, la celda seleccionada se transforma visualmente en el panel contextual del día mediante la transición compartida existente.
- El cambio entre meses conserva las posiciones de las fechas mediante FLIP y un acercamiento sutil del contenedor.
- El contenido de agenda relacionado con la fecha recibe una entrada progresiva.
- Se respetan prefers-reduced-motion y los identificadores estables calendar-date:AAAA-MM-DD.

No se modifican la estructura de datos, las reglas de fechas, los pagos, los eventos ni las recurrencias.

Publicación: sustituir los archivos de esta carpeta dentro de cronifin/cronifin/ en GitHub Pages.


Actualización 2.11: Smooth Collapsing Header. El encabezado de Inicio utiliza un único progreso de animación para altura, desplazamiento, opacidad e iluminación. Incluye umbral de scroll e histéresis para evitar cambios accidentales. No modifica la lógica de pagos, fechas, eventos, recurrencias ni otras secciones.
