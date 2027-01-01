// Servidor local de Contrarreloj. Sin dependencias.
//   node servidor.mjs            queda visible en la red wifi (para jugar desde el celular)
//   node servidor.mjs --solo-pc  solo responde en esta computadora
//   node servidor.mjs --abrir    además abre el navegador
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const carpeta = path.dirname(fileURLToPath(import.meta.url));
const soloPc = process.argv.includes('--solo-pc');
const abrir = process.argv.includes('--abrir');
let puerto = Number(process.env.PORT) || 5151;
let intentos = 10;

// Solo se sirven estos archivos: nada más de la carpeta queda expuesto.
const archivos = {
  '/': ['index.html', 'text/html'],
  '/contrarreloj': ['contrarreloj.html', 'text/html'],
  '/impostor': ['impostor.html', 'text/html'],
  '/yo-nunca': ['yo-nunca.html', 'text/html'],
  '/estilos.css': ['estilos.css', 'text/css'],
  '/juego.js': ['juego.js', 'text/javascript'],
  '/online.js': ['online.js', 'text/javascript'],
  '/comun.js': ['comun.js', 'text/javascript'],
  '/sala.js': ['sala.js', 'text/javascript'],
  '/impostor.js': ['impostor.js', 'text/javascript'],
  '/yo-nunca.js': ['yo-nunca.js', 'text/javascript'],
  '/visitas.js': ['visitas.js', 'text/javascript'],
  '/cartas.json': ['cartas.json', 'application/json'],
  '/impostor.json': ['impostor.json', 'application/json'],
  '/yo-nunca.json': ['yo-nunca.json', 'application/json'],
  '/favicon.svg': ['favicon.svg', 'image/svg+xml'],
  '/icono-180.png': ['icono-180.png', 'image/png'],
  '/icono-192.png': ['icono-192.png', 'image/png'],
  '/icono-512.png': ['icono-512.png', 'image/png'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
};

const servidor = http.createServer(async (req, res) => {
  const pedido = archivos[req.url.split('?')[0]];
  if (!pedido) { res.writeHead(404).end(); return; }
  try {
    const contenido = await readFile(path.join(carpeta, pedido[0]));
    res.writeHead(200, { 'Content-Type': `${pedido[1]}; charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(contenido);
  } catch {
    res.writeHead(500).end(`No se pudo leer ${pedido[0]}`);
  }
});

servidor.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && intentos-- > 0) { puerto++; escuchar(); return; }
  console.error('No se pudo iniciar:', error.message);
  process.exit(1);
});

servidor.on('listening', () => {
  const local = `http://localhost:${puerto}`;
  console.log('\n  CONTRARRELOJ\n');
  console.log(`  En esta computadora:  ${local}`);
  if (!soloPc) {
    const ips = Object.values(os.networkInterfaces()).flat()
      .filter((r) => r.family === 'IPv4' && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(r.address)); // solo redes de casa, sin VPN
    for (const { address } of ips) console.log(`  En el celular (mismo wifi):  http://${address}:${puerto}`);
  }
  console.log('\n  Para cerrar el juego, cerrá esta ventana.\n');
  if (abrir && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', local], { detached: true, stdio: 'ignore' }).unref();
  }
});

function escuchar() { servidor.listen(puerto, soloPc ? '127.0.0.1' : '0.0.0.0'); }
escuchar();
