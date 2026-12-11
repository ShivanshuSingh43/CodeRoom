import { useEffect, useRef, type MutableRefObject } from "react";
import Editor, { type OnMount } from "@monaco-editor/react";
import type { editor as MonacoEditor } from "monaco-editor";
import { Spinner } from "@/components/ui";
import { useLanguages } from "@/stores/languages";
import { useTheme } from "@/stores/theme";
import type { Language } from "@shared/types";

export interface EditorHandle { format: () => Promise<boolean> }
export interface ClipMeta { length: number; lines: number }

interface Props {
  value: string;
  language: Language;
  readOnly: boolean;
  onChange: (code: string) => void;
  onPaste?: (m: ClipMeta) => void;
  onCopy?: (m: ClipMeta) => void;
  handle?: MutableRefObject<EditorHandle | null>;
}

/**
 * `value` is the authoritative text. Local typing calls onChange (the parent echoes it back as `value`,
 * so the two already match); remote updates change `value`, and we write them into Monaco under a flag
 * so they are not sent back to the server (prevents sync loops).
 */
export function CodeEditor({ value, language, readOnly, onChange, onPaste, onCopy, handle }: Props) {
  const monacoLanguage = useLanguages((s) => s.monacoId(language));
  const theme = useTheme((s) => s.theme);
  const ed = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const applyingRemote = useRef(false);
  const cb = useRef({ onChange, onPaste, onCopy });
  cb.current = { onChange, onPaste, onCopy };
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    const e = ed.current;
    if (!e || e.getValue() === value) return;
    applyingRemote.current = true;
    const pos = e.getPosition();
    e.setValue(value);
    if (pos) e.setPosition(pos);
    applyingRemote.current = false;
  }, [value]);

  const onMount: OnMount = (editor) => {
    ed.current = editor;
    // Monaco loads asynchronously: if the text changed while it was loading, apply the latest now.
    if (editor.getValue() !== latest.current) {
      applyingRemote.current = true;
      editor.setValue(latest.current);
      applyingRemote.current = false;
    }
    editor.onDidPaste((ev) => {
      // Size only: the pasted text itself is never sent anywhere.
      const text = editor.getModel()?.getValueInRange(ev.range) ?? "";
      cb.current.onPaste?.({ length: text.length, lines: ev.range.endLineNumber - ev.range.startLineNumber + 1 });
    });
    editor.getContainerDomNode().addEventListener("copy", () => {
      const sel = editor.getSelection();
      const text = sel ? (editor.getModel()?.getValueInRange(sel) ?? "") : "";
      if (text.length) cb.current.onCopy?.({ length: text.length, lines: text.split("\n").length });
    });
    if (handle) {
      handle.current = {
        // Monaco ships formatters for JS/TS (and a few web languages) only.
        format: async () => {
          const action = editor.getAction("editor.action.formatDocument");
          if (!action || !action.isSupported()) return false;
          await action.run();
          return true;
        },
      };
    }
  };

  return (
    <Editor
      height="100%"
      theme={theme === "dark" ? "vs-dark" : "vs"}
      language={monacoLanguage}
      defaultValue={value}
      onMount={onMount}
      onChange={(v) => { if (!applyingRemote.current) cb.current.onChange(v ?? ""); }}
      loading={<Spinner className="h-5 w-5" />}
      options={{
        readOnly,
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 14,
        fontFamily: "Fira Code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
        fontLigatures: true,
        lineNumbers: "on",
        tabSize: 4,
        autoIndent: "full",
        matchBrackets: "always",
        bracketPairColorization: { enabled: true },
        scrollBeyondLastLine: false,
        padding: { top: 12 },
        renderLineHighlight: "line",
        smoothScrolling: true,
        domReadOnly: readOnly,
      }}
    />
  );
}
