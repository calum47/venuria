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
    title: 'Admin: Inicio, Venues y eliminar datos de prueba',
    items: [
      'Admin abre ahora en Inicio: base de datos y almacenamiento de archivos frente a los límites del plan, además de cuentas, proyectos, invitados y confirmaciones. Crear cuentas, venues y empresas está en el menú lateral; Consultas RSVP tiene su propia página.',
      'Venues muestra los venues que aún no tienen responsable. Abre uno para añadir sus áreas, planos y zonas restringidas. En cuanto se vincula un responsable, el venue pasa a ser suyo.',
      'Las cuentas, los venues, los proveedores y las empresas de alquiler se pueden eliminar. La confirmación muestra qué se elimina, y escribes el email o el nombre para confirmar. Un venue o una empresa que usan proyectos no se puede eliminar.',
    ],
  },
  '2026-12-05-rsvp-event-not-invited': {
    title: 'No todos los invitados van a todos los eventos',
    items: [
      'Puedes dejar a un invitado fuera de un evento extra, como el brunch: elige "No invitado" para ese evento en el panel del invitado. La pareja también puede hacerlo desde su lista de invitados.',
      'En la página de RSVP, cada invitado solo ve los eventos a los que está invitado.',
    ],
  },
  '2026-12-05-rsvp-event-not-invited-couple': {
    title: 'Elegid quién va a cada evento',
    items: [
      'En Invitados, haced clic en un evento junto a un invitado (por ejemplo el brunch) para dejarle fuera. Volved a hacer clic para invitarle de nuevo.',
      'Vuestros invitados solo verán los eventos a los que están invitados.',
    ],
  },
  '2026-12-05-rsvp-per-event': {
    title: 'Confirmación para cada evento',
    items: [
      'Los invitados ya pueden decir Sí o No a cada evento por separado, por ejemplo la cena de bienvenida, la boda y el brunch. Añade los eventos en Formulario de respuesta, en la página de RSVP.',
      'La boda mantiene su respuesta de siempre (con "aún no lo sé"), así que los asientos y el recuento de dietas funcionan igual.',
      'La lista de invitados muestra una columna por evento, con los totales arriba. Puedes cambiar cualquier respuesta en el panel del invitado.',
      'La pareja puede cambiar el nombre de los eventos y ver las respuestas en su propia lista de invitados.',
    ],
  },
  '2026-12-05-rsvp-per-event-couple': {
    title: 'Respuestas para cada evento',
    items: [
      'Cuando vuestro Wedding Planner añada más de un evento (por ejemplo una cena de bienvenida o un brunch), vuestros invitados responderán a cada uno, y veréis sus respuestas en Invitados.',
      'Allí también podéis cambiar el nombre de los eventos.',
    ],
  },
  '2026-12-05-shared-chairs-between-areas': {
    title: 'Mobiliario: sillas reutilizadas entre áreas',
    items: [
      'En la página de Mobiliario, un elemento colocado en dos áreas tiene la casilla «Las mismas piezas en ambas áreas» (con tres o más, marca las áreas que comparten). Úsala para las sillas de la ceremonia que se llevan a la cena: cuentan una sola vez, por la mayor, así los totales y el PDF no salen duplicados.',
      'El botón Sillas de ceremonia ahora solo aparece en el área elegida para la Ceremonia.',
    ],
  },
  '2026-12-05-ceremony-rows-group-turn': {
    title: 'Plano: filas de ceremonia y girar grupos',
    items: [
      'Las sillas de ceremonia son ahora un bloque que puedes ajustar: haz clic en cualquiera de sus sillas para elegir los asientos a cada lado del pasillo en cada fila, añadir o quitar filas y curvar cada fila por separado. El pequeño rombo marca el frente; arrástralo para mover el bloque.',
      'Selecciona varios elementos y gíralos juntos con el tirador, o de 15° en 15° con los botones de arriba a la izquierda. Las mesas conservan sus sillas.',
    ],
  },
  '2026-12-05-plan-editor-editing': {
    title: 'Plano: colocar y editar más rápido',
    items: [
      'Haz clic en un elemento del catálogo para añadirlo en el centro del plano. Arrastrar sigue funcionando.',
      'Lo que añadas se coloca en el hueco libre más cercano, lejos de paredes, columnas y otros muebles.',
      'Deshacer y rehacer con las flechas de la barra, o ⌘/Ctrl+Z y ⌘/Ctrl+Mayús+Z.',
      'Copia y pega con ⌘/Ctrl+C y ⌘/Ctrl+V, o duplica con ⌘/Ctrl+D. Las mesas se copian con sus sillas.',
      'Nuevo botón Sillas de ceremonia: filas rectas o en semicírculo, con pasillo central.',
      'Mayús o ⌘ + clic añade un elemento a la selección.',
      'La Sweetheart Table trae ya sus dos sillas.',
      'Las sillas giran con su mesa, también después de cambiar los lados con sillas, y una mesa pegada a la pared ya no mete sus sillas en ella.',
      'Nueva opción Cóctel al elegir para qué se usa cada área.',
    ],
  },
  '2026-12-05-vendor-links': {
    title: 'Enlaces de proveedores y Pagos',
    items: [
      'Los enlaces con contraseña están ahora en la página del proveedor, no en el Resumen del proyecto. Añade los que necesites, como la página privada de tarifas de un fotógrafo. Marca «Las parejas lo ven» para mostrar un enlace a las parejas de las bodas de ese proveedor.',
      'Finanzas se llama ahora Pagos. El selector de proyectos y la búsqueda muestran los proyectos nuevos al momento. Invitados tiene una sola tarjeta «Por revisar»; la etiqueta de cada fila sigue indicando cuándo alguien no está en la lista.',
    ],
  },
  '2026-12-05-timetable-notes-one-column': {
    title: 'Cronograma: notas en la actividad, una sola columna',
    items: [
      'Al añadir a alguien en Personas de una actividad, se añade una línea con su nombre en las Notas, y al quitarlo se borra. Los nombres de los proveedores en las notas se resaltan con el color de cada proveedor.',
      'Las notas se ven ahora dentro de la actividad en el cronograma.',
      'Los proveedores ya no tienen una columna cada uno: todo va junto, al lado de la columna de Invitados de la boda.',
    ],
  },
  '2026-12-05-vendors-list-detail': {
    title: 'Proveedores: lista y ficha',
    items: ['La página de Proveedores es ahora una lista con los datos del proveedor elegido al lado, para recorrer la lista sin salir de la página. Un pequeño punto marca los proveedores que aún no tienen datos de contacto.'],
  },
  '2026-12-05-rename-rooms': {
    title: 'Cambia el nombre de tus salas',
    items: ['Elige una sala y pulsa Cambiar nombre. Los Planners ven el nuevo nombre en todas partes, también en el plano.'],
  },
  '2026-12-05-home-two-columns': {
    title: 'Inicio en dos columnas',
    items: ['Inicio muestra ahora tus bodas a la izquierda, por fecha de la boda, con Requiere atención y Próximos pagos a la derecha.'],
  },
  '2026-12-05-vendor-project-sidebar': {
    title: 'Una barra lateral en cada proyecto',
    items: [
      'Los proyectos en los que participas tienen ahora una barra a la izquierda (Resumen, Plano, Materiales, Cronograma, Documentos), también en el plano, para llegar a todo con un clic.',
      'El Resumen muestra cómo va todo: artículos en los planos, solicitudes pendientes de tu respuesta, el cronograma y los documentos compartidos.',
    ],
  },
  '2026-12-05-floor-plan-toolbar': {
    title: 'Barra del plano más limpia',
    items: [
      'La barra superior del plano ya no repite el menú ni la vuelta al proyecto: usa la barra de la izquierda, como en el resto de páginas del proyecto.',
      'En una tablet o una pantalla más pequeña, las herramientas se muestran como iconos (deja el puntero encima para ver su nombre) y las áreas se desplazan de lado, así que nada se solapa.',
    ],
  },
  '2026-12-05-planner-new-look': {
    title: 'Un aspecto renovado',
    items: ['Los títulos de tu área de Planner usan una nueva serif, y los botones, campos y tarjetas tienen esquinas más finas y menos redondeadas.'],
  },
  '2026-12-04-tour-retired': {
    title: 'Adiós al tour guiado',
    items: ['El tour guiado ya no está en Ajustes. Primeros pasos, en Inicio, enseña la app a quien empieza; puedes volver a abrirlo desde Ajustes si lo ocultaste.'],
  },
  '2026-12-04-project-links': {
    title: 'Enlaces en cada boda',
    items: [
      'El Resumen de cada proyecto tiene una lista de Enlaces para webs (la web de la boda, una galería, el portal de un proveedor…). Marca «¿Necesita contraseña?» para guardarla con el enlace; solo se muestra al pulsar Ver o Copiar.',
      'Los enlaces son privados para los planners del proyecto. Pulsa el ojo para compartir uno con la pareja: lo verá, con su contraseña, en su página de inicio.',
    ],
  },
  '2026-12-04-project-links-couple': {
    title: 'Enlaces de vuestro planner',
    items: ['Las webs que vuestro planner comparte con vosotros aparecen ahora en Enlaces, en vuestra página de inicio, con la contraseña cuando hace falta.'],
  },
  '2026-12-04-planner-small-changes': {
    title: 'Cambios más pequeños',
    items: [
      'Una boda nueva se abre ahora en su Resumen en vez de en el plano.',
      'El plano ya no pregunta si un área es «Sentados» o «De pie». Empieza en «Sentados» («De pie» si el área es solo para la Bienvenida); cámbialo con el selector de la barra de herramientas.',
      'Primeros pasos está arriba en Inicio, que es también Mis proyectos. Un paso hecho sigue marcado aunque luego quites los invitados o el proyecto.',
      'Pequeños consejos «i» explican las partes con más cosas: Requiere atención, pagos, los paneles del editor, presupuesto, documentos, cronograma, tareas y Ajustes.',
    ],
  },
  '2026-12-04-vendor-stock-reservations': {
    title: 'Tu inventario, reservas y lo que está libre',
    items: [
      'Todo proveedor tiene ahora una página de Inventario: tus productos con precios, compras y ventas. Las empresas de alquiler abren en Mobiliario y los proveedores en Inventario.',
      'Reservas: aparta artículos para una boda o para un cliente externo entre dos fechas. Después del evento, «Marcar como usada» los convierte en ventas con la cantidad realmente usada.',
      'Disponibilidad: elige fechas y ve, por artículo, cuántos tienes, cuántos están reservados, cuántos quedan libres y quién los tiene.',
      'En una solicitud de mobiliario puedes indicar las fechas de entrega y recogida, para que los artículos cuenten como ocupados esos días.',
      'En Ajustes, responde «¿Alquilas mobiliario?» para mostrar u ocultar la página Mobiliario, y añade tu página web.',
    ],
  },
  '2026-12-04-team-stock-reservations': {
    title: 'Reserva inventario para una fecha',
    items: [
      'El Inventario del equipo tiene dos pestañas nuevas. Reservas aparta artículos para una boda o un cliente externo entre dos fechas; «Marcar como usada» los convierte después en ventas. Disponibilidad muestra lo que está libre en cualquier fecha.',
      'Los proveedores de tu lista pueden tener página web.',
      'Si tu acceso es también de proveedor, la parte de Planner solo muestra las bodas de tu equipo. Las bodas a las que te han añadido como proveedor están en la parte de proveedor.',
    ],
  },
  '2026-12-04-area-uses': {
    title: 'Un área para cada momento',
    items: [
      'La primera vez que abres el plano de un proyecto nuevo, ves las áreas del venue con una foto, cuántos invitados caben sentados y de pie, y si son interiores o exteriores. Elige qué área acoge la Ceremonia, la Cena, la Comida y la Bienvenida. Puedes dejar cualquiera en blanco.',
      'Las pestañas de las áreas muestran para qué se usa cada una. Cámbialo cuando quieras con Áreas en la barra de herramientas.',
      'Un área usada solo para la Bienvenida cuenta los invitados de pie frente a su capacidad; las demás cuentan asientos.',
      'El plano se abre ahora en la última área en la que estuviste.',
    ],
  },
  '2026-12-04-area-photos': {
    title: 'Una foto para cada área',
    items: ['Añade una foto a cada área. Los planners la ven al elegir qué área acoge cada parte de la boda.'],
  },
  '2026-12-04-planner-reorganized': {
    title: 'Un área de planner más sencilla',
    items: [
      'Cada página de un proyecto, incluido el plano, tiene ahora una barra lateral con todas sus secciones: Resumen, Plano, Invitados, Página RSVP, Cronograma, Proveedores, Finanzas, Tareas e Inspiración. Cualquier sección está a un clic de las demás. Se puede plegar a iconos con el botón de arriba; al pasar el ratón por un icono se ve su nombre.',
      'Inicio y Mis proyectos son ahora una sola página: arriba las bodas del año, luego «Requiere atención» y los próximos pagos lado a lado («Ver más» abre la lista completa), y después tus proyectos. Un pago vencido se puede marcar como pagado desde «Requiere atención».',
      'La página RSVP se organiza como la propia página de invitados: elige una parte a la izquierda (portada, formulario, día a día, hoteles…) para editarla a la derecha, y súbela o bájala desde ahí.',
      'Proveedores es una lista de tarjetas por categoría con buscador. En la página de cada proveedor puedes editar sus datos de contacto, subir un PDF o una imagen y añadirlo a una boda.',
      'La barra superior tiene un selector de proyecto (primero las bodas recientes) y Buscar (Ctrl+K) para bodas, invitados y proveedores. Ajustes, tu equipo y cerrar sesión están en el menú redondo de la derecha.',
      'Los proveedores de un proyecto, sus peticiones, propuestas y documentos están juntos en Proveedores. Pagos y Presupuesto están juntos en Finanzas. El Guion del día y el Día en directo son vistas del Cronograma.',
      'Exportar PDF está arriba en cada página del proyecto. Nombres, fechas, asignados, el acceso de la pareja y Eliminar están en Ajustes del proyecto.',
      'Mi equipo forma ahora parte de Ajustes, y todo el equipo puede consultar los proveedores.',
    ],
  },
  '2026-12-03-getting-started': {
    title: 'Primeros pasos',
    items: [
      'Tu página de inicio muestra ahora una breve lista de «Primeros pasos». Cada paso abre la página adecuada y se marca solo cuando está hecho.',
      'Puedes plegarla en una línea u ocultarla. Los Planners pueden volver a mostrarla desde Ajustes.',
    ],
  },
  '2026-12-03-getting-started-couple': {
    title: 'Primeros pasos',
    items: ['Vuestra página de inicio tiene ahora una breve lista de «Primeros pasos»: un primer vistazo a vuestros invitados, las mesas, el día, la inspiración y los pagos.'],
  },
  '2026-12-02-tour-sample-timetable': {
    title: 'Arreglo: el cronograma de ejemplo del tour',
    items: ['El proyecto de ejemplo de la visita guiada vuelve a incluir su cronograma de ejemplo del día de la boda.'],
  },
  '2026-12-02-timetable-people-picker': {
    title: 'Cronograma: una lista de personas más corta',
    items: [
      'Al añadir personas a una actividad, la lista muestra solo tus proveedores, la novia y el novio, y tu equipo. Escribe un nombre para encontrar a cualquier otro invitado.',
      'Los invitados marcados como novia o novio aparecen como «Novia» o «Novio» en la actividad, en lugar de «Invitado».',
    ],
  },
  '2026-12-02-payments-transport-charge': {
    title: 'Pagos: añade un cargo de transporte',
    items: [
      'Elige «Añadir cargo de transporte» en el menú de un pago para crear un nuevo pago con el mismo proveedor. Solo indicas el importe y la fecha de vencimiento; «Por» se rellena con «Transporte» y se puede editar después.',
    ],
  },
  '2026-12-03-vendor-library': {
    title: 'Una página de Proveedores para todo tu equipo',
    items: [
      'Nueva página de Proveedores (Managers y Leads): todos tus proveedores por categoría, con el número de bodas en las que ha trabajado cada uno. Ábrelo para ver sus datos de contacto, sus documentos guardados y los proyectos en los que está.',
      'En Contratos y otros documentos de un proyecto, elige «Vincular a proveedor» en el menú de un documento para guardarlo en ese proveedor, por ejemplo los Datos de pago o un Dossier.',
      'Crea un proveedor nuevo desde la página de Proveedores. El campo Proveedor en Pagos y en Contratos y otros documentos es ahora un desplegable con tus proveedores en el que también puedes escribir un nombre nuevo.',
      'Desde la página del proveedor, añade los documentos guardados a los proyectos que elijas, o activa «Subir automáticamente a proyectos nuevos» para que lleguen a cada proyecto nuevo al que se añada el proveedor. Los documentos añadidos automáticamente quedan ocultos para la pareja hasta que los muestres.',
    ],
  },
  '2026-12-02-payments-split-for-tabs': {
    title: 'Pagos: tu propia lista de «Por», pagos divididos y pestañas separadas',
    items: [
      'El campo «Por» de un pago es ahora un desplegable en el que también puedes escribir. Escribe algo nuevo y elige «Añadir a mi lista» para tenerlo la próxima vez. La lista es solo tuya, no se comparte con tu equipo.',
      'Divide un pago en varios: elige «Dividir pago» en el menú del pago, o marca «Dividir en varios pagos» al añadir uno nuevo. Cada parte tiene su propio importe y fecha de vencimiento, y las partes deben sumar el importe original.',
      'Pagos y Contratos y otros documentos son ahora dos pestañas. Los archivos adjuntos a un pago también aparecen bajo su proveedor en Contratos y otros documentos.',
      'La categoría de proveedor «Planning» ahora es «Planner & Designer».',
    ],
  },
  '2026-12-02-guest-staff-hotel-couple': {
    title: 'Staff en la lista de invitados, sugerencias de hotel y Novia / Novio',
    items: [
      'Nueva pestaña «Staff» en la lista de invitados: añade a las personas que traen tus proveedores, agrupadas por proveedor, con sus necesidades dietéticas. Se incluyen en el recuento de dietas y en el total para el catering.',
      'Si una pareja, un padre/madre o un hijo/a ya tiene hotel reservado, la sección Hotel del invitado sugiere la misma estancia. Acéptala o recházala; una sugerencia rechazada no vuelve a aparecer.',
      'Los invitados pueden marcarse como Novia o Novio, junto a VIP. Dos en total por proyecto (pueden ser dos novias o dos novios); cuando se agotan, las opciones dejan de aparecer para el resto de invitados.',
    ],
  },
  '2026-12-02-inspo-board': {
    title: 'Un nuevo tablero de inspiración para cada boda',
    items: [
      'Cada proyecto tiene un tablero de inspiración: añade muchas imágenes a la vez (JPG, PNG o WebP, hasta 10 MB cada una) y míralas como galería. Pulsa una para verla en grande.',
      'La pareja tiene una pestaña Inspiración en su área y también puede añadir imágenes. Ve todas y solo puede eliminar las suyas. Los planners no asignados a un proyecto público pueden ver el tablero, pero no cambiarlo.',
    ],
  },
  '2026-12-02-timetable-activities': {
    title: 'Actividades en el cronograma, con personas y sus propias horas',
    items: [
      'Los bloques del cronograma ahora son actividades. Abre una y añade los proveedores, invitados (los novios, por ejemplo) y miembros de tu equipo que participan, todos los que quieras.',
      'Cada persona está durante «Toda la actividad» o tiene su propia hora de inicio y fin dentro de ella.',
      'El guion del día muestra una sola entrada por actividad, con todos los participantes y sus horas. Es independiente de «Mostrar en el horario de los invitados»: las personas de una actividad nunca se muestran en la página de RSVP.',
    ],
  },
  '2026-12-02-home-my-projects-hub': {
    title: 'Un nuevo Inicio, Mis proyectos más claro y una página de proyecto más tranquila',
    items: [
      'Al iniciar sesión (o al pulsar el logo de Venuria) se abre Inicio: una línea de 12 meses con tus bodas, lo que requiere atención, tus proyectos y el calendario de pagos.',
      '«Mis proyectos» tiene su propia página con cuatro cifras arriba (pulsa la ⓘ para ver qué cuenta cada una), una tarjeta por proyecto con cuenta atrás y progreso de RSVP y, para Leads y Managers, un interruptor «Todo el equipo».',
      'Cada página de proyecto empieza ahora con los días que faltan y una lista breve de lo que requiere atención. Zonas del venue, Proveedores y solicitudes, Acceso de la pareja y Pedidos específicos del proyecto son filas ordenadas que se abren al hacer clic. «Tareas del equipo» pasa a ser «Tareas del proyecto».',
    ],
  },
  '2026-12-02-pdf-redesign': {
    title: 'Un PDF rediseñado',
    items: [
      'El PDF tiene un aspecto nuevo y más ligero: títulos con serifa, líneas finas y tarjetas suaves. Las fuentes, los colores, los tamaños y el logotipo de tu equipo se siguen aplicando.',
      'La portada muestra ahora el programa para los invitados de Día en directo.',
      'Las mesas en detalle muestran a cada invitado junto a su asiento numerado, con su dieta resumida y Niño o Bebé. También muestran el montaje de mesa y la nota de la mesa.',
      'VIP y discursos muestran la mesa y el número de asiento. La lista de invitados tiene separadores de la A a la Z.',
    ],
  },
  '2026-12-01-tasks-updated-status': {
    title: 'Tareas: «Actualizada» sustituye a «En curso»',
    items: [
      'Cuando alguien que no es la persona asignada escribe una actualización en una tarea, la tarea pasa sola a «Actualizada», desde cualquier estado (una nota en una tarea Hecha la vuelve a abrir). Tus propias actualizaciones en tus tareas no cambian el estado.',
      'Las tareas que estaban «En curso» ahora están «Actualizadas».',
    ],
  },
  '2026-12-01-big-screens-team-stock': {
    title: 'Pantallas grandes e «Inventario del equipo»',
    items: [
      'En monitores grandes (por ejemplo 1440p), las páginas, el texto, los paneles laterales y las ventanas emergentes son más grandes y aprovechan más la pantalla.',
      'El plano 2D se abre ahora ocupando todo el lienzo, y se vuelve a ajustar cuando se abre o cierra un panel lateral, hasta que tú hagas zoom o lo muevas.',
      '«Mi inventario» se llama ahora «Inventario del equipo».',
    ],
  },
  '2026-12-01-tour-refresh': {
    title: 'Recorrido guiado: actualizado, y te enseña cómo se hace',
    items: [
      'El recorrido cubre ahora el Acceso de la pareja, las Tareas del equipo, la página de RSVP el mismo día y el Día en directo, y explica cada tarjeta del panel del proyecto. Es más corto: 14 pasos.',
      'En el proyecto de práctica, el recorrido coloca una mesa y añade un invitado por sí solo, con un puntero que puedes seguir, para que veas exactamente cómo se hace.',
    ],
  },
  '2026-12-01-couple-notices': {
    title: 'Ve lo que cambió la pareja',
    items: [
      'Al abrir la página de Invitados aparecen los invitados que la pareja añadió, quitó o cambió desde tu última visita; al abrir el editor 2D, los asientos que cambió. «Entendido» los oculta hasta que la pareja vuelva a cambiar algo.',
      'El mapa de la sala en la página de mesas de la pareja y en «Encuentra tu asiento» de los invitados muestra ahora las sillas alrededor de cada mesa, para ver hacia dónde mira cada una.',
    ],
  },
  '2026-12-01-task-reminders': {
    title: 'Tareas: fechas límite y avisos',
    items: [
      'Una tarea puede tener una fecha límite (opcional) y siempre muestra cuándo y quién la creó.',
      'Al entrar, Mis proyectos te dice cuántas tareas te han asignado, tienen novedades o vencen; la campana las muestra hasta que abres la tarea (o, si vence, hasta que está hecha).',
      'Los Managers y Leads reciben un aviso cuando una tarea es de alguien que dejó el equipo o cuya cuenta se eliminó, para dársela a otra persona.',
    ],
  },
  '2026-12-01-couple-access': {
    title: 'Acceso de la pareja: un usuario para la pareja',
    items: [
      'En el panel del proyecto, «Acceso de la pareja» crea un acceso conjunto para la pareja, solo para ese proyecto, con el nombre de usuario que elijas (p. ej. ChloeLuke210527). Recibes un enlace para enviarles y allí crean su propia contraseña. La misma tarjeta da un enlace nuevo si la olvidan, o les quita el acceso.',
      'La pareja ve el plano 2D y sienta invitados (no puede mover mesas ni sillas), añade y quita invitados antes de enviar la confirmación (no a alguien que ya respondió) y marca a quién ha enviado el enlace. Consulta el cronograma (solo horas, títulos y nombres de proveedores) y el presupuesto.',
      'En Pagos y documentos, marca «La pareja lo ve» en un pago o documento para mostrárselo (de un documento con versiones ve la última compartida). Pueden subir el justificante de un pago: recibes un aviso en la campana y lo marcas como pagado cuando el proveedor lo confirme.',
      'Sus cambios aparecen en la actividad del proyecto como «Couple (usuario)». Al eliminar el proyecto se elimina su acceso.',
    ],
  },
  '2026-12-01-diet-count': {
    title: 'Recuento de dietas para el catering',
    items: [
      'Nueva página «Recuento de dietas» (botón en la página de Invitados): pulsa «Contar dietas» y la IA lee la respuesta de dieta de cada invitado en etiquetas cortas (Vegetarian, Gluten-free, Nut allergy…) y las cuenta. «Copiar para el catering» copia la lista.',
      'Solo se ejecuta cuando pulsas, y solo lee las respuestas nuevas o cambiadas desde el último recuento. Solo se envían las respuestas, nunca los nombres de los invitados.',
      'Revisa cada invitado en la tabla: su respuesta, la lectura de la IA y tu corrección. El recuento usa tu corrección, y si un invitado cambia su respuesta después de tu revisión vuelve a aparecer resaltado.',
    ],
  },
  '2026-12-01-tasks': {
    title: 'Tareas para tu equipo',
    items: [
      'Cada proyecto tiene una página de Tareas (nueva tarjeta en el panel del proyecto), y «Mis tareas» en el menú muestra todo lo que tienes asignado en todos los proyectos.',
      'Cada tarea está asignada a una persona. Los miembros ven y crean solo sus propias tareas; los Managers y Leads ven todas y pueden asignarlas a cualquiera.',
      'Etiqueta una tarea con un proveedor y con categorías de la lista de tu equipo, y agrupa el tablero por estado, categoría o proveedor. Estados: Nueva, En curso, Esperando al proveedor, Esperando a la pareja, Hecha.',
      'Las novedades de una tarea se guardan con quién las escribió y cuándo, y no se pueden editar ni eliminar después.',
    ],
  },
  '2026-12-01-budget': {
    title: 'Página de presupuesto y categorías de proveedores',
    items: [
      'Nueva página Presupuesto en el panel del proyecto: indica el presupuesto total de la pareja y mira lo Pagado, lo Previsto (aún sin pagar) y lo Restante, calculado con los Pagos cada vez que la abres. Lo restante es solo una referencia; nada se bloquea si los pagos lo superan.',
      'Un gráfico y una tabla muestran a dónde va el dinero por categoría de proveedor.',
      'Tu equipo tiene una lista de categorías (empieza con nombres en inglés como Venue, Catering, Hotels…) que puedes renombrar, ampliar o recortar en la página Presupuesto. Da una categoría a cada proveedor en Cronograma → Proveedores o directamente desde Presupuesto.',
      'El proveedor de cada pago sale ahora de tu lista de proveedores. Si escribes un nombre que no está, lo añades como proveedor nuevo (con su categoría) o eliges qué proveedor es. Los pagos antiguos con un proveedor fuera de la lista muestran «No está en proveedores · arreglar».',
    ],
  },
  '2026-12-01-seat-finder-labels': {
    title: '«Encuentra tu asiento»: etiquetas de mesa',
    items: [
      'Los invitados que buscan su asiento ven la etiqueta de la mesa (por ejemplo «Olivo»); una mesa sin etiqueta sigue apareciendo como «Mesa 8». El mapa de la sala de al lado siempre muestra los números de mesa.',
      'Si dos mesas tienen la misma etiqueta, los invitados ven también el número, como «Familia (8)», y el editor te avisa cuando escribes una etiqueta que ya tiene otra mesa de la sala.',
    ],
  },
  '2026-12-01-rsvp-day-of': {
    title: 'El enlace de confirmación el mismo día: programa en directo, «Encuentra tu asiento» y una página en directo para ti',
    items: [
      'El día de la boda (o todos los días del evento, tú eliges en los ajustes del enlace, en «El día del evento») el enlace muestra ese día en lugar del formulario, aunque haya pasado la fecha límite: el programa, la información de ese día y el mapa del lugar.',
      'Marca qué elementos del Cronograma ven los invitados y, si quieres, dales un título solo para ellos. Cuando termina cada elemento se tacha y se resalta el siguiente, con una pequeña animación.',
      '«Encuentra tu asiento»: los invitados escriben su nombre y ven su mesa, su silla y quién se sienta con ellos, además de dónde está la mesa en la sala. Se abre a la hora que elijas y antes muestra «vuelve a mirar a las …».',
      'Nueva página Día en directo (en el panel del proyecto), pensada para el móvil: mueve horas desde cualquier elemento («Cena +20 min»), marca el elemento en curso como terminado, deshaz, y mueve o intercambia invitados entre sillas. Invitados, proveedores y el Guion del día reciben las horas nuevas en aproximadamente un minuto; el plan del Cronograma no cambia.',
      'Cada día del cronograma necesita ahora una fecha, y cada lugar tiene su zona horaria, así que «ahora» es siempre la hora del lugar, nunca la del móvil del invitado.',
      'Cronograma: marca «Invitados de la boda» en un bloque para mostrarlo a los invitados. Cada día se organiza en columnas (invitados primero, luego una por proveedor y al final «Sin proveedor»); arrastra la cabecera de una columna para reordenarla. Marca «+1 Día siguiente» para algo pasada la medianoche, como un autobús a las 00:30, y se queda en el día de la boda.',
      'Los ajustes del enlace de confirmación ahora están en pestañas (Respuestas, Página, El día del evento), y Guardar solo aparece cuando hay cambios.',
    ],
  },
  '2026-12-01-rsvp-companions': {
    title: 'Confirmación de asistencia: «¿Quién viene contigo?» sustituye al acompañante',
    items: [
      'Los invitados ahora pueden responder por su pareja, sus hijos o cualquier otra persona en el mismo formulario. Cada persona tiene su propia respuesta y aparece como «Pareja de…», «Hijo/a de…» o «Invitado/a de…» en la lista de invitados.',
      'Se guardan todas las respuestas: la última es la actual, y el historial del invitado muestra quién introdujo cada una. Solo se te pide revisar lo importante: una persona que no coincidió con nadie de la lista, un cambio de asistencia, información dietética eliminada o un cambio tuyo reemplazado por el invitado.',
      'En los ajustes del enlace eliges si los invitados pueden responder por otros de la lista, si pueden añadir personas que no están en ella, qué edades se preguntan para los niños (bebé, niño, adolescente) y una nota breve sobre quién puede venir.',
      'Nuevo grupo de edad «Adolescente» (13–18). Nuevo «Rechazar» para personas que la pareja no quiere, y una sección de Vínculos para corregirlos a mano.',
      'Si un invitado escribe un nombre demasiado corto o que coincide con varias personas, elige el suyo en una lista. La información dietética guardada se muestra a un adulto que confirma su propio nombre; nunca se muestra para niños.',
    ],
  },
  '2026-11-29-project-assignment': {
    title: 'Mis proyectos ahora dependen de quién está asignado',
    items: [
      '«Míos» muestra los proyectos a los que estás asignado. Los demás proyectos que puedes ver están en «Proyectos del equipo».',
      'Los proyectos Públicos los ve todo tu equipo. Los Privados solo los ven las personas asignadas y el gerente del equipo.',
      'Un proyecto nuevo asigna automáticamente a quien lo crea, y un proyecto siempre mantiene al menos una persona asignada.',
      'Los líderes siguen editando los proyectos Públicos, pero ya no ven los Privados de otras personas.',
    ],
  },
  '2026-11-28-vendor-requests': {
    title: 'Solicitudes a proveedores: envía imágenes y PDF y ve todos los archivos en un solo lugar',
    items: [
      'La tarjeta del proyecto «Proveedores de este proyecto» ahora se llama «Proveedores y solicitudes». Bajo cada proveedor describes lo que necesitas como una solicitud, y hay un enlace para abrir sus archivos, propuestas y notas.',
      'También puedes adjuntar imágenes o PDF al crear una solicitud, desde la tarjeta del proyecto.',
      'Dentro de cada solicitud, en Pagos → Contratos y otros documentos, los Planners ahora pueden adjuntar imágenes o PDF para el proveedor. Se comparten con ese proveedor automáticamente.',
      'Los archivos que envías y los que envía el proveedor aparecen juntos dentro de la solicitud, con Aceptar / Pedir cambios, nuevas versiones y notas. Los proveedores también tienen un botón «Enviar un archivo en esta solicitud» en cada solicitud.',
    ],
  },
  '2026-11-28-vendor-ai': {
    title: 'Leer con IA para proveedores y pagos desde documentos de proveedores',
    items: [
      'Cuando un proveedor envía un PDF, «Leer con IA» sugiere el nombre y el tipo del documento a partir del PDF. El campo de proveedor muestra el nombre de la empresa y no se puede cambiar. El proveedor revisa las sugerencias antes de enviar.',
      'En un PDF que ha enviado un proveedor (propuesta, borrador de contrato o factura), los Planners tienen «Añadir pagos desde este documento (IA)». Abre la misma ventana de revisión que «Añadir pago desde PDF», con el proveedor ya rellenado. No se guarda nada hasta que pulses Guardar, y el archivo del proveedor nunca se modifica.',
      'Los proveedores ya pueden quitar un archivo que han subido pero aún no han enviado. Una vez enviado, solo se puede sustituir por una nueva versión.',
    ],
  },
  '2026-11-28-vendor-documents': {
    title: 'Los proveedores ya pueden enviar documentos y responder en notas',
    items: [
      'Los proveedores añadidos a un proyecto tienen una nueva página «Documentos y notas». Ven sus propios hilos de solicitud, el chat de notas y solo los archivos que hayas etiquetado con su nombre y marcado «Compartir con este proveedor». Nunca ven a otros proveedores, archivos privados, invitados ni pagos.',
      'Los proveedores pueden enviar propuestas, borradores de contrato, facturas y otros archivos, escribir notas y enviar una nueva versión de su propio documento. Las versiones anteriores siguen disponibles. No pueden eliminar nada.',
      'Tu campana tiene un grupo nuevo, «Documentos y respuestas de proveedores». Un documento de proveedor se queda ahí hasta que lo abras o lo respondas (Aceptar o Solicitar cambios). Las notas nuevas de proveedores se quedan hasta que abras ese hilo.',
      'Los proveedores tienen su propia campana para tus notas, tus decisiones y los archivos que compartes. Los hilos en los que le toca responder a la otra parte aparecen sombreados en ambos lados.',
    ],
  },
  '2026-11-28-vendor-threads': {
    title: 'Hilos de solicitud, notas con proveedores y documentos etiquetados',
    items: [
      'En un proyecto, bajo cada proveedor de «Proveedores de este proyecto», ahora puedes abrir un hilo por tema (por ejemplo «Flores»), con una cantidad opcional. Sustituye a las solicitudes de una línea de la actualización anterior, que todavía no se habían usado.',
      'En Pagos → Contratos y otros documentos, los hilos aparecen con un chat de notas desplegable. Los hilos en los que el proveedor escribió el último, o que tienen una propuesta esperando, aparecen sombreados.',
      'Al subir un documento puedes etiquetarlo con un proveedor del proyecto (o escribir un nombre), vincularlo a un hilo y marcar «Compartir con este proveedor». Los archivos sin marcar siguen siendo privados para tu equipo. Las nuevas versiones conservan la etiqueta y las anteriores siguen disponibles.',
      'Las propuestas y borradores de contrato que suba un proveedor tienen Aceptar y Solicitar cambios, cada uno con una nota opcional para el proveedor.',
      'Los proveedores todavía no ven hilos, notas ni documentos. Eso llega en la próxima actualización.',
    ],
  },
  '2026-11-28-rsvp-readable-link': {
    title: 'Enlace de confirmación: más corto y legible',
    items: [
      'Los nuevos enlaces de confirmación se ven así: venuria.app/rsvp/chloe-luke-21-05-2027-k7m2q9xd. Llevan los nombres de la pareja, la fecha de la boda y un código aleatorio corto, en lugar de 64 caracteres aleatorios. Los invitados ven que es la boda correcta.',
      'El código aleatorio del final es lo que mantiene privado el enlace, por eso nunca se usa un enlace hecho solo con nombres y fecha. Quien conozca los nombres y la fecha sigue sin poder adivinar la página.',
      'Los enlaces que ya enviaste siguen funcionando. Un proyecto recibe un enlace corto cuando se configura por primera vez su página de confirmación, o al pulsar «Crear enlace nuevo», que desactiva el enlace anterior.',
    ],
  },
  '2026-11-28-rsvp-wide-layout': {
    title: 'Página de confirmación: más ancha en pantallas grandes y ajustada a su contenido',
    items: [
      'La página de confirmación de los invitados ahora ocupa cerca del 90 % del ancho en tabletas y ordenadores, y todo el ancho en el móvil (sin esquinas redondeadas ni márgenes laterales).',
      'Cada bloque es tan ancho como lo que contiene: el mensaje de bienvenida, el formulario de respuesta y un programa corto se quedan en una columna centrada, mientras que un programa día a día largo, varias fotos u hoteles y el mapa se extienden. Cuantas más entradas, fotos u hoteles, más espacio ocupan.',
    ],
  },
  '2026-11-28-rsvp-big-day': {
    title: 'Página de confirmación: sección «El gran día» con el programa y el mapa',
    items: [
      'El programa del día de la boda y el botón del mapa del lugar están ahora juntos en una sola sección, «El gran día». Puedes cambiar su título (por ejemplo, «Sábado» o «La ceremonia»); los invitados lo ven en su idioma.',
      'La tarjeta del código de vestimenta ya no aparece en la página, porque ya se muestra como etiqueta en las entradas del día a día. El enlace del mapa del lugar se define ahora en la misma sección que el programa.',
    ],
  },
  '2026-11-28-rsvp-day-by-day': {
    title: 'Página de confirmación: programa día a día y programa del día de la boda',
    items: [
      'El bloque de detalles de la página de confirmación ahora es un programa «Día a día». Añade una entrada por cada momento del fin de semana con su día, horario, título, lugar, una breve descripción y una etiqueta (por ejemplo, el código de vestimenta). Los invitados las ven ordenadas por día y hora.',
      'El programa del día de la boda es ahora una sección propia, con su propio interruptor y su lugar en el orden de secciones. Las páginas que ya tenían un programa lo siguen mostrando.',
      'El texto que escribiste antes de que existieran las traducciones se traduce en cuanto abres el contenido de la página de confirmación, y hay un botón «Traducir ahora». Así, los invitados que cambian de idioma ven tu texto en ese idioma.',
    ],
  },
  '2026-11-28-rsvp-translations': {
    title: 'Página de confirmación: tu texto también cambia de idioma',
    items: [
      'Cuando un invitado cambia el idioma en la página de confirmación, el texto que escribiste cambia también: el mensaje de bienvenida, el programa, el código de vestimenta, el texto de la zona, los pies de foto y las descripciones y notas de reserva de los hoteles.',
      'Las traducciones (español, inglés y francés) se hacen automáticamente al guardar. Puedes escribir en cualquiera de ellos. Los nombres y las direcciones se quedan como los escribiste. Abre Vista previa y cambia el idioma para revisar el resultado.',
      'Si no se puede hacer una traducción, verás un aviso y los invitados verán tu texto original en todos los idiomas hasta que vuelvas a guardar.',
      'Mejora pequeña: un poco más de espacio entre el panel del enlace de confirmación y la fila de añadir invitado.',
    ],
  },
  '2026-11-28-rsvp-map': {
    title: 'Página de confirmación: mapa opcional del lugar y los hoteles',
    items: [
      'Ahora puedes mostrar en la página de confirmación de los invitados un mapa con el lugar y los hoteles que recomiendas. Viene desactivado: actívalo en Mapa, dentro del contenido de la página.',
      'No hay que marcar nada a mano: cada sitio se encuentra a partir de su enlace de Google Maps o, si no hay, de su dirección. Los hoteles tienen un nuevo campo opcional de enlace de Google Maps y el lugar puede tener una dirección opcional.',
      'Los invitados tocan un hotel en el mapa (o «Ver en el mapa» en su tarjeta) para ver sus datos, la distancia en línea recta al lugar y botones para abrirlo en Google Maps o visitar su web, cada uno en una pestaña nueva.',
      'Si no se encuentra un sitio, verás un aviso junto a él y simplemente no aparece en el mapa.',
    ],
  },
  '2026-11-28-table-closeups': {
    title: 'Exportación PDF: mesas en detalle y otras mejoras',
    items: [
      'La exportación a PDF incluye la nueva sección «Vista detallada de mesas»: cada mesa ampliada con sus sillas numeradas y el invitado sentado en cada una, cuatro mesas por página. El plano completo de la sala sigue incluido.',
      'El resumen indica cuántos artículos puede cubrir realmente el local y muestra «Sin cubrir todavía» para el resto, en lugar de contar el local como ilimitado.',
      'La lista de materiales del cronograma muestra ahora lo que has solicitado a proveedores vinculados, con su estado de confirmación.',
      'Las listas de proyectos dicen «Creado por: Nombre (Tú)» y «Asignado a: …», y los desplegables de edad y confirmación de la lista de invitados vuelven a mostrar sus etiquetas.',
      'Se ha quitado la opción de texto de pie de página de los ajustes de estilo de exportación.',
    ],
  },
  '2026-11-28-item-requests-planner': {
    title: 'Lo que alquilas a un proveedor ahora es una solicitud que el proveedor responde',
    items: [
      'Cuando eliges cuántas sillas, mesas o platos alquilar a un proveedor, se convierte en una solicitud. El proveedor la acepta, acepta solo parte de la cantidad o la rechaza.',
      'El resumen del proyecto muestra la respuesta junto a cada proveedor: pendiente, confirmado (o confirmadas N de M) o rechazado. Las cantidades pendientes y confirmadas cuentan como reservadas, así que no se prometen las mismas unidades dos veces en una fecha.',
      'Pedir artículos a un proveedor también lo añade al proyecto y a tu lista de proveedores del cronograma.',
    ],
  },
  '2026-11-28-item-requests-vendor': {
    title: 'Solicitudes: responde a lo que te piden los Planners',
    items: [
      'La nueva página de Solicitudes muestra lo que te piden los Planners, con el proyecto, la fecha y cuántas unidades te quedan libres ese día. Acepta todo, acepta parte o rechaza.',
      'Dentro de un proyecto, la página de Materiales muestra lo que se te ha solicitado y tu respuesta.',
    ],
  },
  '2026-11-28-vendor-in-timetable-fix': {
    title: 'Los proveedores que añades aparecen siempre en la lista del cronograma',
    items: [
      'Corregido: un proveedor añadido a un proyecto podía faltar en la lista de proveedores del cronograma y del guion del día. Ahora la lista se rellena a partir del equipo del propio proyecto.',
    ],
  },
  '2026-11-28-editor-back-and-settings': {
    title: 'Volver al panel del proyecto desde el editor 2D',
    items: [
      'La barra del editor 2D tiene un enlace «← Proyecto» que te lleva directamente al panel del proyecto.',
      'Si tu acceso también gestiona una empresa proveedora, sus datos de contacto (persona de contacto, teléfono, correo y cuentas de Instagram) están en tu página de Ajustes.',
    ],
  },
  '2026-11-28-item-sources': {
    title: 'Elige de dónde se alquila cada artículo',
    items: [
      'En el resumen del proyecto eliges cuántas unidades de cada artículo (sillas, mesas, platos…) alquilas a cada proveedor. Lo que no alquiles sale del local.',
      'Cada proveedor muestra cuántas le quedan libres en la fecha de tu evento, descontando lo que ya ha comprometido para otros eventos ese mismo día.',
    ],
  },
  '2026-11-28-map-fit-and-instagrams': {
    title: 'El plano 2D se abre ajustado a la pantalla; varias cuentas de Instagram',
    items: [
      'El plano 2D se abre ahora alejado, con toda la sala centrada en pantalla. El botón del porcentaje de zoom lo vuelve a ajustar.',
      'Los proveedores pueden indicar varias cuentas de Instagram en Ajustes y marcar una como la cuenta principal de la empresa.',
    ],
  },
  '2026-11-28-vendor-contacts-planner': {
    title: 'Los proveedores que añades aparecen en tu cronograma con sus datos de contacto',
    items: [
      'Un proveedor que añades a un proyecto aparece ahora en tu lista de proveedores, listo para etiquetarlo en los bloques del cronograma. Sus datos de contacto se rellenan con lo que el proveedor ha introducido en sus propios Ajustes y se actualizan solos cuando los cambia.',
      'Los proveedores que no tienen cuenta de Venuria se siguen añadiendo igual que antes, con «+ Nuevo proveedor».',
    ],
  },
  '2026-11-28-vendor-contacts-vendor': {
    title: 'Ajustes: tus datos de contacto',
    items: [
      'La nueva página de Ajustes guarda tu persona de contacto, teléfono, correo e Instagram. Los Planners que te añaden a un proyecto los ven automáticamente en su cronograma y su guion del día, y se mantienen al día cuando los cambias.',
    ],
  },
  '2026-11-28-vendors-on-projects-planner': {
    title: 'Añade proveedores a un proyecto',
    items: [
      'En la página de un proyecto, «Proveedores de este proyecto» te permite añadir a los proveedores que ayudan en ese evento. Un proveedor añadido puede consultar los materiales, el plano 2D, el cronograma y el guion del día, solo en lectura. Nunca ve invitados, pagos ni documentos.',
      'Puedes quitar a un proveedor en cualquier momento y su acceso termina al instante.',
      'Si tú también eres proveedor, un enlace «Proyectos de proveedor» en este menú muestra los proyectos a los que te han añadido.',
    ],
  },
  '2026-11-28-vendors-on-projects-vendor': {
    title: 'Consulta los proyectos en los que trabajas',
    items: [
      'Cuando un Planner te añade a un proyecto, aparece en «Proyectos en los que participas» (un enlace «Proyectos de proveedor» en el menú de Planner, o en tu página de proveedor). Puedes consultar sus materiales, el plano 2D, el cronograma y el guion del día, solo en lectura.',
    ],
  },
  '2026-11-28-3d-hidden-shorter-tour': {
    title: 'Vista 3D oculta por ahora; recorrido más corto',
    items: [
      '«Ver en 3D» se ha quitado del editor mientras se termina la función. Volverá más adelante.',
      'El recorrido guiado es más corto (17 pasos en lugar de 29) y el proyecto de práctica incluye ahora un cronograma y un guion del día de ejemplo para que veas cómo quedan.',
    ],
  },
  '2026-11-28-last-page-and-practice-project': {
    title: '«Último proyecto» recuerda la página; el recorrido tiene un proyecto de práctica',
    items: [
      '«Último proyecto» del menú te lleva ahora a la última página que visitaste en ese proyecto (editor, invitados, pagos, cronograma, guion del día o resumen), y no solo a la vista general del proyecto.',
      'El recorrido guiado (Ajustes → Tutorial) incluye ahora el editor. Un Planner sin proyectos recibe un proyecto de práctica, «Alex & Sam (ejemplo)», donde colocar una mesa y añadir invitados. Quienes ya tienen proyectos solo reciben explicaciones: el recorrido nunca modifica trabajo real.',
    ],
  },
  '2026-11-28-guided-tour': {
    title: 'Recorrido guiado para Planners',
    items: [
      'Un recorrido paso a paso explica ahora las páginas principales: proyectos, el editor, invitados y asistencia, pagos, cronograma, inventario, equipo y ajustes. Puedes empezarlo cuando quieras desde Ajustes → Tutorial.',
    ],
  },
  '2026-11-28-stronger-passwords': {
    title: 'Contraseñas más seguras',
    items: [
      'Las contraseñas nuevas o cambiadas necesitan al menos 8 caracteres, con una mayúscula, un número y un carácter especial (por ejemplo ! @ # $ % &). Tu contraseña actual sigue funcionando.',
      '¿Has olvidado tu contraseña? Pídele una temporal a tu administrador de Venuria y luego cámbiala en Ajustes.',
    ],
  },
  '2026-11-28-new-projects-public': {
    title: 'Los proyectos nuevos son visibles para tu equipo',
    items: [
      'Los proyectos nuevos empiezan ahora como Públicos: todo tu equipo puede abrirlos para verlos, pero solo pueden editarlos quien los creó, las personas asignadas y los líderes y gerentes. Usa «Público — hacer privado» en un proyecto para restringirlo.',
    ],
  },
  '2026-11-27-auto-arrange-dining-only': {
    title: 'La distribución automática solo ofrece mesas de comedor',
    items: [
      'Las mesas de cóctel y las mesas altas ya no aparecen en la distribución automática: esta organiza los asientos de la cena, así que solo se pueden elegir mesas de comedor.',
    ],
  },
  '2026-11-27-auto-arrange-even-spread': {
    title: 'La distribución automática reparte las mesas de forma uniforme',
    items: [
      'Las mesas se reparten ahora de forma uniforme por el suelo libre, en lugar de agruparse en el centro de la sala.',
      'Con «Equilibrar en torno a la mesa de los novios» activado, las mesas se colocan en parejas simétricas a ambos lados de la línea que pasa por la mesa de los novios, y una mesa sobrante queda sobre la propia línea.',
    ],
  },
  '2026-11-27-auto-arrange-flexible': {
    title: 'La distribución automática ya no exige que los asientos coincidan con tu lista de invitados',
    items: [
      'Elige cualquier combinación de mesas y pulsa Distribuir: da igual que haya menos o más asientos que invitados. El total de asientos sigue mostrando cómo te encuentras, solo como orientación.',
      'Cada mesa se coloca con su máximo de sillas, así que luego puedes quitar las que no necesites.',
      'Haz clic en una silla o mesa y pulsa Supr (Retroceso en Mac) para quitarla. Quitar una silla deja el resto de la mesa como estaba.',
      'Hacer clic en una zona vacía del plano vuelve a deseleccionar.',
    ],
  },
  '2026-11-27-rotation-and-seating': {
    title: 'Editor: rotación y asientos en un solo lugar',
    items: [
      'El cuadro «Colocación» se llama ahora «Rotación y asientos». Gira una mesa o un artículo a cualquiera de 8 ángulos, incluidas las diagonales (45°, 135°, 225°, 315°).',
      'Los lados con sillas, añadir sillas y el arrastre simétrico están ahora en el mismo cuadro, justo debajo de los botones de rotación.',
      'Los cuadros de posición X / Y ya no existen: arrastra los artículos por el plano para colocarlos.',
    ],
  },
  '2026-11-27-editor-pan-select': {
    title: 'Editor: más fácil de mover con el trackpad',
    items: [
      'Arrastra sobre una zona vacía del plano para desplazarte por él, sin necesidad de clic derecho.',
      'Para seleccionar varias mesas o sillas, mantén Ctrl (o ⌘ / Mayús) y arrastra un recuadro a su alrededor.',
      'Pellizca o desplaza para hacer zoom.',
    ],
  },
  '2026-11-27-stock-tiles': {
    title: 'Mi inventario: cifras más claras',
    items: [
      'La parte superior de Mi inventario muestra ahora lo que te ha costado tu inventario (a coste medio), el beneficio de todo lo vendido hasta ahora, los productos que se agotan y cuántos artículos reutilizables están en manos de clientes.',
      'Cada producto muestra su propio coste medio, precio de venta, margen y cuántas unidades has vendido.',
    ],
  },
  '2026-11-27-vendor-account': {
    title: 'Planificación y Proveedor con un solo acceso',
    items: [
      'Si eres Planner y además diriges un negocio de proveedor (mesas y sillas de alquiler, productos que vendes), tu cuenta puede ahora hacer ambas cosas. Usa el interruptor Planner ⇄ Proveedor de la parte superior para pasar de una a otra, con el mismo correo y la misma contraseña.',
      'En la parte de Proveedor gestionas lo que puedes alquilar y ves tu inventario de productos, que es el mismo que Mi inventario en la parte de Planner: una venta registrada en una aparece en la otra.',
      'Otros Planners pueden encontrar tus mesas y sillas de alquiler cuando planifican. Tus productos y precios siguen siendo privados para tu equipo.',
    ],
  },
  '2026-11-27-projects-assignees-payments': {
    title: 'Asigna a varias personas y consulta todos los pagos',
    items: [
      'Un proyecto puede asignarse ahora a tantos compañeros como quieras. Los líderes y gerentes lo configuran en Editar, dentro de Mis proyectos, y pueden filtrar toda la lista por compañero.',
      'Mis proyectos muestra ahora todos los pagos, pagados y pendientes, como calendario (por defecto) o como lista. Incluye los proyectos que creaste o que tienes asignados; los líderes y gerentes ven todo el equipo.',
      'Los proyectos nuevos empiezan como Privados. Cualquier compañero puede abrir un proyecto Público, pero si no estás asignado puedes mirarlo sin cambiar nada, y Pagos y documentos queda oculto.',
    ],
  },
  '2026-11-27-export-look-and-logo': {
    title: 'Tu propio aspecto y logotipo en las exportaciones',
    items: [
      'Los gerentes pueden ahora dar estilo a los PDF que exporta el equipo desde Ajustes: tipo de letra (siete a elegir), tamaño del título y del texto, color de acento, espaciado y texto del pie, con una vista previa en directo creada a partir de uno de tus proyectos reales.',
      'Sube tu logotipo una vez y se imprimirá en todas las páginas del PDF, abajo a la izquierda o en el centro y con el tamaño que elijas. El JPG del plano también lo lleva. La marca de Venuria se imprime siempre abajo a la derecha.',
      'Las exportaciones de todo el equipo usan automáticamente el aspecto guardado.',
    ],
  },
  '2026-11-26-plan-export-jpg': {
    title: 'La exportación del plano ahora es un JPG',
    items: [
      'El botón «Exportar» del editor descarga ahora la sala como JPG con fondo blanco, en lugar de PNG. Los JPG pesan menos y se abren en cualquier sitio.',
    ],
  },
  '2026-11-26-stock-avg-cost-member-privacy': {
    title: 'Mi inventario: coste medio y precios ocultos a los miembros',
    items: [
      'El coste de un producto es ahora una media («Coste medio»): cada compra mezcla su precio en el coste, ponderado por la cantidad. Comprar 10 a 1,10 € y luego 30 a 0,80 € da 0,875 €.',
      'Los productos nuevos piden el precio de venta al crearlos; puedes cambiarlo después.',
      'Los miembros ya no ven costes, precios de venta, márgenes ni beneficios en ninguna parte de Mi inventario, y la pestaña Compras es solo para gerentes y líderes. La venta de un miembro se valora automáticamente.',
    ],
  },
  '2026-11-26-guest-multi-select': {
    title: 'Selecciona y elimina varios invitados a la vez',
    items: [
      'En la página de detalles de la lista de invitados, marca invitados con las nuevas casillas o usa la casilla de la parte superior de la tabla para marcar a todos los que se muestran.',
      'Aparece una barra con «Eliminar seleccionados…». Pide confirmación primero, y te pide escribir ELIMINAR si vas a quitar a todos los invitados del proyecto.',
    ],
  },
  '2026-11-21-table-settings-summary': {
    title: 'Platos, copas y velas en el resumen',
    items: [
      'El resumen del proyecto cuenta ahora lo que necesitan tus montajes de mesa (platos, cubiertos, copas, velas, flores) junto con las mesas y sillas, y muestra lo que falta respecto al inventario del espacio y de las empresas de alquiler.',
      'Los artículos que proceden de los montajes de mesa se marcan como «en mesas».',
    ],
  },
  '2026-11-21-table-settings-on-plan': {
    title: 'Los montajes de mesa se ven ahora en el plano',
    items: [
      'Los platos, cubiertos y copas se dibujan en cada silla, y las velas, jarrones y caminos de mesa por el centro de la mesa. Acércate con el zoom para ver el detalle.',
      'El panel de propiedades está más ordenado: secciones que se pueden plegar, botones +/− para las cantidades y artículos agrupados por tipo.',
    ],
  },
  '2026-11-21-table-settings': {
    title: 'Montajes de mesa: platos, copas, velas y flores',
    items: [
      'Selecciona una mesa y usa la nueva sección Montaje de mesa para elegir qué lleva: platos, cubiertos, copas, velas, flores.',
      'Guarda tus combinaciones habituales como plantillas, compartidas con todo tu equipo, y aplica una a una sola mesa o a todas las mesas de la sala. Las mesas de los novios, de cóctel y altas se montan una a una.',
      'Después de aplicarla, puedes cambiar cualquier mesa por separado sin afectar a las demás. Los artículos por asiento se cuentan según las sillas de esa mesa.',
    ],
  },
  '2026-11-21-rsvp-data-controller': {
    title: 'El nombre y el contacto de tu empresa en la página de asistencia',
    items: [
      'En Ajustes → Equipo, el gerente puede añadir ahora el nombre de la empresa y un correo de contacto. Los invitados los ven junto a la casilla de consentimiento de la página de asistencia, como responsable de sus datos y dirección para pedir verlos o eliminarlos.',
      'Sin nombre de empresa se muestra el nombre del equipo. Los ajustes de asistencia te lo recuerdan mientras no haya correo de contacto.',
    ],
  },
  '2026-11-21-project-names-and-delete': {
    title: 'Nombres de la pareja, eliminar proyectos y ajustes de asistencia',
    items: [
      'Los proyectos llevan ahora como título los nombres de la pareja. Añádelos o cámbialos desde la lista de proyectos o la página del proyecto; los proyectos sin nombres siguen mostrando el espacio.',
      'Puedes eliminar un proyecto desde su página (al final). Es permanente y solo puede hacerlo quien lo creó, un gerente o un líder.',
      'En los ajustes de asistencia puedes elegir el idioma en el que se abre la página y subir o bajar las secciones (datos, formulario de respuesta, zona, hoteles).',
      'En la parte de Planner, la barra superior del editor empieza ahora con el menú de Venuria, y el «modo invitados» se llama «Distribución de asientos».',
    ],
  },
  '2026-11-21-rsvp-wedding-look': {
    title: 'Una página de asistencia más de boda',
    items: [
      'La página de asistencia para invitados se basa ahora en la fotografía: tu foto de portada ocupa la parte superior con los nombres encima, seguida de una nota de bienvenida, el programa, tus preguntas, la zona y los hoteles.',
      'Los nombres de la parte superior proceden de los nombres de la pareja del proyecto. Sin ellos, se muestra el nombre del espacio.',
      'La nota de bienvenida queda ahora debajo de los nombres, así que ya no hace falta escribirlos en ella.',
    ],
  },
  '2026-11-21-fresh-look': {
    title: 'Un aspecto nuevo y más suave',
    items: [
      'Venuria estrena aspecto: fondos marfil cálidos, esquinas suavemente redondeadas, un acento malva empolvado y una elegante tipografía con serifa para los títulos de página.',
      'La barra superior tiene ahora el logotipo de Venuria y funciona en el móvil: los enlaces pasan a su propia fila, que puedes deslizar.',
      'Los botones, las pestañas seleccionadas y los resaltados usan el nuevo color de acento. Nada se ha movido ni cambiado de nombre.',
    ],
  },
  '2026-11-21-notification-bell': {
    title: 'Campana de notificaciones',
    items: [
      'Una campana en la barra superior muestra ahora lo que requiere tu atención. No se envía ningún correo.',
      'Asistencia: los invitados que respondieron a través del enlace y no estaban en tu lista (o que vinieron como acompañante) aparecen por boda hasta que los marques como revisados.',
      'Pagos: desde 7 días antes del vencimiento, todo pago sin pagar aparece en la campana, y sigue apareciendo cada día, también después del vencimiento, hasta que lo marques como pagado. El número rojo vuelve una vez al día y desaparece al abrir la campana.',
    ],
  },
  '2026-11-21-rsvp-page-content': {
    title: 'Haz tuya la página de asistencia',
    items: [
      'La página de asistencia para invitados puede tener ahora una foto de portada, un programa, un código de vestimenta y un enlace al mapa.',
      'Añade una sección «Cómo llegar y la zona» con tu propio texto y hasta 6 fotos con pies de foto, e incluye hasta 8 hoteles recomendados con dirección, web, una nota de reserva, una breve descripción y una foto.',
      'Cada sección se puede desactivar sin perder lo que escribiste, y las secciones vacías no se muestran. Usa «Vista previa de la página» para ver exactamente lo que ven los invitados, incluso antes de activar el enlace.',
    ],
  },
  '2026-11-20-rsvp-link': {
    title: 'Enlace de asistencia para invitados',
    items: [
      'Cada proyecto tiene ahora un único enlace de asistencia que puedes enviar a todos tus invitados. Abre la lista de invitados y busca «Enlace de asistencia para invitados» en la parte superior para activarlo, fijar un último día para responder, añadir un texto de bienvenida y copiar el enlace.',
      'Los invitados escriben su nombre, lo cotejamos con tu lista y responden en español, inglés o francés: asisto, no asisto o quizá, además de necesidades dietéticas y un acompañante opcional. Nadie necesita una cuenta.',
      'La lista de invitados muestra cada respuesta, y puedes filtrar por Asisten, No asisten, Quizá o Pendientes. Los invitados que no están en tu lista y los acompañantes se añaden y se marcan como «Por revisar».',
      'El enlace solo recoge la primera respuesta de cada invitado. Para cambiar una respuesta, edítala en los detalles del invitado. Los invitados que declinan ya no cuentan como necesitados de asiento ni para el aforo de la sala.',
    ],
  },
  '2026-11-20-capacity-vendors-reusable': {
    title: 'Aforo de las salas, pagos con proveedores e inventario reutilizable',
    items: [
      'Las salas tienen ahora su propio aforo. La primera vez que abres una sala en un proyecto eliges si está Sentada o De pie, y la barra de herramientas muestra cuántos asientos (o invitados) estás usando frente al límite del espacio. Superarlo solo muestra un aviso: puedes continuar tras escribir una nota, y la nota aparece en el resumen de «qué ha cambiado» del proyecto.',
      'La página del proyecto muestra el aforo de cada zona junto a lo que has colocado en ella.',
      'Los pagos pueden usar ahora la lista de proveedores de tu equipo. Empieza a escribir el nombre de un proveedor y elígelo de la lista; los nombres que coinciden con un proveedor se vinculan automáticamente, y lo demás queda como texto escrito con una nota «no está en la lista de proveedores».',
      'Mi inventario: marca un producto como Reutilizable si vuelve tras cada boda. Una venta saca los artículos; más tarde, un gerente o líder confirma cuántos volvieron, de modo que se registran las pérdidas y puedes ver lo que está en manos de clientes.',
    ],
  },
  '2026-11-20-venue-capacity': {
    title: 'Fija el aforo de cada sala',
    items: [
      'En los ajustes de tus salas puedes indicar ahora cuántas personas caben en cada sala con montaje sentado y con montaje de pie. Los Planners ven el límite correspondiente en sus proyectos y reciben un aviso si lo superan.',
    ],
  },
  '2026-11-16-timetable-rundown': {
    title: 'Cronograma y guion del día',
    items: [
      'Nuevo Cronograma en la página del proyecto: un calendario por horas para cada día del evento. Añade un día para la boda, la fiesta de bienvenida, el brunch, y cambia de uno a otro con las pestañas.',
      'Haz clic en un hueco vacío para añadir un bloque, arrastra un bloque hacia arriba o hacia abajo para moverlo, arrastra su borde inferior para cambiar su duración o haz clic en él para escribir las horas exactas. Los bloques pueden pasar de la medianoche y los que se solapan se colocan uno junto a otro.',
      'Etiqueta cada bloque con un proveedor de la lista de proveedores de tu equipo. Cada proveedor tiene un color, datos de contacto y un usuario de Instagram, compartidos por todo tu equipo.',
      'Nuevo Guion del día: el mismo programa como lista para el día de la boda, con los datos de contacto del proveedor, la persona responsable, notas y una lista de materiales. Las horas salen directamente del cronograma, así que nunca las escribes dos veces.',
      'Elige para cada entrada si se muestran el proveedor, su contacto y su Instagram, escoge uno o varios proveedores para listar, e imprímelo o guárdalo como PDF.',
      'Los cambios del cronograma aparecen en el resumen de «qué ha cambiado» para tus compañeros.',
    ],
  },
  '2026-11-16-stock-roles-seats-png': {
    title: 'Permisos del inventario, avisos de asiento y exportación a PNG',
    items: [
      'Mi inventario sigue ahora los roles del equipo: los gerentes y líderes pueden hacerlo todo; los miembros pueden ver el inventario, añadir pedidos y registrar los artículos usados en una boda.',
      'Los invitados sin asiento se marcan ahora como «Necesita asiento» en la lista de invitados y en la página del proyecto. Los bebés nunca se marcan. Si alguien no se va a sentar, descarta el aviso e indica el motivo; puedes recuperarlo en cualquier momento.',
      'En la lista de invitados del editor, pasa el cursor por un invitado y haz clic en «Editar datos» para abrir todos sus detalles en una pestaña nueva.',
      'El nuevo botón Exportar PNG de la barra del editor descarga la sala actual como imagen, tal como está dibujada: mesas, sillas, zonas y etiquetas, sin la cuadrícula ni los tiradores de selección.',
    ],
  },
  '2026-11-16-guest-list-details': {
    title: 'Detalles de la lista de invitados',
    items: [
      'Nueva página de detalles de la lista de invitados en la página del proyecto: todos los invitados en una tabla con su foto, familia, necesidades dietéticas, asiento y hotel. Búscalos o filtra por VIP, discursos, necesidades dietéticas o invitados sin asiento.',
      'Haz clic en un invitado para editarlo: añade una foto (se redimensiona en tu dispositivo y es privada para tu equipo), márcalo como VIP o como persona que da un discurso, y anota alergias y necesidades dietéticas.',
      'Vincula familias: pon a los padres y a sus hijos o bebés en una misma familia y ordena por «familias juntas» para verlos uno junto a otro.',
      'Anota dónde duerme cada invitado noche a noche, con un rango para varias noches a la vez.',
      'Los asientos se muestran aquí pero se siguen colocando en el editor. Los cambios en los invitados aparecen en el resumen de «qué ha cambiado» (las estancias en hoteles todavía no se registran).',
    ],
  },
  '2026-11-16-project-page-payments': {
    title: 'Página del proyecto y seguimiento de pagos',
    items: [
      'Al hacer clic en un proyecto de Mis proyectos se abre ahora primero una página del proyecto, con una tarjeta para cada parte: el editor, el resumen del plano y los pagos.',
      'Nueva página de Pagos y documentos: añade cada pago con su proveedor, importe y fecha de vencimiento, márcalo como pagado con la fecha en que se pagó, y ve de un vistazo lo que vence, está vencido o está pagado.',
      'Adjunta un recibo en PDF a cualquier pago, y guarda con el proyecto contratos en borrador u otros PDF (hasta 10 MB cada uno). Los archivos son privados para tu equipo.',
      'Cambia los pagos entre una lista y un calendario mensual: cada pago se sitúa en su fecha de vencimiento, coloreado según esté pagado, vencido o próximo a vencer, y al hacer clic en un día se muestran los pagos de ese día para editarlos.',
      'El botón «Último proyecto» de la barra superior abre ahora también la página del proyecto.',
      'Los cambios en los pagos aparecen en el resumen de «qué ha cambiado» para tus compañeros (solo etiquetas, nunca importes).',
    ],
  },
  '2026-09-18-stock-tracking': {
    title: 'Mi inventario: tu propio inventario',
    items: [
      'Nueva página Mi inventario: un lugar para tu inventario de venta (bolsas de bienvenida, detalles, artículos personalizados) totalmente separado del catálogo del plano.',
      'Pestaña Catálogo: añade productos con un emoji o una foto, precio de coste y de venta, alerta de existencias bajas y, opcionalmente, «Bajo demanda» para artículos hechos por encargo sin recuento de existencias.',
      'Las pestañas Compras y Ventas registran las entradas y salidas de inventario y mantienen tus existencias al día automáticamente. Una venta puede etiquetarse opcionalmente con una de tus bodas.',
      'La pestaña Pedidos reúne en un solo lugar todo lo que has encargado, con un sencillo estado pendiente/recibido.',
      'Compartido con todo tu equipo: todos ven y pueden editar el mismo inventario, sin copias separadas.',
    ],
  },
  '2026-09-18-project-sharing': {
    title: 'Proyectos de equipo, asignación y privacidad',
    items: [
      'Los proyectos se comparten ahora con tu equipo. Tu panel muestra Míos (creados por ti o asignados a ti) y Proyectos del equipo (todo lo público de tus compañeros).',
      'Los gerentes y líderes pueden asignar un proyecto a un compañero desde el panel Editar de la fila. Los proyectos asignados aparecen en Míos para esa persona.',
      'Cualquier proyecto puede hacerse privado por su creador (o por un gerente o líder). Los proyectos privados solo los ven el creador, la persona asignada y los gerentes y líderes.',
      'Al abrir un proyecto en el que ha trabajado otra persona, se muestra lo que ha cambiado desde la última vez que lo abriste.',
    ],
  },
  '2026-09-18-team-invites': {
    title: 'Invita a compañeros a tu equipo',
    items: [
      'Los gerentes de equipo pueden crear ahora enlaces de invitación desde Mi equipo. Envía el enlace a un compañero; crea su propio acceso y llega directamente a tu equipo.',
      'Elige si se une como Miembro (ve los proyectos públicos y los suyos) o como Líder de equipo (ve y asigna todos los proyectos).',
      'Los enlaces son de un solo uso y caducan a los 7 días. Los enlaces pendientes pueden revocarse desde Mi equipo.',
      'Los gerentes pueden cambiar el rol de un compañero o quitarlo. Quitar a alguien lo traslada a su propio equipo; no se elimina nada de lo suyo.',
    ],
  },
  '2026-09-18-teams-nav': {
    title: 'Navegación, Ajustes y Equipos',
    items: [
      'Una barra de navegación está ahora en todas las pantallas de planificación: Último proyecto, Mis proyectos, Mi equipo, Ajustes. En el editor, haz clic en ☰ Venuria para ver los mismos enlaces.',
      'Ahora perteneces a un equipo. Los Planners que trabajan solos son un equipo de uno, así que nada cambia en el día a día, pero esta es la base para trabajar con compañeros, que llegará a continuación.',
      'Nueva página de Ajustes: actualiza tu nombre, cambia tu contraseña y, como gerente del equipo, cambia el nombre del equipo y fija su moneda.',
      'Nueva página Mi equipo que muestra quién forma parte de tu equipo y su rol.',
      'La página de inicio de sesión tiene una casilla «Recordarme». Desmárcala y se cerrará tu sesión al cerrar el navegador.',
    ],
  },
  '2026-09-18-event-dates': {
    title: 'Fechas del evento y fecha límite',
    items: [
      'Todo proyecto nuevo tiene ahora una fecha de evento. Tu panel ordena los proyectos del más próximo al más lejano con una cuenta atrás, y los eventos pasados bajan al final.',
      'Cada proyecto tiene también una fecha límite: el día en que el plano debe quedar cerrado con el espacio y las empresas de alquiler. Por defecto son dos semanas antes del evento y puedes cambiarla.',
      'Edita cualquiera de las dos fechas desde el panel con «Editar fechas».',
    ],
  },
  '2026-09-18-zones': {
    title: 'Zonas con código de color',
    items: [
      'Nuevo botón 🎨 Zonas en el editor: pinta áreas con nombre en una sala: pista de baile, barra, ceremonia, bufé, fotomatón, escenario/DJ, zona lounge o las tuyas.',
      'Dibuja un rectángulo arrastrando, o una forma libre haciendo clic en las esquinas y doble clic para terminar. Arrastra una zona para moverla y arrastra sus tiradores para cambiar su forma.',
      'Las zonas se muestran siempre bajo tus mesas; activa Zonas solo cuando quieras editarlas.',
      'La distribución automática mantiene ahora las mesas fuera de todas las zonas: dibuja primero la pista de baile y rellenará el resto de la sala a su alrededor.',
      'El resumen del proyecto enumera todas las zonas de cada sala con su tamaño.',
    ],
  },
  '2026-09-18-auto-arrange': {
    title: 'Distribución automática y la mesa de los novios',
    items: [
      'Nuevo botón ✨ Distribución automática en la barra del editor: elige cuántas mesas de cada tipo quieres y Venuria las distribuye por ti dentro de la sala, lejos de paredes, obstáculos y de todo lo que ya hayas colocado, con espacio de paso entre las mesas.',
      'El total de asientos tiene que coincidir exactamente con tu lista de invitados para que se ejecute, de modo que no puedas planificar sin querer para un número equivocado.',
      'Nueva mesa de los novios en el catálogo: una mesa de dos asientos para la pareja, con ambas sillas juntas en un mismo lado.',
      'Activa «Equilibrar en torno a la mesa de los novios» para reflejar tus mesas a ambos lados de ella. Una mesa sobrante queda sobre la línea central.',
      'Todo lo que coloca la distribución automática es una mesa normal: muévela, gírala, cambia sus sillas o elimínala como siempre.',
    ],
  },
}
