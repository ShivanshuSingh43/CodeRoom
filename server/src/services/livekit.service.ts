import { AccessToken } from "livekit-server-sdk";
import { env } from "../config/env.js";
import { HttpError } from "../utils/http.js";
import type { AuthUser } from "../types/index.js";

export const livekitRoomName = (roomId: string) => `coderoom-${roomId}`;

/**
 * Issues a short-lived token scoped to ONE room. Membership must be verified by the caller.
 * The API secret never leaves the server; the browser only receives the signed JWT.
 */
export async function createLivekitToken(user: AuthUser, roomId: string) {
  if (!env.livekitConfigured) {
    throw new HttpError(503, "Video is not configured on this server (set LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET).", "LIVEKIT_NOT_CONFIGURED");
  }
  const room = livekitRoomName(roomId);
  const at = new AccessToken(env.LIVEKIT_API_KEY!, env.LIVEKIT_API_SECRET!, {
    identity: user.id,
    name: user.name,
    ttl: "2h",
    metadata: JSON.stringify({ role: user.role }),
  });
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false });
  return { token: await at.toJwt(), url: env.LIVEKIT_URL!, roomName: room };
}
