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

## Estado del proyecto

Hoy el repo tiene un **prototipo que funciona**: una persona levanta el servidor en su compu y le pasa el enlace a los demás. El objetivo es convertirlo en una web pública y gratuita, que se juegue desde el celular sin que ninguna compu tenga que quedar prendida.

Lo que viene:

- **Salas**: crear una sala, pasar el enlace por WhatsApp y que varios grupos jueguen a la vez.
- **Tiempo real con WebSockets**, y volver a tu lugar si cerrás la pestaña.
- **App instalable** (PWA) y modo oscuro.
- **Más juego**: revelación a pantalla completa, reacciones, que el público también adivine, y modos con tiempo y por parejas.
- **Stack nuevo**: Cloudflare Workers con Durable Objects (uno por sala), Svelte 5, Vite y TypeScript.

## Qué tiene el prototipo

- Revelación de todas las palabras al mismo tiempo, con sonidos generados en el navegador y confeti al ganar.
- Mayúsculas, acentos y espacios de más no importan: «Playa», «playa» y «pláya» coinciden.
- Historial con lo que escribió cada uno en cada ronda.
- Comentarios de texto y notas de voz de hasta 30 segundos sobre cada intento.
- **«Para mí es lo mismo»**: si una ronda sale casi igual (como «cacho01» y «cacho»), los que jugaron pueden votar. Si todos están de acuerdo, cuenta como ganada.
- Espectadores: juegan hasta 4, y los demás pueden entrar a mirar y comentar.
- La partida se guarda en disco y se retoma si se reinicia el servidor.

## Cómo está hecho

| Archivo      | Qué es                                                                                |
| ------------ | ------------------------------------------------------------------------------------- |
| `server.js`  | Servidor en Node **sin dependencias**. Lleva la partida y sirve la página.            |
| `index.html` | Toda la interfaz en un solo archivo: HTML, CSS y JavaScript, sin frameworks ni build. |
| `marca/`     | Logo e íconos en SVG, con el texto convertido a curvas.                               |

Cada navegador le consulta el estado de la partida al servidor varias veces por segundo. Es simple y alcanza para un grupo de amigos; la versión pública lo reemplaza por WebSockets.

## Jugarlo en tu compu

### Requisitos

- [Node.js](https://nodejs.org) 18 o superior (probado con Node 24). Comprobalo con `node --version`.
- Internet en los navegadores de los jugadores: la tipografía y el confeti vienen de CDNs. Sin internet el juego anda igual, pero con la fuente del sistema y sin confeti.

No hay que instalar paquetes: no hay `npm install`.

### Levantar el servidor

Bajá el repo (botón **Code** de GitHub) y, en una terminal dentro de la carpeta, corré:

```sh
node server.js
```

Abrí `http://localhost:3000` en el navegador. Para usar otro puerto, definí la variable `PORT` antes de arrancar. En PowerShell:

```powershell
$env:PORT = 8080; node server.js
```

La terminal tiene que quedar abierta: si la cerrás, se corta el juego. Para apagarlo, `Ctrl + C`.

### Probarlo solo

Cada pestaña es un jugador distinto. Abrí `http://localhost:3000` en dos pestañas nuevas y entrá con un nombre distinto en cada una. No uses «Duplicar pestaña»: copia la identidad y serías el mismo jugador. Escribí la misma palabra en las dos, tocá «Listo» y sale la cuenta regresiva.

### Jugar con otros

**En la misma red Wi-Fi.** Buscá la IP local de tu compu (en Windows, con `ipconfig`: es la «Dirección IPv4») y pasá `http://<esa IP>:3000`. Si Windows pregunta por el firewall la primera vez, permití el acceso solo en **redes privadas**. Como esa dirección no es https, el navegador no deja grabar notas de voz ni usar el botón «Copiar enlace». El resto anda bien.

**Por internet.** Con un túnel rápido de Cloudflare, que no pide cuenta. Bajá `cloudflared` desde [sus releases oficiales](https://github.com/cloudflare/cloudflared/releases) y, con el servidor corriendo, abrí otra terminal:

```sh
cloudflared tunnel --url http://localhost:3000
```

En Windows, si dejaste el ejecutable en la carpeta del juego, es `.\cloudflared.exe tunnel --url http://localhost:3000`. Si cambiaste el puerto, cambialo también acá.

A los pocos segundos imprime un enlace `https://….trycloudflare.com`: ese es el que pasás. Tené en cuenta que:

- El enlace cambia cada vez que levantás el túnel.
- Puede tardar medio minuto en abrir, hasta que el dominio se propaga.
- Es https, así que funcionan las notas de voz y el botón de copiar.
- Es un servicio de prueba: Cloudflare no garantiza que siga arriba. Alcanza para jugar entre amigos.

### Para tener en cuenta

- **Hay una sola sala.** Todos los que entran al enlace caen en la misma partida.
- **Cerrar la pestaña es perder tu lugar.** Al volver entrás como alguien nuevo; tu jugador anterior queda desconectado y su lugar se libera solo al minuto.
- Si alguien entra a jugar cuando no hay ningún jugador conectado, empieza una partida nueva.
- **Para desarrollar:** el servidor lee `index.html` en cada carga, así que si lo editás alcanza con recargar el navegador. Si editás `server.js`, reinicialo: la partida se retoma sola, menos las notas de voz.

## Seguridad y privacidad

El prototipo está pensado para jugar con gente de confianza:

- **No tiene cuentas ni contraseñas.** Cualquiera que tenga el enlace puede entrar a la sala, y cualquiera que esté adentro puede reiniciarla.
- **El túnel publica tu servidor en internet** mientras está abierto. Pasá el enlace solo a quienes van a jugar, y cerrá el túnel (`Ctrl + C`) cuando terminen.
- **Los datos quedan en tu compu.** Los nombres, las palabras y los comentarios se guardan en `estado.json`, dentro de la carpeta del juego, y las notas de voz solo en memoria. Ese archivo está en el `.gitignore` para que nunca se suba al repo, y se puede borrar con el servidor apagado.
- No usa cookies ni analíticas. La página sí carga la tipografía desde Google Fonts y el confeti desde jsDelivr.

La versión pública va a sumar una identidad secreta por sala, un anfitrión que modera, validaciones y límites en el servidor, y encabezados de seguridad.

Si encontrás un problema de seguridad, avisá por privado desde **Security → Report a vulnerability**, en este repo, en lugar de abrir un issue público.

## Problemas comunes

**`Error: listen EADDRINUSE`**: el puerto ya está en uso, seguramente por otra copia del servidor. Cerrala o usá otro puerto con `PORT`.

**«node» no se reconoce como comando**: instalá Node.js LTS y abrí una terminal nueva.

**El enlace de trycloudflare no abre**: esperá medio minuto y recargá. Fijate que el servidor siga corriendo en la otra terminal.

**«La partida está llena»**: ya hay 4 jugadores conectados. Entrá con «Solo mirar».

**«Este navegador no permite grabar audio»**: estás en una dirección http que no es `localhost`. Usá el enlace https del túnel.

**«No se pudo usar el micrófono»**: el navegador bloqueó el permiso. Habilitalo desde el candado de la barra de direcciones.

## Créditos

- Tipografía [Archivo](https://fonts.google.com/specimen/Archivo), con licencia SIL Open Font License.
- Confeti con [canvas-confetti](https://github.com/catdad/canvas-confetti).
