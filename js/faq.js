// Preguntas frecuentes generales (⚙️ → Preguntas), por temas y con
// buscador. Textos fijos con el consenso general de entrenamiento y
// nutricion: orientativos, no sustituyen a un entrenador o nutricionista.
// Las dudas de cada dia de la rutina estan en js/why.js (dayFaqItems).

const FAQ_SECTIONS = [
  {
    title: "🏋️ Entreno",
    items: [
      {
        q: "¿Cuántas repeticiones hago?",
        a: "Para ganar músculo, entre 6 y 15 por serie es lo más práctico; con 3-5 y mucho peso se trabaja más la fuerza máxima, y con 15-20 la resistencia. Más que el número exacto, importa acabar cada serie cerca del fallo (dejando 1-3 reps en recámara).",
      },
      {
        q: "¿Cuánto descanso entre series?",
        a: "En los ejercicios grandes y pesados (sentadilla, press, remo), 2-3 minutos: así haces más repeticiones en la siguiente serie. En los de aislamiento (curl, laterales), 1-1,5 minutos. El temporizador de la app ya lo tiene en cuenta.",
      },
      {
        q: "¿Qué es ir \"al fallo\"? ¿Tengo que hacerlo siempre?",
        a: "Es hacer repeticiones hasta que no puedes hacer ni una más con buena técnica. No hace falta siempre: quedarte a 1-2 reps del fallo da casi el mismo resultado y cansa mucho menos. El fallo real resérvalo para la última serie de ejercicios seguros (máquinas, aislamiento), nunca en sentadilla o peso muerto pesados.",
      },
      {
        q: "¿Qué es la fuerza estimada?",
        a: "Es el peso máximo que podrías levantar una sola vez (lo que en el gym llaman 1RM), calculado a partir de cualquier serie con la fórmula de Epley: peso × (1 + reps/30). Por ejemplo, 100 kg × 8 reps ≈ 127 kg. Sirve para comparar series con distinto peso y repeticiones (10×20 kg cuenta más que 1×21 kg) y es lo que usan las gráficas, los récords y la liga. Incluye el peso de la barra o la máquina. No hace falta que lo pruebes de verdad.",
      },
      {
        q: "¿Cuándo subo de peso?",
        a: "Cuando hagas todas las series llegando al máximo de repeticiones del rango (p.ej. 3×12 en un 8-12). Entonces sube un poco el peso y vuelve a empezar desde abajo del rango (8 reps). La app te lo avisa con el 💡 al apuntar las series.",
      },
      {
        q: "¿Tengo que calentar?",
        a: "Sí: 5 minutos de algo suave (bici, cinta) y, en el primer ejercicio de cada zona, 1-2 series ligeras de aproximación antes de las de verdad. Esas series de calentamiento no hace falta apuntarlas. Antes de la primera serie de cada ejercicio la app te propone el calentamiento (🔥, plegado): 3 series suaves en los grandes y 1 en los de aislamiento. Tú decides si lo haces.",
      },
      {
        q: "¿Qué discos pongo en la barra?",
        a: "En los ejercicios de discos, debajo del peso sale 🏋️ Por lado: los que van en cada lado, con los discos que tiene tu gym (márcalos en ⚙️ Ajustes → 🏋️ Discos de tu gym, y añade los que falten). Ahí eliges también si ver los discos (20 + 5) o solo el total por lado. Si un ejercicio no lleva discos a los lados (o sí y la app no lo sabe), cámbialo en el ⚙️ de ese ejercicio.",
      },
      {
        q: "¿Puedo apuntar con quién entreno?",
        a: "Sí: en Hoy → ⋯ → 👥 ¿Con quién entrenas hoy?. Se guarda en el entreno y, con el tiempo, la app te dice cuánto soléis tardar juntos en ese día de la rutina.",
      },
      {
        q: "¿Y si me estanco?",
        a: "Si llevas 3 sesiones sin superar tu mejor marca en un ejercicio, el 💡 te avisa y te propone qué probar. Si llegas a 5, te propone una semana de descarga (bajar un 10 % y volver a subir) o cambiar a una variante. En déficit, mantener ya es buena señal.",
      },
      {
        q: "¿Cómo apunto la plancha u otros ejercicios por tiempo?",
        a: "Cada ejercicio se puede medir de tres formas: peso y reps, solo reps (dominadas, flexiones…) o tiempo. Se cambia en el ⚙️ del ejercicio al entrenar o en Editar rutina. En los de tiempo pulsa ▶️ Empezar a contar: tienes 3 segundos para colocarte, vibra al empezar y al llegar a tu objetivo, y al pulsar Parar se apuntan los segundos solos. Las planchas ya vienen por tiempo. Al importar una rutina, pon una «s» detrás: «Plancha lateral 2x30-40 s».",
      },
      {
        q: "¿Cómo apunto el peso?",
        a: "Siempre solo los discos que pones. El peso de la barra (20 kg la olímpica) o del carro de la máquina lo suma la app: se asume uno típico y, si el de tu gimnasio es otro, lo cambias al registrar ese ejercicio o en ⚙️ Ajustes → Barras y máquinas. En máquinas de pila y poleas, el número que marca; en mancuernas, el peso de una.",
      },
      {
        q: "Me duele algo, ¿qué hago?",
        a: "Las agujetas (dolor muscular 1-2 días después) son normales. Un dolor en una articulación, punzante o que empeora al hacer el ejercicio no lo es: para, cambia ese ejercicio por una alternativa (🔄) y, si sigue, consúltalo con un profesional.",
      },
      {
        q: "¿Si no tengo agujetas es que no he entrenado bien?",
        a: "No. Las agujetas salen sobre todo con ejercicios nuevos o después de un parón, y van desapareciendo aunque sigas progresando. Lo que indica que vas bien es que suban los pesos o las repeticiones.",
      },
    ],
  },
  {
    title: "📅 Rutina y días",
    items: [
      {
        q: "¿Cuántos días tengo que entrenar?",
        a: "Con 3-4 días bien aprovechados se progresa muy bien. La app marca con ★ los días recomendados para tu nivel (principiante 2-4, intermedio 3-5, avanzado 4-6). Más de 6 no se recomienda: el descanso también hace músculo.",
      },
      {
        q: "¿Por qué cada músculo dos veces por semana?",
        a: "Con el mismo número de series, repartirlas en 2 días suele dar mejores resultados que meterlas todas en uno: llegas más fresco a cada serie y el músculo recibe estímulo más a menudo.",
      },
      {
        q: "¿Cuántas series por músculo a la semana?",
        a: "Como referencia, unas 10 si llevas un tiempo entrenando (6 si empiezas, 12 o más si eres avanzado). La app reparte los ejercicios para llegar a eso y, si con tus días algún músculo se queda corto, le suma alguna serie (\"+1 por tus días\").",
      },
      {
        q: "¿Qué pasa si me salto un día?",
        a: "Nada grave. Por semanas, la app reorganiza lo que queda de la semana con lo que ya has hecho. Si ya sabes que vas a faltar, en Hoy → ⋯ → 😕 Voy a faltar un día puedes quitar el día que menos falta hace, juntar dos días en uno exprés o rehacer la semana con un día menos (solo esa semana). En ciclo seguido, simplemente sigue por donde lo dejaste.",
      },
      {
        q: "¿Por semanas o en ciclo seguido?",
        a: "Por semanas si sueles saber qué días vas a ir (cada lunes eliges cuántos). Ciclo seguido si rotas tus días sin mirar el calendario: eliges tu ritmo (p.ej. entreno 3 días, descanso 1) y qué días rotas (p.ej. Push · Pull · Leg), y la app sigue por donde lo dejaste y te avisa cuando toca descansar. Se cambia en Mi rutina.",
      },
      {
        q: "¿Puedo entrenar varios días seguidos?",
        a: "Sí, si cada día toca una zona distinta (por eso la rutina va repartida). Después de 3 días seguidos la app te recomienda descansar o hacer cardio suave.",
      },
      {
        q: "¿Cada cuánto cambio de rutina?",
        a: "No hace falta cambiarla a menudo: mientras sigas subiendo pesos o repeticiones, funciona. Cambia un ejercicio si te molesta, te aburre o no tienes la máquina (🔄), y la rutina entera si llevas varias semanas estancado o cambia tu objetivo.",
      },
      {
        q: "¿Puedo usar libras en vez de kilos?",
        a: "Sí: en ⚙️ Ajustes → Tu perfil elige Kilos o Libras. Todos los pesos (series, peso corporal, dieta, gráficas, liga) se ven y se apuntan en esa unidad. Puedes cambiar cuando quieras: tus datos se convierten solos.",
      },
      {
        q: "¿Puedo entrenar en casa?",
        a: "Sí. En Rutina → Editar rutina elige Casa y marca el material que tienes: nada, gomas, mancuernas, banco, barra de dominadas, kettlebell o barra con discos. Los ejercicios se eligen solo con eso (sin material: flexiones, sentadillas, remo bajo una mesa…).",
      },
      {
        q: "¿Mi peso o mi sexo cambian la rutina?",
        a: "No. Hombres y mujeres responden al entrenamiento prácticamente igual, y el peso corporal no cambia qué ejercicios convienen. Sí influyen en la dieta (Nutrición) y en la Liga (la fuerza se divide entre tu peso).",
      },
    ],
  },
  {
    title: "⏱️ Tiempo en el gimnasio",
    items: [
      {
        q: "¿Puedo meter mi propia rutina o crearla desde cero?",
        a: "Sí. En Rutina → 📋 Importar, guardar o compartir puedes pegarla escrita así: el nombre de cada día en una línea y debajo sus ejercicios con series x reps (y el descanso si quieres), p. ej. «Press banca 4x6-8 3:00». También vale una tabla copiada de Excel o un archivo .txt. Para hacerla desde cero: Editar rutina → Programa → ✍️ La creo yo. Si la escribes en el ordenador, abre ahí cutfy.aferre2003.workers.dev, impórtala y pulsa «Pasarla a otro móvil»: te da un código de 24 h que metes en el móvil.",
      },
      {
        q: "¿Puedo pasarle mi rutina a un amigo?",
        a: "Sí: Rutina → 📋 Importar, guardar o compartir → 📤 Compartir. Se la mandas por WhatsApp como texto (o con un código de 24 h) y él la importa en su móvil.",
      },
      {
        q: "¿Puedo guardar varias rutinas y cambiar entre ellas?",
        a: "Sí: Rutina → 📋 Importar, guardar o compartir → ⭐ Guardadas. «Guardar la mía» guarda la que tienes ahora, y al importar una puedes pulsar «Guardarla para luego». Con «Usar» cambias a esa cuando quieras. Cuando cambias de rutina, la que tenías se guarda sola en Guardadas, así que no pierdes ninguna. Tu historial y tus pesos no se tocan.",
      },
      {
        q: "Si un día no voy, ¿qué pasa con ese entreno?",
        a: "Con «📅 Por semanas» la app no va por día de la semana sino por orden: te propone el primer día de tu rutina que aún no has hecho esta semana. Si el lunes no vas, el martes te toca el del lunes y todo se corre uno. Si al final de la semana no te da tiempo a todos, el último se queda sin hacer y el lunes empiezas de nuevo por el primero. Si sabes que vas a faltar, en Entrenar → «😕 Voy a faltar un día» puedes quitar uno o juntar dos en uno exprés. Y siempre puedes elegir otro día a mano. Con «🔁 Ciclo seguido» no hay semanas: sigue por donde lo dejaste. Si eliges que tu semana empiece el día que tú digas, al acabarla puedes continuar con lo que te quedó (mira la pregunta siguiente).",
      },
      {
        q: "¿Puede empezar mi semana otro día que no sea lunes?",
        a: "Sí: Rutina → 🗓️ Organizar la semana → Mi semana empieza → «El día que yo elija». Tu semana empieza ese día y dura 7 días. Al acabar, si lo hiciste todo, te pregunta cuántos días vas los 7 siguientes y qué día empiezas (hoy, mañana u otro). Si te quedó algo, eliges: ▶️ Continuar con lo que falta (sigue hasta acabarlo, tarde lo que tarde) o 🔄 Semana nueva (lo que quedó se olvida). Al terminar lo que quedaba te vuelve a preguntar días y fecha de inicio. Si entrenas antes de la fecha elegida, la semana empieza ese día. Y en cualquier momento: Entrenar → ⋯ → «🔄 Reiniciar la semana» para empezar de cero (hoy u otro día), o «📅 N días esta semana» para bajar o subir los días sin perder lo que ya has hecho.",
      },
      {
        q: "¿Puede cambiar mi rutina según los días que vaya?",
        a: "Sí, con tu rutina propia. En Rutina → 🗓️ Organizar la semana → «✏️ Qué días hacer con N días» eliges qué toca cada día para ese número de días: p. ej. con 6 Push · Pull · Pierna A · Push · Pull · Pierna B y con 5 Push · Pull · Pierna A · Torso · Pierna B. Al importar también puedes escribirlo así, en una línea por cada número de días: «Con 5 días: Push, Pull, Pierna A, Torso, Pierna B». Cuando eliges cuántos días vas, la rutina se adapta sola.",
      },
      {
        q: "¿Cómo cronometro el entreno?",
        a: "En Hoy pulsa ▶️ Empezar entreno: el cronómetro sigue aunque salgas de la app o bloquees el móvil, y al pulsar Hemos terminado se guarda la duración. En el Historial verás la duración de cada entreno. Si no pulsas Empezar, el cronómetro arranca solo con tu primera serie.",
      },
      {
        q: "¿Qué es una superserie y cómo la hago?",
        a: "Dos ejercicios seguidos sin descanso entre ellos, y el descanso al final (p. ej. bíceps y tríceps). Ahorras tiempo porque un músculo descansa mientras trabaja el otro. Mantén pulsado un ejercicio en Hoy → 🔗 Hacer superserie y elige con cuál (cualquiera del día, aunque no estén seguidos). Hazlos en el orden que quieras: al guardar la serie de uno pasas al otro sin descanso, y al completar la vuelta descansas. Se quita igual (✂️ Quitar superserie).",
      },
      {
        q: "¿Puedo hacer un ejercicio que no está en mi rutina?",
        a: "Sí: en Hoy, debajo de la lista, + Añadir ejercicio. Elige 📅 Solo hoy (mañana ya no sale y tu rutina no cambia) o 📌 Para siempre (se queda en ese día de tu rutina).",
      },
      {
        q: "¿Puedo saltarme un ejercicio o cambiarlo solo hoy?",
        a: "Sí. Mantén pulsado un ejercicio en Hoy y te salen todas las opciones: series y reps solo hoy, editarlo en la rutina, cambiarlo, quitarlo hoy o eliminarlo. También puedes deslizarlo a la izquierda y se quita solo hoy (con ↩️ Recuperar vuelve). Con 🔄 lo cambias por una alternativa recomendada o buscas cualquier ejercicio, solo hoy o para siempre. Y dentro del ejercicio, en «Objetivo ✏️», cambias series y reps solo para hoy.",
      },
      {
        q: "¿Qué es el «+1 por tus días»?",
        a: "Con los días que entrenas a la semana, a algún músculo le faltarían series para llegar a lo recomendado, así que la app le suma alguna a un ejercicio (siempre el mismo mientras entrenes esos días). Tócalo para quitarlo en ese ejercicio (se lo pasa a otro del mismo músculo si lo hay) o en toda la rutina. Se vuelve a activar en el ⚙️ del ejercicio o en Rutina → Editar rutina → Programa.",
      },
      {
        q: "¿Qué son las series pendientes?",
        a: "Al pulsar Hemos terminado, lo que te ha quedado sin hacer ese día (por tiempo, por quitar un ejercicio o por hacer menos series) se guarda, y el próximo día que trabajes esos músculos (en 7 días) te pregunto una sola vez si lo sumas. Cuenta solo lo que te tocaba de tu rutina ese día: si aceptas sumar series pendientes y luego no las haces, se pierden (no se vuelven a arrastrar). Si te equivocas al contestar, sale «Deshacer» justo debajo.",
      },
      {
        q: "¿Cómo cambio las series, reps o el orden de los ejercicios?",
        a: "Lo más rápido: dentro de un ejercicio toca «Objetivo: 3×8-12 ✏️». O en Hoy → ⋯ → Editar los ejercicios de hoy (también en Rutina → Editar rutina → Ejercicios): ✏️ para series, reps y descanso, ↑↓ para el orden, 🗑️ para quitar y + para añadir. El orden de los días se cambia con 📅.",
      },
      {
        q: "¿Cuánto debería durar un entreno?",
        a: "Entre 45 y 75 minutos es lo habitual. Más de 90 no suele aportar: cansa más de lo que suma. La app te enseña cuánto dura el de hoy en la tarjeta de Entreno de hoy.",
      },
      {
        q: "¿Y si no tengo tiempo para el entreno entero?",
        a: "En Entreno de hoy toca ⏱️ y dile cuánto tiempo tienes. Te propone una versión más corta (primero quita series extra y ejercicios de aislamiento, y deja los principales). Lo que no hagas se guarda y otro día de esa semana te pregunta si quieres sumarlo; si dices que no, no pasa nada.",
      },
      {
        q: "¿El cardio antes o después de las pesas?",
        a: "Después, o mejor en otro momento o en los días de descanso: si lo haces antes, llegas cansado a las pesas y rindes menos. Caminar a diario es de lo mejor para la salud y para gastar más sin afectar al entreno.",
      },
      {
        q: "¿Hago cardio si estoy en volumen?",
        a: "Sí: el cardio suave o moderado (2-3 veces por semana, 20-30 min) es sano y no frena el músculo. Evita mucho HIIT, que cansa las piernas, y come un poco más para compensar lo que gastas. En definición, el cardio ayuda a gastar más; lo que mejor conserva la fuerza es lo suave (caminar, bici, elíptica).",
      },
      {
        q: "¿El cardio cuenta como día de entreno?",
        a: "No: un día de descanso con cardio sigue siendo descanso. Apúntalo con 🏃 He hecho cardio (en Entreno de hoy o en Historial) con su tipo, duración, velocidad, inclinación, kcal... y no rompe tu descanso ni la cuenta de días seguidos.",
      },
      {
        q: "¿Y los abdominales?",
        a: "Ya trabajan estabilizando en los ejercicios pesados. Si quieres más, añade 2-3 series de un ejercicio de abdomen al final de algún día (el objetivo Tonificación ya los incluye). Que se marquen depende sobre todo de la grasa corporal, es decir, de la dieta.",
      },
    ],
  },
  {
    title: "🍽️ Nutrición",
    items: [
      {
        q: "¿Cuánta proteína necesito?",
        a: "Para ganar o mantener músculo entrenando, entre 1,6 y 2,2 g por kg de peso al día (algo más en definición). Repartida en 3-5 comidas. En Comida la app te calcula la tuya.",
      },
      {
        q: "¿Cómo bajo grasa sin perder músculo?",
        a: "Con un déficit moderado (bajar un 0,5-1% de tu peso a la semana), proteína alta y siguiendo con el entreno de fuerza pesado. Bajar muy rápido hace perder músculo y cuesta más mantenerlo.",
      },
      {
        q: "¿Cómo gano músculo sin coger mucha grasa?",
        a: "Con un superávit pequeño (subir un 0,25-0,5% de tu peso a la semana), proteína suficiente y entrenando con progresión. Comer de más no hace crecer más rápido: solo suma grasa.",
      },
      {
        q: "¿Importa a qué hora como?",
        a: "Lo que más importa es lo que comes en total al día. Repartir la proteína en varias comidas y comer algo con proteína y carbohidratos en las horas de antes o después de entrenar ayuda, pero es secundario.",
      },
      {
        q: "¿Necesito suplementos?",
        a: "No son imprescindibles: con comida normal se puede progresar igual. Los más estudiados son la proteína en polvo (solo es comodidad, es comida) y la creatina monohidrato. Antes de tomar nada, mejor consultarlo con un profesional, sobre todo si tienes alguna condición de salud.",
      },
      {
        q: "¿Puedo comer cualquier cosa si me cuadran las calorías?",
        a: "Para el peso, lo que manda son las calorías; para la salud, el rendimiento y el hambre, la calidad. Base de comida real (proteína, verdura, fruta, cereales, legumbres, grasas buenas) y el resto con moderación.",
      },
    ],
  },
  {
    title: "⚖️ Peso corporal",
    items: [
      {
        q: "¿Por qué mi peso sube y baja cada día?",
        a: "Agua, sal, carbohidratos, la comida que aún estás digiriendo… El peso puede variar 1-2 kg de un día a otro sin que cambie tu grasa. Fíjate en la tendencia de varias semanas, no en un día suelto. Por eso en Gráficas ves la media de 7 días: es la línea que de verdad importa.",
      },
      {
        q: "¿Cuándo me peso?",
        a: "Por la mañana, en ayunas, después de ir al baño y siempre en las mismas condiciones. Pesarte 3-7 veces por semana y mirar la media da una idea mucho más real que pesarte un día.",
      },
      {
        q: "¿El IMC sirve?",
        a: "Es orientativo: no distingue músculo de grasa, así que alguien musculado puede salir con \"sobrepeso\". Úsalo junto con cómo te ves, cómo te queda la ropa y la tendencia de tu peso.",
      },
    ],
  },
  {
    title: "📱 La app",
    items: [
      {
        q: "¿Dónde se guardan mis datos?",
        a: "Solo en tu móvil (en el navegador). Por eso es importante activar la ☁️ copia en la nube (Ajustes): se cifra en tu móvil y se guarda sola al terminar cada entreno. Lo único que sale del móvil es lo que compartes en las ligas, y solo si aceptas: tu apodo, tus marcas en los ejercicios de la liga y los días que entrenas. Tu peso NO se comparte. Todo lo explica ⚙️ → Privacidad.",
      },
      {
        q: "¿Cómo borro mis datos?",
        a: "En ⚙️ Ajustes → Privacidad y datos: puedes ver y borrar lo que hay de ti en el servidor de las ligas, o borrarlo todo. Al salir de una liga también se borra todo lo tuyo de ella.",
      },
      {
        q: "¿Cómo paso mis datos a otro móvil?",
        a: "Con la ☁️ copia en la nube activada: en el móvil nuevo abre Cutfy y pulsa «Ya usaba Cutfy: recuperar mi copia» (o Ajustes → Recuperar con mi código) y escribe tu código de recuperación. También puedes usar un archivo: 📤 Exportar copia en el viejo y 📥 Importar copia en el nuevo.",
      },
      {
        q: "¿Y si pierdo el código de la copia en la nube?",
        a: "Entonces no se puede recuperar: tus datos se cifran con ese código en tu móvil y nadie más lo tiene, ni Cutfy. Mientras tengas tu móvil, puedes verlo en Ajustes → ☁️ Copia en la nube → Ver mi código. Guárdalo en tus notas o en una foto.",
      },
      {
        q: "¿Puedo cambiar el código de la copia?",
        a: "Sí: ⚙️ Ajustes → ☁️ Copia en la nube → 🔄 Cambiar mi código. Se sube tu copia con el código nuevo y la del viejo se borra, así que el de antes deja de servir. Además, cada 3 meses Inicio te pregunta si sigues teniendo tu código guardado.",
      },
      {
        q: "¿Cómo quedo para entrenar con amigos?",
        a: "En Amigos → Grupos crea un grupo y pasa el código. Cada uno marca los días de la semana que puede ir (y en el calendario, excepciones de días concretos). Los días que coincidís salen resaltados: toca uno para proponer una sesión juntos, elige cómo coincidir (toda la sesión, empezar juntos, a mitad o terminar juntos) y qué día de tu rutina haces. Nadie está obligado: cada uno dice si va. Ese día, Entrenar te pone ese día de tu rutina (el resto de la semana se recoloca sola), ordena tus ejercicios para que lo compartido caiga en el tramo elegido y te dice a qué hora llegar. El calendario se ve de 1 semana a 1 mes. Si surge algo: marca «No puedo» ese día (te borra de la sesión y se avisa), 📅 mueve la sesión a otro día (los demás vuelven a confirmar) o, el mismo día, «No puedo ir hoy» en Entrenar.",
      },
      {
        q: "¿Cómo funciona la Liga?",
        a: "Creas una liga, eliges qué ejercicios cuentan y pasas el enlace a tus amigos. Cada mes se compite en fuerza para tu peso, en progreso y en días entrenados. Hay chat y puedes dar un 🔔 toque a quien no va al gym. Los ejercicios salen de la rutina de quien crea la liga. Al unirte eliges: adaptar toda tu rutina, solo una parte, o competir solo en los que ya haces; y puedes compartir ejercicios tuyos (a los demás les llega un aviso). Basta con apuntar tus series en el día: se suben solas. Puede haber varios admins (⭐), que cambian el nombre y los ejercicios. Con los avisos activados (Liga → Activar avisos) los toques y quién entra te llegan al momento, aunque tengas la app cerrada.",
      },
      {
        q: "¿Funciona sin internet?",
        a: "Sí. Una vez abierta una vez, la app se guarda en el móvil y abre siempre al momento con lo guardado, sin esperar a internet: da igual que no haya cobertura en el gym o que el servidor esté bloqueado (pasa durante los partidos de fútbol). Puedes entrenar y apuntar todo. Las versiones nuevas se descargan solas por detrás y se estrenan la siguiente vez que abres la app. Solo las ligas, los grupos y la copia en la nube necesitan internet; se ponen al día solos cuando vuelve.",
      },
      {
        q: "¿Qué hago si la app falla o no abre?",
        a: "1) Ciérrala del todo y vuelve a abrirla. 2) Si sale un aviso de error, pulsa Reintentar o ve a otra pestaña. 3) En ⚙️ Ajustes → 🛟 Si algo falla → Reparar la app (se vuelve a descargar entera; tus datos no se tocan). 4) Si ni abre, entra desde el navegador en cutfy.aferre2003.workers.dev/rescate.html: puedes reparar, descargar una copia de tus datos y copiar los errores para mandarlos.",
      },
      {
        q: "¿Puedo volver a ver el tutorial?",
        a: "Sí: Ajustes → 🎓 Ver el tutorial otra vez.",
      },
    ],
  },
];

function renderFaqView(container) {
  container.innerHTML = `
    <h2 class="section-title">❓ Preguntas frecuentes</h2>
    <input type="search" id="faq-search" class="note-input" placeholder="Buscar (p.ej. proteína, descanso, sentadilla…)" />
    <div id="faq-list">
      ${FAQ_SECTIONS.map(
        (s) => `
        <section class="faq-section">
          <h3 class="section-subtitle">${s.title}</h3>
          ${s.items.map((f) => `<details class="faq-item"><summary>${f.q}</summary><p>${f.a}</p></details>`).join("")}
        </section>`
      ).join("")}
    </div>
    <p class="hint" id="faq-empty" hidden>No hay ninguna pregunta con eso. Prueba con otra palabra.</p>
    <p class="hint">Las dudas sobre los ejercicios de tu rutina están en Entrenar → Rutina, dentro de cada día. Información orientativa: no sustituye a un entrenador, nutricionista o médico.</p>
  `;

  const normalize = (t) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  document.getElementById("faq-search").addEventListener("input", (e) => {
    const term = normalize(e.target.value.trim());
    let visible = 0;
    container.querySelectorAll(".faq-section").forEach((section) => {
      let sectionVisible = 0;
      section.querySelectorAll(".faq-item").forEach((item) => {
        const match = !term || normalize(item.textContent).includes(term);
        item.hidden = !match;
        item.open = Boolean(term) && match;
        if (match) sectionVisible++;
      });
      section.hidden = sectionVisible === 0;
      visible += sectionVisible;
    });
    document.getElementById("faq-empty").hidden = visible > 0;
  });
}

window.renderFaqView = renderFaqView;
