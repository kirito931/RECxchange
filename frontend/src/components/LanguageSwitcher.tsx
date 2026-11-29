import { Check, ChevronDown, Globe } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n, type Lang } from '../lib/i18n';

interface LanguageSwitcherProps {
  variant?: 'default' | 'glass' | 'dark';
  compact?: boolean;
}

function FlagVn({ className = 'w-4 h-3 rounded-[2px] shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="24" height="16" fill="#DA251D" rx="1.5" />
      <polygon
        fill="#FFFF00"
        points="12,3.4 13.15,6.95 16.9,6.95 13.85,9.15 15,12.7 12,10.5 9,12.7 10.15,9.15 7.1,6.95 10.85,6.95"
      />
    </svg>
  );
}

function FlagEn({ className = 'w-4 h-3 rounded-[2px] shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect width="24" height="16" fill="#012169" rx="1.5" />
      <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="2.8" />
      <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.4" />
      <path d="M12,0 V16 M0,8 H24" stroke="#FFFFFF" strokeWidth="4.4" />
      <path d="M12,0 V16 M0,8 H24" stroke="#C8102E" strokeWidth="2.4" />
    </svg>
  );
}

const OPTIONS: Array<{ code: Lang; label: string; short: string }> = [
  { code: 'vi', label: 'Tiếng Việt', short: 'VI' },
  { code: 'en', label: 'English', short: 'EN' },
];

export function LanguageSwitcher({ variant = 'default', compact = false }: LanguageSwitcherProps) {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const btnStyle =
    variant === 'glass'
      ? 'bg-white/58 hover:bg-white/82 backdrop-blur-xl backdrop-saturate-150 border border-white/70 text-[#16310E] rounded-full shadow-[0_4px_16px_rgba(14,34,9,0.12),inset_0_1px_0_rgba(255,255,255,0.8)]'
      : variant === 'dark'
        ? 'bg-[#1B3A10] hover:bg-[#2E5D1D] border border-[#4E803A] text-white rounded-[4px]'
        : 'bg-[#F9FAF4] hover:bg-[#EEF4E4] border border-[#CFDABC] text-[#2A581B] rounded-[6px]';

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={lang === 'en' ? 'Switch language' : 'Chuyển đổi ngôn ngữ'}
        title={lang === 'en' ? 'Language: English' : 'Ngôn ngữ: Tiếng Việt'}
        className={`inline-flex items-center gap-1.5 font-semibold cursor-pointer transition-all select-none ${
          compact ? 'px-2.5 py-1.5 text-[11.5px]' : 'px-3 py-1.5 text-[12px]'
        } ${btnStyle}`}
      >
        <Globe className="w-3.5 h-3.5 shrink-0 opacity-85" />
        {lang === 'vi' ? <FlagVn /> : <FlagEn />}
        <span className="font-mono">{lang.toUpperCase()}</span>
        <ChevronDown
          className={`w-3 h-3 shrink-0 opacity-75 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={lang === 'en' ? 'Select language' : 'Chọn ngôn ngữ'}
          className="absolute right-0 mt-1.5 w-40 bg-white/96 backdrop-blur-xl border border-[#CFDABC] rounded-[8px] shadow-[0_12px_32px_rgba(16,38,10,0.18)] py-1 z-50 text-[#1D251A]"
        >
          {OPTIONS.map((opt) => {
            const active = lang === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setLang(opt.code);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-[12.5px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#EEF4E4] text-[#2A581B] font-semibold'
                    : 'text-[#283823] hover:bg-[#F5F8EF] font-medium'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {opt.code === 'vi' ? <FlagVn /> : <FlagEn />}
                  <span>{opt.label}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 text-[#2A581B] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
