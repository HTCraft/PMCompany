import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './auth';

let socket: Socket | null = null;

const WS_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
  : window.location.origin; // dev — через Vite proxy

export function getVideoSocket(): Socket {
  if (socket) return socket;
  socket = io(`${WS_URL}/video`, {
    transports: ['websocket'],
    auth: { token: getAccessToken() },
    autoConnect: false,
  });
  return socket;
}

export function disconnectVideoSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}