import { useEffect, useRef, useState } from "react";
import type { ClientActivityType } from "@shared/types";

/**
 * Reports ONLY what the browser exposes about this tab: visibility, window focus and fullscreen.
 * Paste/copy are reported by the editor (sizes only). Nothing here reads other tabs, other apps,
 * the clipboard contents, or keystrokes.
 */
export function useCandidateMonitoring(enabled: boolean, emit: (type: ClientActivityType) => void) {
  const emitRef = useRef(emit);
  emitRef.current = emit;
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement);

  useEffect(() => {
    const onFs = () => {
      const on = !!document.fullscreenElement;
      setFullscreen(on);
      if (enabled) emitRef.current(on ? "fullscreen_entered" : "fullscreen_exited");
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let blurReported = false;
    let blurTimer: ReturnType<typeof setTimeout> | undefined;

    const onVisibility = () => emitRef.current(document.hidden ? "tab_hidden" : "tab_visible");
    // Switching tabs fires blur AND visibilitychange. Wait briefly and only report a blur
    // when the tab is still visible (e.g. clicking another window), so one action is not counted twice.
    const onBlur = () => {
      blurTimer = setTimeout(() => {
        if (!document.hidden && !document.hasFocus()) { blurReported = true; emitRef.current("window_blur"); }
      }, 250);
    };
    const onFocus = () => {
      clearTimeout(blurTimer);
      if (blurReported) { blurReported = false; emitRef.current("window_focus"); }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(blurTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled]);

  return { fullscreen, enterFullscreen: () => document.documentElement.requestFullscreen?.().catch(() => undefined) };
}
