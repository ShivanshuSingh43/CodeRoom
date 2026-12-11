import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Mic, MicOff, Monitor, MonitorOff, PhoneOff, Video, VideoOff } from "lucide-react";
import { ConnectionState, Room as LkRoom, RoomEvent, Track, type Participant as LkParticipant } from "livekit-client";
import { Badge, Button, Spinner } from "@/components/ui";
import { ApiError, api } from "@/services/api";
import { cn } from "@/lib/utils";

type Status = "idle" | "connecting" | "connected" | "reconnecting" | "error" | "unconfigured";

const deviceError = (e: unknown, what: string) => {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return `${what} permission was denied. Allow it for this site in your browser settings, then try again.`;
  if (name === "NotFoundError") return `No ${what.toLowerCase()} was found on this device.`;
  if (name === "NotReadableError") return `${what} is in use by another application.`;
  return `Could not start ${what.toLowerCase()}.`;
};

function Tile({ p, local, tick, big }: { p: LkParticipant; local: boolean; tick: number; big?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const cam = p.getTrackPublication(Track.Source.Camera);
  const mic = p.getTrackPublication(Track.Source.Microphone);
  const camOn = !!cam?.track && !cam.isMuted;
  const micOn = !!mic?.track && !mic.isMuted;

  useEffect(() => {
    const t = cam?.track; const el = video.current;
    if (!t || !el) return;
    t.attach(el);
    return () => { t.detach(el); };
  }, [cam?.track, tick]);
  useEffect(() => {
    if (local) return; // never play your own microphone back to yourself
    const t = mic?.track; const el = audio.current;
    if (!t || !el) return;
    t.attach(el);
    return () => { t.detach(el); };
  }, [mic?.track, local, tick]);

  const name = p.name || p.identity;
  return (
    <div className={cn("relative overflow-hidden rounded-md border border-border bg-muted", big ? "aspect-video" : "aspect-video")}>
      <video ref={video} autoPlay playsInline muted={local} className={cn("h-full w-full object-cover", !camOn && "hidden", local && "-scale-x-100")} />
      {!camOn && <div className="grid h-full w-full place-items-center"><span className="grid h-10 w-10 place-items-center rounded-full bg-input text-sm font-semibold">{name.slice(0, 1).toUpperCase()}</span></div>}
      {!local && <audio ref={audio} autoPlay />}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/70 to-transparent px-2 py-1 text-[11px]">
        {micOn ? <Mic className="h-3 w-3" aria-label="Microphone on" /> : <MicOff className="h-3 w-3 text-danger" aria-label="Microphone off" />}
        <span className="truncate">{name}{local ? " (you)" : ""}</span>
      </div>
    </div>
  );
}

export function VideoPanel({ roomId }: { roomId: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [tick, bump] = useReducer((n: number) => n + 1, 0);
  const roomRef = useRef<LkRoom | null>(null);

  const leave = useCallback(() => {
    roomRef.current?.disconnect();
    roomRef.current = null;
    setStatus("idle");
    bump();
  }, []);
  useEffect(() => () => { roomRef.current?.disconnect(); }, []);

  const join = async () => {
    setStatus("connecting"); setMessage(null);
    try {
      // The server checks you belong to this interview before issuing a room-scoped token.
      const { token, url } = await api<{ token: string; url: string }>("/livekit/token", { method: "POST", body: { roomId } });
      const room = new LkRoom({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;
      const refresh = () => bump();
      room
        .on(RoomEvent.ParticipantConnected, refresh).on(RoomEvent.ParticipantDisconnected, refresh)
        .on(RoomEvent.TrackSubscribed, refresh).on(RoomEvent.TrackUnsubscribed, refresh)
        .on(RoomEvent.TrackMuted, refresh).on(RoomEvent.TrackUnmuted, refresh)
        .on(RoomEvent.LocalTrackPublished, refresh).on(RoomEvent.LocalTrackUnpublished, refresh)
        .on(RoomEvent.Reconnecting, () => setStatus("reconnecting"))
        .on(RoomEvent.Reconnected, () => setStatus("connected"))
        .on(RoomEvent.Disconnected, () => { if (roomRef.current === room) { roomRef.current = null; setStatus("idle"); setMessage("You left the call."); bump(); } })
        .on(RoomEvent.ConnectionStateChanged, (s) => { if (s === ConnectionState.Connected) setStatus("connected"); });
      await room.connect(url, token);
      setStatus("connected");
      bump();
    } catch (e) {
      roomRef.current?.disconnect(); roomRef.current = null;
      if (e instanceof ApiError && e.code === "LIVEKIT_NOT_CONFIGURED") { setStatus("unconfigured"); setMessage(e.message); }
      else { setStatus("error"); setMessage(e instanceof Error ? e.message : "Could not join the call."); }
    }
  };

  const room = roomRef.current;
  const lp = room?.localParticipant;
  const micOn = lp?.isMicrophoneEnabled ?? false;
  const camOn = lp?.isCameraEnabled ?? false;
  const sharing = lp?.isScreenShareEnabled ?? false;

  const toggle = async (what: "mic" | "cam" | "screen") => {
    if (!lp) return;
    setMessage(null);
    try {
      if (what === "mic") await lp.setMicrophoneEnabled(!micOn);
      else if (what === "cam") await lp.setCameraEnabled(!camOn);
      else await lp.setScreenShareEnabled(!sharing);
    } catch (e) { setMessage(deviceError(e, what === "mic" ? "Microphone" : what === "cam" ? "Camera" : "Screen sharing")); }
    bump();
  };

  const remotes = room ? [...room.remoteParticipants.values()] : [];
  const sharer = [lp, ...remotes].find((p) => p?.getTrackPublication(Track.Source.ScreenShare)?.track);
  const shareRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const t = sharer?.getTrackPublication(Track.Source.ScreenShare)?.track; const el = shareRef.current;
    if (!t || !el) return;
    t.attach(el);
    return () => { t.detach(el); };
  }, [sharer, tick]);

  if (status === "unconfigured") return <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">{message}</p>;

  if (status === "idle" || status === "error") {
    return (
      <div className="space-y-3 rounded-md border border-border p-3">
        <p className="text-xs text-muted-foreground">Video is optional. Joining the call does not turn on your camera or microphone; you choose each one after joining, and your browser will ask permission.</p>
        {message && <p role="status" className="text-xs text-warn">{message}</p>}
        <Button size="sm" onClick={join}><Video className="h-3.5 w-3.5" />Join call</Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="flex items-center gap-1.5">
          {status === "connecting" && <><Spinner className="h-3 w-3" />Connecting…</>}
          {status === "connected" && <Badge tone="success">Connected</Badge>}
          {status === "reconnecting" && <Badge tone="warn">Reconnecting…</Badge>}
        </span>
        <span className="flex items-center gap-1.5 text-muted-foreground" aria-live="polite">
          {(micOn || camOn || sharing) && <span className="h-2 w-2 rounded-full bg-danger" aria-hidden />}
          {[micOn && "mic", camOn && "camera", sharing && "screen"].filter(Boolean).join(" · ") || "mic, camera and screen off"}
        </span>
      </div>
      {sharer && (
        <div className="overflow-hidden rounded-md border border-border bg-black">
          <video ref={shareRef} autoPlay playsInline muted className="aspect-video w-full object-contain" />
          <div className="px-2 py-1 text-[11px] text-muted-foreground">{sharer === lp ? "You are sharing your screen" : `${sharer?.name || sharer?.identity} is sharing their screen`}</div>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {lp && <Tile p={lp} local tick={tick} />}
        {remotes.map((p) => <Tile key={p.identity} p={p} local={false} tick={tick} />)}
        {remotes.length === 0 && <div className="grid aspect-video place-items-center rounded-md border border-dashed border-border text-[11px] text-muted-foreground">Waiting for the other person…</div>}
      </div>
      {message && <p role="status" className="text-xs text-warn">{message}</p>}
      <div className="flex items-center justify-center gap-1.5">
        <Button variant={micOn ? "secondary" : "outline"} size="icon" aria-label={micOn ? "Turn microphone off" : "Turn microphone on"} aria-pressed={micOn} onClick={() => toggle("mic")}>{micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}</Button>
        <Button variant={camOn ? "secondary" : "outline"} size="icon" aria-label={camOn ? "Turn camera off" : "Turn camera on"} aria-pressed={camOn} onClick={() => toggle("cam")}>{camOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}</Button>
        <Button variant={sharing ? "secondary" : "outline"} size="icon" aria-label={sharing ? "Stop sharing screen" : "Share screen"} aria-pressed={sharing} onClick={() => toggle("screen")}>{sharing ? <MonitorOff className="h-4 w-4" /> : <Monitor className="h-4 w-4" />}</Button>
        <Button variant="danger" size="icon" aria-label="Leave call" onClick={leave}><PhoneOff className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}
