import { io } from 'socket.io-client';
import { getAccessToken } from './auth.js';

let socket = null;
const listeners = new Map();

/**
 * Подключается к WebSocket-серверу чата.
 * Возвращает socket-инстанс. Повторный вызов возвращает тот же инстанс.
 */
export function connectChatSocket() {
  if (socket?.connected) return socket;

  const token = getAccessToken();
  if (!token) {
    throw new Error('Нет access-токена для подключения к чату');
  }

  socket = io('/chat', {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    auth: { token },
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });

  socket.on('connect', () => {
    if (import.meta.env.DEV) console.log('[chat] подключён', socket.id);
  });

  socket.on('connect_error', (err) => {
    if (import.meta.env.DEV) console.warn('[chat] ошибка подключения:', err.message);
  });

  socket.on('disconnect', (reason) => {
    if (import.meta.env.DEV) console.log('[chat] отключён:', reason);
  });

  socket.on('auth:error', (data) => {
    if (import.meta.env.DEV) console.error('[chat] ошибка авторизации:', data.message);
  });

  return socket;
}

/**
 * Отключает WebSocket.
 */
export function disconnectChatSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
    listeners.clear();
  }
}

/**
 * Возвращает текущий socket-инстанс (может быть null).
 */
export function getSocket() {
  return socket;
}

/**
 * Подписка на событие с автоматическим удалением предыдущего
 * обработчика того же типа.
 *
 * @param {string} event
 * @param {Function} handler
 */
export function on(event, handler) {
  if (!socket) return;
  if (!listeners.has(event)) listeners.set(event, new Set());
  const handlers = listeners.get(event);
  handlers.add(handler);
  socket.on(event, handler);
}

/**
 * Отписка от события.
 */
export function off(event, handler) {
  if (!socket) return;
  if (!listeners.has(event)) return;
  const handlers = listeners.get(event);
  handlers.delete(handler);
  socket.off(event, handler);
}

/**
 * Отправка события на сервер с ack-ответом.
 * Возвращает Promise с ответом.
 *
 * @param {string} event
 * @param {*} payload
 * @param {number} timeout
 */
export function emit(event, payload = {}, timeout = 5000) {
  return new Promise((resolve, reject) => {
    if (!socket) {
      reject(new Error('WebSocket не подключён'));
      return;
    }

    const timer = setTimeout(() => {
      reject(new Error('Таймаут ожидания ответа'));
    }, timeout);

    socket.emit(event, payload, (response) => {
      clearTimeout(timer);
      resolve(response);
    });
  });
}
