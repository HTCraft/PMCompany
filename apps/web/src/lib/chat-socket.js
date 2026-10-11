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

  const SOCKET_URL = (import.meta.env.VITE_API_URL || '').replace(/\/api$/, '');

  socket = io(`${SOCKET_URL}/chat`, {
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

// ============================================================
// Загрузка вложений через REST
// ============================================================

/**
 * Загружает изображение в комнату.
 *
 * @param {string} roomId
 * @param {File} file
 * @param {string} [content] — опциональная подпись
 * @returns {Promise<object>} — созданное сообщение
 */
export async function uploadImage(roomId, file, content = '') {
  return uploadFile(`/chat/rooms/${roomId}/messages/upload-image`, file, content);
}

/**
 * Загружает видео в комнату.
 * На сервере будет сгенерировано превью и проверена длительность.
 *
 * @param {string} roomId
 * @param {File} file
 * @param {string} [content]
 * @returns {Promise<object>}
 */
export async function uploadVideo(roomId, file, content = '') {
  return uploadFile(`/chat/rooms/${roomId}/messages/upload-video`, file, content);
}

/**
 * Общая функция загрузки.
 */
async function uploadFile(endpoint, file, content) {
  const { apiFetch } = await import('./api.js');

  const formData = new FormData();
  formData.append('file', file);
  if (content) formData.append('content', content);

  const res = await apiFetch(endpoint, {
    method: 'POST',
    body: formData,
    // Content-Type НЕ устанавливаем — FormData сам выставит multipart/form-data с boundary
  });

  if (!res.ok) {
    let msg = `Ошибка ${res.status}`;
    try {
      const data = await res.json();
      msg = data.message || msg;
    } catch {
      // игнорируем
    }
    throw new Error(msg);
  }

  return res.json();
}

/**
 * Определяет тип файла (для выбора эндпоинта загрузки).
 */
export function detectFileKind(file) {
  if (!file) return null;
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  // fallback по расширению
  const ext = file.name.toLowerCase().split('.').pop();
  const imageExts = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
  const videoExts = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v', 'wmv', 'flv', 'mpeg', 'mpg', 'ogv'];
  if (imageExts.includes(ext)) return 'image';
  if (videoExts.includes(ext)) return 'video';
  return null;
}

/**
 * Проверка ограничений перед загрузкой (быстрая, клиентская).
 * Возвращает { ok: boolean, error?: string }
 */
export function validateFile(file, kind) {
  if (!file) return { ok: false, error: 'Файл не выбран' };

  const MAX_IMAGE = 5 * 1024 * 1024;       // 5 МБ
  const MAX_VIDEO = 100 * 1024 * 1024;     // 100 МБ

  if (kind === 'image' && file.size > MAX_IMAGE) {
    return { ok: false, error: 'Изображение больше 5 МБ' };
  }
  if (kind === 'video' && file.size > MAX_VIDEO) {
    return { ok: false, error: 'Видео больше 100 МБ' };
  }

  return { ok: true };
}
