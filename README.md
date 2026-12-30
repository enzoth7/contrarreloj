# Contrarreloj

Juego de mesa para equipos: una persona describe cinco palabras sin decirlas y su equipo las tiene que adivinar antes de que se acabe el tiempo. Trae 260 cartas de dos caras (2.600 palabras) de cultura general con mirada uruguaya.

## Jugar en la computadora

Doble clic en `Jugar.bat` (necesita [Node.js](https://nodejs.org)). La ventana muestra también la dirección para entrar desde un celular en el mismo wifi.

## Publicar en Vercel

Es un sitio estático, sin compilación ni dependencias. Al importar el repositorio:

- Framework Preset: **Other**
- Build Command, Output Directory e Install Command: vacíos
- Sin variables de entorno

## Cambiar las cartas

Están todas en `cartas.json`. Cada carta necesita un `id` que no se repita y cinco palabras por cara:

```json
{ "id": 261,
  "azul": ["Uno", "Dos", "Tres", "Cuatro", "Cinco"],
  "amarilla": ["Seis", "Siete", "Ocho", "Nueve", "Diez"] }
```

Si algo queda mal escrito, el juego lo avisa en pantalla con el número de carta.
