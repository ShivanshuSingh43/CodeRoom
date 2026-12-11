import type { Server } from "socket.io";

// Holder so services can broadcast without importing the socket layer (avoids import cycles).
let io: Server | null = null;

export const setIO = (server: Server) => { io = server; };
export const getIO = () => io;

export const roomName = (interviewId: string) => `interview:${interviewId}`;
export const interviewerRoom = (interviewId: string) => `interview:${interviewId}:interviewer`;

export function emitToInterview(interviewId: string, event: string, payload: unknown): void {
  io?.to(roomName(interviewId)).emit(event, payload);
}

export function emitToInterviewer(interviewId: string, event: string, payload: unknown): void {
  io?.to(interviewerRoom(interviewId)).emit(event, payload);
}
