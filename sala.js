'use strict';

/* Partida online: cada persona entra con su celular a un equipo.
   Todos tienen una copia entera de la partida. Quien toca algo sube el número de versión
   y la manda; el resto se queda con la más nueva. No hace falta que quien la creó siga conectado. */

let sala = null; // { codigo, canal, dentro, creando, vista, ... }
let yo = null; // { id, nombre }

const FASES = ['sala', 'mesa', 'previa', 'jugando', 'resultado', 'fin'];
const VENCE = 12 * 60 * 60 * 1000; // pasado ese tiempo no se intenta volver a la partida

const enLinea = () => Boolean(sala?.dentro);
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

function guardarSala() {
  try { localStorage.setItem('contrarreloj.online', JSON.stringify({ codigo: sala.codigo, yo, cuando: Date.now(), e, usadas })); } catch { /* sin almacenamiento no se puede volver */ }
}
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
  if (tipo === 'hola') {
    // Contesta uno solo: el primero que llega hace callar a los demás.
    if (sala.dentro) { clearTimeout(sala.respuesta); sala.respuesta = setTimeout(mandarPartida, 40 + Math.random() * 360); }
    return;
  }
  if (tipo !== 'partida' || !partidaValida(datos)) return;
  clearTimeout(sala.buscando);
  if (!sala.dentro) { sala.vista = datos; pintarEntrar(); return; }
  if (datos.v < e.v || (datos.v === e.v && datos.de < e.de)) {
    clearTimeout(sala.respuesta); sala.respuesta = setTimeout(mandarPartida, 40 + Math.random() * 360);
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

function abrirSala(codigo, opciones) {
  sala?.canal.cerrar();
  sala = { codigo, dentro: false, ...opciones };
  const esta = sala;
  let aviso;
  sala.canal = abrirCanal(codigo, {
    alEntrar: () => {
      if (sala !== esta) return;
      clearTimeout(aviso); $('conexion').hidden = true;
      if (sala.creando) { pintarEntrar(); return; }
      sala.canal.enviar('hola', {});
      if (!sala.dentro) {
        clearTimeout(sala.buscando);
        sala.buscando = setTimeout(() => sala === esta && noEsta(), 4000);
      }
    },
    alMensaje: (tipo, datos) => { if (sala === esta) recibir(tipo, datos); },
    alCortarse: () => {
      if (sala !== esta) return;
      clearTimeout(aviso);
      aviso = setTimeout(() => {
        if (sala !== esta) return;
        $('conexion').hidden = false;
        if (!sala.dentro && !$('entrar').hidden) errorEntrar('No hay conexión. Revisá internet, seguimos probando.');
      }, 2000);
    },
  });
}

function errorEntrar(texto) { $('entrar-error').textContent = texto; $('entrar-error').hidden = !texto; }
function noEsta() {
  cerrarSala();
  pintarEntrar();
  errorEntrar('No encontramos esa partida. Revisá el código y que alguien la tenga abierta en la pantalla.');
  $('codigo').focus();
}
function cerrarSala() {
  if (!sala) return;
  clearTimeout(sala.buscando); clearTimeout(sala.respuesta);
  sala.canal.cerrar();
  sala = null;
  $('conexion').hidden = true;
}

// Pantalla de entrada: primero el código (si se une), después el nombre y el equipo.
function pintarEntrar() {
  const lista = sala && (sala.creando ? { ...e, jugadores: [] } : sala.vista);
  const buscando = Boolean(sala) && !lista;
  $('entrar-titulo').textContent = sala?.creando ? 'Crear partida' : 'Unirse a la partida';
  $('paso-codigo').hidden = Boolean(lista);
  $('codigo').disabled = buscando;
  $('buscar').disabled = buscando;
  $('buscar').textContent = buscando ? 'Buscando la partida…' : 'Buscar la partida';
  $('paso-nombre').hidden = !lista;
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
  try { localStorage.setItem('contrarreloj.nombre', JSON.stringify(nombre)); } catch { /* sin almacenamiento */ }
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
  const canal = sala?.canal;
  const { sonido } = e;
  if (sala) { clearTimeout(sala.buscando); clearTimeout(sala.respuesta); }
  sala = null; yo = null;
  setTimeout(() => canal?.cerrar(), 300); // tiempo para que salga el último mensaje
  try { localStorage.removeItem('contrarreloj.online'); } catch { /* sin almacenamiento */ }
  $('conexion').hidden = true;
  soltarPantalla();
  e = { ...nueva(), ...leer('contrarreloj.partida', {}), sonido };
  usadas = { azul: [], amarilla: [], ...leer('contrarreloj.usadas', {}) };
  e.fase = 'inicio'; e.dado = null; e.carta = null;
  history.replaceState(null, '', location.pathname);
  guardar(); pintar();
}

/* ---------- Sala de espera ---------- */

const linkSala = () => `${location.origin}/?sala=${sala.codigo}`;

function pintarInvitacion(destino) {
  $(destino).append($('invitacion'));
  if ($('codigo-sala').dataset.codigo === sala.codigo) return;
  $('codigo-sala').dataset.codigo = sala.codigo;
  $('codigo-sala').setAttribute('aria-label', `Código ${[...sala.codigo].join(' ')}`);
  $('codigo-sala').replaceChildren(...[...sala.codigo].map((l) => {
    const s = document.createElement('span'); s.textContent = l; s.setAttribute('aria-hidden', 'true'); return s;
  }));
  const qr = codigoQR(linkSala());
  $('qr').hidden = !qr;
  if (qr) {
    const d = qr.map((fila, y) => fila.map((b, x) => (b ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('');
    $('qr').replaceChildren(svg('rect', { width: 37, height: 37, fill: '#fff' }), svg('path', { d, fill: '#000' }));
  }
  $('compartir').textContent = navigator.share ? 'Compartir el link' : 'Copiar el link';
}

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

/* ---------- Pantalla encendida mientras se juega online ---------- */

let vigilia = null;
function prenderPantalla() { navigator.wakeLock?.request('screen').then((w) => { if (enLinea()) vigilia = w; else w.release(); }).catch(() => {}); }
function soltarPantalla() { vigilia?.release().catch(() => {}); vigilia = null; }

/* ---------- Arranque: lo llama juego.js cuando ya cargó las cartas ---------- */

function prepararSala() {
  $('crear').addEventListener('click', () => { errorEntrar(''); abrirSala(alAzar(6), { creando: true }); pintarEntrar(); $('nombre').focus(); });
  $('unirse').addEventListener('click', () => { errorEntrar(''); $('codigo').value = ''; pintarEntrar(); $('codigo').focus(); });
  $('codigo').addEventListener('input', () => { $('codigo').value = limpiarCodigo($('codigo').value); errorEntrar(''); });
  $('nombre').value = leer('contrarreloj.nombre', '');
  $('form-codigo').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const codigo = limpiarCodigo($('codigo').value);
    if (codigo.length !== 6) { errorEntrar('El código tiene 6 letras o números.'); $('codigo').focus(); return; }
    errorEntrar(''); abrirSala(codigo, {}); pintarEntrar();
  });
  $('form-nombre').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nombre = $('nombre').value.trim().slice(0, 16);
    const elegido = document.querySelector('[name=equipo]:checked');
    if (!nombre) { errorEntrar('Escribí tu nombre.'); $('nombre').focus(); return; }
    if (!elegido) { errorEntrar('Elegí un equipo.'); return; }
    errorEntrar(''); entrar(nombre, Number(elegido.value));
  });
  $('entrar-volver').addEventListener('click', () => { cerrarSala(); history.replaceState(null, '', location.pathname); pintar(); });
  $('sala-empezar').addEventListener('click', empezarSala);
  document.querySelectorAll('[data-salir]').forEach((b) => b.addEventListener('click', () => { $('confirmar-salir').returnValue = 'no'; $('confirmar-salir').showModal(); }));
  $('confirmar-salir').addEventListener('close', () => { if ($('confirmar-salir').returnValue === 'si') salir(); });
  $('invitar').addEventListener('click', () => { pintarInvitacion('dialogo-invitacion'); $('dialogo-invitar').showModal(); });
  $('compartir').addEventListener('click', async () => {
    const boton = $('compartir');
    if (navigator.share) { navigator.share({ title: 'Contrarreloj', text: `Sumate a la partida de Contrarreloj. Código: ${sala.codigo}`, url: linkSala() }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(linkSala()); boton.textContent = 'Link copiado'; } catch { boton.textContent = linkSala(); }
    setTimeout(() => { boton.textContent = 'Copiar el link'; }, 2500);
  });
  $('describo-yo').addEventListener('click', () => { e.describe = yo.id; guardar(); pintar(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !sala) return;
    sala.canal.revisar();
    if (sala.dentro) { prenderPantalla(); sala.canal.enviar('hola', {}); }
  });

  // Con un link de invitación se va directo a entrar; si no, se vuelve a la partida que quedó abierta.
  const pedido = limpiarCodigo(new URLSearchParams(location.search).get('sala') || '');
  const previa = leer('contrarreloj.online', null);
  const sigue = previa?.yo && previa.e && Date.now() - previa.cuando < VENCE;
  if (sigue && (!pedido || pedido === previa.codigo)) {
    yo = previa.yo;
    e = { ...nueva(), ...previa.e }; usadas = previa.usadas;
    abrirSala(previa.codigo, { dentro: true, mio: jugador(yo.id) });
    if (e.fase === 'jugando') e.fase = 'resultado';
    history.replaceState(null, '', location.pathname);
    prenderPantalla();
    return true;
  }
  if (pedido.length === 6) { $('codigo').value = pedido; abrirSala(pedido, {}); pintarEntrar(); return 'entrando'; }
  return false;
}
