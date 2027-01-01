'use strict';

/* Yo Nunca Nunca: sale una frase y cada persona contesta en secreto si lo hizo o no.
   Cuando contestaron todos se muestra quiénes sí. También se juega con una sola pantalla, en voz alta.
   Como en los otros juegos, cada celular tiene una copia entera de la partida y gana la versión más nueva.
   Las respuestas van aparte, una por mensaje, para que dos personas puedan contestar a la vez sin pisarse. */

const JUEGO = { id: 'yonunca', nombre: 'Yo Nunca Nunca', parametro: 'nunca' };
const MINIMO = 2;
const FASES = ['sala', 'frase', 'visto', 'fin'];

const nueva = () => ({
  v: 0, de: '', fase: 'inicio', jugadores: [], sacados: [], mazos: ['clasicas', 'previa', 'personal'],
  n: 0, frase: '', respuestas: {}, // frase es la clave "mazo.número"; respuestas es { persona: true si lo hizo }
  cuenta: {}, vistas: 0, iguales: 0, usadas: [], // cuenta es { persona: { nombre, si, de } }
});
let e = nueva();
let mazos = [];
let miRespuesta = null; // { n, frase, si }, para volver a mandarla si se perdió
let salio = 0; // cuándo apareció la frase

const jugador = (id) => e.jugadores.find((j) => j.id === id);
const contesto = (id) => typeof e.respuestas[id] === 'boolean';
const faltan = () => e.jugadores.filter((j) => !contesto(j.id));
const textoDe = (clave) => { const [mazo, i] = clave.split('.'); return mazos.find((m) => m.id === mazo)?.frases[i]; };

/* ---------- Mandar y recibir la partida ---------- */

function guardarSala() { anotar('yonunca.online', { codigo: sala.codigo, yo, cuando: Date.now(), e, miRespuesta }); }
function mandarPartida() { clearTimeout(sala.respuesta); sala.canal.enviar('partida', e); }
function compartir() {
  e.v += 1;
  e.de = yo.id;
  guardarSala();
  mandarPartida();
}
function ir(fase) {
  e.fase = fase;
  if (enLinea()) compartir();
  pintar();
}

// Lo que llega por el canal lo pudo mandar cualquiera: se revisa antes de usarlo.
function partidaValida(p) {
  const entero = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const texto = (t, max) => typeof t === 'string' && t.length <= max;
  const lista = (l, max, sirve) => Array.isArray(l) && l.length <= max && l.every(sirve);
  const mapa = (m, sirve) => Boolean(m) && typeof m === 'object' && !Array.isArray(m) && lista(Object.entries(m), 100, ([id, x]) => texto(id, 20) && sirve(x));
  return Boolean(p) && entero(p.v, 1, 1e9) && texto(p.de, 20) && FASES.includes(p.fase)
    && lista(p.jugadores, 60, (j) => j && texto(j.id, 20) && j.id && texto(j.nombre, 16) && j.nombre)
    && lista(p.sacados, 50, (t) => texto(t, 20))
    && lista(p.mazos, mazos.length, (id) => mazos.some((m) => m.id === id)) && p.mazos.length > 0
    && entero(p.n, 0, 1e6) && texto(p.frase, 30) && (['sala', 'fin'].includes(p.fase) || Boolean(textoDe(p.frase)))
    && mapa(p.respuestas, (r) => typeof r === 'boolean')
    && mapa(p.cuenta, (c) => c && texto(c.nombre, 16) && entero(c.si, 0, 1e6) && entero(c.de, 0, 1e6))
    && entero(p.vistas, 0, 1e6) && entero(p.iguales, 0, 1e6)
    && lista(p.usadas, 5000, (t) => texto(t, 30));
}

function recibir(tipo, datos) {
  if (!sala) return;
  if (tipo === 'hola') { if (sala.dentro) contestar(); return; }
  if (tipo === 'respuesta') { if (sala.dentro) recibirRespuesta(datos); return; }
  if (tipo !== 'partida' || !partidaValida(datos)) return;
  clearTimeout(sala.buscando);
  if (!sala.dentro) { sala.vista = datos; pintarEntrar(); return; }

  const misma = e.fase === 'frase' && datos.fase === 'frase' && e.n === datos.n && e.frase === datos.frase;
  const antes = JSON.stringify(e);
  if (datos.v < e.v || (datos.v === e.v && datos.de < e.de)) {
    if (misma) e.respuestas = { ...datos.respuestas, ...e.respuestas };
    contestar();
  } else {
    clearTimeout(sala.respuesta);
    e = { ...nueva(), ...datos };
    if (misma) e.respuestas = { ...e.respuestas, ...JSON.parse(antes).respuestas };
    if (e.sacados.includes(yo.id)) { salir(true); return; }
    // Dos personas pueden haber entrado a la vez y una pisar a la otra: quien falta se vuelve a sumar.
    if (!jugador(yo.id)) { e.jugadores.push(yo); compartir(); }
    // Si mi respuesta no llegó a quien mandó esta partida, va de nuevo.
    if (e.fase === 'frase' && miRespuesta?.n === e.n && miRespuesta.frase === e.frase && typeof datos.respuestas[yo.id] !== 'boolean') {
      e.respuestas[yo.id] = miRespuesta.si; mandarRespuesta();
    }
    recordar();
  }
  guardarSala();
  if (JSON.stringify(e) === antes) return;
  pintar();
  revisar();
}

/* ---------- Crear, unirse y salir ---------- */

function pintarEntrar() {
  pintarPasos(sala && (sala.creando ? e : sala.vista));
  mostrar('entrar');
}
function entrar(nombre) {
  yo = { id: alAzar(12), nombre };
  anotar('contrarreloj.nombre', nombre);
  e = sala.creando ? { ...nueva(), fase: 'sala', mazos: e.mazos, usadas: leer('yonunca.usadas', []) } : { ...nueva(), ...sala.vista };
  sala.creando = false; sala.dentro = true;
  e.jugadores.push(yo);
  history.replaceState(null, '', location.pathname);
  prenderPantalla();
  compartir(); pintar();
}
function salir(meSacaron = false) {
  if (enLinea() && !meSacaron) {
    e.jugadores = e.jugadores.filter((j) => j.id !== yo.id);
    delete e.respuestas[yo.id];
    compartir();
  }
  dejarSala();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  miRespuesta = null;
  alInicio();
  if (meSacaron) $('dialogo-sacado').showModal();
}
function alInicio() {
  e = nueva();
  e.mazos = leer('yonunca.mazos', e.mazos).filter((id) => mazos.some((m) => m.id === id));
  if (!e.mazos.length) e.mazos = [mazos[0].id];
  pintar();
}

/* ---------- La partida ---------- */

// Las frases que ya salieron quedan anotadas en este dispositivo, para no repetirlas otro día.
function recordar() { anotar('yonunca.usadas', [...new Set([...leer('yonunca.usadas', []), ...e.usadas])]); }

function empezar() {
  if (enLinea() && e.jugadores.length < MINIMO) { ir('sala'); return; }
  Object.assign(e, { cuenta: {}, vistas: 0, iguales: 0 });
  if (!enLinea()) e.usadas = leer('yonunca.usadas', []);
  otraFrase();
}
function otraFrase() {
  const todas = mazos.filter((m) => e.mazos.includes(m.id)).flatMap((m) => m.frases.map((_, i) => `${m.id}.${i}`));
  let quedan = todas.filter((f) => !e.usadas.includes(f));
  if (!quedan.length) {
    // Salieron todas las de estos mazos: se mezclan de nuevo.
    e.usadas = e.usadas.filter((f) => !todas.includes(f));
    anotar('yonunca.usadas', e.usadas);
    quedan = todas.filter((f) => f !== e.frase);
  }
  e.frase = alguno(quedan);
  e.usadas.push(e.frase);
  recordar();
  Object.assign(e, { n: e.n + 1, respuestas: {} });
  ir('frase');
}

function responder(si) {
  // Si dos personas pasan de frase a la vez, el segundo toque puede caer acá: se ignora.
  if (e.fase !== 'frase' || contesto(yo.id) || performance.now() - salio < 450) return;
  miRespuesta = { n: e.n, frase: e.frase, si };
  e.respuestas[yo.id] = si;
  guardarSala(); mandarRespuesta(); pintar(); revisar(true);
}
function mandarRespuesta() { sala.canal.enviar('respuesta', { ...miRespuesta, de: yo.id }); }
function recibirRespuesta(r) {
  if (!r || typeof r.de !== 'string' || typeof r.si !== 'boolean' || !Number.isInteger(r.n)) return;
  if (r.n > e.n) { sala.canal.enviar('hola', {}); return; }
  if (e.fase !== 'frase' || r.n !== e.n || r.frase !== e.frase || !jugador(r.de) || contesto(r.de)) return;
  e.respuestas[r.de] = r.si;
  guardarSala(); pintar(); revisar();
}
// Muestra quien puso la última respuesta. Si no llega a hacerlo, lo hace otro con el mismo resultado.
let cierre;
function revisar(ultima) {
  clearTimeout(cierre);
  if (e.fase !== 'frase' || !enLinea() || faltan().length) return;
  if (ultima) { revelar(); return; }
  cierre = setTimeout(() => { if (enLinea() && e.fase === 'frase' && !faltan().length) revelar(); }, 400 + Math.random() * 600);
}
function revelar() {
  const gente = e.jugadores.filter((j) => contesto(j.id));
  if (e.fase !== 'frase' || !gente.length) return;
  for (const { id, nombre } of gente) {
    const c = e.cuenta[id] || { si: 0, de: 0 };
    e.cuenta[id] = { nombre, si: c.si + (e.respuestas[id] ? 1 : 0), de: c.de + 1 };
  }
  e.vistas += 1;
  if (new Set(gente.map((j) => e.respuestas[j.id])).size === 1) e.iguales += 1;
  ir('visto');
}

/* ---------- Pantallas ---------- */

function pintar() {
  ({ inicio: pintarInicio, sala: pintarSala, frase: pintarFrase, visto: pintarFrase, fin: pintarFin })[e.fase]();
}

// Los mazos se eligen igual en el inicio y en la sala. Siempre queda al menos uno.
function pintarMazos(destino) {
  $(destino).replaceChildren(...mazos.map((m) => {
    const label = document.createElement('label');
    const caja = document.createElement('input');
    caja.type = 'checkbox'; caja.value = m.id; caja.checked = e.mazos.includes(m.id);
    caja.addEventListener('change', () => {
      const elegidos = mazos.map((x) => x.id).filter((id) => (id === m.id ? caja.checked : e.mazos.includes(id)));
      if (!elegidos.length) { caja.checked = true; return; }
      e.mazos = elegidos;
      anotar('yonunca.mazos', elegidos);
      if (enLinea()) compartir();
    });
    const texto = tramo(m.nombre, 'nombre');
    const detalle = document.createElement('small'); detalle.textContent = m.detalle;
    texto.append(detalle);
    label.append(caja, texto);
    return item(label);
  }));
}
function pintarInicio() { pintarMazos('mazos-inicio'); mostrar('inicio'); }

function pintarSala() {
  pintarInvitacion('sala-invitacion');
  pintarGente();
  pintarMazos('mazos-sala');
  $('sala-empezar').disabled = e.jugadores.length < MINIMO;
  $('sala-ayuda').textContent = e.jugadores.length < MINIMO
    ? 'Para empezar falta una persona. Pasale el link o el código.'
    : 'Se puede entrar con el código aunque ya hayan empezado.';
  mostrar('sala');
}

const vos = (j) => (j.id === yo.id ? 'vos' : j.nombre);
function pintarFrase() {
  const online = enLinea();
  const visto = e.fase === 'visto';
  const mia = online && contesto(yo.id);
  const clave = `${sala?.codigo}.${e.n}.${e.frase}`;
  if ($('frase').dataset.clave !== clave) { $('frase').dataset.clave = clave; salio = performance.now(); }
  $('dicho').textContent = textoDe(e.frase);

  $('responder').hidden = !online || visto || mia;
  $('espera').hidden = !mia || visto;
  $('visto').hidden = !visto;
  $('cambiar').hidden = visto || !online;
  $('siguiente').hidden = online && !visto;
  $('resumen').hidden = !online || !e.vistas;
  $('a-la-sala').hidden = !online;
  $('invitar').hidden = !online;
  $('salir-online').hidden = !online;
  $('al-inicio').hidden = online;
  $('en-voz-alta').hidden = online;

  if (online) $('invitar').textContent = `Código ${sala.codigo}: invitar`;
  if (mia && !visto) {
    $('espera-mia').textContent = e.respuestas[yo.id] ? 'Contestaste: yo sí' : 'Contestaste: yo nunca';
    const nombres = faltan().map((j) => j.nombre);
    $('espera-faltan').textContent = nombres.length ? `${nombres.length === 1 ? 'Falta' : 'Faltan'} ${juntarNombres(nombres)}.` : '';
    $('mostrar-ya').hidden = !nombres.length || Object.keys(e.respuestas).length < 2;
  }
  if (visto) pintarVisto();
  mostrar('frase', 'dicho');
}
function pintarVisto() {
  // Primero los demás y al final "vos": "Ana y vos".
  const gente = [...e.jugadores].sort((a, b) => (a.id === yo.id) - (b.id === yo.id)).filter((j) => contesto(j.id));
  const si = gente.filter((j) => e.respuestas[j.id]).map(vos);
  const no = gente.filter((j) => !e.respuestas[j.id]).map(vos);
  $('visto-titulo').textContent = !si.length ? 'Nadie lo hizo'
    : !no.length && si.length > 1 ? (si.length === 2 ? 'Lo hicieron los dos' : 'Lo hicieron todos')
      : si.length === 1 ? (si[0] === 'vos' ? 'Lo hiciste vos' : `Lo hizo ${si[0]}`) : `Lo hicieron ${juntarNombres(si)}`;
  $('visto-texto').textContent = !si.length ? 'Zafaron. ¿O alguien miente?'
    : si.length === 1 && si[0] === 'vos' ? 'Te toca contar la historia.'
      : si.length === 1 ? `Que ${si[0]} cuente la historia.` : 'Cuenten la historia.';
  $('visto-detalle').hidden = !si.length || !no.length || gente.length < 3;
  $('visto-detalle').textContent = `Nunca: ${juntarNombres(no)}.`;
}

function pintarFin() {
  const gente = Object.values(e.cuenta).sort((a, b) => b.si - a.si);
  const mas = gente[0]?.si || 0;
  const primeros = gente.filter((c) => c.si === mas);
  $('fin-titulo').textContent = !mas ? 'Nadie hizo nada' : primeros.length > 1 ? 'Empate en prontuario' : `${primeros[0].nombre} hizo de todo`;
  $('fin-texto').textContent = `Contestaron igual en ${e.iguales} de ${e.vistas} ${e.vistas === 1 ? 'frase' : 'frases'}.`;
  $('fin-cuenta').replaceChildren(...gente.map((c) => {
    const fila = document.createElement('div');
    fila.append(tramo(c.nombre, 'nombre'), tramo(`Hizo ${c.si} de ${c.de}`, 'donde'));
    return item(fila);
  }));
  mostrar('fin', 'fin-titulo');
}

/* ---------- Botones ---------- */

$('una-pantalla').addEventListener('click', empezar);
$('sala-empezar').addEventListener('click', empezar);
$('respondo-si').addEventListener('click', () => responder(true));
$('respondo-no').addEventListener('click', () => responder(false));
$('mostrar-ya').addEventListener('click', revelar);
$('cambiar').addEventListener('click', () => { if (e.fase === 'frase' && performance.now() - salio > 450) otraFrase(); });
$('siguiente').addEventListener('click', () => { if (!enLinea() || e.fase === 'visto') otraFrase(); });
$('resumen').addEventListener('click', () => ir('fin'));
$('seguir').addEventListener('click', otraFrase);
$('a-la-sala').addEventListener('click', () => ir('sala'));
$('fin-sala').addEventListener('click', () => ir('sala'));
$('al-inicio').addEventListener('click', alInicio);
$('ver-reglas').addEventListener('click', () => $('reglas').showModal());
$('form-nombre').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const nombre = pedirNombre();
  if (nombre) { errorEntrar(''); entrar(nombre); }
});

/* ---------- Arranque ---------- */

async function cargarFrases() {
  if (location.protocol === 'file:') throw new Error('Abrí el juego con el archivo Jugar.bat, no con doble clic.');
  const res = await fetch('yo-nunca.json');
  if (!res.ok) throw new Error('No se encontró yo-nunca.json en la carpeta del juego.');
  let datos;
  try { datos = JSON.parse(await res.text()); } catch (error) {
    throw new Error(`yo-nunca.json tiene un error de escritura, casi siempre una coma o una comilla. Detalle: ${error.message}`);
  }
  if (!Array.isArray(datos.mazos) || !datos.mazos.length) throw new Error('yo-nunca.json no tiene ningún mazo.');
  for (const m of datos.mazos) {
    if (!/^[a-z]{1,20}$/.test(m.id) || !m.nombre || !Array.isArray(m.frases) || m.frases.length < 2 || m.frases.some((f) => typeof f !== 'string' || !f)) {
      throw new Error(`En yo-nunca.json, el mazo "${m.nombre || m.id}" tiene que tener "id" en minúsculas, "nombre" y una lista de "frases".`);
    }
  }
  return datos.mazos;
}

cargarFrases().then((lista) => {
  mazos = lista;
  const online = prepararEntrada((previa) => { e = { ...nueva(), ...previa.e }; miRespuesta = previa.miRespuesta || null; });
  if (online === true) { pintar(); revisar(); } else if (!online) alInicio();
}).catch((error) => {
  $('falla-detalle').textContent = error.message;
  mostrar('falla');
});
