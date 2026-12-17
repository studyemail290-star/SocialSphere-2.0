import { io, type Socket } from 'socket.io-client';
import { auth } from './firebase.ts';

let socketInstance: Socket | null = null;

export async function connectSocket(): Promise<Socket | null> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;

  if (socketInstance?.connected) {
    return socketInstance;
  }

  const token = await user.getIdToken();
  if (socketInstance) {
    socketInstance.auth = { token };
    socketInstance.connect();
    return socketInstance;
  }

  socketInstance = io({
    path: '/socket.io',
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
  });

  return socketInstance;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function getSocket(): Socket | null {
  return socketInstance;
}
