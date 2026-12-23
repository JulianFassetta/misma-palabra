<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="marca/logo-oscuro.svg">
    <img src="marca/logo.svg" alt="Misma palabra" width="320">
  </picture>
</p>

<p align="center">Un juego de palabras para 2 a 4 personas: escriben una palabra a la vez y ganan cuando todas escriben la misma.</p>

## Cómo se juega

1. Cada jugador escribe una palabra cualquiera, sin ver las de los demás, y toca «Listo».
2. Cuando todos están listos, hay una cuenta regresiva de 3 segundos y se revelan todas las palabras juntas.
3. Si no coinciden, empieza otra ronda: ahora cada uno busca una palabra que conecte las que salieron. Si salieron «playa» y «nieve», alguien puede pensar en «vacaciones» y otro en «montaña».
4. Se repite hasta que todos escriben la misma palabra.

No hay turnos ni puntos: se gana en equipo, y cuantas menos rondas, mejor.

## Qué tiene

- **Salas**: cualquiera crea una sala y pasa el enlace (`/s/ABCD`) o el código de 4 letras. Varios grupos juegan a la vez, cada uno en la suya.
- **Tiempo real con WebSockets**. Si cerrás la pestaña o se corta la conexión, volvés a tu lugar al entrar de nuevo. Desde otro dispositivo, la pantalla de entrada ofrece los lugares desconectados.
- **Anfitrión**: quien crea la sala puede sacar a alguien o reiniciarla. Si se va, el rol pasa al siguiente jugador.
- Revelación de todas las palabras al mismo tiempo, con sonidos generados en el navegador y confeti al ganar.
- Mayúsculas, acentos y espacios de más no importan: «Playa», «playa» y «pláya» coinciden.
- Historial con lo que escribió cada uno en cada ronda.
- Comentarios de texto y notas de voz de hasta 30 segundos sobre cada intento.
- **«Para mí es lo mismo»**: si una ronda sale casi igual (como «cacho01» y «cacho»), los que jugaron pueden votar. Si todos están de acuerdo, cuenta como ganada.
- Espectadores: juegan hasta 4, y los demás pueden entrar a mirar y comentar.
- Las salas se borran solas después de 24 horas sin jugar.

Lo que viene está en el plan: app instalable (PWA), modo oscuro, revelación a pantalla completa, reacciones, que el público también adivine, y modos con tiempo y por parejas.

## Cómo está hecho

Todo corre en **Cloudflare Workers**, con el plan gratis. Cada sala es un **Durable Object**: un objeto con su propio estado y su propia base SQLite, al que se conectan por WebSocket todos los jugadores de esa sala. Guarda las palabras en secreto hasta la revelación y les avisa a todos al mismo tiempo. Entre mensajes la sala hiberna, así que no gasta nada mientras nadie escribe.

La página es **Svelte 5** con **TypeScript**, compilada con **Vite**, sin framework de rutas ni CSS de terceros.

| Carpeta o archivo         | Qué es                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/juego.ts`     | La lógica del juego, pura: sin APIs de Cloudflare ni del navegador, y con la hora recibida como parámetro. Es lo que prueban los tests.                  |
| `src/shared/protocolo.ts` | Los mensajes entre el navegador y la sala. El cliente y el servidor comparten los tipos.                                                                |
| `src/worker/index.ts`     | Las rutas: crear una sala, el WebSocket y las notas de voz.                                                                                             |
| `src/worker/sala.ts`      | El Durable Object de una sala.                                                                                                                          |
| `src/app/`                | La interfaz: componentes de Svelte, la conexión con reconexión automática, los sonidos y las notas de voz.                                              |
| `public/_headers`         | Encabezados de seguridad de la página.                                                                                                                  |
| `tests/`                  | Tests de la lógica del juego.                                                                                                                           |
| `marca/`                  | Logo e íconos en SVG, con el texto convertido a curvas.                                                                                                 |
| `prototipo/`              | La primera versión: un servidor en Node sin dependencias y una sola página. Ver [más abajo](#el-prototipo).                                             |

## Desarrollo

### Requisitos

- [Node.js](https://nodejs.org) 22 o superior (probado con Node 24).
- [pnpm](https://pnpm.io). Si no lo tenés, con Node viene Corepack: `corepack enable pnpm`.

No hace falta una cuenta de Cloudflare para desarrollar: las salas corren en tu compu con el mismo runtime que en producción.

### Comandos

```sh
pnpm install     # una vez
pnpm dev         # la página y las salas juntas, en http://localhost:5180
pnpm test        # tests de la lógica del juego
pnpm check       # tipos de la página, del Worker y de la configuración
pnpm preview     # la versión compilada, con los encabezados de producción, en http://localhost:5181
pnpm format      # formatea el código con Prettier
```

Las salas que creás en desarrollo quedan guardadas en `.wrangler/`. Para empezar de cero, borrá esa carpeta con el servidor apagado.

**Para probarlo solo**, abrí la misma sala en dos navegadores distintos, o en una ventana normal y otra de incógnito. Dos pestañas del mismo navegador comparten la identidad y son el mismo jugador.

### Publicar

Hace falta una cuenta gratis de Cloudflare, sin tarjeta. La primera vez, `npx wrangler login` abre el navegador para autorizar. Después:

```sh
pnpm run deploy
```

Corre los tests y la comprobación de tipos, compila y publica en `misma-palabra.<tu-cuenta>.workers.dev`.

## Seguridad y privacidad

- **No hay cuentas ni contraseñas.** Cualquiera que tenga el enlace de una sala puede entrar a jugar o a mirar.
- Al entrar, la sala te da un **token secreto** que queda en tu navegador y te identifica en esa sala. Nunca se manda a los demás.
- **Las palabras quedan en la sala** hasta la revelación: ningún navegador recibe la palabra de otro antes de tiempo.
- La sala valida todo lo que recibe: largos máximos, palabras repetidas, un límite de mensajes por conexión, y que solo el anfitrión pueda sacar gente o reiniciar.
- **Qué se guarda**: los nombres, las palabras, los comentarios y las notas de voz, en la base de cada sala. Todo se borra cuando la sala pasa 24 horas sin actividad. Las notas de voz se borran antes, al empezar otra partida, y solo las puede escuchar alguien que esté en la sala.
- No usa cookies ni analíticas. La tipografía y el confeti van dentro del proyecto, así que la página no carga nada de otros sitios. Una política de contenido (CSP) lo hace cumplir.

Si encontrás un problema de seguridad, avisá por privado desde **Security → Report a vulnerability**, en este repo, en lugar de abrir un issue público.

## El prototipo

En `prototipo/` está la primera versión, la que se jugaba con un túnel: `server.js` es un servidor en Node **sin dependencias** que lleva una sola partida, e `index.html` es toda la interfaz en un archivo. Cada navegador le consulta el estado varias veces por segundo.

Para levantarlo, en una terminal:

```sh
cd prototipo
node server.js
```

Abrí `http://localhost:3000`. Para usar otro puerto, definí `PORT` antes de arrancar (en PowerShell, `$env:PORT = 8080; node server.js`). La partida se guarda en `prototipo/estado.json` y se retoma si reiniciás el servidor, menos las notas de voz.

Para jugar por internet, con el servidor corriendo, abrí otra terminal en la misma carpeta y levantá un túnel rápido de Cloudflare, que no pide cuenta ([bajá `cloudflared`](https://github.com/cloudflare/cloudflared/releases)):

```sh
cloudflared tunnel --url http://localhost:3000
```

Imprime un enlace `https://….trycloudflare.com` que cambia cada vez. Tené en cuenta que el prototipo tiene **una sola sala**, que cualquiera que esté adentro puede reiniciarla, y que el túnel publica tu compu mientras está abierto: pasá el enlace solo a quienes van a jugar y cerralo con `Ctrl + C` cuando terminen. Además, la página carga la tipografía desde Google Fonts y el confeti desde jsDelivr.

## Créditos

- Tipografía [Archivo](https://fonts.google.com/specimen/Archivo), con licencia SIL Open Font License, a través de [Fontsource](https://fontsource.org).
- Confeti con [canvas-confetti](https://github.com/catdad/canvas-confetti).
