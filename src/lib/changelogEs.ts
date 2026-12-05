/**
 * Spanish text of the release notes in `changelog.ts`, keyed by entry id.
 *
 * The English entry stays the source (it is what an author writes in the same commit as the
 * feature); this file adds the Spanish wording. An entry without a Spanish version here is
 * shown in English, and `npm run check:messages` fails until it has one.
 *
 * Same rules as the English notes: written for the person using the app, no internals.
 * Terms follow the interface (Ajustes, Mi equipo, Inventario del equipo, Cronograma, Guion del día…).
 */
export type ChangelogText = { title: string; items: string[] }

export const CHANGELOG_ES: Record<string, ChangelogText> = {
  '2026-12-05-admin-hub': {
    title: 'Inicio, Venues y eliminar cuentas',
    items: [
      'Admin abre ahora en Inicio, que muestra el uso de la base de datos y del almacenamiento frente a los límites del plan, además de cuántas cuentas, proyectos, invitados y confirmaciones hay. Crear cuentas, venues y empresas está en el menú lateral.',
      'Venues muestra los venues que aún no tienen responsable. Abre uno para añadir sus áreas, planos y zonas restringidas. En cuanto se vincula un responsable, el venue pasa a ser suyo.',
      'Se pueden eliminar cuentas, venues, proveedores y empresas de alquiler. La confirmación muestra qué se elimina, y escribes el email o el nombre para confirmar. Un venue o una empresa que todavía usan proyectos no se puede eliminar.',
    ],
  },
  '2026-12-05-rsvp-per-event-v2': {
    title: 'Respuestas para cada evento',
    items: [
      'Los invitados pueden decir Sí o No a cada evento por separado, por ejemplo la cena de bienvenida, la boda y el brunch. Añade los eventos en Formulario de respuesta, en la página RSVP.',
      'La boda mantiene sus respuestas de siempre, incluido "Quizás", así que la distribución de asientos y el recuento de dietas funcionan igual.',
      'La lista de invitados tiene una columna por evento, con los totales arriba. Puedes cambiar cualquier respuesta en el panel del invitado.',
      'No todos los invitados tienen que ir a todos los eventos. En el panel del invitado, marca "No invitado" en un evento y no se le preguntará por él. La pareja también puede hacerlo desde su lista de invitados.',
    ],
  },
  '2026-12-05-shared-chairs-between-areas': {
    title: 'Sillas usadas en dos áreas',
    items: [
      'Si las sillas de la ceremonia se llevan a la cena, marca "Las mismas piezas en ambas áreas" en la página Mobiliario. Se cuentan una sola vez, así que los totales y el PDF no salen duplicados. Con tres áreas o más, marca las que comparten.',
    ],
  },
  '2026-12-05-ceremony-chairs': {
    title: 'Sillas de ceremonia',
    items: [
      'El botón Sillas de ceremonia coloca filas de sillas, rectas o en semicírculo, con un pasillo en el centro. Aparece en el área que elegiste para la Ceremonia.',
      'Las filas forman un bloque. Haz clic en cualquier silla para fijar los asientos a cada lado del pasillo, añadir o quitar filas, o curvar una fila. Arrastra el pequeño rombo de delante para mover todo el bloque.',
      'Hay también una opción nueva, Cóctel, al elegir para qué se usa cada área.',
    ],
  },
  '2026-12-05-plan-editor-editing': {
    title: 'Colocar y editar más rápido',
    items: [
      'Haz clic en un elemento del catálogo para añadirlo en el centro del plano, o arrástralo como antes. Lo nuevo se coloca en el hueco libre más cercano, lejos de paredes, pilares y otros muebles.',
      'Deshaz y rehaz con las flechas de la barra, o con ⌘/Ctrl+Z y ⌘/Ctrl+Mayús+Z. Copia y pega con ⌘/Ctrl+C y ⌘/Ctrl+V, o duplica con ⌘/Ctrl+D. Las mesas mantienen sus sillas.',
      'Selecciona varios elementos (Mayús o ⌘ + clic) y gíralos juntos con el tirador, o de 15° en 15° con los botones de arriba a la izquierda.',
      'Las sillas giran ahora con su mesa, y una mesa pegada a la pared mantiene sus sillas fuera de ella. La mesa de los novios llega con sus dos sillas.',
      'En una tableta o una pantalla pequeña, las herramientas aparecen como iconos. Deja el puntero encima para ver su nombre.',
    ],
  },
  '2026-12-05-vendors-list-detail-v2': {
    title: 'Una nueva página de Proveedores',
    items: [
      'Proveedores es ahora una lista a la izquierda con los datos del proveedor elegido al lado, así puedes recorrer la lista sin salir de la página. Un punto pequeño marca los proveedores sin datos de contacto.',
      'Guarda enlaces con contraseña en la página de un proveedor, como la lista de precios privada de un fotógrafo. Marca "Las parejas lo ven" para mostrar un enlace a las parejas de las bodas de ese proveedor.',
    ],
  },
  '2026-12-05-timetable-notes-one-column': {
    title: 'Notas que siguen a las personas',
    items: [
      'Al añadir a alguien a Personas de una actividad, se añade una línea con su nombre en sus Notas, y al quitarlo desaparece. Los nombres de proveedores en las notas salen en el color de cada uno.',
      'Las notas se ven ahora dentro de la actividad en el cronograma, y todos los proveedores comparten una columna junto a Invitados de la boda, así el día se lee mejor.',
    ],
  },
  '2026-12-05-rename-rooms': {
    title: 'Cambia el nombre de tus salas',
    items: [
      'Elige una sala y pulsa Cambiar nombre. Los Planners ven el nombre nuevo en todas partes, también en el plano.',
    ],
  },
  '2026-12-05-home-two-columns': {
    title: 'Inicio en dos columnas',
    items: [
      'Inicio muestra tus bodas a la izquierda por fecha, con Requiere atención y Próximos pagos a la derecha.',
    ],
  },
  '2026-12-05-vendor-project-sidebar': {
    title: 'Un menú lateral en cada proyecto',
    items: [
      'Los proyectos en los que estás tienen ahora un menú a la izquierda (Resumen, Plano, Materiales, Cronograma, Documentos), también en el plano, así cada parte está a un clic.',
      'El Resumen muestra cómo va todo: elementos en los planos, solicitudes que te esperan, el cronograma y los documentos compartidos.',
    ],
  },
  '2026-12-04-planner-reorganized-v2': {
    title: 'Una forma más sencilla de moverte',
    items: [
      'Cada página de un proyecto, también el plano, tiene un menú a la izquierda con todas sus secciones. Pliégalo a iconos con el botón de arriba. Una boda nueva se abre en su Resumen.',
      'La barra superior tiene un selector de proyecto (primero las bodas recientes) y Buscar (Ctrl+K) para bodas, invitados y proveedores. Ajustes, tu equipo y cerrar sesión están en el menú redondo de la derecha.',
      'Inicio y Mis proyectos son ahora una sola página. Un pago vencido se puede marcar como pagado desde Requiere atención.',
      'Los proveedores de un proyecto, con sus solicitudes y documentos, están en Proveedores. Pagos y Presupuesto van juntos. El Guion del día y el Día en directo son vistas del Cronograma. Nombres, fechas, asignados, el acceso de la pareja y Eliminar están en Ajustes del proyecto.',
      'Primeros pasos en Inicio guía a los Planners nuevos, y unos pequeños consejos "i" explican las páginas más cargadas. La visita guiada antigua ya no está.',
    ],
  },
  '2026-12-04-project-links': {
    title: 'Vínculos en cada boda',
    items: [
      'El Resumen de cada proyecto tiene una lista de Vínculos para webs, como la página de boda de la pareja, una galería o el portal de un proveedor. Marca "¿Necesita contraseña?" para guardarla con el vínculo. Solo se ve al pulsar Mostrar o Copiar.',
      'Los vínculos son privados de los Planners del proyecto. Pulsa el ojo para compartir uno con la pareja, y lo verán, con su contraseña, en su página de inicio.',
    ],
  },
  '2026-12-04-vendor-stock-reservations': {
    title: 'Tu inventario, reservas y lo que queda libre',
    items: [
      'Cada proveedor tiene una página de Inventario con sus productos, precios, compras y ventas. Las empresas de alquiler abren en Mobiliario, los proveedores en Inventario. En Ajustes, responde "¿Alquilas mobiliario?" para mostrar u ocultar la página Mobiliario.',
      'Las reservas apartan artículos para una boda o un cliente externo entre dos fechas. Después del evento, Marcar como usada las convierte en ventas con la cantidad realmente usada.',
      'Disponibilidad muestra, para cualquier fecha, cuántas unidades tienes de cada artículo, cuántas están reservadas y por quién, y cuántas quedan libres.',
      'En una solicitud de mobiliario puedes fijar las fechas de entrega y recogida, así los artículos cuentan como ocupados esos días completos.',
    ],
  },
  '2026-12-04-team-stock-reservations': {
    title: 'Reserva inventario para una fecha',
    items: [
      'Inventario del equipo tiene dos pestañas nuevas. Reservas aparta artículos para una boda o un cliente externo entre dos fechas, y Marcar como usada los convierte en ventas después. Disponibilidad muestra qué queda libre en cualquier fecha.',
      'Si tu cuenta también es de proveedor, la parte de Planner solo muestra las bodas de tu equipo. Las bodas a las que te añadieron como proveedor están en la parte de proveedor.',
    ],
  },
  '2026-12-04-area-uses': {
    title: 'Elige un área para cada momento',
    items: [
      'La primera vez que abres el plano de una boda nueva, ves las áreas del venue con una foto, cuántos invitados caben sentados y de pie, y si es interior. Elige el área de la Ceremonia, la Cena, la Comida y la Bienvenida. Puedes dejar cualquiera en blanco.',
      'Las pestañas de las áreas muestran para qué se usa cada una. Cámbialo cuando quieras con Áreas en la barra. Un área usada solo para la Bienvenida cuenta invitados de pie; las demás cuentan asientos.',
      'El plano se vuelve a abrir en la última área en la que estabas.',
    ],
  },
  '2026-12-04-area-photos': {
    title: 'Una foto para cada área',
    items: [
      'Añade una foto a cada área. Los Planners la ven cuando eligen qué área acoge cada parte de la boda.',
    ],
  },
  '2026-12-03-getting-started': {
    title: 'Primeros pasos',
    items: [
      'Tu página de inicio muestra una lista corta de "Primeros pasos". Cada paso abre la página adecuada y se marca solo cuando está hecho. Pliégala a una línea u ocúltala; los Planners pueden recuperarla desde Ajustes.',
    ],
  },
  '2026-12-03-vendor-library-v2': {
    title: 'Una página de Proveedores para todo el equipo',
    items: [
      'La nueva página Proveedores muestra todos los proveedores con los que trabaja tu equipo, por categoría, con cuántas bodas ha hecho cada uno. Abre uno para ver sus datos de contacto, sus documentos guardados y sus proyectos. También puedes crear un proveedor allí.',
      'Guarda un documento del proyecto en su proveedor con "Vincular a proveedor" en el menú del documento, por ejemplo sus datos de pago. Desde la página del proveedor, añade documentos guardados a los proyectos que elijas, o activa "Subir automáticamente a proyectos nuevos". Los documentos añadidos solos quedan ocultos para la pareja hasta que los muestres.',
      'El campo Proveedor en Pagos y en Contratos y otros documentos es un desplegable con tus proveedores, y puedes seguir escribiendo un nombre nuevo.',
    ],
  },
  '2026-12-02-inspo-board-v2': {
    title: 'Un tablero de Inspiración para cada boda',
    items: [
      'Cada proyecto tiene un tablero de Inspiración. Añade muchas fotos a la vez y velas como galería; haz clic en una para verla en grande.',
      'La pareja tiene una pestaña de Inspiración en su área y también puede añadir fotos. Ve todas, pero solo puede eliminar las suyas.',
    ],
  },
  '2026-12-02-timetable-activities-v2': {
    title: 'Actividades con personas y sus propios horarios',
    items: [
      'Los bloques del cronograma son ahora actividades. Abre una y añade los proveedores, invitados (los novios, por ejemplo) y miembros del equipo que participan. Cada persona está toda la actividad o tiene su propia hora de inicio y fin.',
      'Al añadir personas, la lista muestra tus proveedores, los novios y tu equipo. Escribe un nombre para encontrar a cualquier otro invitado.',
      'El guion del día muestra una entrada por actividad, con todas sus personas y sus horas. Las personas de una actividad nunca se muestran a los invitados en la página RSVP.',
    ],
  },
  '2026-12-02-payments-split-for-tabs-v2': {
    title: 'Dividir pagos y tu propia lista "Concepto"',
    items: [
      'Divide un pago en varios con "Dividir pago" en su menú, o marca "Dividir en varios pagos" al añadirlo. Cada parte tiene su importe y su fecha límite.',
      '"Añadir cargo de transporte" en el menú de un pago añade un pago para el mismo proveedor; solo pones el importe y la fecha.',
      'El campo "Concepto" es un desplegable en el que también puedes escribir. Elige "Añadir a mi lista" para guardar algo nuevo para la próxima vez.',
      'Pagos y Contratos y otros documentos son ahora dos pestañas. Los archivos adjuntos a un pago también salen bajo su proveedor en los documentos.',
    ],
  },
  '2026-12-02-guest-staff-hotel-couple': {
    title: 'Staff, hoteles sugeridos, y Novia / Novio',
    items: [
      'Una pestaña nueva, Staff, en la lista de invitados recoge a las personas que traen tus proveedores, agrupadas por proveedor, con sus necesidades de dieta. Cuentan en el recuento de dietas y en el total para el catering.',
      'Si la pareja, un padre o un hijo de un invitado ya tiene hotel, la sección Hotel del invitado sugiere la misma estancia. Acéptala o recházala; una sugerencia rechazada no vuelve.',
      'Los invitados se pueden marcar como Novia o Novio, junto a VIP. Dos por proyecto, así que pueden ser dos Novias o dos Novios.',
    ],
  },
  '2026-12-02-home-my-projects-hub': {
    title: 'Un nuevo Inicio y Mis proyectos',
    items: [
      'Al entrar, o al hacer clic en el logo de Venuria, se abre Inicio, que muestra las bodas del año en una línea de tiempo, lo que requiere tu atención, tus proyectos y el calendario de pagos.',
      'Mis proyectos tiene una tarjeta por boda con la cuenta atrás y el avance de las confirmaciones. Los Leads y Managers también pueden ver los de todo el equipo.',
      'La página de cada proyecto empieza con los días que faltan y una lista corta de lo que requiere atención.',
    ],
  },
  '2026-12-02-pdf-redesign': {
    title: 'Un PDF rediseñado',
    items: [
      'El PDF tiene un aspecto más ligero. Se siguen aplicando las fuentes, los colores y el logo de tu equipo. La portada muestra el horario para invitados.',
      'Los detalles de mesa muestran a cada invitado junto a su asiento numerado, con su dieta, Niño o Bebé, el montaje de mesa y la nota de la mesa.',
      'VIPs y discursos muestran la mesa y el asiento. La lista de invitados tiene separadores de la A a la Z.',
    ],
  },
  '2026-12-01-tasks-v2': {
    title: 'Tareas para tu equipo',
    items: [
      'Cada proyecto tiene Tareas, y Mis tareas muestra todo lo que tienes asignado. Cada tarea es de una persona. Los Members ven las suyas; Managers y Leads ven todas y pueden asignarlas.',
      'Etiqueta las tareas con un proveedor o una categoría y agrupa el tablero por ellos. Una tarea puede tener fecha límite, y la campana te lo recuerda.',
      'Cuando otra persona escribe una actualización en tu tarea, pasa a "Actualizada". Las actualizaciones guardan quién las escribió y cuándo.',
    ],
  },
  '2026-12-01-big-screens-team-stock': {
    title: 'Pensado para pantallas grandes',
    items: [
      'En monitores grandes, las páginas, el texto y los paneles laterales son más grandes y aprovechan más la pantalla. El plano se abre ocupando todo el lienzo.',
    ],
  },
  '2026-12-01-couple-access-v2': {
    title: 'Un acceso para la pareja',
    items: [
      'Acceso de la pareja crea un usuario conjunto para la pareja, solo para esa boda. Recibes un enlace para enviarles y ellos ponen su contraseña. Desde el mismo sitio les das un enlace nuevo si la olvidan, o quitas su acceso.',
      'La pareja puede sentar a los invitados en el plano (sin mover muebles), añadir y quitar invitados antes de enviar el RSVP, y ver el cronograma y el presupuesto.',
      'Marca "La pareja lo ve" en un pago o documento para mostrárselo. Pueden subir el justificante de pago, y recibes una notificación.',
      'Al abrir Invitados o el plano, ves lo que la pareja ha añadido, quitado o movido desde tu última visita.',
    ],
  },
  '2026-12-01-diet-count': {
    title: 'Recuento de dietas para el catering',
    items: [
      'La página Recuento de dietas convierte la respuesta de dieta de cada invitado en etiquetas cortas (Vegetariano, Sin gluten, Alergia a frutos secos…) y las cuenta. "Copiar para el catering" copia la lista.',
      'Solo se ejecuta cuando haces clic, y solo envía las respuestas, nunca los nombres. Puedes corregir cualquier lectura, y los totales usan tu corrección.',
    ],
  },
  '2026-12-01-budget': {
    title: 'Presupuesto y categorías de proveedor',
    items: [
      'Fija el presupuesto total de la pareja y ve lo pagado, lo previsto y lo que queda, calculado a partir de Pagos. Un gráfico muestra a dónde va el dinero por categoría de proveedor.',
      'Tu equipo tiene una lista de categorías de proveedor (Venue, Catering, Hoteles…). Cámbiala o amplíala en la página Presupuesto. El proveedor de cada pago sale de tu lista de proveedores.',
    ],
  },
  '2026-12-01-rsvp-day-of-v2': {
    title: 'El enlace RSVP el día de la boda',
    items: [
      'El día de la boda, el enlace RSVP muestra el horario del día y el mapa del venue en lugar del formulario. Elige qué elementos del cronograma ven los invitados en "El día del evento". Al terminar cada uno, se tacha y se resalta el siguiente.',
      '"Encuentra tu asiento" permite a los invitados escribir su nombre y ver su mesa, su asiento, con quién se sientan y dónde está la mesa. Se abre a la hora que elijas. Las mesas muestran su nombre, como "Olivo", o su número.',
      'Día en directo, pensado para el móvil, te deja mover horas durante el día ("Cena +20 min") y cambiar invitados de asiento. Invitados, proveedores y el guion del día reciben las horas nuevas en un minuto.',
    ],
  },
  '2026-12-01-rsvp-companions': {
    title: '"¿Quién viene contigo?" sustituye al acompañante',
    items: [
      'Los invitados pueden responder por su pareja, sus hijos u otras personas en el mismo formulario. Cada persona tiene su respuesta y aparece como "Pareja de…", "Hijo/a de…" o "Invitado de…".',
      'En los ajustes del RSVP, elige si los invitados pueden responder por otros de la lista o añadir a gente que no está, y qué edades se preguntan para los niños.',
      'Solo se te pide revisar lo importante, como alguien que no está en la lista o un cambio de asistencia. "Rechazar" marca a las personas que la pareja no quiere.',
    ],
  },
  '2026-11-29-project-assignment': {
    title: 'Quién ve cada proyecto',
    items: [
      '"Tus proyectos" muestra los proyectos que tienes asignados. Los demás que puedes ver están en "Proyectos del equipo".',
      'Los proyectos públicos los ve todo tu equipo. Los privados solo los ven las personas asignadas y el Manager del equipo. Un proyecto nuevo se asigna a quien lo crea, y siempre tiene al menos una persona.',
    ],
  },
  '2026-11-28-vendor-requests': {
    title: 'Trabaja con proveedores dentro de cada proyecto',
    items: [
      'Añade a un proyecto los proveedores que trabajan en esa boda. Pueden ver los materiales, el plano, el cronograma y el guion del día, sin editar. Nunca ven invitados ni pagos, y su acceso termina cuando los quitas.',
      'Los proveedores con cuenta en Venuria rellenan sus propios datos de contacto, que aparecen en tu cronograma y se mantienen al día.',
      'Abre una solicitud por tema para cada proveedor, por ejemplo "Flores". Los archivos y notas que enviáis tú y el proveedor quedan juntos en la solicitud, con Aceptar o Solicitar cambios en las propuestas y las versiones nuevas guardadas.',
      'En un PDF que envía un proveedor, "Añadir pagos desde este documento (IA)" rellena los pagos para que los revises antes de guardar.',
    ],
  },
  '2026-11-28-vendor-projects': {
    title: 'Los proyectos en los que trabajas',
    items: [
      'Cuando un Planner te añade a un proyecto, aparece en "Proyectos en los que participas". Puedes ver sus materiales, el plano, el cronograma y el guion del día, sin editar.',
      'En cada proyecto, Documentos y notas muestra las solicitudes del Planner. Envía propuestas, borradores de contrato, facturas y versiones nuevas, y responde en las notas. "Leer con IA" sugiere el nombre y el tipo del documento a partir del PDF. Tu propia campana te avisa de las notas y decisiones del Planner.',
    ],
  },
  '2026-11-28-rsvp-readable-link': {
    title: 'Un enlace RSVP legible',
    items: [
      'Los enlaces RSVP nuevos muestran los nombres de la pareja y la fecha de la boda, seguidos de un código aleatorio que mantiene el enlace privado. Los enlaces que ya enviaste siguen funcionando.',
    ],
  },
  '2026-11-28-rsvp-day-by-day-v2': {
    title: 'Día a día y "El gran día"',
    items: [
      'Añade un programa Día a día a la página RSVP, con una entrada para cada momento del fin de semana (día, hora, título, lugar, una descripción corta y una etiqueta como el código de vestimenta).',
      '"El gran día" junta el horario del día de la boda y el mapa del venue. Puedes cambiar el nombre de la sección.',
      'La página aprovecha más el ancho en tabletas y ordenadores.',
    ],
  },
  '2026-11-28-rsvp-translations': {
    title: 'Tu texto en el idioma del invitado',
    items: [
      'Cuando un invitado cambia de idioma en la página RSVP, el texto que escribiste cambia también. Las traducciones al español, inglés y francés se hacen al guardar. Los nombres y direcciones no se traducen.',
    ],
  },
  '2026-11-28-rsvp-map': {
    title: 'Un mapa del venue y los hoteles',
    items: [
      'Activa Mapa para mostrar el venue y tus hoteles recomendados en la página RSVP. Los lugares se encuentran por su enlace de Google Maps o su dirección. Los invitados tocan un hotel para ver sus datos y la distancia al venue.',
    ],
  },
  '2026-11-28-table-closeups': {
    title: 'Detalles de mesa',
    items: [
      'El PDF tiene una sección de detalles de mesa, con cada mesa ampliada, sus sillas numeradas y el invitado de cada una.',
      'El resumen muestra lo que el venue puede cubrir de verdad y marca el resto como "Sin cubrir todavía".',
    ],
  },
  '2026-11-28-item-requests-planner': {
    title: 'Alquila artículos a proveedores',
    items: [
      'En el resumen del proyecto, elige cuántas sillas, mesas o platos alquilar a cada proveedor. Ves cuántos tiene libres cada uno en tu fecha. Lo que no alquiles sale del venue.',
      'Cada elección se convierte en una solicitud que el proveedor acepta, acepta en parte o rechaza. El resumen muestra la respuesta junto a cada proveedor.',
    ],
  },
  '2026-11-28-item-requests-vendor': {
    title: 'Responde a lo que te piden los Planners',
    items: [
      'La página Solicitudes muestra lo que te piden los Planners, con el proyecto, la fecha y cuántos tienes libres ese día. Acepta todo, acepta una parte o rechaza.',
      'Ajustes guarda tu persona de contacto, teléfono, email y cuentas de Instagram. Los Planners que te añaden a un proyecto los ven, siempre al día.',
    ],
  },
  '2026-11-28-map-fit': {
    title: 'Se abre ajustado a la pantalla',
    items: [
      'El plano se abre con toda la sala centrada. Haz clic en el porcentaje de zoom para volver a ajustarlo.',
      'La vista 3D está oculta mientras se termina.',
    ],
  },
  '2026-11-28-stronger-passwords': {
    title: 'Contraseñas más seguras',
    items: [
      'Las contraseñas nuevas necesitan al menos 8 caracteres, con una mayúscula, un número y un símbolo. Tu contraseña actual sigue funcionando.',
    ],
  },
  '2026-11-28-new-projects-public': {
    title: 'Los proyectos nuevos son visibles para tu equipo',
    items: [
      'Los proyectos nuevos empiezan como públicos. Todo tu equipo puede verlos, pero solo las personas asignadas, los Leads y los Managers pueden editarlos. Haz privado un proyecto desde sus ajustes.',
    ],
  },
  '2026-11-27-auto-arrange-flexible-v2': {
    title: 'Una Distribución automática más flexible',
    items: [
      'Elige cualquier combinación de mesas de comedor y pulsa Distribuir. Los asientos ya no tienen que coincidir con tu lista de invitados. Las mesas se reparten por todo el suelo libre, cada una con todas sus sillas.',
      'Selecciona una silla o una mesa y pulsa Suprimir (Retroceso en un Mac) para eliminarla.',
    ],
  },
  '2026-11-27-editor-pan-select-v2': {
    title: 'Más fácil moverse por el plano',
    items: [
      'Arrastra una parte vacía del plano para moverte. Mantén Ctrl (o ⌘) y arrastra un recuadro para seleccionar varios elementos. Pellizca o usa la rueda para hacer zoom.',
      'Rotación y asientos están en un solo cuadro. Las mesas giran en 8 ángulos, también en diagonal.',
    ],
  },
  '2026-11-27-stock-tiles': {
    title: 'Cifras de inventario más claras',
    items: [
      'La parte de arriba de tu inventario muestra lo que te costó, el beneficio hasta ahora, los productos con pocas existencias y los artículos reutilizables que están fuera. Cada producto muestra su coste medio, precio, margen y ventas.',
    ],
  },
  '2026-11-27-vendor-account': {
    title: 'Planner y proveedor con una sola cuenta',
    items: [
      'Si eres Planner y también tienes un negocio de proveedor, una sola cuenta sirve para ambos. Usa el selector Planner ⇄ Proveedor de arriba. Tu inventario es el mismo en los dos lados.',
    ],
  },
  '2026-11-27-projects-assignees-payments': {
    title: 'Varias personas por proyecto, y todos los pagos juntos',
    items: [
      'Un proyecto se puede asignar a varias personas del equipo. Leads y Managers pueden filtrar los proyectos por persona.',
      'Mis proyectos muestra todos los pagos, pagados y pendientes, en calendario o en lista.',
    ],
  },
  '2026-11-27-export-look-and-logo': {
    title: 'Tu propio estilo y logo',
    items: [
      'Los Managers pueden dar estilo a los PDF del equipo en Ajustes (fuente, tamaños, color, espaciado), con una vista previa en directo. Sube tu logo una vez y se imprime en cada página y en la imagen del plano.',
    ],
  },
  '2026-11-26-plan-export-jpg': {
    title: 'Exportar el plano en JPG',
    items: [
      'Exportar descarga la sala como JPG con fondo blanco, más ligero y fácil de abrir en cualquier sitio.',
    ],
  },
  '2026-11-26-stock-avg-cost-member-privacy': {
    title: 'Coste medio, y precios ocultos para los Members',
    items: [
      'El coste de un producto es ahora la media de todas sus compras, según la cantidad.',
      'Los Members ya no ven costes, precios, márgenes ni beneficio, y Compras es solo para Managers y Leads.',
    ],
  },
  '2026-11-26-guest-multi-select': {
    title: 'Eliminar varios invitados a la vez',
    items: [
      'Marca invitados en la lista y elige "Eliminar seleccionados…". Se te pide confirmación antes.',
    ],
  },
  '2026-11-21-table-settings-v2': {
    title: 'Montaje de mesa',
    items: [
      'Selecciona una mesa y elige qué lleva en Montaje de mesa, como platos, cubiertos, copas, velas y flores. Se dibujan en el plano al acercar el zoom.',
      'Guarda tus combinaciones habituales como plantillas para todo el equipo, y aplica una a una mesa o a todas las de la sala.',
      'El resumen del proyecto cuenta lo que necesitan los montajes y muestra lo que falta frente a las existencias del venue y de alquiler.',
    ],
  },
  '2026-11-21-rsvp-wedding-look-v2': {
    title: 'Haz tuya la página RSVP',
    items: [
      'La página RSVP se abre con tu foto de portada y los nombres de la pareja, seguidos de una nota de bienvenida, el horario, el formulario de respuesta, la zona y los hoteles.',
      'Añade "Cómo llegar y la zona" con tu texto y fotos, y hasta 8 hoteles recomendados. Cualquier sección se puede desactivar. La vista previa muestra exactamente lo que ven los invitados.',
      'En Ajustes, el Manager añade el nombre de la empresa y un email de contacto, que los invitados ven como responsables de sus datos.',
    ],
  },
  '2026-11-21-project-names-and-delete': {
    title: 'Nombres de la pareja y eliminar proyectos',
    items: [
      'Los proyectos llevan los nombres de la pareja. Añádelos o cámbialos desde el proyecto.',
      'Elimina un proyecto desde sus ajustes. Es permanente, y solo puede hacerlo quien lo creó, un Lead o un Manager.',
    ],
  },
  '2026-11-21-notification-bell-v2': {
    title: 'Campana de avisos',
    items: [
      'La campana de la barra superior muestra lo que requiere tu atención, como invitados por revisar y pagos que vencen en 7 días o ya vencidos. No se envían emails.',
    ],
  },
  '2026-11-20-rsvp-link': {
    title: 'Un enlace RSVP para todos tus invitados',
    items: [
      'Cada proyecto tiene un enlace RSVP para enviar a todos los invitados. Escriben su nombre y responden en español, inglés o francés, sin necesidad de cuenta.',
      'La lista de invitados muestra cada respuesta y permite filtrar por ella. Quien no está en tu lista se añade marcado como "Por revisar".',
    ],
  },
  '2026-11-20-capacity-vendors-reusable': {
    title: 'Capacidad de la sala',
    items: [
      'La barra muestra cuántos asientos has usado frente a la capacidad de la sala. Si te pasas, aparece un aviso y puedes seguir tras escribir una nota.',
    ],
  },
  '2026-11-20-reusable-stock': {
    title: 'Artículos reutilizables',
    items: [
      'Marca un producto como Reutilizable si vuelve después de cada boda. Un Manager o Lead confirma después cuántos volvieron, así se registran las pérdidas.',
    ],
  },
  '2026-11-20-venue-capacity': {
    title: 'Fija la capacidad de cada sala',
    items: [
      'En los ajustes de la sala, indica cuántas personas caben sentadas y de pie. Los Planners ven el límite en sus proyectos y reciben un aviso si lo superan.',
    ],
  },
  '2026-11-16-timetable-rundown': {
    title: 'Cronograma y guion del día',
    items: [
      'Cada proyecto tiene un Cronograma, un calendario por horas para cada día del evento. Haz clic para añadir un bloque, arrástralo para moverlo o cambiar su duración, y etiquétalo con un proveedor.',
      'El guion del día muestra el mismo horario como lista para el propio día, con los contactos de proveedores, el responsable, notas y materiales. Imprímelo o guárdalo como PDF.',
    ],
  },
  '2026-11-16-guest-list-details-v2': {
    title: 'Detalles de los invitados',
    items: [
      'Todos los invitados en una tabla con su foto, familia, dieta, asiento y hotel. Busca o filtra por VIPs, discursos, dietas o invitados sin asiento.',
      'Haz clic en un invitado para añadir una foto, marcarlo como VIP o con discurso, vincular a su familia y anotar sus noches de hotel.',
      'Los invitados sin asiento se marcan con "Necesita asiento" (nunca los bebés).',
    ],
  },
  '2026-11-16-project-page-payments': {
    title: 'Pagos y documentos',
    items: [
      'Añade cada pago con su proveedor, importe y fecha límite, y márcalo como pagado. Ve lo pendiente, lo vencido y lo pagado, en lista o en calendario.',
      'Adjunta un recibo a un pago y guarda contratos y otros archivos con el proyecto. Los archivos son privados de tu equipo.',
    ],
  },
  '2026-09-18-stock-tracking': {
    title: 'Tu propio inventario',
    items: [
      'Guarda tus propios productos, como bolsas de bienvenida y detalles, aparte del catálogo del plano. Registra compras, ventas y pedidos, y las existencias se actualizan solas. Todo el equipo comparte el mismo inventario.',
    ],
  },
  '2026-09-18-team-invites-v2': {
    title: 'Trabaja en equipo',
    items: [
      'Los Managers invitan a compañeros desde Mi equipo con un enlace de un solo uso, como Member o Lead, y pueden cambiar su rol o quitarlos.',
      'Los proyectos se comparten con tu equipo. Managers y Leads los asignan, y cualquier proyecto puede ser privado.',
      'Al abrir un proyecto en el que ha trabajado otra persona, ves qué ha cambiado desde tu última visita.',
    ],
  },
  '2026-09-18-event-dates': {
    title: 'Fecha del evento y fecha de cierre',
    items: [
      'Cada proyecto tiene una fecha de evento, y los proyectos se ordenan del más cercano al más lejano con cuenta atrás. La fecha de cierre es cuando el plano debe quedar cerrado con el venue y las empresas de alquiler.',
    ],
  },
  '2026-09-18-zones': {
    title: 'Zonas',
    items: [
      'Pinta áreas con nombre en una sala, como la pista de baile, la barra o el photocall, en rectángulo o con forma libre. La Distribución automática deja las mesas fuera de ellas.',
    ],
  },
  '2026-09-18-auto-arrange': {
    title: 'Distribución automática y la mesa de los novios',
    items: [
      'La Distribución automática coloca las mesas que eliges dentro de la sala, lejos de paredes, obstáculos y lo que ya has colocado. Todo lo que coloca se puede mover o eliminar como siempre.',
      'La mesa de los novios es una mesa de dos para la pareja. "Equilibrar en torno a la mesa de los novios" coloca las demás mesas en espejo a cada lado.',
    ],
  },
}
