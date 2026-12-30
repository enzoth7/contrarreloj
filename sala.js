'use strict';

/* Partida online: cada persona entra con su celular a un equipo.
   Todos tienen una copia entera de la partida. Quien toca algo sube el número de versión
   y la manda; el resto se queda con la más nueva. No hace falta que quien la creó siga conectado. */

const FASES = ['sala', 'mesa', 'previa', 'jugando', 'resultado', 'fin'];
const deEquipo = (i) => (e.jugadores || []).filter((j) => j.equipo === i);
const jugador = (id) => (e.jugadores || []).find((j) => j.id === id);
const miEquipo = () => jugador(yo?.id)?.equipo;

/* ---------- Roles ---------- */

const esMiTurno = () => !enLinea() || miEquipo() === e.turno || !deEquipo(e.turno).length;
function aQuienLeToca() {
  const gente = deEquipo(e.turno);
  return gente.length ? gente[(equipo().vez || 0) % gente.length] : null;
}
function rol() {
  if (!enLinea()) return 'solo';
  if (e.describe === yo.id) return 'describe';
  return miEquipo() === e.turno ? 'adivina' : 'controla';
}
const nombreDescribe = () => jugador(e.describe)?.nombre || 'alguien del equipo';

/* ---------- Mandar y recibir la partida ---------- */

function guardarSala() { anotar('contrarreloj.online', { codigo: sala.codigo, yo, cuando: Date.now(), e, usadas }); }
function compartir() {
  e.v = (e.v || 0) + 1;
  e.de = yo.id;
  guardarSala();
  mandarPartida();
}
function mandarPartida() {
  clearTimeout(sala.respuesta);
  const { sonido, ...partida } = e;
  const resta = reloj ? reloj.pausado ?? Math.max(0, reloj.fin - performance.now()) : e.segundos * 1000;
  sala.canal.enviar('partida', { ...partida, usadas, resta });
}

// Lo que llega por el canal lo pudo mandar cualquiera: se revisa antes de usarlo.
function partidaValida(p) {
  const entero = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const texto = (t, max) => typeof t === 'string' && t.length <= max;
  return Boolean(p) && entero(p.v, 1, 1e9) && texto(p.de, 20) && FASES.includes(p.fase)
    && Array.isArray(p.equipos) && entero(p.equipos.length, 2, FICHAS.length)
    && p.equipos.every((q) => q && texto(q.nombre, 24) && FICHAS.some((f) => f.id === q.ficha) && entero(q.pos, 0, META) && entero(q.vez ?? 0, 0, 1e6))
    && entero(p.turno, 0, p.equipos.length - 1) && entero(p.segundos, 5, 600) && typeof p.usarDado === 'boolean'
    && (p.dado === null || entero(p.dado, 0, 2))
    && (p.carta === null || (cartas.some((c) => c.id === p.carta?.id) && ['azul', 'amarilla'].includes(p.carta.cara)))
    && (p.carta !== null || !['jugando', 'resultado'].includes(p.fase))
    && Array.isArray(p.marcas) && p.marcas.length <= 5
    && Array.isArray(p.jugadores) && p.jugadores.length <= 60
    && p.jugadores.every((j) => j && texto(j.id, 20) && texto(j.nombre, 16) && entero(j.equipo, 0, p.equipos.length - 1))
    && (p.paso == null || (entero(p.paso.i, 0, p.equipos.length - 1) && entero(p.paso.desde, 0, META) && entero(p.paso.hasta, 0, META) && entero(p.paso.n, 0, 1e6)))
    && ['azul', 'amarilla'].every((c) => Array.isArray(p.usadas?.[c]) && p.usadas[c].length <= cartas.length)
    && Number.isFinite(p.resta);
}

function recibir(tipo, datos) {
  if (!sala) return;
  if (tipo === 'hola') { if (sala.dentro) contestar(); return; }
  if (tipo !== 'partida' || !partidaValida(datos)) return;
  clearTimeout(sala.buscando);
  if (!sala.dentro) { sala.vista = datos; pintarEntrar(); return; }
  if (datos.v < e.v || (datos.v === e.v && datos.de < e.de)) {
    contestar();
    return;
  }
  clearTimeout(sala.respuesta);
  aplicar(datos);
}

function aplicar({ usadas: nuevasUsadas, resta, ...partida }) {
  const antes = { fase: e.fase, dado: e.dado, paso: e.paso?.n, marcas: e.marcas.filter(Boolean).length };
  const mio = jugador(yo.id) || sala.mio;
  e = { ...nueva(), ...partida, sonido: e.sonido };
  usadas = nuevasUsadas;
  // Dos personas pueden haber entrado a la vez y una pisar a la otra: quien falta se vuelve a sumar.
  if (!jugador(yo.id) && mio && mio.equipo < e.equipos.length) { e.jugadores.push(mio); compartir(); } else guardarSala();

  if (e.fase !== 'mesa' && posVisible) { caminata++; posVisible = null; }
  if (e.fase !== 'jugando' && reloj) detenerReloj();

  if (e.fase === 'jugando') {
    if (antes.fase !== 'jugando' || !reloj) { pintar(); arrancarReloj(resta); } else {
      if (e.marcas.filter(Boolean).length > antes.marcas) sonar.acierto();
      pintarCarta();
      if (Math.abs((reloj.pausado ?? reloj.fin - performance.now()) - resta) > 400) reloj.fin = performance.now() + resta;
    }
    if (reloj) ponerPausa(Boolean(e.pausa), resta);
  } else if (e.fase === 'mesa' && antes.fase === 'resultado' && e.paso && e.paso.n !== antes.paso) {
    caminar(e.paso);
  } else if (e.fase === 'mesa' && antes.fase === 'mesa' && !$('mesa').hidden) {
    ubicarFichas(); pintarPanel();
    if (antes.dado === null && e.dado !== null) rodarDado();
  } else {
    pintar();
    if (e.fase === 'fin' && antes.fase !== 'fin') sonar.triunfo();
    if (e.fase === 'resultado' && antes.fase === 'jugando' && !e.marcas.every(Boolean)) sonar.final();
  }
}

/* ---------- Crear, unirse y salir ---------- */

// Pantalla de entrada: primero el código (si se une), después el nombre y el equipo.
function pintarEntrar() {
  const lista = sala && (sala.creando ? { ...e, jugadores: [] } : sala.vista);
  pintarPasos(lista);
  if (lista) {
    const marcado = document.querySelector('[name=equipo]:checked')?.value;
    $('elegir-equipo').replaceChildren(...lista.equipos.map((eq, i) => {
      const li = document.createElement('li');
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio'; radio.name = 'equipo'; radio.value = i; radio.required = true;
      radio.checked = marcado === String(i);
      const texto = document.createElement('span'); texto.className = 'nombre'; texto.textContent = eq.nombre;
      const gente = document.createElement('span'); gente.className = 'donde';
      gente.textContent = lista.jugadores.filter((j) => j.equipo === i).map((j) => j.nombre).join(', ');
      label.append(radio, fichaMini(eq), texto, gente);
      li.append(label);
      return li;
    }));
  }
  mostrar('entrar');
}

function entrar(nombre, eq) {
  yo = { id: alAzar(12), nombre };
  anotar('contrarreloj.nombre', nombre);
  const mio = { id: yo.id, nombre, equipo: eq };
  if (sala.creando) {
    sala.creando = false;
    usadas = { azul: [], amarilla: [] };
    Object.assign(e, { v: 0, fase: 'sala', turno: 0, dado: null, carta: null, marcas: [], falta: false, pausa: false, paso: null, describe: null, jugadores: [] });
    e.equipos.forEach((q, i) => { Object.assign(q, { nombre: q.nombre.trim() || `Equipo ${i + 1}`, pos: 0, vez: 0 }); });
  } else {
    const { usadas: u, resta, ...partida } = sala.vista;
    sala.resta = resta;
    e = { ...nueva(), ...partida, sonido: e.sonido };
    usadas = u;
  }
  sala.mio = mio; sala.dentro = true;
  e.jugadores.push(mio);
  history.replaceState(null, '', location.pathname);
  prenderPantalla();
  if (e.fase === 'jugando') {
    // Entró en medio de un turno: el tiempo exacto lo manda enseguida otro celular.
    sala.canal.enviar('hola', {});
    pintar(); arrancarReloj(sala.resta);
  } else pintar();
  compartir();
}

function salir() {
  if (enLinea()) {
    e.jugadores = e.jugadores.filter((j) => j.id !== yo.id);
    compartir();
  }
  if (reloj) detenerReloj();
  caminata++; posVisible = null;
  const { sonido } = e;
  dejarSala();
  e = { ...nueva(), ...leer('contrarreloj.partida', {}), sonido };
  usadas = { azul: [], amarilla: [], ...leer('contrarreloj.usadas', {}) };
  e.fase = 'inicio'; e.dado = null; e.carta = null;
  guardar(); pintar();
}

/* ---------- Sala de espera ---------- */

function pintarSala() {
  pintarInvitacion('sala-invitacion');
  $('sala-equipos').replaceChildren(...e.equipos.map((eq, i) => {
    const li = document.createElement('li');
    const fila = document.createElement('div');
    const nombre = document.createElement('span'); nombre.className = 'nombre'; nombre.textContent = eq.nombre;
    fila.append(fichaMini(eq), nombre);
    if (i !== miEquipo()) {
      const pasar = document.createElement('button');
      pasar.type = 'button'; pasar.className = 'boton-texto'; pasar.textContent = 'Pasarme acá';
      pasar.addEventListener('click', () => { jugador(yo.id).equipo = i; sala.mio = jugador(yo.id); guardar(); pintarSala(); });
      fila.append(pasar);
    }
    const gente = document.createElement('p');
    gente.textContent = deEquipo(i).map((j) => (j.id === yo.id ? `${j.nombre} (vos)` : j.nombre)).join(', ') || 'Todavía no hay nadie';
    li.append(fila, gente);
    return li;
  }));
  const conGente = e.equipos.filter((_, i) => deEquipo(i).length).length;
  $('sala-empezar').disabled = conGente < 2;
  $('sala-ayuda').textContent = conGente < 2
    ? 'Para empezar hace falta gente en dos equipos.'
    : 'Los equipos vacíos no juegan. Se puede entrar con el código aunque ya hayan empezado.';
  mostrar('sala');
}

function empezarSala() {
  const quedan = e.equipos.flatMap((_, i) => (deEquipo(i).length ? [i] : []));
  if (quedan.length < 2) return;
  e.jugadores.forEach((j) => { j.equipo = quedan.indexOf(j.equipo); });
  e.equipos = quedan.map((i) => ({ ...e.equipos[i], pos: 0, vez: 0 }));
  sala.mio = jugador(yo.id);
  Object.assign(e, { turno: 0, dado: null, carta: null, marcas: [], falta: false, pausa: false, describe: null });
  ir('mesa');
}

/* ---------- Arranque: lo llama juego.js cuando ya cargó las cartas ---------- */

function prepararSala() {
  $('form-nombre').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nombre = $('nombre').value.trim().slice(0, 16);
    const elegido = document.querySelector('[name=equipo]:checked');
    if (!nombre) { errorEntrar('Escribí tu nombre.'); $('nombre').focus(); return; }
    if (!elegido) { errorEntrar('Elegí un equipo.'); return; }
    errorEntrar(''); entrar(nombre, Number(elegido.value));
  });
  $('sala-empezar').addEventListener('click', empezarSala);
  $('describo-yo').addEventListener('click', () => { e.describe = yo.id; guardar(); pintar(); });
  return prepararEntrada((previa) => {
    e = { ...nueva(), ...previa.e }; usadas = previa.usadas;
    if (e.fase === 'jugando') e.fase = 'resultado';
    return jugador(yo.id);
  });
}
