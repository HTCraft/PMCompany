import { io } from 'socket.io-client';
import { getAccessToken } from './auth.js';

let socket = null;
const listeners = new Map();

/**
 * Подключается к namespace /notifications.
 * Один socket на всё приложение. Повторный вызов возвращает существующий.
 */
export function connectNotificationsSocket() {
  if (socket?.connected) return socket;

  const token = getAccessToken();
  if (!token) {
    throw new Error('Нет access-токена для подключения к уведомлениям');
  }

  const SOCKET_URL = (import.meta.env.VITE_API_URL || '').replace(/\/api$/, '');

  socket = io(`${SOCKET_URL}/notifications`, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    auth: { token },
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
  });

  socket.on('connect', () => {
    if (import.meta.env.DEV) console.log('[notifications] подключён', socket.id);
  });

  socket.on('connect_error', (err) => {
    if (import.meta.env.DEV) console.warn('[notifications] ошибка подключения:', err.message);
  });

  socket.on('disconnect', (reason) => {
    if (import.meta.env.DEV) console.log('[notifications] отключён:', reason);
  });

  socket.on('auth:error', (data) => {
    console.error('[notifications] ошибка авторизации:', data.message);
  });

  return socket;
}

export function disconnectNotificationsSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
    listeners.clear();
  }
}

export function getNotificationsSocket() {
  return socket;
}

/**
 * Подписка на событие с сохранением ссылки на обработчик (для off).
 */
export function onNotification(event, handler) {
  if (!socket) return;
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  socket.on(event, handler);
}

export function offNotification(event, handler) {
  if (!socket) return;
  if (!listeners.has(event)) return;
  listeners.get(event).delete(handler);
  socket.off(event, handler);
}
