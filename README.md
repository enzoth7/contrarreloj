# Contrarreloj, El Impostor y Yo Nunca Nunca: juegos para jugar por llamada o en grupo

**[Jugar ahora: juegocontrarreloj.vercel.app](https://juegocontrarreloj.vercel.app/)**

[![Contrarreloj, juego de palabras por equipos](compartir.png)](https://juegocontrarreloj.vercel.app/)

Tres juegos gratis que se juegan desde el navegador, sin registrarse:

- **[Contrarreloj](https://juegocontrarreloj.vercel.app/contrarreloj)**: de a dos por llamada o por equipos, a describir palabras contra el tiempo.
- **[El Impostor](https://juegocontrarreloj.vercel.app/impostor)**: todos reciben la misma palabra menos uno, que solo tiene una pista.
- **[Yo Nunca Nunca](https://juegocontrarreloj.vercel.app/yo-nunca)**: sale una frase, cada uno contesta en secreto si lo hizo y después se muestra quiénes sí.

## Contrarreloj

Juego uruguayo para adivinar palabras en equipo: una persona describe cinco palabras sin decirlas y su equipo las tiene que adivinar antes de que se acabe el tiempo. Es gratis, se juega desde el navegador, con una sola pantalla o con un celular por persona, y no pide registro.

### Qué trae

- 260 cartas de dos caras, 2.600 palabras en español sin repetir.
- Cultura general con mirada uruguaya: países, fechas, famosos, deportistas, músicos, historia, cine, lugares, comidas y dichos.
- Tablero de 35 casillas, dado y fichas para 2 a 6 equipos.
- Tiempo por turno a elección, con sirena y luces en los últimos 5 segundos.
- Partidas con varios celulares: se crea una, se comparte el código de 6 letras y números y cada persona entra a su equipo.
- HTML, CSS y JavaScript sin dependencias. Las cartas están en un archivo JSON.

### Cómo se juega

1. Se tira el dado: el 0, 1 o 2 que salga se resta de los aciertos del turno.
2. El color de la casilla define qué cara de la carta toca, la azul o la amarilla.
3. Quien describe no puede decir la palabra, ni una parte, ni traducirla. Si la dice, termina el turno y la ficha retrocede una casilla.
4. La ficha avanza una casilla por acierto. Gana el primer equipo que llega a la meta.

### De a dos, por llamada

1. Una persona toca **Jugar de a dos por llamada**, pone su nombre y le pasa el link a la otra.
2. Se llaman. Una ve la carta y describe, la otra adivina. En cada turno cambian.
3. Avanza la ficha de quien adivina. Si quien describe dice la palabra, retrocede la suya.

Si alguien pierde la partida, vuelve a entrar con el código y el mismo nombre.

### Con varios celulares

1. Una persona toca **Crear partida**, pone su nombre y elige equipo.
2. El resto toca **Unirse a la partida** y escribe el código, o entra con el link o el QR.
3. Con gente en dos equipos ya se puede empezar. Quien describe ve la carta, su equipo ve solo el reloj y los rivales ven la carta para controlar.

Los celulares se comunican por un canal en vivo de Supabase Realtime. No hay tablas ni cuentas: la partida vive en los dispositivos conectados y no se guarda en ningún servidor. La conexión está en `online.js`, lo que comparten los tres juegos en `comun.js`, los roles y la sala de Contrarreloj en `sala.js`.

## El Impostor

Hacen falta 3 personas o más, cada una con su celular. Funciona mejor de 5 en adelante.

1. Una persona crea la partida y comparte el código, el link o el QR.
2. Cada uno toca su carta y ve la palabra. Una persona al azar es el impostor y ve solo una pista.
3. Por turno, cada uno dice en voz alta una palabra relacionada. Después votan a quién echar.
4. Si hay empate se vota de nuevo entre los empatados; si empatan otra vez, no sale nadie.
5. Gana el grupo si echa al impostor. Gana el impostor si llega a los últimos dos.

Las 347 palabras están en `impostor.json`, cada una con su pista, y la lógica en `impostor.js`:

```json
{ "palabra": "Jaime Roos", "pista": "Murga" }
```

## Yo Nunca Nunca

Desde dos personas, cada una con su celular, o todas con una sola pantalla leyendo en voz alta.

1. Se eligen los mazos: clásicas, previa, vida personal y picantes. Las picantes son para mayores de 18 y vienen apagadas.
2. Cada persona contesta "Yo sí" o "Yo nunca" sin que el resto lo vea.
3. Cuando contestan todas se muestra quiénes lo hicieron. El resumen dice cuántas hizo cada una y en cuántas contestaron igual.

Son 240 frases, 60 por mazo, en `yo-nunca.json`. La lógica está en `yo-nunca.js`. Para sumar frases, agregalas al final del mazo: van en pasado y sin el "Yo nunca nunca".

## Jugar en la computadora

Doble clic en `Jugar.bat` (necesita [Node.js](https://nodejs.org)). La ventana muestra también la dirección para entrar desde un celular en el mismo wifi.

## Publicar en Vercel

Es un sitio estático, sin compilación ni dependencias. Al importar el repositorio:

- Framework Preset: **Other**
- Build Command, Output Directory e Install Command: vacíos
- Sin variables de entorno

Las visitas se cuentan con Vercel Analytics, sin cookies y sin mandar el código de la partida. Solo funciona en la web publicada: jugando en la computadora no se mide nada. Se activa en la pestaña Analytics del proyecto.

Si cambia el dominio, hay que actualizarlo en `index.html`, `contrarreloj.html`, `impostor.html`, `yo-nunca.html`, `robots.txt` y `sitemap.xml`.

## Cambiar las cartas de Contrarreloj

Están todas en `cartas.json`. Cada carta necesita un `id` que no se repita y cinco palabras por cara:

```json
{ "id": 261,
  "azul": ["Uno", "Dos", "Tres", "Cuatro", "Cinco"],
  "amarilla": ["Seis", "Siete", "Ocho", "Nueve", "Diez"] }
```

Si algo queda mal escrito, el juego lo avisa en pantalla con el número de carta.

## Aclaración

Contrarreloj es una versión digital independiente, inspirada en los juegos de mesa de describir palabras contra el reloj, con cartas propias. No tiene relación con las marcas que los venden.
