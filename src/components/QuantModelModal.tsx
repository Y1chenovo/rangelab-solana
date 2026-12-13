"use client";

import { BookOpen, X } from "lucide-react";
import { RL_DICT, type Locale } from "@/lib/i18n";

interface Props {
  open: boolean;
  onClose: () => void;
  locale: Locale;
}

export function QuantModelModal({ open, onClose, locale }: Props) {
  if (!open) return null;
  const t = RL_DICT[locale];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="desk-panel w-full max-w-xl rounded-xl p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--rl-border)] pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--rl-accent)]" />
            <h3 className="text-sm font-bold text-[var(--rl-text)]">
              {t.modelTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--rl-text-muted)] hover:bg-[var(--rl-surface)] hover:text-[var(--rl-text)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--rl-text-sec)] leading-relaxed">
          {t.modelIntro}
        </p>

        <div className="space-y-3 text-xs leading-relaxed">
          <div className="desk-surface rounded-lg p-3.5">
            <div className="font-bold text-[var(--rl-text)]">{t.m1Title}</div>
            <p className="mt-1 text-[var(--rl-text-sec)]">{t.m1Body}</p>
          </div>
          <div className="desk-surface rounded-lg p-3.5">
            <div className="font-bold text-[var(--rl-text)]">{t.m2Title}</div>
            <p className="mt-1 text-[var(--rl-text-sec)]">{t.m2Body}</p>
          </div>
          <div className="desk-surface rounded-lg p-3.5">
            <div className="font-bold text-[var(--rl-text)]">{t.m3Title}</div>
            <p className="mt-1 text-[var(--rl-text-sec)]">{t.m3Body}</p>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[var(--rl-accent)] px-4 py-1.5 text-xs font-bold text-[var(--rl-accent-text)] hover:opacity-90 cursor-pointer"
          >
            {t.gotIt}
          </button>
        </div>
      </div>
    </div>
  );
}
