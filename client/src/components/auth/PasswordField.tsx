import { useState, type ChangeEvent, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui";
import { cn } from "@/lib/utils";

interface PasswordFieldProps {
  id: string;
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  autoComplete: string;
  required?: boolean;
  minLength?: number;
  ariaDescribedBy?: string;
}

export function PasswordField({
  id,
  value,
  onChange,
  autoComplete,
  required,
  minLength,
  ariaDescribedBy,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const checkCaps = (e: KeyboardEvent<HTMLInputElement> | MouseEvent<HTMLInputElement>) => {
    setCapsLock(e.getModifierState("CapsLock"));
  };

  const handleFocus = (_e: FocusEvent<HTMLInputElement>) => setFocused(true);
  const handleBlur = () => {
    setFocused(false);
    setCapsLock(false);
  };

  return (
    <div>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          value={value}
          onChange={onChange}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onMouseDown={checkCaps}
          onFocus={handleFocus}
          onBlur={handleBlur}
          aria-describedby={ariaDescribedBy}
          className="pr-10 transition-[border-color,box-shadow] duration-150"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className={cn(
            "absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground hover:text-foreground",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          )}
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </div>
      {focused && capsLock && (
        <p className="mt-1.5 text-xs text-warn motion-safe:animate-auth-fade-in">Caps Lock is on</p>
      )}
    </div>
  );
}
