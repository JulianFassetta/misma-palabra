# Misma palabra: cómo levantarlo

Juego para 2 a 4 personas: cada una escribe una palabra al mismo tiempo y ganan cuando todas escriben la misma. No hay que instalar nada aparte de Node.

| Archivo | Qué es |
|---|---|
| `server.js` | Servidor Node **sin dependencias**. Lleva la partida y sirve la página. |
| `index.html` | Toda la interfaz: HTML, CSS y JS en un solo archivo. |
| `estado.json` | Lo crea el servidor solo: la partida guardada, para retomarla si se reinicia. Se puede borrar con el servidor apagado. |
| `cloudflared.exe` | Cliente de Cloudflare para publicar el servidor local con un enlace https temporal. |
| `marca/` | Logo, símbolo e íconos en SVG. |
| `PLAN.md` | El plan para pasarlo a una web pública, con las próximas mejoras. |

## Requisitos

- **Node.js 18 o superior** (probado con Node 24.14). Comprobalo con `node --version`. Si no lo tenés, bajá la versión LTS de https://nodejs.org.
- Internet en los navegadores de los jugadores: la tipografía (Google Fonts) y el confeti (jsDelivr) vienen de CDNs. Sin internet el juego anda igual, pero con la fuente del sistema y sin confeti.
- `cloudflared.exe` solo hace falta para jugar con gente que no está en tu red.

## 1. Levantar el servidor

En una terminal (PowerShell):

```powershell
cd C:\Dev\jueguitos\misma-palabra
node server.js
```

Tiene que aparecer `Mismo Tiempo en http://localhost:3000`. Abrí esa dirección en el navegador.

Para usar otro puerto:

```powershell
$env:PORT = 8080; node server.js
```

Dejá esa terminal abierta. Si la cerrás, se corta el juego.

## 2. Compartirlo

### Con gente en cualquier lado (túnel de Cloudflare)

En **otra** terminal, con el servidor ya corriendo:

```powershell
cd C:\Dev\jueguitos\misma-palabra
.\cloudflared.exe tunnel --url http://localhost:3000
```

A los pocos segundos imprime un recuadro con un enlace como `https://palabra-palabra-palabra.trycloudflare.com`. Ese es el que pasás. Si cambiaste el puerto, cambialo también en este comando.

- No necesita cuenta de Cloudflare.
- El enlace **cambia cada vez** que levantás el túnel.
- Durante los primeros 20 o 30 segundos puede no abrir porque el dominio todavía no se propagó. Esperá y recargá.
- Es https, así que funcionan las notas de voz y el botón de copiar enlace.
- Es un túnel de prueba: Cloudflare no garantiza que siga arriba y limita la cantidad de pedidos simultáneos. Alcanza para jugar entre amigos. Para algo público, mirá [`PLAN.md`](PLAN.md).

### Con gente en la misma red Wi-Fi

1. Buscá la IP de tu compu con `ipconfig` (la "Dirección IPv4", por ejemplo `192.168.0.23`).
2. Los demás abren `http://192.168.0.23:3000`.
3. Si Windows pregunta por el firewall la primera vez que corrés Node, permití el acceso en **redes privadas**.

Ojo: como esa dirección no es https, el navegador **no deja grabar audio** y el botón "Copiar enlace" no funciona. El resto del juego anda bien. Si querés notas de voz, usá el túnel.

## 3. Probarlo solo

Cada pestaña es un jugador distinto, porque la identidad se guarda en `sessionStorage`, que es por pestaña:

1. Abrí `http://localhost:3000` y entrá como "Ana".
2. Abrí **una pestaña nueva**, pegá la misma dirección y entrá con otro nombre. No uses "Duplicar pestaña": copia la identidad y serías el mismo jugador.
3. Escribí la misma palabra en las dos y tocá "Listo". Sale la cuenta regresiva y después el confeti.

Para chequear que el servidor responde sin abrir el navegador:

```powershell
curl.exe http://localhost:3000/state
```

## 4. Apagar

`Ctrl + C` en cada terminal.

## Cosas que conviene saber

- **Hay una sola sala.** Todos los que entran al enlace caen en la misma partida. Juegan hasta 4; los demás pueden entrar a mirar y comentar.
- **La partida sobrevive a los reinicios.** El servidor la guarda en `estado.json` cada vez que cambia y la retoma al arrancar: jugadores, palabras listas, historial, comentarios de texto y votos. Lo único que se pierde son las **notas de voz**, que viven solo en memoria.
- **"Para mí es lo mismo".** Cuando una ronda sale distinta (por ejemplo `cacho01` y `cacho`), aparece ese botón abajo del resultado. Si todos los que jugaron esa ronda lo tocan, cuenta como ganada (en el historial sale `≈`). El voto se puede retirar, y se anula si arranca la ronda siguiente. Los espectadores no votan.
- **Cerrar la pestaña es perder tu lugar.** Al volver entrás como alguien nuevo. Tu jugador anterior queda "desconectado" y el lugar se libera solo a los 60 segundos.
- **"Reiniciar sala"** (abajo de todo) saca a todos y empieza de cero. Lo puede tocar cualquiera.
- Si alguien entra a jugar cuando no hay ningún jugador conectado, empieza una partida nueva.
- Las notas de voz duran hasta 30 segundos y quedan en la RAM del servidor, con un tope de 100 MB por partida. Se borran cuando empieza otra partida.
- **Para desarrollar:** el servidor lee `index.html` del disco en cada carga, así que si lo editás alcanza con recargar el navegador. Si editás `server.js`, reiniciá el servidor: la partida en curso se retoma desde `estado.json`, así que se puede hacer con gente jugando (solo se cortan unos segundos y se pierden las notas de voz).

## Problemas comunes

**`Error: listen EADDRINUSE :::3000`**: ya hay algo usando el puerto 3000, seguramente otra copia del servidor. Cerrala o usá otro puerto con `$env:PORT`. Para cerrar lo que ocupa el puerto:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess }
```

**"node" no se reconoce como comando**: instalá Node.js LTS y abrí una terminal nueva.

**El enlace de trycloudflare no abre**: esperá medio minuto y recargá. Fijate que el servidor siga corriendo en la otra terminal.

**"La partida está llena"**: ya hay 4 jugadores conectados. Entrá con "Solo mirar" o tocá "Reiniciar sala".

**"Este navegador no permite grabar audio"**: estás en una dirección http que no es `localhost`. Usá el enlace https del túnel.

**"No se pudo usar el micrófono"**: el navegador bloqueó el permiso. Habilitalo desde el candado de la barra de direcciones.
