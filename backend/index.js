const https = require('https');
const fs = require('fs');
const path = require('path');
const express = require('express');
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');

const PORT = Number(process.env.PORT) || 5000;
// En producción la clave debe venir del entorno; el valor por defecto es solo para la práctica
const JWT_SECRET = process.env.JWT_SECRET || 'epn-fis-lab06-clave-de-desarrollo';
const TOKEN_MINUTOS = 15;

// Usuarios de prueba. En un sistema real estarían en una base de datos con la clave cifrada.
const userCredentials = [
  { username: 'erick.costa', password: '1234', userId: 1, userInfo: 'Soy Erick Costa, estudiante de la FIS.' },
  { username: 'userB', password: '1234', userId: 2, userInfo: 'I am userB.' },
  { username: 'userC', password: 'passwordC', userId: 3, userInfo: 'I am userC.' }
];

const app = express();
app.use(express.json({ limit: '5kb' }));
app.use(express.static(path.join(__dirname, '../frontend')));

/* ---------- Autenticación: entrega un JWT firmado ---------- */
// Se usa POST con JSON (no GET con ?password=) para que la clave no quede en el historial
// del navegador ni en los registros del servidor.
app.post('/auth', (req, res) => {
  const { username = '', password = '' } = req.body || {};
  const usuario = userCredentials.find((u) => u.username === username && u.password === password);
  if (!usuario) return res.status(401).json({ error: 'Credenciales incorrectas.' });

  const token = jwt.sign({ sub: usuario.userId, username: usuario.username }, JWT_SECRET, {
    expiresIn: TOKEN_MINUTOS * 60
  });
  console.log(`Token emitido para ${usuario.username} (expira en ${TOKEN_MINUTOS} min)`);
  res.json({ token, expiresIn: TOKEN_MINUTOS * 60 });
});

// Ruta protegida: solo responde si llega un JWT válido en la cabecera Authorization
app.get('/userInfo', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  jwt.verify(token, JWT_SECRET, (err, datos) => {
    if (err) return res.status(401).json({ error: 'Token inválido o expirado.' });
    const usuario = userCredentials.find((u) => u.userId === datos.sub);
    res.json({ username: datos.username, userInfo: usuario ? usuario.userInfo : '' });
  });
});

/* ---------- Servidor HTTPS con el certificado autofirmado ---------- */
let credenciales;
try {
  credenciales = {
    cert: fs.readFileSync(path.join(__dirname, 'cert.pem')),
    key: fs.readFileSync(path.join(__dirname, 'key.pem'))
  };
} catch {
  console.error('No se encontraron cert.pem y key.pem en la carpeta backend. Ver README (generar certificado).');
  process.exit(1);
}
const server = https.createServer(credenciales, app);

/* ---------- WebSocket seguro (wss) en la ruta /ws ---------- */
// El JWT se valida en el handshake: si no es válido, la conexión ni siquiera se abre (401).
const wss = new WebSocket.Server({
  server,
  path: '/ws',
  verifyClient: (info, aceptar) => {
    const token = new URL(info.req.url, 'https://localhost').searchParams.get('token');
    jwt.verify(token || '', JWT_SECRET, (err, datos) => {
      if (err) return aceptar(false, 401, 'Token inválido o expirado');
      info.req.usuario = datos;
      aceptar(true);
    });
  }
});

const clientes = new Map(); // ws -> datos del token (username, exp)

wss.on('connection', (ws, req) => {
  const usuario = req.usuario;
  clientes.set(ws, usuario);
  console.log(`Cliente conectado: ${usuario.username}. Total: ${clientes.size}`);

  ws.on('message', (data) => {
    // El token pudo expirar con la conexión abierta: se revisa antes de aceptar el mensaje
    if (Date.now() / 1000 >= usuario.exp) {
      ws.send(JSON.stringify({ type: 'error', text: 'Su token ya no es válido. Vuelva a iniciar sesión.' }));
      return ws.close(4001, 'Token expirado');
    }
    const text = data.toString().trim();
    if (!text || text.length > 500) {
      return ws.send(JSON.stringify({ type: 'error', text: 'El mensaje debe tener entre 1 y 500 caracteres.' }));
    }

    const mensaje = JSON.stringify({ type: 'message', username: usuario.username, text, time: new Date().toISOString() });
    for (const [cliente, datos] of clientes) {
      if (Date.now() / 1000 >= datos.exp) {
        cliente.send(JSON.stringify({ type: 'error', text: 'Su token ya no es válido. Vuelva a iniciar sesión.' }));
        cliente.close(4001, 'Token expirado');
      } else if (cliente.readyState === WebSocket.OPEN) {
        cliente.send(mensaje);
      }
    }
  });

  ws.on('close', () => {
    clientes.delete(ws);
    console.log(`Cliente desconectado: ${usuario.username}. Total: ${clientes.size}`);
  });

  ws.on('error', (error) => console.error('Error WebSocket:', error.message));
});

server.listen(PORT, () => {
  console.log(`WebSocket Server running on https://localhost:${PORT}`);
});
