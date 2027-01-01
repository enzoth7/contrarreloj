'use strict';

const JUEGO = { id: 'contrarreloj', nombre: 'Contrarreloj', parametro: 'sala' };
const ALARMA = 5; // segundos finales con sirena y luces
const CASILLAS = 35;
const META = CASILLAS + 1;
const FICHAS = [
  { id: 'rojo', color: '#e5322d' }, { id: 'verde', color: '#1fa35b' }, { id: 'amarillo', color: '#ffe14a' },
  { id: 'violeta', color: '#8a55d9' }, { id: 'azul', color: '#3d63ff' }, { id: 'blanco', color: '#ffffff' },
];
const NOMBRES = ['Los Teros', 'Las Mulitas', 'Los Ñandúes', 'Los Carpinchos', 'Las Cotorras', 'Los Horneros'];
const DADO = [0, 0, 1, 1, 2, 2];

const calmo = matchMedia('(prefers-reduced-motion: reduce)');
const angosto = matchMedia('(max-width: 820px)');
const colorDe = (pos) => (pos % 2 ? 'amarilla' : 'azul');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/* ---------- Estado, guardado en este dispositivo ---------- */

function guardar() {
  if (enLinea()) { compartir(); return; }
  anotar('contrarreloj.partida', e);
  anotar('contrarreloj.usadas', usadas);
}

const nueva = () => ({
  fase: 'inicio', turno: 0, segundos: 30, usarDado: true, sonido: true,
  equipos: [0, 1].map((i) => ({ nombre: NOMBRES[i], ficha: FICHAS[i].id, pos: 0 })),
  dado: null, carta: null, marcas: [], falta: false,
  duo: false, total: 0, // de a dos: cada persona es una ficha; total son las palabras que adivinaron entre los dos
});
let e = { ...nueva(), ...leer('contrarreloj.partida', {}) };
let usadas = { azul: [], amarilla: [], ...leer('contrarreloj.usadas', {}) };
let cartas = [];

const equipo = () => e.equipos[e.turno];
const nombreTurno = () => (!e.duo ? equipo().nombre : adivinoYo() ? 'Adivinás vos' : `Adivina ${equipo().nombre}`);
const ficha = (eq) => FICHAS.find((f) => f.id === eq.ficha) || FICHAS[0];
const palabras = () => cartas.find((c) => c.id === e.carta.id)[e.carta.cara];

/* ---------- Cartas ---------- */

async function cargarCartas() {
  if (location.protocol === 'file:') throw new Error('Abrí el juego con el archivo Jugar.bat, no con doble clic en index.html.');
  const res = await fetch('cartas.json');
  if (!res.ok) throw new Error('No se encontró cartas.json en la carpeta del juego.');
  let datos;
  try { datos = JSON.parse(await res.text()); } catch (error) {
    throw new Error(`cartas.json tiene un error de escritura, casi siempre una coma o una comilla. Detalle: ${error.message}`);
  }
  if (!Array.isArray(datos.cartas) || !datos.cartas.length) throw new Error('cartas.json no tiene ninguna carta.');
  const ids = new Set();
  for (const c of datos.cartas) {
    if (ids.has(c.id)) throw new Error(`En cartas.json hay dos cartas con el id ${c.id}.`);
    ids.add(c.id);
    for (const cara of ['azul', 'amarilla']) {
      if (!Array.isArray(c[cara]) || c[cara].length !== 5) throw new Error(`La carta ${c.id} de cartas.json tiene que tener 5 palabras en la cara ${cara}.`);
    }
  }
  return datos.cartas;
}

const sinSalir = (cara) => cartas.filter((c) => !usadas[cara].includes(c.id));

function sacarCarta(cara) {
  let quedan = sinSalir(cara);
  if (!quedan.length) { usadas[cara] = []; quedan = cartas; }
  const carta = quedan[Math.floor(Math.random() * quedan.length)];
  usadas[cara].push(carta.id);
  return { id: carta.id, cara };
}

/* ---------- Sonido ---------- */

let audio;
function tono(frecuencia, duracion, { tipo = 'sine', volumen = 0.18, espera = 0 } = {}) {
  if (!e.sonido) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    const t = audio.currentTime + espera;
    const osc = audio.createOscillator();
    const vol = audio.createGain();
    osc.type = tipo; osc.frequency.value = frecuencia;
    vol.gain.setValueAtTime(volumen, t);
    vol.gain.exponentialRampToValueAtTime(0.001, t + duracion);
    osc.connect(vol).connect(audio.destination);
    osc.start(t); osc.stop(t + duracion);
    return osc;
  } catch { /* sin audio disponible */ }
}
let sirena = []; // tonos de alarma ya agendados, para poder cortarlos
function callarSirena() { sirena.forEach((osc) => osc?.stop()); sirena = []; }
const sonar = {
  acierto: () => { tono(660, 0.12); tono(990, 0.18, { espera: 0.08 }); },
  // Sirena de dos tonos, una vez por segundo. En los últimos dos segundos va al doble de rápido.
  alarma: (seg) => {
    const golpes = seg <= 2 ? 4 : 2;
    sirena = [];
    for (let i = 0; i < golpes; i++) {
      sirena.push(tono(i % 2 ? 740 : 988, 0.9 / golpes, { tipo: 'square', volumen: 0.16, espera: i / golpes }));
    }
  },
  final: () => { tono(180, 0.9, { tipo: 'sawtooth', volumen: 0.22 }); navigator.vibrate?.([250, 100, 250]); },
  paso: () => tono(420, 0.06),
  triunfo: () => [523, 659, 784, 1047].forEach((f, i) => tono(f, 0.35, { espera: i * 0.13 })),
};

/* ---------- Pantallas ---------- */

function ir(fase) {
  e.fase = fase;
  guardar();
  pintar();
}

function pintar() {
  document.body.dataset.cara = e.carta?.cara || colorDe(equipo().pos);
  ({ inicio: pintarInicio, sala: pintarSala, mesa: pintarMesa, previa: pintarPrevia, jugando: pintarTurno, resultado: pintarResultado, fin: pintarFin })[e.fase]();
}

const CUERPO = 'M-13 8C-13 2-6-6-4.500-15A8.500 8.500 0 1 1 4.500-15C6-6 13 2 13 8C13 13-13 13-13 8Z';
function fichaMini(eq) {
  return svg('svg', { viewBox: '-16 -34 32 48', class: 'ficha-mini', 'aria-hidden': 'true' },
    svg('path', { d: CUERPO, fill: ficha(eq).color, class: 'cuerpo' }));
}

/* Inicio */

function pintarInicio() {
  const lista = $('lista-equipos');
  lista.replaceChildren(...e.equipos.map((eq, i) => {
    const li = document.createElement('li');
    const campo = document.createElement('input');
    campo.value = eq.nombre; campo.maxLength = 24; campo.setAttribute('aria-label', `Nombre del equipo ${i + 1}`);
    campo.autocomplete = 'off';
    campo.addEventListener('input', () => { eq.nombre = campo.value; guardar(); });
    li.append(fichaMini(eq), campo);
    if (e.equipos.length > 2) {
      const quitar = document.createElement('button');
      quitar.type = 'button'; quitar.textContent = '×'; quitar.setAttribute('aria-label', `Quitar el equipo ${eq.nombre || i + 1}`);
      quitar.addEventListener('click', () => { e.equipos.splice(i, 1); guardar(); pintarInicio(); });
      li.append(quitar);
    }
    return li;
  }));
  $('sumar-equipo').disabled = e.equipos.length >= FICHAS.length;
  $('sumar-equipo').textContent = e.equipos.length >= FICHAS.length ? 'Máximo de seis equipos' : 'Sumar un equipo';
  $('usar-dado').checked = e.usarDado;
  pintarSegundos();
  mostrar('inicio');
}

$('sumar-equipo').addEventListener('click', () => {
  const libre = FICHAS.find((f) => !e.equipos.some((eq) => eq.ficha === f.id));
  const nombre = NOMBRES.find((n) => !e.equipos.some((eq) => eq.nombre === n)) || '';
  e.equipos.push({ nombre, ficha: libre.id, pos: 0 });
  guardar(); pintarInicio();
  $('lista-equipos').lastElementChild.querySelector('input').select();
});
$('usar-dado').addEventListener('change', (ev) => { e.usarDado = ev.target.checked; guardar(); });
$('config').addEventListener('submit', (ev) => {
  ev.preventDefault();
  e.equipos.forEach((eq, i) => { eq.nombre = eq.nombre.trim() || `Equipo ${i + 1}`; eq.pos = 0; });
  Object.assign(e, { turno: 0, dado: null, carta: null, marcas: [], falta: false });
  ir('mesa');
});

/* Segundos por turno: mismo control en inicio y en la mesa */

function pintarSegundos() { document.querySelectorAll('[data-segundos]').forEach((c) => { c.value = e.segundos; }); }
function ponerSegundos(n) {
  if (Number.isFinite(n)) e.segundos = Math.min(600, Math.max(5, Math.round(n)));
  guardar(); pintarSegundos();
}
document.querySelectorAll('[data-paso]').forEach((paso) => {
  const campo = paso.querySelector('input');
  campo.addEventListener('change', () => ponerSegundos(campo.value === '' ? NaN : Number(campo.value)));
  paso.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => ponerSegundos(e.segundos + Number(b.dataset.delta))));
});

/* ---------- Tablero ---------- */

const ICONOS = [
  'M7 9c-2 2-2.500 4-2.500 6a7 6 0 0 0 14 0c0-2-.5-4-2.500-6zM12 9l5-6h3', // mate
  'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8l3.500 2.600-1.300 4.100H9.800l-1.300-4.100zM12 8V3M15.500 10.600l5-1.400M14.200 14.700l2.900 4.600M9.800 14.700l-2.900 4.600M8.500 10.600l-5-1.400', // pelota
  'M7 4c-1.500 5-1.500 10 1 16h8c2.500-6 2.500-11 1-16zM6 8h12M6.600 14h10.800', // tambor
  'M9 21l1-12h4l1 12zM8.500 9h7M10 9V6h4v3M10 6l2-3 2 3M7 21h10M17 6l4-1M17 8.500l4 1M7 6L3 5M7 8.500l-4 1', // faro
  'M4 18h16M4 15L3 6l5 4 4-6 4 6 5-4-1 9z', // corona
  'M12.500 8.300c-2-.9-3.900-.2-4.600 1.500-.5 1.100-1.300 1.300-2.300 1.900-2.700 1.600-3.200 5-1.100 7.200s5.600 1.700 7.200-1.100c.6-1 .8-1.800 1.900-2.300 1.700-.7 2.400-2.600 1.500-4.600M11 13l8-8M17.500 3.500l3 3', // guitarra
  'M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14', // libro
  'M3 17h18l-2.500 4h-13zM12 17V3M12 4l6 10h-6M12 6l-5 8h5', // velero
  'M6 3h12M6 21h12M7 3c0 5 4 6 4 9s-4 4-4 9M17 3c0 5-4 6-4 9s4 4 4 9', // reloj de arena
  'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', // sol
  'M3 9h18v11H3zM3 9l1-5h17v5M9 4L7 9M14 4l-2 5M19 4l-2 5', // cine
  'M12 3l2.700 5.800 6.300.8-4.600 4.300 1.200 6.200-5.600-3.100-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z', // estrella
  'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18', // mundo
  'M8 7h8v13a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1zM9 7V3h6v4M16 10h3v6h-3M8 11h8', // termo
];

let geo;
function trazar() {
  const cols = angosto.matches ? 5 : 7;
  const filas = CASILLAS / cols;
  const ancho = cols * 100 + 20;
  const alto = filas * 104 + 180;
  const punto = (i) => {
    if (i === 0) return { x: 85, y: alto - 42 };
    if (i === META) return { x: ancho - 90, y: 42 };
    const fila = Math.floor((i - 1) / cols);
    let col = (i - 1) % cols;
    if (fila % 2) col = cols - 1 - col;
    return { x: 60 + col * 100, y: alto - 146 - fila * 104 + (col % 2 ? -13 : 13) };
  };
  geo = { ancho, alto, puntos: Array.from({ length: META + 1 }, (_, i) => punto(i)) };
}

function lugar(pos, orden, cuantos) {
  const p = geo.puntos[pos];
  if (pos === 0) return { x: 164 + orden * 31, y: p.y + 8 };
  if (pos === META) return { x: p.x - (cuantos - 1) * 14 + orden * 28, y: p.y + 10 };
  if (cuantos === 1) return { x: p.x, y: p.y + 10 };
  // Dos van lado a lado; de tres en adelante, en dos filas.
  const arriba = cuantos === 2 ? 2 : Math.ceil(cuantos / 2);
  const esArriba = orden < arriba;
  const enFila = esArriba ? arriba : cuantos - arriba;
  const n = esArriba ? orden : orden - arriba;
  const dy = cuantos === 2 ? 10 : esArriba ? -4 : 26;
  return { x: p.x + (n - (enFila - 1) / 2) * 30, y: p.y + dy };
}

function pintarTablero() {
  trazar();
  const t = $('tablero');
  t.setAttribute('viewBox', `0 0 ${geo.ancho} ${geo.alto}`);
  const { puntos } = geo;
  const camino = puntos.map((p, i) => (i === 0 ? `M60 ${p.y}` : i === META ? `L${geo.ancho - 60} ${p.y}` : `L${p.x} ${p.y}`)).join('');
  const partes = [svg('path', { d: camino, class: 'camino' })];
  for (let i = 1; i <= CASILLAS; i++) {
    const { x, y } = puntos[i];
    partes.push(
      svg('circle', { cx: x, cy: y, r: 40, class: `casilla ${colorDe(i)}` }),
      svg('path', { d: ICONOS[(i * 5 + Math.floor((i - 1) / ICONOS.length) * 3) % ICONOS.length], class: 'icono', transform: `translate(${x - 25} ${y - 25}) scale(2.08)` }));
  }
  const texto = (contenido, x, y, clase, ancla = 'start') => {
    const el = svg('text', { x, y, class: clase, 'text-anchor': ancla }); el.textContent = contenido; return el;
  };
  partes.push(
    svg('rect', { x: 10, y: puntos[0].y - 32, width: 336, height: 64, rx: 32, class: 'punta' }),
    texto('Salida', 34, puntos[0].y + 12, 'punta-texto'),
    svg('rect', { x: geo.ancho - 170, y: 10, width: 160, height: 64, rx: 32, class: 'punta' }),
    texto('Meta', geo.ancho - 90, 54, 'punta-texto', 'middle'),
    texto('Contrarreloj', 12, 62, 'marca-texto'));
  const fichas = svg('g', { id: 'fichas' });
  t.replaceChildren(...partes, fichas);
  e.equipos.forEach((eq, i) => {
    const g = svg('g', { class: 'ficha', tabindex: '0', role: 'slider', 'aria-valuemin': 0, 'aria-valuemax': META },
      svg('ellipse', { cx: 0, cy: 7, rx: 19, ry: 10, class: 'aro' }),
      svg('path', { d: CUERPO, fill: ficha(eq).color, class: 'cuerpo' }),
      svg('rect', { x: -18, y: -36, width: 36, height: 52, fill: 'transparent' }));
    fichas.append(g);
    hacerMovible(g, i);
  });
  ubicarFichas();
}

let posVisible = null; // durante el avance animado, la posición que se está mostrando
function ubicarFichas() {
  const pos = e.equipos.map((eq, i) => (posVisible?.i === i ? posVisible.pos : eq.pos));
  [...$('fichas').children].forEach((g, i) => {
    const juntos = pos.flatMap((p, j) => (p === pos[i] ? [j] : []));
    const { x, y } = lugar(pos[i], juntos.indexOf(i), juntos.length);
    g.style.transform = `translate(${x}px, ${y}px)`;
    g.classList.toggle('en-turno', i === (posVisible?.i ?? e.turno));
    g.setAttribute('aria-valuenow', pos[i]);
    g.setAttribute('aria-valuetext', donde(pos[i]));
    g.setAttribute('aria-label', `Ficha de ${e.equipos[i].nombre}`);
  });
}
const donde = (pos) => (pos === 0 ? 'Salida' : pos === META ? 'Meta' : `Casilla ${pos}`);

function hacerMovible(g, i) {
  const enTablero = (ev) => {
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform($('tablero').getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  };
  let movio = false;
  g.addEventListener('pointerdown', (ev) => {
    if (posVisible) return;
    g.setPointerCapture(ev.pointerId); g.classList.add('agarrada'); movio = false;
  });
  g.addEventListener('pointermove', (ev) => {
    if (!g.classList.contains('agarrada')) return;
    movio = true;
    const { x, y } = enTablero(ev);
    g.style.transform = `translate(${x}px, ${y + 12}px)`;
  });
  g.addEventListener('pointerup', (ev) => {
    if (!g.classList.contains('agarrada')) return;
    g.classList.remove('agarrada');
    if (!movio) return;
    const { x, y } = enTablero(ev);
    let cerca = 0; let menor = Infinity;
    geo.puntos.forEach((p, n) => { const d = Math.hypot(p.x - x, p.y - y); if (d < menor) { menor = d; cerca = n; } });
    mover(i, cerca);
  });
  g.addEventListener('pointercancel', () => { g.classList.remove('agarrada'); ubicarFichas(); });
  g.addEventListener('keydown', (ev) => {
    const paso = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
    if (!paso || posVisible) return;
    ev.preventDefault();
    mover(i, Math.min(META, Math.max(0, e.equipos[i].pos + paso)));
  });
}

function mover(i, pos) {
  const antes = e.equipos[i].pos;
  e.equipos[i].pos = pos;
  if (pos === META && antes !== META) { ganar(i); return; }
  guardar(); ubicarFichas(); pintarPanel();
}

/* ---------- Mesa ---------- */

function pintarMesa() {
  mostrar('mesa');
  pintarTablero();
  pintarPanel();
}

function pintarPanel() {
  // Mientras una ficha camina se sigue mostrando su equipo, aunque el turno ya haya pasado.
  const visible = posVisible ? e.equipos[posVisible.i] : equipo();
  const cara = colorDe(visible.pos);
  document.body.dataset.cara = cara;
  $('nombre-turno').textContent = posVisible ? visible.nombre : nombreTurno();
  const falta = e.usarDado && e.dado === null;
  $('dado').hidden = !e.usarDado || e.dado === null;
  $('dado').textContent = e.dado ?? '';
  $('dado').setAttribute('aria-label', `Dado: ${e.dado ?? ''}`);
  $('detalle-turno').textContent = falta || !e.usarDado
    ? `Le toca la cara ${cara} de la carta.`
    : e.dado === 0 ? 'Salió 0: no se descuenta nada.' : `Salió ${e.dado}: se ${e.dado === 1 ? 'descuenta un acierto' : 'descuentan dos aciertos'}.`;
  $('accion').textContent = falta ? 'Tirar el dado' : 'Sacar una carta';
  $('accion').disabled = Boolean(posVisible) || !esMiTurno();
  if (!esMiTurno()) $('accion').textContent = faltaPareja() ? 'Falta la otra persona' : falta ? 'Esperando el dado' : 'Esperando la carta';
  const toca = enLinea() && !posVisible ? aQuienLeToca() : null;
  $('describe-turno').hidden = !toca;
  if (toca) $('describe-turno').textContent = toca.id === yo.id ? 'Te toca describir a vos.' : `Describe ${toca.nombre}.`;
  $('mesa-ayuda').textContent = `Arrastrá una ficha para moverla a mano. Tocá ${e.duo ? 'un nombre' : 'un equipo'} para darle el turno.`;
  $('mesa-online').hidden = !enLinea();
  if (enLinea()) $('invitar').textContent = `Código ${sala.codigo}: invitar`;
  pintarPosiciones($('posiciones'), true);
  $('sonido').checked = e.sonido;
  $('quedan').textContent = `Sin repetir quedan ${sinSalir('azul').length} caras azules y ${sinSalir('amarilla').length} amarillas.`;
  pintarSegundos();
}

function pintarPosiciones(lista, tocable) {
  const orden = e.equipos.map((eq, i) => ({ eq, i }));
  if (!tocable) orden.sort((a, b) => b.eq.pos - a.eq.pos);
  lista.replaceChildren(...orden.map(({ eq, i }) => {
    const li = document.createElement('li');
    const fila = document.createElement(tocable ? 'button' : 'div');
    const nombre = document.createElement('span'); nombre.className = 'nombre'; nombre.textContent = eq.nombre;
    const lug = document.createElement('span'); lug.className = 'donde'; lug.textContent = donde(eq.pos);
    fila.append(fichaMini(eq), nombre, lug);
    if (tocable) {
      if (i === e.turno) fila.setAttribute('aria-current', 'true');
      fila.addEventListener('click', () => {
        if (posVisible || i === e.turno) return;
        e.turno = i; e.dado = null; guardar(); ubicarFichas(); pintarPanel();
      });
    }
    li.append(fila);
    return li;
  }));
}

$('accion').addEventListener('click', () => {
  if (e.usarDado && e.dado === null) {
    e.dado = DADO[Math.floor(Math.random() * DADO.length)];
    guardar(); pintarPanel(); rodarDado();
    return;
  }
  if (enLinea()) e.describe = (aQuienLeToca() || yo).id;
  ir('previa');
});
function rodarDado() {
  sonar.paso();
  $('dado').classList.remove('rodando'); void $('dado').offsetWidth; $('dado').classList.add('rodando');
}
$('sonido').addEventListener('change', (ev) => { e.sonido = ev.target.checked; guardar(); sonar.acierto(); });
$('ver-reglas').addEventListener('click', () => $('reglas').showModal());
$('nueva').addEventListener('click', () => { $('confirmar-nueva').returnValue = 'no'; $('confirmar-nueva').showModal(); });
$('confirmar-nueva').addEventListener('close', () => {
  if ($('confirmar-nueva').returnValue !== 'si') return;
  Object.assign(e, { dado: null, carta: null, turno: 0 });
  e.total = 0;
  if (enLinea()) e.equipos.forEach((eq) => { eq.pos = 0; });
  ir(enLinea() ? 'sala' : 'inicio');
});
angosto.addEventListener('change', () => { if (e.fase === 'mesa') pintarTablero(); });

/* ---------- Turno ---------- */

function pintarPrevia() {
  $('previa-equipo').textContent = nombreTurno();
  const partes = [`Tenés ${e.segundos} segundos para cinco palabras.`];
  if (e.usarDado && e.dado) partes.push(e.dado === 1 ? 'El dado te descuenta una.' : 'El dado te descuenta dos.');
  $('previa-datos').textContent = partes.join(' ');
  const papel = rol();
  $('previa-quien').textContent = {
    solo: 'Que agarre la pantalla quien describe. Su equipo no puede mirar.',
    describe: e.duo ? 'Describís vos. Ponelo en altavoz así tenés las manos libres.' : 'Describís vos. Que tu equipo no vea tu pantalla.',
    adivina: `Describe ${nombreDescribe()} y vos adivinás.`,
    controla: `Describe ${nombreDescribe()}. Vas a ver la carta para controlar que no diga las palabras.`,
  }[papel];
  $('previa-datos').hidden = papel === 'adivina' || papel === 'controla';
  $('dar-vuelta').hidden = papel === 'adivina' || papel === 'controla';
  $('describo-yo').hidden = papel !== 'adivina' || e.duo;
  mostrar('previa', 'previa-equipo');
}
$('volver').addEventListener('click', () => ir('mesa'));
$('dar-vuelta').addEventListener('click', () => {
  Object.assign(e, { carta: sacarCarta(colorDe(equipo().pos)), marcas: Array(5).fill(false), falta: false, pausa: false });
  sonar.paso();
  ir('jugando');
  arrancarReloj();
});

function botonesPalabras(lista, alTocar) {
  lista.replaceChildren(...palabras().map((p, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = p; b.setAttribute('aria-pressed', e.marcas[i]);
    b.classList.toggle('larga', p.length > 20);
    b.addEventListener('click', () => {
      e.marcas[i] = !e.marcas[i];
      b.setAttribute('aria-pressed', e.marcas[i]);
      if (e.marcas[i]) sonar.acierto();
      guardar(); alTocar();
    });
    li.append(b);
    return li;
  }));
}

function pintarTurno() {
  const papel = rol();
  $('juego').dataset.rol = papel;
  $('juego-equipo').textContent = papel === 'controla' ? `Controlá a ${nombreDescribe()}` : nombreTurno();
  $('juego').classList.remove('alarma', 'pausado');
  $('tapa').hidden = true; $('pausa').textContent = 'Pausar';
  pintarCarta();
  mostrar('juego');
}
// Quien adivina no recibe las palabras en su pantalla, solo cuántas van.
function pintarCarta() {
  const papel = $('juego').dataset.rol;
  $('adivina').hidden = papel !== 'adivina';
  $('palabras').hidden = papel === 'adivina';
  if (papel === 'adivina') {
    $('palabras').replaceChildren();
    $('adivina-van').textContent = `${e.marcas.filter(Boolean).length} de 5`;
    $('adivina-quien').textContent = `Escuchá a ${nombreDescribe()}`;
    return;
  }
  botonesPalabras($('palabras'), () => { if (e.marcas.every(Boolean)) cerrarTurno(); });
  if (papel === 'controla') $('palabras').querySelectorAll('button').forEach((b) => { b.disabled = true; });
}

let reloj = null; // { fin, resta, cuadro, ultimo }
let pantallaPrendida = null;
function arrancarReloj(resta = e.segundos * 1000) {
  if (reloj) frenar();
  reloj = { total: e.segundos * 1000, fin: performance.now() + resta, ultimo: null };
  if (!enLinea()) navigator.wakeLock?.request('screen').then((w) => { pantallaPrendida = w; }).catch(() => {});
  latir();
}
function latir() {
  const resta = Math.max(0, reloj.fin - performance.now());
  const seg = Math.ceil(resta / 1000);
  if (seg !== reloj.ultimo) {
    reloj.ultimo = seg;
    $('reloj').textContent = seg;
    $('juego').classList.toggle('alarma', seg <= ALARMA);
    if (seg <= ALARMA && seg > 0) sonar.alarma(seg);
  }
  $('nivel').style.transform = `scaleY(${resta / reloj.total})`;
  if (resta <= 0) {
    const papel = rol();
    if (papel === 'solo' || papel === 'describe') { cerrarTurno(); sonar.final(); return; }
    // El turno lo cierra quien describe. Si se quedó sin conexión, lo cierra otro.
    const este = reloj;
    setTimeout(() => { if (reloj === este && e.fase === 'jugando') cerrarTurno(); }, 2500);
    return;
  }
  // El temporizador respalda al cuadro de animación, que se frena si la pestaña queda oculta.
  reloj.cuadro = requestAnimationFrame(latir);
  clearTimeout(reloj.respaldo);
  reloj.respaldo = setTimeout(() => { cancelAnimationFrame(reloj?.cuadro); if (reloj && reloj.pausado === undefined) latir(); }, 500);
}
function frenar() {
  if (!reloj) return;
  cancelAnimationFrame(reloj.cuadro); clearTimeout(reloj.respaldo);
  callarSirena();
}
$('pausa').addEventListener('click', () => {
  if (!reloj) return;
  ponerPausa(reloj.pausado === undefined);
  e.pausa = reloj.pausado !== undefined;
  guardar();
});
function ponerPausa(pausar, resta) {
  if (pausar === (reloj.pausado !== undefined)) return;
  if (pausar) {
    frenar();
    reloj.pausado = resta ?? reloj.fin - performance.now();
    $('juego').classList.add('pausado');
    $('tapa').hidden = false; $('pausa').textContent = 'Seguir';
  } else {
    reloj.fin = performance.now() + reloj.pausado;
    delete reloj.pausado;
    $('juego').classList.remove('pausado');
    $('tapa').hidden = true; $('pausa').textContent = 'Pausar';
    latir();
  }
}
$('terminar').addEventListener('click', () => cerrarTurno());
$('falta').addEventListener('click', () => { e.falta = true; sonar.final(); cerrarTurno(); });

function detenerReloj() {
  frenar(); reloj = null;
  pantallaPrendida?.release().catch(() => {}); pantallaPrendida = null;
}
function cerrarTurno() {
  detenerReloj();
  e.pausa = false;
  ir('resultado');
}

/* ---------- Resultado ---------- */

// De a dos, si quien describe dice la palabra retrocede su propia ficha, no la de quien adivina.
const quienMueve = () => (e.duo && e.falta ? 1 - e.turno : e.turno);
function avance() {
  if (e.falta) return e.equipos[quienMueve()].pos > 0 ? -1 : 0;
  const aciertos = e.marcas.filter(Boolean).length;
  return Math.min(META - equipo().pos, Math.max(0, aciertos - (e.usarDado ? e.dado || 0 : 0)));
}

function pintarCuenta() {
  const aciertos = e.marcas.filter(Boolean).length;
  const n = avance();
  const dado = e.usarDado ? e.dado || 0 : 0;
  $('resultado-titulo').textContent = e.falta ? 'Dijo la palabra' : aciertos === 5 ? '¡Las cinco!' : plural(aciertos, 'acierto', 'aciertos');
  $('cuenta').textContent = e.falta
    ? `${e.duo ? e.equipos[quienMueve()].nombre : ''} ${n ? 'retrocede una casilla.' : 'ya está en la salida, no retrocede.'}`.trim().replace(/^./, (l) => l.toUpperCase())
    : dado ? `${plural(aciertos, 'acierto', 'aciertos')} menos ${dado} del dado.` : '';
  $('avanzar').textContent = n < 0 ? 'Retroceder una casilla' : n === 0 ? 'Pasar el turno' : `Avanzar ${plural(n, 'casilla', 'casillas')}`;
}
function pintarResultado() {
  botonesPalabras($('resultado-palabras'), pintarCuenta);
  $('resultado-palabras').hidden = e.falta;
  $('resultado-ayuda').hidden = e.falta;
  pintarCuenta();
  mostrar('resultado', 'resultado-titulo');
}

$('avanzar').addEventListener('click', () => {
  if (e.fase !== 'resultado') return;
  const i = quienMueve();
  const desde = e.equipos[i].pos;
  const hasta = desde + avance();
  e.equipos[i].pos = hasta;
  if (!e.falta) e.total += e.marcas.filter(Boolean).length;
  equipo().vez = (equipo().vez || 0) + 1; // la próxima vez describe otra persona del equipo
  e.paso = { i, desde, hasta, n: (e.paso?.n || 0) + 1 };
  Object.assign(e, { dado: null, carta: null, marcas: [], falta: false });
  // Se guarda ya con el turno siguiente; la caminata de la ficha es solo visual.
  if (hasta !== META) e.turno = (e.turno + 1) % e.equipos.length;
  e.fase = 'mesa';
  guardar();
  caminar(e.paso);
});

let caminata = 0;
async function caminar({ i, desde, hasta }) {
  const esta = ++caminata;
  posVisible = { i, pos: desde };
  pintarMesa();
  const paso = Math.sign(hasta - desde);
  while (posVisible.pos !== hasta) {
    await new Promise((listo) => setTimeout(listo, calmo.matches ? 0 : 280));
    if (esta !== caminata) return;
    posVisible.pos += paso;
    ubicarFichas(); sonar.paso();
  }
  await new Promise((listo) => setTimeout(listo, calmo.matches ? 0 : 350));
  if (esta !== caminata) return;
  posVisible = null;
  if (hasta === META && e.fase === 'mesa') { ganar(i); return; }
  ubicarFichas(); pintarPanel();
  $('nombre-turno').focus({ preventScroll: true });
}

/* ---------- Final ---------- */

function ganar(i) {
  e.turno = i; e.dado = null; e.carta = null;
  sonar.triunfo();
  ir('fin');
}
function pintarFin() {
  $('fin-ficha').replaceChildren(fichaMini(equipo()));
  $('fin-titulo').textContent = e.duo ? `Ganó ${equipo().nombre}` : `Ganaron ${equipo().nombre}`;
  $('fin-total').hidden = !e.duo;
  $('fin-total').textContent = `Entre los dos adivinaron ${plural(e.total, 'palabra', 'palabras')}.`;
  pintarPosiciones($('fin-posiciones'), false);
  mostrar('fin', 'fin-titulo');
}
$('revancha').addEventListener('click', () => {
  e.equipos.forEach((eq) => { eq.pos = 0; });
  e.total = 0;
  e.turno = (e.turno + 1) % e.equipos.length;
  ir('mesa');
});
$('corregir').addEventListener('click', () => ir('mesa'));

/* ---------- Arranque ---------- */

cargarCartas().then((lista) => {
  cartas = lista;
  const online = prepararSala();
  if (online === 'entrando') return;
  if (online) { pintar(); return; }
  // Si se recargó en medio de un turno, se va al resultado: la carta ya se vio.
  if (e.fase === 'jugando') e.fase = 'resultado';
  if (e.carta && !cartas.some((c) => c.id === e.carta.id)) { e.carta = null; e.fase = 'mesa'; }
  pintar();
}).catch((error) => {
  $('falla-detalle').textContent = error.message;
  mostrar('falla');
});
