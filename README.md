# Cutfy 💪

App para apuntar tus entrenos de gimnasio desde el móvil: tu rutina, tus series y cómo vas progresando. Es una web que se instala en el móvil como una app (PWA), funciona sin internet y tus datos se quedan en tu móvil.

👉 **Pruébala:** https://cutfy.aferre2003.workers.dev/ (en el móvil: «Añadir a pantalla de inicio»).

## Cómo se ha hecho

Cutfy está **hecha con IA (_vibecoding_)**: el código lo ha escrito Claude, el asistente de Anthropic, a partir de lo que yo le iba pidiendo. Es mi primera app y ha crecido **poco a poco**: empezó siendo un sitio donde apuntar series y cada versión le ha añadido algo que echaba en falta en mis entrenos. Ya lleva más de 90 cambios publicados.

Que esté hecha con IA no quiere decir que esté hecha sin cuidado. Cada cambio trae sus pruebas automáticas, que se van sumando (ya son más de 200), y no se publica nada si alguna falla. Aun así, es un proyecto personal y puede tener fallos: si encuentras uno, abre un _issue_.

## Qué hace

- **Rutina:** combinaciones de días (PPL, torso-pierna…), una semana que empieza el día que tú elijas y una rutina que se adapta a los días que vayas a entrenar esa semana. Se puede importar y exportar en texto o Excel.
- **Entrenar:** apuntas cada serie con su peso y repeticiones, o por tiempo con cronómetro. La app te dice cuánto te toca hoy según lo que hiciste la última vez y lleva el descanso entre series.
- **Progreso:** fuerza estimada, récords, gráficas y calendario.
- **Con amigos (opcional):** ligas mensuales y grupos de entreno con calendario compartido.
- **Comida y peso corporal.**
- **Sin conexión:** abre al momento con lo guardado en el móvil, aunque no haya cobertura en el gym o el servidor esté bloqueado. Durante los partidos de fútbol, en España se bloquean direcciones de Cloudflare.

## Privacidad

Los entrenos son datos de salud, así que **se quedan en tu móvil** (IndexedDB). No hay cuentas, ni email, ni contraseña. Solo salen del móvil si tú usas las ligas, los grupos o la copia en la nube, y la copia en la nube va cifrada en el propio móvil antes de enviarse.

## Por dentro

- **App:** HTML, CSS y JavaScript sin frameworks ni bundler. Los scripts se cargan en el orden de `index.html`.
- **Datos:** IndexedDB, a través del envoltorio de `js/db.js`.
- **Sin conexión:** un service worker (`service-worker.js`) guarda una copia de la app.
- **Servidor:** un [Cloudflare Worker](https://developers.cloudflare.com/workers/) (`worker/index.js`) con base de datos D1. Solo se usa para ligas, grupos, códigos de rutina, copia cifrada y avisos push.
- **Despliegue:** cada push a `main` se publica solo con Cloudflare Workers Builds (`wrangler.jsonc`).

Para probarla en tu ordenador vale cualquier servidor de archivos estáticos en la carpeta del proyecto. Las ligas, los grupos y la copia en la nube necesitan el Worker (`npx wrangler dev`).

## Licencia

[GNU AGPL v3](LICENSE): puedes usar, estudiar, cambiar y compartir el código. Si publicas una versión modificada, aunque sea solo como web, tienes que publicar también su código con esta misma licencia.

El nombre, el logo y la mascota (un yorkie) son de Cutfy: si haces tu propia versión, ponle otro nombre y otro aspecto.
