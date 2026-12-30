'use strict';

/* Conexión entre celulares: un canal en vivo por partida (Supabase Realtime, solo mensajes).
   No se crea ninguna tabla ni se guarda nada en el servidor: la partida vive en los
   dispositivos conectados, que se la pasan entre ellos. */

const SERVIDOR = 'vjruwbiuczzsalugnufu.supabase.co';
const CLAVE_PUBLICA = 'sb_publishable_oBEzOzTsNn5K7GpHS-_tyQ_gcxeMGws';
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin O, 0, I, 1 ni L, que se confunden

const alAzar = (largo) => Array.from(crypto.getRandomValues(new Uint32Array(largo)), (n) => LETRAS[n % LETRAS.length]).join('');
const limpiarCodigo = (texto) => [...texto.toUpperCase()].filter((l) => LETRAS.includes(l)).join('').slice(0, 6);

function abrirCanal(codigo, { alEntrar, alMensaje, alCortarse }) {
  const tema = `realtime:contrarreloj-${codigo}`;
  let ws; let n = 0; let latido; let sinRespuesta = false; let espera = 500; let reintento; let cerrado = false; let adentro = false;

  const mandar = (topic, event, payload) => {
    if (ws?.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ topic, event, payload, ref: String(++n), join_ref: '1' }));
  };
  function conectar() {
    clearTimeout(reintento);
    n = 0; adentro = false; sinRespuesta = false;
    const este = new WebSocket(`wss://${SERVIDOR}/realtime/v1/websocket?apikey=${CLAVE_PUBLICA}&vsn=1.0.0`);
    ws = este;
    este.onopen = () => {
      mandar(tema, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { enabled: false }, postgres_changes: [], private: false } });
      clearInterval(latido);
      latido = setInterval(() => {
        if (sinRespuesta) { soltar(este); return; }
        sinRespuesta = true;
        mandar('phoenix', 'heartbeat', {});
      }, 15000);
    };
    este.onmessage = ({ data }) => {
      if (este !== ws) return;
      const m = JSON.parse(data);
      sinRespuesta = false;
      if (m.topic !== tema) return;
      if (m.event === 'phx_reply' && !adentro) {
        if (m.payload.status !== 'ok') { soltar(este); return; }
        adentro = true; espera = 500; alEntrar();
      } else if (m.event === 'broadcast') {
        alMensaje(m.payload.event, m.payload.payload);
      } else if (m.event === 'phx_error' || m.event === 'phx_close') {
        soltar(este);
      }
    };
    este.onclose = () => soltar(este);
  }
  // Un celular que cambió de red puede tardar en avisar que se cortó: no se espera al cierre.
  function soltar(este) {
    if (este !== ws) return;
    ws = null; adentro = false;
    clearInterval(latido);
    este.close();
    if (cerrado) return;
    alCortarse();
    reintento = setTimeout(conectar, espera);
    espera = Math.min(espera * 2, 8000);
  }
  conectar();
  return {
    enviar: (tipo, datos) => { if (adentro) mandar(tema, 'broadcast', { type: 'broadcast', event: tipo, payload: datos }); },
    // Al volver a la pantalla el sistema pudo haber cortado la conexión sin avisar.
    revisar: () => { if (!ws) { espera = 500; conectar(); } else if (adentro) { sinRespuesta = true; mandar('phoenix', 'heartbeat', {}); const este = ws; setTimeout(() => { if (sinRespuesta) soltar(este); }, 2500); } },
    cerrar: () => { cerrado = true; clearTimeout(reintento); clearInterval(latido); const este = ws; ws = null; este?.close(); },
  };
}

/* Código QR versión 3, corrección L, máscara 0: hasta 53 caracteres, alcanza para el link de la partida. */
function codigoQR(texto) {
  const bytes = [...new TextEncoder().encode(texto)];
  if (bytes.length > 53) return null;
  const bits = [];
  const poner = (valor, largo) => { for (let i = largo - 1; i >= 0; i--) bits.push((valor >> i) & 1); };
  poner(4, 4); poner(bytes.length, 8); bytes.forEach((b) => poner(b, 8));
  for (let i = 0; i < 4 && bits.length < 440; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const datos = [];
  for (let i = 0; i < bits.length; i += 8) datos.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let relleno = 0xec; datos.length < 55; relleno ^= 0xfd) datos.push(relleno);

  // Reed-Solomon sobre GF(256), 15 bytes de corrección
  const exp = []; const log = [];
  for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  const por = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);
  let gen = [1];
  for (let i = 0; i < 15; i++) {
    const sig = Array(gen.length + 1).fill(0);
    gen.forEach((g, k) => { sig[k] ^= g; sig[k + 1] ^= por(g, exp[i]); });
    gen = sig;
  }
  const resto = [...datos, ...Array(15).fill(0)];
  for (let i = 0; i < 55; i++) { const f = resto[i]; gen.forEach((g, k) => { resto[i + k] ^= por(g, f); }); }
  const todo = [...datos, ...resto.slice(55)].flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1));

  const N = 29;
  const m = Array.from({ length: N }, () => Array(N).fill(null));
  const buscador = (fy, fx) => {
    for (let y = -1; y < 8; y++) for (let x = -1; x < 8; x++) {
      if (m[fy + y]?.[fx + x] === undefined) continue;
      const borde = Math.max(Math.abs(y - 3), Math.abs(x - 3));
      m[fy + y][fx + x] = borde <= 1 || borde === 3 ? 1 : 0;
    }
  };
  buscador(0, 0); buscador(0, N - 7); buscador(N - 7, 0);
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) m[22 + y][22 + x] = Math.max(Math.abs(y), Math.abs(x)) === 1 ? 0 : 1;
  for (let i = 8; i < N - 8; i++) { m[6][i] ??= (i + 1) % 2; m[i][6] ??= (i + 1) % 2; }
  m[N - 8][8] = 1;
  const formato = [...'111011111000100'].map(Number);
  formato.forEach((b, i) => {
    if (i < 6) m[8][i] = b; else if (i < 8) m[8][i + 1] = b; else if (i === 8) m[7][8] = b; else m[14 - i][8] = b;
    if (i < 7) m[N - 1 - i][8] = b; else m[8][N - 15 + i] = b;
  });
  let k = 0;
  for (let col = N - 1, sube = true; col > 0; col -= 2, sube = !sube) {
    if (col === 6) col--;
    for (let paso = 0; paso < N; paso++) {
      const y = sube ? N - 1 - paso : paso;
      for (const x of [col, col - 1]) if (m[y][x] === null) m[y][x] = (todo[k++] ?? 0) ^ ((y + x) % 2 === 0 ? 1 : 0);
    }
  }
  return m;
}
