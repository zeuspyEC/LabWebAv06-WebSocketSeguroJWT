let ws = null;
let isConnected = false;
let token = null;

const messageDiv = document.querySelector('#messages');
const errorMessageSpan = document.querySelector('#errorMessage');
const connectionStatusSpan = document.querySelector('#connectionStatus');
const sessionInfo = document.querySelector('#sessionInfo');
const usernameInput = document.querySelector('#username');
const passwordInput = document.querySelector('#password');
const loginButton = document.querySelector('#login');
const messageTextarea = document.querySelector('#messageContent');

const mostrarError = (texto) => { errorMessageSpan.textContent = texto; };

const setConnectionState = (connected) => {
    isConnected = connected;
    connectionStatusSpan.textContent = connected ? 'Estado: Conectado (wss)' : 'Estado: Desconectado';
    connectionStatusSpan.classList.toggle('status-connected', connected);
    connectionStatusSpan.classList.toggle('status-disconnected', !connected);
    loginButton.value = connected ? 'Logout' : 'Login';
    usernameInput.disabled = connected;
    passwordInput.disabled = connected;
    if (!connected) sessionInfo.textContent = '';
};

// Envía usuario y contraseña al backend; si son correctos recibe un JWT y abre el WebSocket
const getJwtAuth = async () => {
    if (isConnected && ws) {
        ws.close();
        return;
    }
    mostrarError('');
    try {
        const response = await fetch('/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: usernameInput.value.trim(), password: passwordInput.value })
        });
        const data = await response.json();
        if (!response.ok) return mostrarError('Error: ' + data.error);
        token = data.token;
        passwordInput.value = '';
        openWsConnection(token);
        cargarUserInfo();
    } catch (err) {
        console.log(err);
        mostrarError('Error: no se pudo contactar al servidor.');
    }
};

// Consulta una ruta protegida enviando el JWT en la cabecera Authorization
const cargarUserInfo = async () => {
    const response = await fetch('/userInfo', { headers: { Authorization: 'Bearer ' + token } });
    const data = await response.json();
    if (response.ok) sessionInfo.textContent = `${data.username} · ${data.userInfo}`;
};

// Envía el mensaje si hay sesión y el campo no está vacío
const sendWsMessage = () => {
    const messageContent = messageTextarea.value.trim();
    if (!ws || ws.readyState !== WebSocket.OPEN) {
        return mostrarError('Error: debe iniciar sesión para enviar mensajes.');
    }
    if (messageContent === '') {
        return mostrarError('Error: el mensaje no puede estar vacío.');
    }
    mostrarError('');
    ws.send(messageContent);
    messageTextarea.value = '';
    messageTextarea.focus();
};

// Abre la conexión segura (wss) enviando el JWT como parámetro
const openWsConnection = (jwtAuth) => {
    if (ws) ws.close();
    ws = new WebSocket(`wss://${location.host}/ws?token=${encodeURIComponent(jwtAuth)}`);

    ws.onopen = () => {
        console.log('WebSocket connection established.');
        setConnectionState(true);
        messageTextarea.focus();
    };

    ws.onmessage = (event) => {
        console.log('WebSocket message received: ', event.data);
        const data = JSON.parse(event.data);
        if (data.type === 'error') return mostrarError('Error: ' + data.text);

        const item = document.createElement('div');
        item.className = 'message-item';
        const autor = document.createElement('strong');
        autor.textContent = data.username + ': ';
        const hora = document.createElement('time');
        hora.textContent = new Date(data.time).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
        // textContent evita que un mensaje con HTML se ejecute en la página
        item.append(autor, document.createTextNode(data.text), hora);
        messageDiv.appendChild(item);
        messageDiv.scrollTop = messageDiv.scrollHeight;
    };

    ws.onerror = (event) => console.log('WebSocket error received: ', event);

    ws.onclose = (event) => {
        console.log('WebSocket connection closed.', event.code);
        if (event.code === 4001) mostrarError('Error: su sesión expiró, vuelva a iniciar sesión.');
        ws = null;
        token = null;
        setConnectionState(false);
    };
};

document.querySelector('#authForm').addEventListener('submit', (e) => { e.preventDefault(); getJwtAuth(); });
document.querySelector('#messageForm').addEventListener('submit', (e) => { e.preventDefault(); sendWsMessage(); });
messageTextarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) sendWsMessage();
});

setConnectionState(false);
