# LabWebAv06 · WebSocket seguro (WSS) con JWT

Aplicaciones Web Avanzadas · Costa Erick · GR2SW

Chat que corre sobre **HTTPS y WSS** con un certificado autofirmado generado con OpenSSL. El acceso al chat
se controla con **JSON Web Tokens**: el backend firma un token al iniciar sesión y el servidor WebSocket lo
valida en el handshake, antes de abrir la conexión.

## Estructura

```
backend/index.js        Servidor Express sobre HTTPS, endpoints /auth y /userInfo, WebSocket seguro en /ws
backend/package.json    Dependencias: express, ws, jsonwebtoken
frontend/index.html     Login y chat
frontend/script.js      Autenticación, conexión wss y envío de mensajes
frontend/style.css      Estilos
```

`cert.pem` y `key.pem` **no se versionan** (la clave privada nunca se sube a un repositorio); se generan en
cada equipo con el paso 1.

## Ejecución

1. Generar el certificado dentro de `backend/` (OpenSSL viene incluido con Git for Windows):

   ```bash
   cd backend
   openssl req -x509 -newkey rsa:4096 -keyout key.pem -out cert.pem -days 365 -nodes
   ```

   Datos sugeridos: EC · Pichincha · Quito · EPN · FIS · **localhost** · correo institucional.

2. Instalar y levantar el servidor:

   ```bash
   npm install
   npm run dev        # node --watch index.js
   ```

3. Abrir `https://localhost:5000`, aceptar la advertencia del certificado autofirmado
   (Configuración avanzada → Continuar a localhost) e ingresar con `erick.costa` / `1234` o `userB` / `1234`.

## Cambios respecto al código de la guía

| Guía | Este proyecto | Motivo |
|---|---|---|
| `GET /auth?username=&password=` | `POST /auth` con JSON | La contraseña no queda en la URL, el historial ni los logs |
| El token se valida dentro del evento `connection` | Se valida en `verifyClient` | Una conexión sin token válido se rechaza con 401 sin llegar a abrirse |
| Se verifica el JWT de todos los clientes en cada mensaje | Se guarda `exp` al conectar y se compara la fecha | Mismo efecto (cierra sesiones expiradas) sin volver a verificar firmas |
| `innerHTML` para mostrar errores | `textContent` | Evita inyección de HTML en la página |
| URLs fijas `https://localhost:5000` | Rutas relativas y `location.host` | Funciona aunque cambie el puerto o el equipo |
| `/userInfo?token=` | Cabecera `Authorization: Bearer` | Forma estándar de enviar un token a una API |
| `for (i = 0; ...)` sin declarar | `Array.find` | La variable `i` era global implícita |

## Licencia

[MIT](LICENSE) © 2026 zeuspyEC. Trabajo individual de la asignatura Aplicaciones Web Avanzadas (EPN): el código propio es MIT. Las dependencias de npm (`express`, `ws`, `jsonwebtoken`) conservan sus licencias. Las guías del curso son del docente y no están en el repositorio.
