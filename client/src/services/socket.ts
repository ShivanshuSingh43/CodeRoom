import { io, type Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/types";

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const URL = (import.meta.env.VITE_SOCKET_URL as string | undefined) || undefined;

export function createSocket(token: string): AppSocket {
  return io(URL as string, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionDelayMax: 5000,
  }) as unknown as AppSocket;
}

export interface Ack<T = object> { ok: boolean; error?: { code: string; message: string } & Partial<T> }

/** Emits an event and resolves with the server's acknowledgement (rejects on timeout/failure). */
export function emitAck<T = Record<string, unknown>>(socket: AppSocket, event: string, payload?: unknown, timeoutMs = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The server did not respond in time")), timeoutMs);
    (socket as unknown as Socket).emit(event, payload, (res: { ok: boolean; error?: { message: string; code: string } } & T) => {
      clearTimeout(timer);
      if (res?.ok) resolve(res);
      else reject(Object.assign(new Error(res?.error?.message ?? "Request failed"), { code: res?.error?.code }));
    });
  });
}
