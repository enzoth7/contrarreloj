'use strict';

/* Lo que comparten los juegos: utilidades, la entrada con código y la invitación.
   Cada juego define JUEGO, e (la partida), pintar, pintarEntrar, recibir, mandarPartida y salir. */

let sala = null; // { codigo, canal, dentro, creando, vista, ... }
let yo = null; // { id, nombre }

const VENCE = 12 * 60 * 60 * 1000; // pasado ese tiempo no se intenta volver a la partida

const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';
const enLinea = () => Boolean(sala?.dentro);

function svg(tag, atributos = {}, ...hijos) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  el.append(...hijos);
  return el;
}
const alguno = (lista) => lista[Math.floor(Math.random() * lista.length)];
const juntarNombres = (lista) => lista.join(', ').replace(/, ([^,]*)$/, ' y $1');
function item(...partes) { const li = document.createElement('li'); li.append(...partes); return li; }
function tramo(texto, clase = '') { const s = document.createElement('span'); s.textContent = texto; s.className = clase; return s; }
const conVos = (j) => (j.id === yo.id ? `${j.nombre} (vos)` : j.nombre);
function leer(clave, porDefecto) {
  try { return JSON.parse(localStorage.getItem(clave)) ?? porDefecto; } catch { return porDefecto; }
}
function anotar(clave, valor) {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin almacenamiento se juega igual, solo no se recuerda */ }
}
function mostrar(id, foco) {
  if (!$(id).hidden && document.querySelectorAll('main:not([hidden])').length === 1) return;
  document.querySelectorAll('main').forEach((m) => { m.hidden = m.id !== id; });
  scrollTo(0, 0);
  if (foco) $(foco).focus({ preventScroll: true });
}

/* ---------- Entrar a una sala y dejarla ---------- */

function abrirSala(codigo, opciones) {
  sala?.canal.cerrar();
  sala = { codigo, dentro: false, ...opciones };
  const esta = sala;
  let aviso;
  sala.canal = abrirCanal(`${JUEGO.id}-${codigo}`, {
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
// Contesta uno solo: el primero que manda la partida hace callar a los demás.
function contestar() {
  clearTimeout(sala.respuesta);
  sala.respuesta = setTimeout(mandarPartida, 40 + Math.random() * 360);
}

const mismoNombre = (a, b) => a.toLowerCase() === b.toLowerCase();
// El nombre escrito, o nada si falta o ya lo usa otra persona.
function pedirNombre(repetir) {
  const nombre = $('nombre').value.trim().slice(0, 16);
  const repetido = !repetir && sala.vista?.jugadores.some((j) => mismoNombre(j.nombre, nombre));
  if (nombre && !repetido) return nombre;
  errorEntrar(nombre ? 'Ya hay alguien con ese nombre. Sumale una inicial.' : 'Escribí tu nombre.');
  $('nombre').focus();
  return '';
}
function crearSala(opciones) { errorEntrar(''); abrirSala(alAzar(6), { creando: true, ...opciones }); pintarEntrar(); $('nombre').focus(); }

function errorEntrar(texto) { $('entrar-error').textContent = texto; $('entrar-error').hidden = !texto; }
function noEsta() {
  cerrarSala();
  pintarEntrar();
  errorEntrar(`No encontramos esa partida de ${JUEGO.nombre}. Revisá el código y que alguien la tenga abierta en la pantalla.`);
  $('codigo').focus();
}
function cerrarSala() {
  if (!sala) return;
  clearTimeout(sala.buscando); clearTimeout(sala.respuesta);
  sala.canal.cerrar();
  sala = null;
  $('conexion').hidden = true;
}
function dejarSala() {
  const canal = sala?.canal;
  if (sala) { clearTimeout(sala.buscando); clearTimeout(sala.respuesta); }
  sala = null; yo = null;
  setTimeout(() => canal?.cerrar(), 300); // tiempo para que salga el último mensaje
  try { localStorage.removeItem(`${JUEGO.id}.online`); } catch { /* sin almacenamiento */ }
  $('conexion').hidden = true;
  soltarPantalla();
  history.replaceState(null, '', location.pathname);
}

// Primero el código (si se une) y, cuando aparece la partida, el nombre.
function pintarPasos(lista) {
  const buscando = Boolean(sala) && !lista;
  $('entrar-titulo').textContent = sala?.creando ? 'Crear partida' : 'Unirse a la partida';
  $('paso-codigo').hidden = Boolean(lista);
  $('codigo').disabled = buscando;
  $('buscar').disabled = buscando;
  $('buscar').textContent = buscando ? 'Buscando la partida…' : 'Buscar la partida';
  $('paso-nombre').hidden = !lista;
}

/* ---------- Gente en la sala, para los juegos sin equipos ---------- */

function pintarGente() {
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
}

/* ---------- Invitación ---------- */

const linkSala = () => `${location.origin}/?${JUEGO.parametro}=${sala.codigo}`;

function pintarInvitacion(destino) {
  $(destino).append($('invitacion'));
  if ($('codigo-sala').dataset.codigo === sala.codigo) return;
  $('codigo-sala').dataset.codigo = sala.codigo;
  $('codigo-sala').setAttribute('aria-label', `Código ${[...sala.codigo].join(' ')}`);
  $('codigo-sala').replaceChildren(...[...sala.codigo].map((l) => {
    const s = document.createElement('span'); s.textContent = l; s.setAttribute('aria-hidden', 'true'); return s;
  }));
  const qr = codigoQR(linkSala());
  $('qr').toggleAttribute('hidden', !qr);
  if (qr) {
    const d = qr.map((fila, y) => fila.map((b, x) => (b ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('');
    $('qr').replaceChildren(svg('rect', { width: 37, height: 37, fill: '#fff' }), svg('path', { d, fill: '#000' }));
  }
  $('compartir').textContent = navigator.share ? 'Compartir el link' : 'Copiar el link';
}

/* ---------- Pantalla encendida mientras se juega online ---------- */

let vigilia = null;
function prenderPantalla() { navigator.wakeLock?.request('screen').then((w) => { if (enLinea()) vigilia = w; else w.release(); }).catch(() => {}); }
function soltarPantalla() { vigilia?.release().catch(() => {}); vigilia = null; }

/* ---------- Arranque. retomar(previa) repone la partida guardada y devuelve al jugador ---------- */

function prepararEntrada(retomar) {
  $('crear').addEventListener('click', () => crearSala());
  $('unirse').addEventListener('click', () => { errorEntrar(''); $('codigo').value = ''; pintarEntrar(); $('codigo').focus(); });
  $('codigo').addEventListener('input', () => { $('codigo').value = limpiarCodigo($('codigo').value); errorEntrar(''); });
  $('nombre').value = leer('contrarreloj.nombre', '');
  $('form-codigo').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const codigo = limpiarCodigo($('codigo').value);
    if (codigo.length !== 6) { errorEntrar('El código tiene 6 letras o números.'); $('codigo').focus(); return; }
    errorEntrar(''); abrirSala(codigo, {}); pintarEntrar();
  });
  $('entrar-volver').addEventListener('click', () => { cerrarSala(); history.replaceState(null, '', location.pathname); pintar(); });
  document.querySelectorAll('[data-salir]').forEach((b) => b.addEventListener('click', () => { $('confirmar-salir').returnValue = 'no'; $('confirmar-salir').showModal(); }));
  $('confirmar-salir').addEventListener('close', () => { if ($('confirmar-salir').returnValue === 'si') salir(); });
  $('invitar').addEventListener('click', () => { pintarInvitacion('dialogo-invitacion'); $('dialogo-invitar').showModal(); });
  $('compartir').addEventListener('click', async () => {
    const boton = $('compartir');
    if (navigator.share) { navigator.share({ title: JUEGO.nombre, text: `Sumate a la partida de ${JUEGO.nombre}. Código: ${sala.codigo}`, url: linkSala() }).catch(() => {}); return; }
    try { await navigator.clipboard.writeText(linkSala()); boton.textContent = 'Link copiado'; } catch { boton.textContent = linkSala(); }
    setTimeout(() => { boton.textContent = 'Copiar el link'; }, 2500);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !sala) return;
    sala.canal.revisar();
    if (sala.dentro) { prenderPantalla(); sala.canal.enviar('hola', {}); }
  });

  // Con un link de invitación se va directo a entrar; si no, se vuelve a la partida que quedó abierta.
  const pedido = limpiarCodigo(new URLSearchParams(location.search).get('sala') || '');
  const previa = leer(`${JUEGO.id}.online`, null);
  const sigue = previa?.yo && previa.e && Date.now() - previa.cuando < VENCE;
  if (sigue && (!pedido || pedido === previa.codigo)) {
    yo = previa.yo;
    abrirSala(previa.codigo, { dentro: true, mio: retomar(previa) });
    history.replaceState(null, '', location.pathname);
    prenderPantalla();
    return true;
  }
  if (pedido.length === 6) { $('codigo').value = pedido; abrirSala(pedido, {}); pintarEntrar(); return 'entrando'; }
  return false;
}
