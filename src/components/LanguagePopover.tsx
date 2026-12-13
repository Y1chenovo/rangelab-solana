"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { LOCALE_OPTIONS, type Locale } from "@/lib/i18n";

interface Props {
  locale: Locale;
  onChange: (next: Locale) => void;
}

/**
 * Custom animated 5-language popover replacing native browser <select>.
 */
export function LanguagePopover({ locale, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const current =
    LOCALE_OPTIONS.find((o) => o.code === locale) || LOCALE_OPTIONS[0];

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Language"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--rl-border)] bg-[var(--rl-surface)] px-2.5 text-xs font-medium text-[var(--rl-text-sec)] transition hover:border-[var(--rl-border-strong)] hover:text-[var(--rl-text)] cursor-pointer"
      >
        <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--rl-text-muted)]" />
        <span>{current.short}</span>
        <ChevronDown
          className={`h-3 w-3 text-[var(--rl-text-muted)] transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="rl-popover absolute right-0 top-full z-50 mt-1.5 w-36 rounded-lg p-1"
        >
          {LOCALE_OPTIONS.map((opt) => {
            const active = opt.code === locale;
            return (
              <button
                key={opt.code}
                type="button"
                role="menuitem"
                onClick={() => {
                  onChange(opt.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                  active
                    ? "bg-[var(--rl-hover)] font-semibold text-[var(--rl-text)]"
                    : "text-[var(--rl-text-sec)] hover:bg-[var(--rl-hover)] hover:text-[var(--rl-text)]"
                }`}
              >
                <span>{opt.label}</span>
                {active && (
                  <Check className="h-3.5 w-3.5 text-[var(--rl-accent)]" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
