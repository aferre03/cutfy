// Catalogo de ejercicios: que musculos trabaja cada uno (nombre tecnico y
// "para entendernos"), con que material se hace y una descripcion corta.
// Sirve para:
//  - Mostrar al registrar series que musculos se estan trabajando.
//  - Ofrecer TODAS las alternativas que trabajan lo mismo (mismo grupo de
//    movimiento) al cambiar un ejercicio, con la diferencia respecto al
//    actual.
//  - Resumir en "Entreno de hoy" que zonas del cuerpo toca ese dia.
// Los ejercicios que alguien cree con otro nombre simplemente no tienen
// ficha: se usan sus alternativas guardadas y no se muestran musculos.

const MUSCLES = {
  chest: { tech: "Pectoral mayor", plain: "Pecho", zone: "Pecho" },
  chest_upper: { tech: "Pectoral mayor (porción clavicular)", plain: "Parte alta del pecho", zone: "Pecho" },
  front_delt: { tech: "Deltoides anterior", plain: "Parte delantera del hombro", zone: "Hombros" },
  side_delt: { tech: "Deltoides lateral", plain: "Lateral del hombro (lo que da anchura)", zone: "Hombros" },
  rear_delt: { tech: "Deltoides posterior", plain: "Parte trasera del hombro", zone: "Hombros" },
  rotator: { tech: "Manguito rotador", plain: "Músculos pequeños que protegen el hombro", zone: "Hombros" },
  triceps: { tech: "Tríceps braquial", plain: "Parte de atrás del brazo", zone: "Brazos" },
  triceps_long: { tech: "Tríceps (cabeza larga)", plain: "Parte de atrás del brazo (la zona más grande)", zone: "Brazos" },
  biceps: { tech: "Bíceps braquial", plain: "Parte delantera del brazo", zone: "Brazos" },
  brachialis: { tech: "Braquial y braquiorradial", plain: "Brazo bajo el bíceps y parte alta del antebrazo", zone: "Brazos" },
  forearms: { tech: "Flexores del antebrazo", plain: "Antebrazo y agarre", zone: "Brazos" },
  lats: { tech: "Dorsal ancho", plain: "Laterales de la espalda (la forma de V)", zone: "Espalda" },
  upper_back: { tech: "Romboides y trapecio medio", plain: "Centro de la espalda, entre los omóplatos", zone: "Espalda" },
  traps: { tech: "Trapecio superior", plain: "Parte alta de la espalda y cuello", zone: "Espalda" },
  lower_back: { tech: "Erectores espinales", plain: "Zona lumbar (espalda baja)", zone: "Espalda" },
  quads: { tech: "Cuádriceps", plain: "Parte delantera del muslo", zone: "Piernas" },
  hamstrings: { tech: "Isquiotibiales", plain: "Parte de atrás del muslo", zone: "Piernas" },
  adductors: { tech: "Aductores", plain: "Interior del muslo", zone: "Piernas" },
  calves: { tech: "Gemelos y sóleo", plain: "Pantorrilla", zone: "Piernas" },
  glutes: { tech: "Glúteo mayor", plain: "Culo", zone: "Glúteos" },
  glute_med: { tech: "Glúteo medio", plain: "Lateral del culo y cadera", zone: "Glúteos" },
  abs: { tech: "Recto abdominal y core", plain: "Abdomen y zona media", zone: "Abdomen" },
  cardio: { tech: "Sistema cardiovascular", plain: "Corazón y pulmones (resistencia)", zone: "Cardio" },
};

const ZONE_ORDER = ["Pecho", "Espalda", "Hombros", "Brazos", "Piernas", "Glúteos", "Abdomen", "Cardio"];

const EQUIPMENT = {
  machine: { label: "máquina", trait: "más estable y fácil de aprender; puedes apretar cerca del fallo con seguridad" },
  cable: { label: "polea", trait: "tensión constante durante todo el recorrido" },
  dumbbell: { label: "mancuernas", trait: "más recorrido y cada lado trabaja por su cuenta; pide más estabilidad" },
  barbell: { label: "barra", trait: "permite mover más peso; pide más técnica" },
  bodyweight: { label: "peso corporal", trait: "sin material; se progresa con más reps o añadiendo lastre" },
  band: { label: "goma elástica", trait: "la tensión sube al estirar; ligera, barata y para casa" },
  kettlebell: { label: "kettlebell", trait: "el peso cuelga fuera de la mano: ideal para balanceos y para casa" },
};

const GROUP_LABELS = {
  chest_press: "Press de pecho",
  chest_fly: "Aperturas de pecho",
  shoulder_press: "Press de hombro",
  lateral_raise: "Elevaciones laterales",
  rear_delt: "Hombro posterior",
  triceps: "Tríceps",
  biceps: "Bíceps",
  vertical_pull: "Tirón vertical (jalones)",
  horizontal_pull: "Remos",
  squat: "Sentadilla y prensa",
  lunge: "Zancadas y una pierna",
  hinge: "Bisagra de cadera (peso muerto)",
  hip_thrust: "Empuje de cadera",
  glute_iso: "Glúteo aislado",
  knee_ext: "Extensión de rodilla",
  knee_flex: "Curl femoral",
  adductor: "Aductores",
  abductor: "Abductores",
  calves: "Gemelos",
  core: "Abdomen",
  hiit: "HIIT",
};

/** Ficha: grupo, material, musculos principales y secundarios, descripcion. */
function lib(group, equipment, primary, secondary, desc) {
  return { group, equipment, primary, secondary, desc };
}

const EXERCISE_LIBRARY = {
  // Pecho - press
  "Press de pecho en máquina": lib("chest_press", "machine", ["chest"], ["front_delt", "triceps"],
    "Empuje horizontal guiado. Muy seguro para ir cerca del fallo sin compañero."),
  "Press banca con barra": lib("chest_press", "barbell", ["chest"], ["front_delt", "triceps"],
    "El básico de fuerza para pecho. Mueves más peso; mejor con alguien que te asista."),
  "Press banca con mancuernas": lib("chest_press", "dumbbell", ["chest"], ["front_delt", "triceps"],
    "Como la banca pero con más recorrido abajo y cada brazo por su cuenta (corrige descompensaciones)."),
  "Press inclinado con mancuernas": lib("chest_press", "dumbbell", ["chest_upper", "chest"], ["front_delt", "triceps"],
    "Banco a 30-45°: carga más la parte alta del pecho, la que suele quedarse atrás."),
  "Press inclinado en máquina": lib("chest_press", "machine", ["chest_upper", "chest"], ["front_delt", "triceps"],
    "Press inclinado guiado: parte alta del pecho con la estabilidad de la máquina."),
  "Press inclinado con barra": lib("chest_press", "barbell", ["chest_upper", "chest"], ["front_delt", "triceps"],
    "Press inclinado pesado: parte alta del pecho y mucha carga."),
  "Press converge máquina": lib("chest_press", "machine", ["chest"], ["front_delt", "triceps"],
    "Las manos se juntan al final del recorrido: press y apertura a la vez, buena contracción de pecho."),
  "Press banca pausado": lib("chest_press", "barbell", ["chest"], ["triceps", "front_delt"],
    "Banca con 1 s de pausa en el pecho: quita el rebote y da fuerza desde abajo (típico de powerlifting)."),
  "Press banca agarre cerrado": lib("triceps", "barbell", ["triceps", "chest"], ["front_delt"],
    "Banca con las manos a la anchura de los hombros: pasa mucho trabajo al tríceps."),
  "Fondos en paralelas": lib("chest_press", "bodyweight", ["chest", "triceps"], ["front_delt"],
    "Con el cuerpo inclinado hacia delante trabaja más pecho; recto, más tríceps. Exigente para el hombro."),
  Flexiones: lib("chest_press", "bodyweight", ["chest"], ["front_delt", "triceps", "abs"],
    "El press de pecho sin material. Para hacerlas más duras, pies en alto o lastre."),

  // Pecho - aperturas
  "Aperturas en máquina (pec deck)": lib("chest_fly", "machine", ["chest"], ["front_delt"],
    "Aperturas en máquina: aísla el pecho sin que ayude el tríceps."),
  "Cruce de poleas": lib("chest_fly", "cable", ["chest"], ["front_delt"],
    "Aperturas con poleas: tensión todo el recorrido. Poleas altas = parte baja del pecho; bajas = parte alta."),
  "Aperturas con mancuernas": lib("chest_fly", "dumbbell", ["chest"], ["front_delt"],
    "Mucho estiramiento abajo, poca tensión arriba. Peso moderado para cuidar el hombro."),

  // Hombro - press
  "Press de hombro en máquina": lib("shoulder_press", "machine", ["front_delt"], ["side_delt", "triceps"],
    "Press de hombro guiado: estable y fácil de cargar."),
  "Press militar con mancuernas": lib("shoulder_press", "dumbbell", ["front_delt"], ["side_delt", "triceps"],
    "Press de hombro con mancuernas: más recorrido y cada brazo por su cuenta."),
  "Press mancuernas sentado": lib("shoulder_press", "dumbbell", ["front_delt"], ["side_delt", "triceps"],
    "Press con mancuernas sentado con respaldo: menos lumbar implicada que de pie."),
  "Press militar con barra": lib("shoulder_press", "barbell", ["front_delt"], ["side_delt", "triceps", "abs"],
    "De pie con barra: el press de hombro de fuerza; también trabaja el core para mantenerte recto."),

  // Hombro - lateral
  "Elevaciones laterales": lib("lateral_raise", "dumbbell", ["side_delt"], ["traps"],
    "Brazos hacia los lados hasta la altura del hombro: el ejercicio que más anchura da a los hombros."),
  "Elevación lateral con mancuernas": lib("lateral_raise", "dumbbell", ["side_delt"], ["traps"],
    "La clásica: peso ligero, controlado, sin balancear."),
  "Elevación lateral en polea": lib("lateral_raise", "cable", ["side_delt"], ["traps"],
    "Con polea baja: tensión también al principio del movimiento, donde la mancuerna no carga."),
  "Elevación lateral en máquina": lib("lateral_raise", "machine", ["side_delt"], ["traps"],
    "Máquina de laterales: muy estable, fácil de llevar al fallo."),
  "Remo alto en polea": lib("lateral_raise", "cable", ["side_delt", "traps"], ["rear_delt", "biceps"],
    "Tirar de la polea hacia la barbilla con los codos altos: hombro lateral y trapecio."),

  // Hombro - posterior
  "Aperturas invertidas en polea": lib("rear_delt", "cable", ["rear_delt"], ["upper_back"],
    "Aperturas invertidas con poleas cruzadas: parte trasera del hombro con tensión constante."),
  "Aperturas invertidas en máquina": lib("rear_delt", "machine", ["rear_delt"], ["upper_back"],
    "El pec deck al revés (mirando a la máquina): parte trasera del hombro, muy estable."),
  "Pájaros con mancuernas": lib("rear_delt", "dumbbell", ["rear_delt"], ["upper_back"],
    "Inclinado hacia delante, abrir los brazos: parte trasera del hombro sin máquinas."),
  "Face pull": lib("rear_delt", "cable", ["rear_delt", "upper_back"], ["rotator", "traps"],
    "Cuerda hacia la cara abriendo las manos: hombro trasero y salud del hombro (manguito rotador)."),

  // Triceps
  "Extensión de tríceps sobre la cabeza en polea": lib("triceps", "cable", ["triceps_long"], ["triceps"],
    "Con los brazos por encima de la cabeza se estira la cabeza larga del tríceps: la que más volumen da al brazo."),
  "Extensión de tríceps a una mano en polea": lib("triceps", "cable", ["triceps"], [],
    "Extensión hacia abajo a una mano: tríceps aislado, corrige diferencias entre brazos."),
  "Extensión tríceps polea agarre normal": lib("triceps", "cable", ["triceps"], [],
    "Extensión hacia abajo con barra o cuerda a dos manos: fácil de cargar."),
  "Extensión tríceps en polea": lib("triceps", "cable", ["triceps"], [],
    "Extensión hacia abajo en polea: el tríceps aislado de toda la vida."),
  "Extensión tríceps en máquina": lib("triceps", "machine", ["triceps"], [],
    "Máquina de tríceps: muy estable, ideal para ir al fallo."),
  "Press francés": lib("triceps", "barbell", ["triceps_long"], ["triceps"],
    "Tumbado, bajar la barra hacia la frente: cabeza larga del tríceps con mucha carga. Cuidado con los codos."),
  "Fondos en máquina": lib("triceps", "machine", ["triceps"], ["chest", "front_delt"],
    "Fondos guiados: mucho tríceps y algo de pecho, sin cargar tanto el hombro como en paralelas."),
  "Extensión tríceps con mancuerna": lib("triceps", "dumbbell", ["triceps_long"], ["triceps"],
    "Una mancuerna con las dos manos por detrás de la cabeza: cabeza larga del tríceps sin poleas."),
  "Fondos en banco": lib("triceps", "bodyweight", ["triceps"], ["chest", "front_delt"],
    "Manos en un banco por detrás y bajar el cuerpo: tríceps con tu peso. Pies más lejos = más duro."),

  // Biceps
  "Curl de bíceps en polea con cuerda": lib("biceps", "cable", ["biceps", "brachialis"], ["forearms"],
    "Curl en polea con cuerda (agarre neutro): bíceps y braquial, el que hace el brazo más grueso."),
  "Curl de bíceps en máquina": lib("biceps", "machine", ["biceps"], ["brachialis"],
    "Curl en máquina: bíceps aislado y estable, sin balanceos."),
  "Curl con mancuernas alterno": lib("biceps", "dumbbell", ["biceps"], ["brachialis", "forearms"],
    "Curl alternando brazos girando la muñeca: bíceps completo."),
  "Curl con mancuernas": lib("biceps", "dumbbell", ["biceps"], ["brachialis", "forearms"],
    "Curl a dos brazos con mancuernas: el clásico de bíceps."),
  "Curl con barra Z": lib("biceps", "barbell", ["biceps"], ["brachialis", "forearms"],
    "Curl con barra Z: más peso que con mancuernas y más cómodo para las muñecas que la barra recta."),
  "Curl en banco Scott": lib("biceps", "barbell", ["biceps"], ["brachialis"],
    "Brazos apoyados en el banco: imposible hacer trampa, mucho trabajo con el brazo estirado."),
  "Curl en polea baja": lib("biceps", "cable", ["biceps"], ["brachialis", "forearms"],
    "Curl con polea: tensión constante, también arriba del todo."),
  "Curl concentrado": lib("biceps", "dumbbell", ["biceps"], ["brachialis"],
    "Sentado, codo apoyado en el muslo: bíceps muy aislado, buena contracción."),
  "Curl martillo": lib("biceps", "dumbbell", ["brachialis", "biceps"], ["forearms"],
    "Agarre neutro (palmas mirándose): braquial y antebrazo, dan grosor al brazo."),
  "Curl martillo en polea con cuerda": lib("biceps", "cable", ["brachialis", "biceps"], ["forearms"],
    "Martillo con polea: lo mismo que el martillo con tensión constante."),
  "Curl cruzado": lib("biceps", "dumbbell", ["brachialis", "biceps"], ["forearms"],
    "Martillo cruzando la mancuerna hacia el pecho contrario: braquial y antebrazo."),

  // Espalda - vertical
  "Jalón al pecho con triángulo": lib("vertical_pull", "cable", ["lats"], ["biceps", "upper_back"],
    "Jalón con agarre estrecho neutro: mucho dorsal y recorrido largo."),
  "Jalón agarre supino": lib("vertical_pull", "cable", ["lats", "biceps"], ["upper_back"],
    "Palmas hacia ti: dorsal con más ayuda (y trabajo) del bíceps."),
  "Jalón agarre ancho": lib("vertical_pull", "cable", ["lats"], ["upper_back", "rear_delt", "biceps"],
    "Agarre ancho: dorsal y parte alta de la espalda, la que da anchura."),
  Dominadas: lib("vertical_pull", "bodyweight", ["lats"], ["biceps", "upper_back", "abs"],
    "El jalón con tu propio peso: de lo mejor para la espalda. Se progresa con lastre."),
  "Dominadas asistidas": lib("vertical_pull", "machine", ["lats"], ["biceps", "upper_back"],
    "Dominadas con ayuda de máquina o goma: para ir llegando a hacerlas sin ayuda."),
  "Pull-over en polea": lib("vertical_pull", "cable", ["lats"], ["triceps_long"],
    "Brazos estirados hacia abajo: dorsal aislado, sin que trabaje el bíceps."),

  // Espalda - remos
  "Remo pecho apoyado": lib("horizontal_pull", "machine", ["upper_back", "lats"], ["rear_delt", "biceps"],
    "Remo con el pecho apoyado: toda la espalda sin cargar la zona lumbar."),
  "Remo en máquina agarre neutro": lib("horizontal_pull", "machine", ["upper_back", "lats"], ["rear_delt", "biceps"],
    "Remo guiado con palmas enfrentadas: espalda media y dorsal, cómodo para los hombros."),
  "Remo con mancuerna a una mano": lib("horizontal_pull", "dumbbell", ["lats", "upper_back"], ["rear_delt", "biceps"],
    "Apoyado en un banco, a una mano: mucho recorrido y dorsal, cada lado por su cuenta."),
  "Remo sentado en polea con triángulo": lib("horizontal_pull", "cable", ["lats", "upper_back"], ["biceps", "rear_delt"],
    "Remo en polea baja con agarre estrecho: dorsal y centro de la espalda."),
  "Remo en polea baja agarre ancho": lib("horizontal_pull", "cable", ["upper_back", "rear_delt"], ["lats", "biceps"],
    "Con agarre ancho y codos abiertos: más centro de la espalda y hombro trasero que dorsal."),
  "Remo con barra": lib("horizontal_pull", "barbell", ["upper_back", "lats"], ["rear_delt", "biceps", "lower_back"],
    "Inclinado con barra: mucha carga para toda la espalda; también trabaja la zona lumbar para aguantar la postura."),

  // Pierna - sentadilla
  "Sentadilla hack": lib("squat", "machine", ["quads", "glutes"], ["adductors"],
    "Sentadilla guiada con la espalda apoyada: mucho cuádriceps sin cargar la espalda."),
  "Perfect squat": lib("squat", "machine", ["quads", "glutes"], ["adductors"],
    "Sentadilla en máquina con recorrido en arco: espalda apoyada, mucho cuádriceps y glúteo sin cargar la columna."),
  "Prensa de piernas": lib("squat", "machine", ["quads", "glutes"], ["adductors", "hamstrings"],
    "Empujar la plataforma: mucho peso para pierna sin cargar la espalda. Pies altos = más glúteo; bajos = más cuádriceps."),
  "Sentadilla goblet": lib("squat", "dumbbell", ["quads", "glutes"], ["adductors", "abs"],
    "Sentadilla con una mancuerna en el pecho: ideal para aprender la técnica."),
  "Sentadilla con barra": lib("squat", "barbell", ["quads", "glutes"], ["adductors", "lower_back", "abs"],
    "La reina de pierna: cuádriceps, glúteo y todo el cuerpo para estabilizar. Pide técnica."),
  "Sentadilla pausada": lib("squat", "barbell", ["quads", "glutes"], ["adductors", "lower_back", "abs"],
    "Sentadilla con 2 s de pausa abajo: fuerza desde el punto más difícil, sin rebote."),
  "Sentadilla frontal": lib("squat", "barbell", ["quads"], ["glutes", "abs", "upper_back"],
    "Barra delante, sobre los hombros: torso más recto, más cuádriceps y menos espalda baja."),
  "Sentadilla sumo": lib("squat", "dumbbell", ["adductors", "glutes"], ["quads"],
    "Piernas muy abiertas y puntas hacia fuera: interior del muslo y glúteo."),

  // Pierna - unilateral
  "Sentadilla búlgara": lib("lunge", "dumbbell", ["quads", "glutes"], ["adductors", "hamstrings"],
    "Pie de atrás en un banco: pierna a pierna, muy dura. Inclinarte hacia delante carga más el glúteo."),
  Zancadas: lib("lunge", "dumbbell", ["quads", "glutes"], ["adductors", "hamstrings"],
    "Pasos largos bajando la rodilla de atrás: cuádriceps y glúteo, pierna a pierna."),
  "Step-up al cajón": lib("lunge", "dumbbell", ["quads", "glutes"], ["hamstrings"],
    "Subir a un cajón con una pierna: glúteo y cuádriceps, poco impacto en la rodilla."),

  // Pierna - bisagra
  "Peso muerto rumano": lib("hinge", "barbell", ["hamstrings", "glutes"], ["lower_back", "forearms"],
    "Bajar la barra con las piernas casi rectas echando el culo atrás: parte de atrás del muslo y glúteo."),
  "Peso muerto rumano con mancuernas": lib("hinge", "dumbbell", ["hamstrings", "glutes"], ["lower_back", "forearms"],
    "El rumano con mancuernas: más fácil de aprender y de colocar."),
  "Peso muerto rumano a una pierna": lib("hinge", "dumbbell", ["hamstrings", "glutes"], ["glute_med", "lower_back"],
    "Rumano a una pierna: mucho glúteo y equilibrio, con poco peso."),
  "Buenos días": lib("hinge", "barbell", ["hamstrings", "lower_back"], ["glutes"],
    "Barra en la espalda, inclinarse hacia delante: femoral y lumbar. Peso moderado."),
  "Peso muerto": lib("hinge", "barbell", ["glutes", "hamstrings", "lower_back"], ["quads", "traps", "forearms"],
    "Levantar la barra del suelo: el ejercicio que más músculo implica a la vez. Pide buena técnica."),
  "Peso muerto sumo": lib("hinge", "barbell", ["glutes", "adductors", "quads"], ["hamstrings", "lower_back"],
    "Piernas muy abiertas: más glúteo, aductor y cuádriceps; menos zona lumbar que el convencional."),
  "Peso muerto con trap bar": lib("hinge", "barbell", ["glutes", "quads", "hamstrings"], ["lower_back", "traps"],
    "Con barra hexagonal: entre sentadilla y peso muerto, más fácil para la espalda."),
  "Hiperextensión enfocada a glúteo": lib("hinge", "bodyweight", ["glutes"], ["hamstrings", "lower_back"],
    "En el banco de lumbares redondeando un poco la espalda y apretando el culo: glúteo sin cargar la columna."),

  // Gluteo
  "Hip thrust en máquina": lib("hip_thrust", "machine", ["glutes"], ["hamstrings"],
    "Empuje de cadera guiado: el ejercicio que más carga el glúteo, sin montar barra."),
  "Hip thrust con barra": lib("hip_thrust", "barbell", ["glutes"], ["hamstrings", "adductors"],
    "Espalda apoyada en un banco, subir la cadera con la barra encima: el rey del glúteo."),
  "Puente de glúteo con mancuerna": lib("hip_thrust", "dumbbell", ["glutes"], ["hamstrings"],
    "Tumbado en el suelo subiendo la cadera: hip thrust más corto y sencillo."),
  "Puente de glúteo con banda": lib("hip_thrust", "bodyweight", ["glutes", "glute_med"], ["hamstrings"],
    "Puente con una goma en las rodillas (empujando hacia fuera): glúteo mayor y medio."),
  "Patada de glúteo en polea": lib("glute_iso", "cable", ["glutes"], ["glute_med", "hamstrings"],
    "Pierna hacia atrás con la polea en el tobillo: glúteo aislado."),
  "Patada de glúteo en máquina": lib("glute_iso", "machine", ["glutes"], ["glute_med", "hamstrings"],
    "Patada atrás guiada: glúteo aislado y fácil de cargar."),

  // Pierna - maquinas de aislamiento
  "Extensión de cuádriceps": lib("knee_ext", "machine", ["quads"], [],
    "Estirar las piernas sentado: cuádriceps aislado (sobre todo la zona encima de la rodilla)."),
  "Curl femoral sentado": lib("knee_flex", "machine", ["hamstrings"], ["calves"],
    "Curl femoral sentado: parte de atrás del muslo, con el músculo más estirado que tumbado (mejor para crecer)."),
  "Curl femoral tumbado": lib("knee_flex", "machine", ["hamstrings"], ["calves"],
    "Curl femoral tumbado: parte de atrás del muslo."),
  "Aductores en máquina": lib("adductor", "machine", ["adductors"], [],
    "Cerrar las piernas en la máquina: interior del muslo."),
  "Aductor en polea": lib("adductor", "cable", ["adductors"], [],
    "Llevar la pierna hacia dentro con la polea en el tobillo: interior del muslo, pierna a pierna."),
  "Abductores en máquina": lib("abductor", "machine", ["glute_med"], ["glutes"],
    "Abrir las piernas en la máquina: lateral del culo y cadera. Inclinarte hacia delante = más glúteo."),
  "Abductor en polea": lib("abductor", "cable", ["glute_med"], ["glutes"],
    "Llevar la pierna hacia fuera con la polea: glúteo medio, pierna a pierna."),

  // Gemelos
  "Elevación de talones en máquina": lib("calves", "machine", ["calves"], [],
    "Ponerse de puntillas con carga: pantorrilla. Baja del todo y aguanta arriba."),
  "Gemelo de pie en máquina": lib("calves", "machine", ["calves"], [],
    "De pie con las piernas rectas: trabaja más el gemelo (la parte visible)."),
  "Gemelo a una pierna con mancuerna": lib("calves", "dumbbell", ["calves"], [],
    "En un escalón, a una pierna: mucho recorrido y sin necesidad de máquina."),

  // Abdomen
  "Rueda abdominal": lib("core", "bodyweight", ["abs"], ["lats"],
    "Rodar hacia delante sin hundir la espalda: abdomen muy intenso."),
  Plancha: lib("core", "bodyweight", ["abs"], [],
    "Aguantar recto apoyado en antebrazos: estabilidad del core. Apunta los segundos como reps."),
  "Crunch en polea": lib("core", "cable", ["abs"], [],
    "De rodillas, encogerte tirando de la polea: abdomen con carga."),


  // Casa: con tu cuerpo o con gomas elasticas
  "Sentadilla con peso corporal": lib("squat", "bodyweight", ["quads", "glutes"], ["adductors"],
    "Sentadilla sin peso: baja controlado y sube fuerte. Para hacerla más dura, más lenta o con pausa abajo."),
  "Hip thrust a una pierna": lib("hip_thrust", "bodyweight", ["glutes"], ["hamstrings"],
    "Espalda apoyada en el sofá o una silla y una pierna en el aire: mucho glúteo sin peso."),
  "Extensión de cuádriceps con banda": lib("knee_ext", "band", ["quads"], [],
    "Sentado, con la goma en el tobillo: estira la rodilla. Cuádriceps aislado sin máquina."),
  "Curl femoral con banda": lib("knee_flex", "band", ["hamstrings"], [],
    "Tumbado boca abajo con la goma en el tobillo: dobla la rodilla."),
  "Curl femoral deslizante": lib("knee_flex", "bodyweight", ["hamstrings"], ["glutes"],
    "Boca arriba con los talones sobre una toalla en el suelo: sube la cadera y arrastra los talones hacia ti."),
  "Elevación de talones": lib("calves", "bodyweight", ["calves"], [],
    "De puntillas en un escalón (a una o dos piernas): baja del todo y aguanta arriba."),
  "Abducción con banda": lib("abductor", "band", ["glute_med"], ["glutes"],
    "Goma por encima de las rodillas: abre las piernas (sentado, de pie o en puente)."),
  "Abducción tumbado de lado": lib("abductor", "bodyweight", ["glute_med"], [],
    "Tumbado de lado, sube la pierna de arriba recta sin girar la cadera."),
  "Patada de glúteo con banda": lib("glute_iso", "band", ["glutes"], ["hamstrings"],
    "A cuatro patas con la goma en el pie: lleva el talón hacia atrás y arriba."),
  "Patada de glúteo en cuadrupedia": lib("glute_iso", "bodyweight", ["glutes"], ["hamstrings"],
    "A cuatro patas, lleva un talón hacia el techo apretando el culo."),
  "Press de suelo con mancuernas": lib("chest_press", "dumbbell", ["chest"], ["triceps", "front_delt"],
    "Press tumbado en el suelo: sin banco, recorrido algo más corto y muy seguro."),
  "Flexiones declinadas": lib("chest_press", "bodyweight", ["chest_upper", "chest"], ["front_delt", "triceps"],
    "Flexiones con los pies en alto (sofá, silla): más parte alta del pecho y más difíciles."),
  "Aperturas con banda": lib("chest_fly", "band", ["chest"], ["front_delt"],
    "Goma anclada detrás de ti: cierra los brazos delante del pecho."),
  "Press de hombro con banda": lib("shoulder_press", "band", ["front_delt"], ["side_delt", "triceps"],
    "Pisando la goma, empuja por encima de la cabeza."),
  "Flexiones pica": lib("shoulder_press", "bodyweight", ["front_delt"], ["triceps", "side_delt"],
    "Cadera alta (V invertida) y flexión llevando la cabeza al suelo: hombro con tu propio peso."),
  "Elevación lateral con banda": lib("lateral_raise", "band", ["side_delt"], ["traps"],
    "Pisando la goma, sube los brazos hacia los lados hasta los hombros."),
  "Face pull con banda": lib("rear_delt", "band", ["rear_delt", "upper_back"], ["rotator"],
    "Goma anclada a la altura de la cara: tira abriendo las manos. Hombro trasero y salud del hombro."),
  "Y-T en el suelo": lib("rear_delt", "bodyweight", ["rear_delt", "upper_back"], ["traps"],
    "Boca abajo, sube los brazos en forma de Y y de T apretando los omóplatos."),
  "Jalón con banda": lib("vertical_pull", "band", ["lats"], ["biceps"],
    "Goma anclada arriba (en una puerta): tira hacia el pecho como en un jalón."),
  "Remo con banda": lib("horizontal_pull", "band", ["upper_back", "lats"], ["biceps", "rear_delt"],
    "Goma anclada delante o en los pies: tira hacia el abdomen juntando los omóplatos."),
  "Remo invertido bajo una mesa": lib("horizontal_pull", "bodyweight", ["upper_back", "lats"], ["biceps", "rear_delt"],
    "Tumbado bajo una mesa firme, agarra el borde y sube el pecho. Cuanto más horizontal el cuerpo, más duro."),
  "Curl con banda": lib("biceps", "band", ["biceps"], ["brachialis"],
    "Pisando la goma, curl de bíceps: tensión que sube al final del recorrido."),
  "Curl con mochila cargada": lib("biceps", "bodyweight", ["biceps"], ["brachialis", "forearms"],
    "Mochila con libros o botellas, agarrada por las asas: curl de bíceps. Apunta lo que pesa la mochila."),
  "Curl martillo con banda": lib("biceps", "band", ["brachialis", "biceps"], ["forearms"],
    "Curl con la goma y las palmas mirándose: braquial y antebrazo."),
  "Extensión tríceps con banda": lib("triceps", "band", ["triceps"], [],
    "Goma anclada arriba: estira los brazos hacia abajo (o por encima de la cabeza)."),
  "Fondos en silla": lib("triceps", "bodyweight", ["triceps"], ["chest", "front_delt"],
    "Manos en una silla firme por detrás: baja y sube. Con las piernas más lejos, más duro."),
  "Flexiones diamante": lib("triceps", "bodyweight", ["triceps", "chest"], ["front_delt"],
    "Flexiones con las manos juntas formando un rombo: mucho tríceps."),

  // HIIT
  "HIIT: burpees": lib("hiit", "bodyweight", ["cardio"], ["quads", "chest"],
    "Flexión + salto: sube las pulsaciones a tope sin material."),
  "HIIT: kettlebell swing": lib("hiit", "kettlebell", ["cardio", "glutes"], ["hamstrings", "lower_back"],
    "Balanceo de la pesa con golpe de cadera: cardio y glúteo a la vez."),
  "HIIT: bici sprints": lib("hiit", "machine", ["cardio"], ["quads"],
    "Sprints a tope en bici estática: el HIIT con menos impacto para las articulaciones."),
  "HIIT: comba": lib("hiit", "bodyweight", ["cardio"], ["calves"],
    "Saltar a la comba rápido: cardio y gemelos."),
  "HIIT: mountain climbers": lib("hiit", "bodyweight", ["cardio"], ["abs"],
    "En posición de flexión, llevar rodillas al pecho rápido: cardio y abdomen."),
  "HIIT: thrusters con mancuernas": lib("hiit", "dumbbell", ["cardio", "quads"], ["front_delt", "glutes"],
    "Sentadilla + press por encima de la cabeza encadenados: todo el cuerpo y cardio."),
  "HIIT: remo ergómetro sprints": lib("hiit", "machine", ["cardio"], ["lats", "quads"],
    "Sprints en la máquina de remo: cardio de cuerpo completo."),
  "HIIT: cinta en cuesta sprints": lib("hiit", "machine", ["cardio"], ["glutes", "calves"],
    "Sprints en cinta inclinada: mucho cardio y menos impacto que en llano."),
  // --- Ampliacion v5.2: abdomen, una pierna, dominadas, cuadriceps,
  // aductores, femoral, gemelos y algunos pedidos ---
  // Abdomen
  "Plancha lateral": lib("core", "bodyweight", ["abs"], ["glute_med"],
    "Plancha de lado, cadera alta: oblicuos y estabilidad. Apunta los segundos como reps."),
  "Crunch abdominal": lib("core", "bodyweight", ["abs"], [],
    "El clásico en el suelo: sube los hombros apretando el abdomen, sin tirar del cuello."),
  "Crunch en máquina": lib("core", "machine", ["abs"], [],
    "Encogerte contra la resistencia de la máquina: abdomen con carga y fácil de progresar."),
  "Elevación de piernas colgado": lib("core", "bodyweight", ["abs"], ["forearms"],
    "Colgado de una barra, sube las piernas sin balancearte: abdomen bajo (y agarre)."),
  "Elevación de rodillas en paralelas": lib("core", "bodyweight", ["abs"], [],
    "Apoyado en los antebrazos, sube las rodillas al pecho: más fácil que colgado."),
  "Elevación de piernas en el suelo": lib("core", "bodyweight", ["abs"], [],
    "Tumbado boca arriba, sube y baja las piernas sin despegar la zona lumbar."),
  "Pallof press en polea": lib("core", "cable", ["abs"], ["glute_med"],
    "De lado a la polea, empuja al frente sin dejar que te gire: antirrotación, muy bueno para la espalda."),
  "Dead bug": lib("core", "bodyweight", ["abs"], [],
    "Boca arriba, estira brazo y pierna contrarios sin arquear la espalda: control del core."),
  "Russian twist": lib("core", "bodyweight", ["abs"], [],
    "Sentado con los pies en el aire, gira el tronco de lado a lado (con o sin peso): oblicuos."),
  // Zancadas y una pierna
  "Zancadas caminando": lib("lunge", "dumbbell", ["quads", "glutes"], ["adductors", "hamstrings"],
    "Zancadas avanzando paso a paso: más glúteo y equilibrio que en el sitio."),
  "Zancada inversa": lib("lunge", "dumbbell", ["quads", "glutes"], ["hamstrings"],
    "El paso hacia atrás: más suave para la rodilla y más glúteo."),
  "Zancada lateral": lib("lunge", "dumbbell", ["quads", "adductors"], ["glutes"],
    "Paso hacia el lado bajando sobre esa pierna: cuádriceps y aductores."),
  "Zancada estática (split squat)": lib("lunge", "dumbbell", ["quads", "glutes"], ["adductors"],
    "Sin dar pasos: bajas y subes en la posición de zancada. Más fácil de controlar."),
  "Zancadas en multipower": lib("lunge", "machine", ["quads", "glutes"], ["adductors"],
    "Zancada con la barra guiada: más estable, puedes cargar más."),
  "Zancadas con peso corporal": lib("lunge", "bodyweight", ["quads", "glutes"], ["adductors", "hamstrings"],
    "Sin material: pierna a pierna. Cuando sean fáciles, coge peso."),
  // Dominadas y jalones
  "Dominadas supinas": lib("vertical_pull", "bodyweight", ["lats", "biceps"], ["upper_back"],
    "Palmas hacia ti: algo más fáciles que las normales y más bíceps."),
  "Dominadas lastradas": lib("vertical_pull", "bodyweight", ["lats"], ["biceps", "upper_back"],
    "Dominadas con peso colgado (cinturón o mochila): para seguir progresando. Apunta el lastre."),
  "Jalón a una mano en polea": lib("vertical_pull", "cable", ["lats"], ["biceps"],
    "Un brazo cada vez: más recorrido y corriges diferencias entre lados."),
  // Cuadriceps
  "Extensión de cuádriceps a una pierna": lib("knee_ext", "machine", ["quads"], [],
    "La extensión pierna a pierna: igualas fuerzas entre lados."),
  "Sissy squat": lib("knee_ext", "bodyweight", ["quads"], [],
    "Echando el cuerpo atrás y las rodillas adelante: cuádriceps muy aislado, sin máquina."),
  // Aductores
  "Aductor con banda": lib("adductor", "band", ["adductors"], [],
    "Cierra la pierna contra la goma: aductores en casa."),
  "Plancha de Copenhague": lib("adductor", "bodyweight", ["adductors"], ["abs"],
    "Plancha lateral con la pierna de arriba en un banco: aductores y core. Apunta los segundos."),
  // Femoral
  "Curl femoral de pie": lib("knee_flex", "machine", ["hamstrings"], [],
    "Una pierna cada vez en la máquina de pie: femoral aislado."),
  "Curl nórdico": lib("knee_flex", "bodyweight", ["hamstrings"], [],
    "De rodillas con los talones sujetos, déjate caer frenando: muy duro y muy bueno para el femoral."),
  // Gemelos
  "Gemelo sentado en máquina": lib("calves", "machine", ["calves"], [],
    "Sentado con las rodillas dobladas: trabaja más el sóleo (la parte baja del gemelo)."),
  "Gemelo en prensa": lib("calves", "machine", ["calves"], [],
    "Empujar con las puntas en la prensa: mucho peso y recorrido completo."),
  // Pecho
  "Aperturas en polea baja": lib("chest_fly", "cable", ["chest"], ["front_delt"],
    "Cruce de poleas de abajo arriba: más parte alta del pecho."),
  // Pedidos
  "Hiperextensión 45º": lib("hinge", "bodyweight", ["hamstrings", "glutes"], ["lower_back"],
    "En el banco a 45º: baja con la espalda neutra y sube apretando glúteo. Con un disco al pecho, más duro."),
  "Curl bayesiano en polea": lib("biceps", "cable", ["biceps"], ["brachialis"],
    "De espaldas a la polea con el brazo por detrás del cuerpo: el bíceps trabaja estirado, donde más crece."),
};

/** Nombres antiguos -> nombres actuales (unificados en octubre 2026). Se usan
 * para migrar los datos guardados y para reconocer nombres viejos que
 * lleguen de otros sitios (ligas, copias de seguridad antiguas). */
const EXERCISE_RENAMES = {
  "Pec deck": "Aperturas en máquina (pec deck)",
  "Seated leg curl": "Curl femoral sentado",
  "Leg curl tumbado": "Curl femoral tumbado",
  "Shoulder press en máquina": "Press de hombro en máquina",
  "Press pecho en máquina": "Press de pecho en máquina",
  "Reverse cable fly": "Aperturas invertidas en polea",
  "Reverse pec-deck": "Aperturas invertidas en máquina",
  "Prensa (leg press)": "Prensa de piernas",
  "Extensión de pierna": "Extensión de cuádriceps",
  "Gemelos": "Elevación de talones en máquina",
  "Aductor": "Aductores en máquina",
  "Abductor": "Abductores en máquina",
  "Sentadilla en la hack": "Sentadilla hack",
  "Jalón triángulo": "Jalón al pecho con triángulo",
  "Remo sentado triángulo": "Remo sentado en polea con triángulo",
  "Bíceps con cuerda": "Curl de bíceps en polea con cuerda",
  "Bíceps máquina": "Curl de bíceps en máquina",
  "Elevación lateral (mancuerna ligera o cable)": "Elevaciones laterales",
  "Extensión tríceps encima cabeza (cuerda en polea)": "Extensión de tríceps sobre la cabeza en polea",
  "Extensión tríceps una mano (cuerda en polea)": "Extensión de tríceps a una mano en polea",
  "Press militar mancuernas": "Press militar con mancuernas",
  "Press inclinado mancuernas": "Press inclinado con mancuernas",
  "Press banca mancuernas": "Press banca con mancuernas",
};

function canonicalExerciseName(name) {
  const trimmed = (name || "").trim();
  return EXERCISE_RENAMES[trimmed] || trimmed;
}

const LIBRARY_BY_NAME = new Map(Object.entries(EXERCISE_LIBRARY).map(([name, info]) => [name.trim().toLowerCase(), { name, ...info }]));

/** Musculos tipicos de cada tipo de ejercicio: para los ejercicios que
 * alguien crea con un nombre que no esta en el catalogo y a los que les
 * dice de que tipo son (settings.customExercises). */
const GROUP_DEFAULT_MUSCLES = {
  chest_press: [["chest"], ["front_delt", "triceps"]],
  chest_fly: [["chest"], ["front_delt"]],
  shoulder_press: [["front_delt"], ["side_delt", "triceps"]],
  lateral_raise: [["side_delt"], ["traps"]],
  rear_delt: [["rear_delt"], ["upper_back"]],
  triceps: [["triceps"], []],
  biceps: [["biceps"], ["brachialis", "forearms"]],
  vertical_pull: [["lats"], ["biceps", "upper_back"]],
  horizontal_pull: [["upper_back", "lats"], ["rear_delt", "biceps"]],
  squat: [["quads", "glutes"], ["adductors"]],
  lunge: [["quads", "glutes"], ["adductors", "hamstrings"]],
  hinge: [["hamstrings", "glutes"], ["lower_back"]],
  hip_thrust: [["glutes"], ["hamstrings"]],
  glute_iso: [["glutes"], ["glute_med"]],
  knee_ext: [["quads"], []],
  knee_flex: [["hamstrings"], []],
  adductor: [["adductors"], []],
  abductor: [["glute_med"], ["glutes"]],
  calves: [["calves"], []],
  core: [["abs"], []],
  hiit: [["cardio"], []],
};

let customExerciseTypes = {};

/** Tipos que cada uno ha dado a sus ejercicios propios ({ nombre: { group,
 * equipment } }); se carga al arrancar y al guardar uno. */
function setCustomExerciseTypes(map) {
  customExerciseTypes = map || {};
}

function getExerciseInfo(name) {
  const key = canonicalExerciseName(name).toLowerCase();
  const known = LIBRARY_BY_NAME.get(key);
  if (known) return known;
  const custom = customExerciseTypes[key];
  if (!custom || !GROUP_DEFAULT_MUSCLES[custom.group]) return null;
  const [primary, secondary] = GROUP_DEFAULT_MUSCLES[custom.group];
  return {
    name: canonicalExerciseName(name),
    group: custom.group,
    equipment: custom.equipment || "machine",
    primary,
    secondary,
    custom: true,
    desc: `Ejercicio añadido por ti (${(GROUP_LABELS[custom.group] || "").toLowerCase()}).`,
  };
}

/** ¿Esta en el catalogo de Cutfy? (los propios con tipo no cuentan). */
function isCatalogExercise(name) {
  return LIBRARY_BY_NAME.has(canonicalExerciseName(name).toLowerCase());
}

function musclesTech(ids) {
  return ids.map((m) => MUSCLES[m].tech).join(", ");
}

function musclesPlain(ids) {
  return [...new Set(ids.map((m) => MUSCLES[m].plain))].join(", ");
}

/** Caja "Estas entrenando..." para la pantalla de registrar series. */
function musclesBoxHtml(name) {
  const info = getExerciseInfo(name);
  if (!info) return "";
  return `
    <details class="muscles-box">
      <summary>🎯 Trabajas: <strong>${musclesPlain(info.primary)}</strong></summary>
      <p>${info.desc}</p>
      <div class="muscles-row"><span>Músculos principales</span>${musclesTech(info.primary)}</div>
      ${info.secondary.length ? `<div class="muscles-row"><span>También ayudan</span>${musclesTech(info.secondary)}</div>` : ""}
      <div class="muscles-row"><span>Para entendernos</span>${musclesPlain([...info.primary, ...info.secondary])}</div>
    </details>
  `;
}

// --- Peso de la barra / maquina ---------------------------------------------
// Siempre se apuntan SOLO los discos (o el numero de la pila/polea, o una
// mancuerna). El peso de la barra o del carro de la maquina lo suma la app:
//  - "standard": tiene un peso estandar (barra olimpica = 20 kg) que se
//    suma solo, salvo que la persona marque que la suya pesa otra cosa.
//  - "assumed": cambia de un gimnasio a otro (carro de la hack, prensa,
//    barra Z...), asi que se asume un peso tipico; si la de tu gimnasio
//    pesa otra cosa, se cambia.
//  - sin entrada: no hay nada que sumar (pila, polea, mancuernas...).
// Lo que cada uno marca se guarda en settings.equipmentBase[nombre] (kg) o,
// solo para hoy (p.ej. otro gimnasio), en settings.equipmentBaseToday.

const OLYMPIC_BAR_KG = 20;

const BASE_WEIGHTS = {
  "Press banca con barra": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Press banca pausado": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Press banca agarre cerrado": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Press inclinado con barra": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Press militar con barra": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Remo con barra": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Sentadilla con barra": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Sentadilla pausada": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Sentadilla frontal": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Peso muerto": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Peso muerto sumo": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Peso muerto rumano": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Buenos días": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Hip thrust con barra": { kind: "standard", kg: OLYMPIC_BAR_KG, label: "la barra olímpica" },
  "Sentadilla hack": { kind: "assumed", kg: 30, label: "el carro de la hack", typical: "suele estar entre 20 y 50 kg" },
  "Perfect squat": { kind: "assumed", kg: 25, label: "el carro de la perfect squat", typical: "suele estar entre 15 y 40 kg" },
  "Prensa de piernas": { kind: "assumed", kg: 50, label: "el carro de la prensa", typical: "suele estar entre 30 y 80 kg" },
  "Hip thrust en máquina": { kind: "assumed", kg: 20, label: "el brazo de la máquina", typical: "depende mucho del modelo" },
  "Curl con barra Z": { kind: "assumed", kg: 10, label: "la barra Z", typical: "suele estar entre 7 y 12 kg" },
  "Press francés": { kind: "assumed", kg: 10, label: "la barra Z", typical: "suele estar entre 7 y 12 kg" },
  "Curl en banco Scott": { kind: "assumed", kg: 10, label: "la barra Z", typical: "suele estar entre 7 y 12 kg" },
  "Peso muerto con trap bar": { kind: "assumed", kg: 25, label: "la trap bar", typical: "suele estar entre 20 y 30 kg" },
};

const BASE_BY_NAME = new Map(Object.entries(BASE_WEIGHTS).map(([n, b]) => [n.trim().toLowerCase(), b]));

function baseKey(name) {
  return canonicalExerciseName(name).toLowerCase();
}

function baseInfo(name) {
  return BASE_BY_NAME.get(baseKey(name)) || null;
}

/** Pesos de barra/maquina que valen hoy: los guardados para siempre y,
 * encima, los marcados solo para hoy. */
function equipmentBaseFor(settings) {
  const merged = { ...(settings?.equipmentBase || {}) };
  const today = settings?.equipmentBaseToday;
  if (today && today.date === todayISO()) Object.assign(merged, today.values || {});
  return merged;
}

/** Kg que se suman a lo apuntado: lo que haya marcado la persona; si no, el
 * estandar o el que se asume; si no hay barra ni carro, 0. */
function baseWeightFor(name, equipmentBase) {
  const key = baseKey(name);
  if (equipmentBase && typeof equipmentBase[key] === "number") return equipmentBase[key];
  return baseInfo(name)?.kg || 0;
}

const SIMPLE_WEIGHT_HINTS = {
  machine: "Apunta el número de la pila de la máquina (o los discos, si es de cargar).",
  barbell: "Apunta solo los discos.",
  dumbbell: "Apunta el peso de una mancuerna.",
  cable: "Apunta el número que marca la polea.",
  bodyweight: "Apunta solo el peso extra (lastre); 0 si es con tu cuerpo.",
  band: "Las gomas no tienen kg: apunta su nivel como peso (1 = la más suave).",
  kettlebell: "Apunta el peso de la kettlebell.",
};

/** "del carro" / "de la barra". */
function deLabel(label) {
  return label.startsWith("el ") ? `del ${label.slice(3)}` : `de ${label}`;
}

/** "se suma solo" / "se suma sola" segun el genero de lo que se suma. */
function sumaSolo(label) {
  return label.startsWith("la ") ? "sola" : "solo";
}

/** "la de tu gimnasio" / "el de tu gimnasio". */
function deTuGym(label) {
  return label.startsWith("la ") ? "la de tu gimnasio" : "el de tu gimnasio";
}

/** Aviso del peso de la barra/maquina: que peso se asume (el estandar o uno
 * tipico) con botones para cambiarlo o dar el OK. Sin barra ni carro, solo
 * como apuntar el peso. */
function weightHintInfo(name, equipmentBase) {
  const base = baseInfo(name);
  const custom = equipmentBase && typeof equipmentBase[baseKey(name)] === "number" ? equipmentBase[baseKey(name)] : null;
  const fmt = (kg) => fmtW(kg, false);
  if (base) {
    const why = base.kind === "standard" ? "el estándar" : base.typical;
    const text =
      custom !== null
        ? `Tienes marcado que ${base.label} pesa ${fmt(custom)} ${wUnit()} (se suma ${sumaSolo(base.label)} a los discos que apuntes).`
        : `Se asume que ${base.label} pesa ${fmt(base.kg)} ${wUnit()} (${why}) y se suma ${sumaSolo(base.label)} a los discos que apuntes. Si ${deTuGym(
            base.label
          )} pesa otra cosa, cámbialo; si está bien, pulsa OK.`;
    return { text, canSet: true, button: "Cambiar", ok: custom === null };
  }
  const info = getExerciseInfo(name);
  return {
    text: info ? SIMPLE_WEIGHT_HINTS[info.equipment] : "Apunta solo los discos (o el número de la pila / una mancuerna).",
    canSet: false,
  };
}

/** Zonas del cuerpo (Pecho, Espalda...) que trabaja una lista de ejercicios. */
function zonesForExercises(names) {
  const zones = new Set();
  for (const n of names) {
    const info = getExerciseInfo(n);
    if (info) info.primary.forEach((m) => zones.add(MUSCLES[m].zone));
  }
  return ZONE_ORDER.filter((z) => zones.has(z));
}

/** Que cambia al pasar del ejercicio actual a una alternativa. */
function alternativeDiff(current, alt) {
  if (!current) return "";
  const parts = [];
  const more = alt.primary.filter((m) => !current.primary.includes(m));
  const less = current.primary.filter((m) => !alt.primary.includes(m));
  if (more.length) parts.push(`Más énfasis en: ${musclesPlain(more).toLowerCase()}`);
  if (less.length) parts.push(`Menos: ${musclesPlain(less).toLowerCase()}`);
  if (alt.equipment !== current.equipment) {
    const eq = EQUIPMENT[alt.equipment];
    parts.push(`Con ${eq.label}: ${eq.trait}`);
  }
  if (!parts.length) parts.push("Trabaja prácticamente lo mismo; cambia la sensación y el ángulo");
  return parts.join(" · ");
}

function overlap(a, b) {
  if (!a.length || !b.length) return 0;
  const inter = a.filter((m) => b.includes(m)).length;
  return inter / new Set([...a, ...b]).size;
}

/** Cuanto encaja una alternativa con el programa de la rutina: lo que busca
 * el enfoque (gluteo, brazos...), barra para objetivos de fuerza, cardio
 * para acondicionamiento, y en casa lo que se puede hacer sin maquinas. */
const FOCUS_MUSCLES = {
  glutes: ["glutes", "glute_med"],
  arms: ["biceps", "brachialis", "triceps", "triceps_long"],
  shoulders_chest: ["side_delt", "front_delt", "rear_delt", "chest", "chest_upper"],
  back: ["lats", "upper_back"],
};

function programBonus(e, ctx) {
  let bonus = 0;
  if ((FOCUS_MUSCLES[ctx.focus] || []).some((m) => e.primary.includes(m))) bonus += 8;
  if ((ctx.goal === "strength" || ctx.goal === "powerbuilding") && e.equipment === "barbell") bonus += 8;
  if (ctx.goal === "conditioning" && e.primary.includes("cardio")) bonus += 8;
  if (ctx.place === "home") bonus += ["dumbbell", "bodyweight", "band", "kettlebell"].includes(e.equipment) ? 15 : -25;
  return bonus;
}

/** TODAS las alternativas posibles a un ejercicio (mismo tipo de movimiento
 * o que trabajen alguno de sus musculos principales), ordenadas de la que
 * mas se parece/mejor encaja a la que menos: mismo movimiento, mismos
 * musculos, mismo material, bonus segun el objetivo de la rutina y
 * penalizacion si ya esta en el dia. Al final, las guardadas a mano que no
 * estan en el catalogo. ctx: { goal, focus, place, dayNames }. */
function alternativesForExercise(exercise, ctx = {}) {
  const current = getExerciseInfo(exercise.name);
  const selfKey = canonicalExerciseName(exercise.name).toLowerCase();
  const inDay = new Set((ctx.dayNames || []).map((n) => n.trim().toLowerCase()));
  const bonus = (e) => programBonus(e, ctx);

  let ranked = [];
  if (current) {
    ranked = [...LIBRARY_BY_NAME.values()]
      .filter((e) => e.name.toLowerCase() !== selfKey)
      .filter((e) => e.group === current.group || e.primary.some((m) => current.primary.includes(m)))
      .map((e) => {
        const sameGroup = e.group === current.group;
        const alreadyInDay = inDay.has(e.name.toLowerCase());
        const score =
          (sameGroup ? 50 : 0) +
          30 * overlap(e.primary, current.primary) +
          10 * overlap(e.secondary, current.secondary) +
          (e.equipment === current.equipment ? 5 : 0) +
          bonus(e) -
          (alreadyInDay ? 40 : 0);
        return { ...e, sameGroup, alreadyInDay, score };
      })
      .sort((a, b) => b.score - a.score);
  }

  const known = new Set([selfKey, ...ranked.map((e) => e.name.toLowerCase())]);
  const custom = (exercise.alternatives || [])
    .filter((a) => !known.has(a.name.trim().toLowerCase()))
    .map((a) => getExerciseInfo(a.name) || { name: a.name, custom: true });

  return { current, ranked, custom };
}

window.getExerciseInfo = getExerciseInfo;
window.setCustomExerciseTypes = setCustomExerciseTypes;
window.isCatalogExercise = isCatalogExercise;
window.EQUIPMENT = EQUIPMENT;
window.canonicalExerciseName = canonicalExerciseName;
window.EXERCISE_RENAMES = EXERCISE_RENAMES;
window.musclesBoxHtml = musclesBoxHtml;
window.zonesForExercises = zonesForExercises;
window.alternativesForExercise = alternativesForExercise;
window.alternativeDiff = alternativeDiff;
window.GROUP_LABELS = GROUP_LABELS;
window.weightHintInfo = weightHintInfo;
window.baseWeightFor = baseWeightFor;
window.equipmentBaseFor = equipmentBaseFor;
window.baseInfo = baseInfo;
