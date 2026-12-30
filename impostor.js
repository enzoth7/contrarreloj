'use strict';

/* El Impostor: todos ven la misma palabra menos uno, que ve una pista.
   Como en Contrarreloj, cada celular tiene una copia entera de la partida y gana la versión más nueva.
   Los votos van aparte, uno por mensaje, para que dos personas puedan votar a la vez sin pisarse. */

const JUEGO = { id: 'impostor', nombre: 'El Impostor', parametro: 'impostor' };
const MINIMO = 3;
const TAPAR = 8000; // la carta se tapa sola, por si alguien deja el celular en la mesa
const FASES = ['sala', 'ronda', 'votar', 'echado', 'fin'];

const nueva = () => ({
  v: 0, de: '', fase: 'inicio', jugadores: [], sacados: [],
  n: 0, ronda: 0, palabra: '', pista: '', impostor: '', orden: [], fuera: [], empieza: '',
  urna: 0, votos: {}, candidatos: null, ultimo: null, usadas: [],
});
let e = nueva();
let palabras = [];
let elegido = null; // a quién está por votar esta persona
let miVoto = null; // { urna, a }, para volver a mandarlo si se perdió

const jugador = (id) => e.jugadores.find((j) => j.id === id);
const enMano = (id) => e.orden.find((j) => j.id === id);
const vivo = (id) => Boolean(enMano(id)) && !e.fuera.includes(id);
const vivos = () => e.orden.filter((j) => vivo(j.id));
const nombre = (id) => enMano(id)?.nombre || jugador(id)?.nombre || 'alguien';
const opciones = (id) => vivos().filter((j) => j.id !== id && (!e.candidatos || e.candidatos.includes(j.id)));
const faltanVotar = () => vivos().filter((j) => opciones(j.id).length && !e.votos[j.id]);
const alguno = (lista) => lista[Math.floor(Math.random() * lista.length)];
const juntarNombres = (lista) => lista.join(', ').replace(/, ([^,]*)$/, ' y $1');

/* ---------- Mandar y recibir la partida ---------- */

function guardarSala() { anotar('impostor.online', { codigo: sala.codigo, yo, cuando: Date.now(), e, miVoto }); }
function mandarPartida() { clearTimeout(sala.respuesta); sala.canal.enviar('partida', e); }
function compartir() {
  e.v += 1;
  e.de = yo.id;
  guardarSala();
  mandarPartida();
}
function ir(fase) { e.fase = fase; compartir(); pintar(); }

// Lo que llega por el canal lo pudo mandar cualquiera: se revisa antes de usarlo.
function partidaValida(p) {
  const entero = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  const texto = (t, max) => typeof t === 'string' && t.length <= max;
  const lista = (l, max, sirve) => Array.isArray(l) && l.length <= max && l.every(sirve);
  const gente = (l) => lista(l, 60, (j) => j && texto(j.id, 20) && j.id && texto(j.nombre, 16) && j.nombre);
  const id = (t) => texto(t, 20);
  return Boolean(p) && entero(p.v, 1, 1e9) && id(p.de) && FASES.includes(p.fase)
    && gente(p.jugadores) && gente(p.orden) && lista(p.sacados, 50, id) && lista(p.fuera, 60, id)
    && entero(p.n, 0, 1e6) && entero(p.ronda, 0, 1e4) && entero(p.urna, 0, 1e6)
    && texto(p.palabra, 60) && texto(p.pista, 60) && id(p.impostor) && id(p.empieza)
    && (p.fase === 'sala' || (p.orden.length >= MINIMO && p.orden.some((j) => j.id === p.impostor)))
    && p.votos && typeof p.votos === 'object' && !Array.isArray(p.votos) && lista(Object.entries(p.votos), 60, ([de, a]) => id(de) && id(a))
    && (p.candidatos === null || lista(p.candidatos, 60, id))
    && (p.ultimo === null || (typeof p.ultimo === 'object' && id(p.ultimo.id ?? '') && lista(p.ultimo.empate ?? [], 60, id)))
    && lista(p.usadas, 2000, (t) => texto(t, 60));
}

function recibir(tipo, datos) {
  if (!sala) return;
  if (tipo === 'hola') { if (sala.dentro) contestar(); return; }
  if (tipo === 'voto') { if (sala.dentro) recibirVoto(datos); return; }
  if (tipo !== 'partida' || !partidaValida(datos)) return;
  clearTimeout(sala.buscando);
  if (!sala.dentro) { sala.vista = datos; pintarEntrar(); return; }

  const mismaUrna = e.fase === 'votar' && datos.fase === 'votar' && e.urna === datos.urna;
  const antes = JSON.stringify(e);
  if (datos.v < e.v || (datos.v === e.v && datos.de < e.de)) {
    if (mismaUrna) e.votos = { ...datos.votos, ...e.votos };
    contestar();
  } else {
    clearTimeout(sala.respuesta);
    e = { ...nueva(), ...datos };
    if (mismaUrna) e.votos = { ...e.votos, ...JSON.parse(antes).votos };
    if (e.sacados.includes(yo.id)) { salir(true); return; }
    // Dos personas pueden haber entrado a la vez y una pisar a la otra: quien falta se vuelve a sumar.
    if (!jugador(yo.id)) { e.jugadores.push(yo); compartir(); }
    // Si mi voto no llegó a quien mandó esta partida, va de nuevo.
    if (e.fase === 'votar' && miVoto?.urna === e.urna && !datos.votos[yo.id]) { e.votos[yo.id] = miVoto.a; mandarVoto(); }
  }
  guardarSala();
  if (JSON.stringify(e) === antes) return;
  pintar();
  revisarVotos();
}

/* ---------- Crear, unirse y salir ---------- */

function pintarEntrar() {
  pintarPasos(sala && (sala.creando ? e : sala.vista));
  mostrar('entrar');
}
function entrar(como) {
  yo = { id: alAzar(12), nombre: como };
  anotar('contrarreloj.nombre', como);
  e = sala.creando ? { ...nueva(), fase: 'sala', usadas: leer('impostor.usadas', []) } : { ...nueva(), ...sala.vista };
  sala.creando = false; sala.dentro = true;
  e.jugadores.push(yo);
  history.replaceState(null, '', location.pathname);
  prenderPantalla();
  compartir(); pintar();
}
function salir(meSacaron = false) {
  if (enLinea() && !meSacaron) {
    e.jugadores = e.jugadores.filter((j) => j.id !== yo.id);
    if (['ronda', 'votar', 'echado'].includes(e.fase) && vivo(yo.id)) {
      e.fuera.push(yo.id); delete e.votos[yo.id];
      if (e.candidatos?.includes(yo.id)) e.candidatos = null;
      if (e.empieza === yo.id) e.empieza = siguiente(yo.id);
      if (quienGano()) { e.fase = 'fin'; e.ultimo = { id: yo.id, seFue: true }; }
    }
    compartir();
  }
  dejarSala();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  e = nueva(); miVoto = null; elegido = null;
  pintar();
  if (meSacaron) $('dialogo-sacado').showModal();
}

/* ---------- La partida ---------- */

function repartir() {
  if (e.jugadores.length < MINIMO) { ir('sala'); return; }
  let quedan = palabras.filter((p) => !e.usadas.includes(p.palabra));
  if (!quedan.length) { e.usadas = []; quedan = palabras; }
  const { palabra, pista } = alguno(quedan);
  e.usadas.push(palabra);
  anotar('impostor.usadas', e.usadas);
  const orden = e.jugadores.map((j) => ({ ...j }));
  Object.assign(e, {
    n: e.n + 1, ronda: 1, palabra, pista, orden, fuera: [], impostor: alguno(orden).id, empieza: alguno(orden).id,
    votos: {}, candidatos: null, ultimo: null,
  });
  ir('ronda');
}
// Quien sigue en la vuelta, salteando a los que ya salieron.
function siguiente(id) {
  const desde = e.orden.findIndex((j) => j.id === id);
  const vuelta = [...e.orden.slice(desde + 1), ...e.orden.slice(0, desde + 1)];
  return vuelta.find((j) => vivo(j.id))?.id || id;
}
function quienGano() {
  if (e.fuera.includes(e.impostor)) return 'grupo';
  return vivos().length <= 2 ? 'impostor' : null;
}
function abrirUrna(candidatos) {
  Object.assign(e, { urna: e.urna + 1, votos: {}, candidatos });
  ir('votar');
}

function mandarVoto() { sala.canal.enviar('voto', { urna: miVoto.urna, de: yo.id, a: miVoto.a }); }
function recibirVoto(voto) {
  if (!voto || typeof voto.de !== 'string' || !Number.isInteger(voto.urna)) return;
  if (voto.urna > e.urna) { sala.canal.enviar('hola', {}); return; }
  if (e.fase !== 'votar' || voto.urna !== e.urna || e.votos[voto.de]) return;
  if (!vivo(voto.de) || !opciones(voto.de).some((j) => j.id === voto.a)) return;
  e.votos[voto.de] = voto.a;
  guardarSala(); pintar(); revisarVotos();
}
// Cierra quien puso el último voto. Si no llega a hacerlo, lo cierra otro con el mismo resultado.
let cierre;
function revisarVotos(ultimo) {
  clearTimeout(cierre);
  if (e.fase !== 'votar' || faltanVotar().length) return;
  if (ultimo) { contarVotos(); return; }
  cierre = setTimeout(() => { if (enLinea() && e.fase === 'votar' && !faltanVotar().length) contarVotos(); }, 400 + Math.random() * 600);
}
function contarVotos() {
  const cuenta = {};
  for (const j of vivos()) {
    const a = e.votos[j.id];
    if (opciones(j.id).some((o) => o.id === a)) cuenta[a] = (cuenta[a] || 0) + 1;
  }
  const mas = Math.max(0, ...Object.values(cuenta));
  if (!mas) return;
  const primeros = e.orden.map((j) => j.id).filter((id) => cuenta[id] === mas);
  if (primeros.length > 1) {
    e.ultimo = { empate: primeros, otra: !e.candidatos };
    ir('echado');
    return;
  }
  e.fuera.push(primeros[0]);
  e.ultimo = { id: primeros[0] };
  ir(quienGano() ? 'fin' : 'echado');
}

/* ---------- Pantallas ---------- */

function pintar() {
  if (e.fase !== 'ronda') taparCarta();
  if (e.fase !== 'votar') elegido = null;
  ({ inicio: () => mostrar('inicio'), sala: pintarSala, ronda: pintarRonda, votar: pintarVotar, echado: pintarEchado, fin: pintarFin })[e.fase]();
}
function item(...partes) { const li = document.createElement('li'); li.append(...partes); return li; }
function tramo(texto, clase = '') { const s = document.createElement('span'); s.textContent = texto; s.className = clase; return s; }
const conVos = (j) => (j.id === yo.id ? `${j.nombre} (vos)` : j.nombre);

function pintarSala() {
  pintarInvitacion('sala-invitacion');
  $('sala-gente').replaceChildren(...e.jugadores.map((j) => {
    const li = item(tramo(conVos(j), 'nombre'));
    if (j.id !== yo.id) {
      const sacar = document.createElement('button');
      sacar.type = 'button'; sacar.className = 'boton-texto'; sacar.textContent = 'Sacar';
      sacar.setAttribute('aria-label', `Sacar a ${j.nombre}`);
      sacar.addEventListener('click', () => {
        e.jugadores = e.jugadores.filter((x) => x.id !== j.id);
        e.sacados = [...e.sacados, j.id].slice(-50);
        compartir(); pintar();
      });
      li.append(sacar);
    }
    return li;
  }));
  const faltan = MINIMO - e.jugadores.length;
  $('sala-empezar').disabled = faltan > 0;
  $('sala-ayuda').textContent = faltan > 0
    ? `Para empezar ${faltan === 1 ? 'falta una persona' : `faltan ${faltan} personas`}.`
    : 'Quien entre con la partida empezada juega en la siguiente.';
  mostrar('sala');
}

let abierta = false;
let tapado;
function taparCarta() { clearTimeout(tapado); abierta = false; }
function pintarCarta() {
  const carta = $('carta');
  const soy = e.impostor === yo.id;
  carta.classList.toggle('abierta', abierta);
  // La palabra solo existe en la pantalla mientras la carta está dada vuelta.
  if (abierta) carta.replaceChildren(tramo(soy ? 'Sos el impostor. Tu pista' : 'Tu palabra'), tramo(soy ? e.pista : e.palabra, 'secreto'), tramo('Tocá para taparla'));
  else carta.replaceChildren(tramo('Tocá para ver tu palabra', 'invitar-a-ver'));
}
function pintarRonda() {
  const clave = `${sala.codigo}.${e.n}.${e.ronda}`;
  if ($('ronda').dataset.clave !== clave) { $('ronda').dataset.clave = clave; taparCarta(); }
  const juega = Boolean(enMano(yo.id));
  $('ronda-titulo').textContent = `Ronda ${e.ronda}`;
  $('carta').hidden = !juega;
  if (juega) pintarCarta();
  $('ronda-aviso').hidden = vivo(yo.id);
  $('ronda-aviso').textContent = juega ? 'Te echaron. Podés mirar, sin dar pistas.' : 'Esta partida ya empezó. Jugás en la siguiente.';
  $('ronda-empieza').textContent = e.empieza === yo.id ? 'Empezás vos' : `Empieza ${nombre(e.empieza)}`;
  const desde = e.orden.findIndex((j) => j.id === e.empieza);
  const vuelta = [...e.orden.slice(desde), ...e.orden.slice(0, desde)];
  $('ronda-orden').replaceChildren(...[...vuelta.filter((j) => vivo(j.id)), ...vuelta.filter((j) => !vivo(j.id))].map((j) => {
    const li = item(tramo(conVos(j), 'nombre'));
    if (!vivo(j.id)) { li.className = 'afuera'; li.append(tramo('afuera')); }
    return li;
  }));
  $('invitar').textContent = `Código ${sala.codigo}: invitar`;
  mostrar('ronda', 'ronda-titulo');
}

function pintarVotar() {
  const voto = e.votos[yo.id];
  const lista = vivo(yo.id) ? opciones(yo.id) : [];
  const puede = !voto && lista.length > 0;
  if (!lista.some((j) => j.id === elegido)) elegido = null;
  $('votar-titulo').textContent = e.candidatos ? '¿Quién de los empatados?' : '¿Quién es el impostor?';
  $('form-voto').hidden = !puede;
  if (puede) {
    // Mientras se elige no se rehace la lista, para no perder el foco si vota otra persona.
    const clave = `${e.urna}.${lista.map((j) => j.id)}`;
    if ($('opciones').dataset.clave !== clave) {
      $('opciones').dataset.clave = clave;
      $('opciones').replaceChildren(...lista.map((j) => {
        const label = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio'; radio.name = 'voto'; radio.value = j.id;
        radio.addEventListener('change', () => { elegido = j.id; pintarBotonVoto(); });
        label.append(radio, tramo(j.nombre, 'nombre'));
        return item(label);
      }));
    }
    pintarBotonVoto();
  }
  $('votar-estado').hidden = puede;
  $('votar-estado').textContent = voto ? `Votaste a ${nombre(voto)}.` : vivo(yo.id) ? 'En este desempate no votás.' : 'Están votando.';
  const faltan = faltanVotar();
  const otros = faltan.filter((j) => j.id !== yo.id).map((j) => j.nombre);
  $('votar-faltan').textContent = otros.length ? `${otros.length === 1 ? 'Falta que vote' : 'Faltan votar'} ${juntarNombres(otros)}.` : puede ? 'Solo falta tu voto.' : '';
  $('cerrar-votos').hidden = puede || !faltan.length || !Object.keys(e.votos).length;
  $('seguir-hablando').hidden = Boolean(e.candidatos) || Object.keys(e.votos).length > 0;
  mostrar('votar', 'votar-titulo');
}
function pintarBotonVoto() {
  $('dar-voto').disabled = !elegido;
  $('dar-voto').textContent = elegido ? `Votar a ${nombre(elegido)}` : 'Elegí a quién votar';
}

function pintarVotos(lista) {
  $(lista).replaceChildren(...e.orden.filter((j) => e.votos[j.id]).map((j) => item(`${j.nombre} votó a ${nombre(e.votos[j.id])}`)));
}
function pintarEchado() {
  const u = e.ultimo || {};
  if (u.empate) {
    $('echado-titulo').textContent = 'Empate';
    $('echado-texto').textContent = u.otra ? `Entre ${juntarNombres(u.empate.map(nombre))}. Se vota de nuevo solo entre ellos.` : 'Empataron otra vez, así que no sale nadie.';
  } else {
    $('echado-titulo').textContent = u.id === yo.id ? 'Te echaron' : `Echaron a ${nombre(u.id)}`;
    $('echado-texto').textContent = `No era el impostor. Quedan ${vivos().length}.`;
  }
  $('seguir').textContent = u.otra ? 'Votar de nuevo' : `Empezar la ronda ${e.ronda + 1}`;
  pintarVotos('echado-votos');
  mostrar('echado', 'echado-titulo');
}
function pintarFin() {
  const grupo = quienGano() === 'grupo';
  const u = e.ultimo || {};
  $('fin').dataset.gano = grupo ? 'grupo' : 'impostor';
  $('fin-titulo').textContent = grupo ? 'Ganó el grupo' : 'Ganó el impostor';
  $('fin-texto').textContent = grupo
    ? (u.seFue ? `${nombre(e.impostor)} era el impostor y se fue de la partida.` : e.impostor === yo.id ? 'Te descubrieron: eras el impostor.' : `Descubrieron a ${nombre(e.impostor)}, que era el impostor.`)
    : e.impostor === yo.id ? 'Eras vos y llegaste a los últimos dos.' : `Era ${nombre(e.impostor)} y llegó a los últimos dos.`;
  $('fin-palabra').textContent = e.palabra;
  $('fin-pista').textContent = e.pista;
  pintarVotos('fin-votos');
  mostrar('fin', 'fin-titulo');
}

/* ---------- Botones ---------- */

$('sala-empezar').addEventListener('click', repartir);
$('otra').addEventListener('click', repartir);
$('a-la-sala').addEventListener('click', () => ir('sala'));
$('carta').addEventListener('click', () => {
  const abrir = !abierta;
  taparCarta();
  abierta = abrir;
  if (abrir) tapado = setTimeout(() => { taparCarta(); if (e.fase === 'ronda') pintarCarta(); }, TAPAR);
  pintarCarta();
});
$('a-votar').addEventListener('click', () => abrirUrna(null));
$('seguir-hablando').addEventListener('click', () => ir('ronda'));
$('form-voto').addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (!elegido || e.fase !== 'votar' || e.votos[yo.id]) return;
  miVoto = { urna: e.urna, a: elegido };
  e.votos[yo.id] = elegido;
  guardarSala(); mandarVoto(); pintar(); revisarVotos(true);
});
$('cerrar-votos').addEventListener('click', contarVotos);
$('seguir').addEventListener('click', () => {
  if (e.fase !== 'echado') return;
  if (e.ultimo?.otra) {
    const quedan = e.ultimo.empate.filter(vivo);
    abrirUrna(quedan.length > 1 ? quedan : null);
    return;
  }
  e.ronda += 1;
  e.empieza = siguiente(e.empieza);
  ir('ronda');
});
$('ver-reglas').addEventListener('click', () => $('reglas').showModal());
$('terminar').addEventListener('click', () => { $('confirmar-terminar').returnValue = 'no'; $('confirmar-terminar').showModal(); });
$('confirmar-terminar').addEventListener('close', () => { if ($('confirmar-terminar').returnValue === 'si' && enLinea()) ir('sala'); });
$('form-nombre').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const como = $('nombre').value.trim().slice(0, 16);
  if (!como) { errorEntrar('Escribí tu nombre.'); $('nombre').focus(); return; }
  if (sala.vista?.jugadores.some((j) => j.nombre.toLowerCase() === como.toLowerCase())) {
    errorEntrar('Ya hay alguien con ese nombre. Sumale una inicial.'); $('nombre').focus(); return;
  }
  errorEntrar(''); entrar(como);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden' || !abierta) return;
  taparCarta(); pintarCarta();
});

/* ---------- Arranque ---------- */

async function cargarPalabras() {
  if (location.protocol === 'file:') throw new Error('Abrí el juego con el archivo Jugar.bat, no con doble clic.');
  const res = await fetch('impostor.json');
  if (!res.ok) throw new Error('No se encontró impostor.json en la carpeta del juego.');
  let datos;
  try { datos = JSON.parse(await res.text()); } catch (error) {
    throw new Error(`impostor.json tiene un error de escritura, casi siempre una coma o una comilla. Detalle: ${error.message}`);
  }
  if (!Array.isArray(datos.palabras) || !datos.palabras.length) throw new Error('impostor.json no tiene ninguna palabra.');
  const mal = datos.palabras.findIndex((p) => typeof p.palabra !== 'string' || !p.palabra || typeof p.pista !== 'string' || !p.pista || p.palabra.length > 60 || p.pista.length > 60);
  if (mal >= 0) throw new Error(`En impostor.json, la palabra número ${mal + 1} tiene que tener "palabra" y "pista", de hasta 60 letras.`);
  return datos.palabras;
}

cargarPalabras().then((lista) => {
  palabras = lista;
  const online = prepararEntrada((previa) => { e = { ...nueva(), ...previa.e }; miVoto = previa.miVoto || null; });
  if (online !== 'entrando') pintar();
}).catch((error) => {
  $('falla-detalle').textContent = error.message;
  mostrar('falla');
});
