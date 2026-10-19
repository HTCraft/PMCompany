import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './auth';

let socket: Socket | null = null;

const WS_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
  : window.location.origin;

export function getTranscriptionSocket(): Socket {
  if (socket) return socket;
  socket = io(`${WS_URL}/transcription`, {
    transports: ['websocket'],
    auth: { token: getAccessToken() },
    autoConnect: false,
  });
  return socket;
}

export function disconnectTranscriptionSocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}