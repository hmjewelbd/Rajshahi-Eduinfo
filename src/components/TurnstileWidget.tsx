import { useEffect, useRef } from 'react';
import { ShieldCheck } from 'lucide-react';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

interface Props {
  onToken: (token: string) => void;
  className?: string;
}

const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();

export function TurnstileWidget({ onToken, className = '' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!SITE_KEY) return;

    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: SITE_KEY,
        theme: 'auto',
        callback: (tok) => onToken(tok),
        'expired-callback': () => onToken(''),
        'error-callback': () => onToken(''),
      });
    };

    const existingScript = document.querySelector('script[data-cf-turnstile="true"]');
    if (window.turnstile) {
      mountWidget();
    } else if (existingScript) {
      existingScript.addEventListener('load', mountWidget);
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.cfTurnstile = 'true';
      script.addEventListener('load', mountWidget);
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [onToken]);

  if (!SITE_KEY) {
    return (
      <div
        className={`rounded-xl border border-dashed border-slate-300 dark:border-[#2B403C] bg-slate-50/80 dark:bg-[#0E1715] px-3 py-2 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 ${className}`}
      >
        <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
        <span>
          Cloudflare Turnstile প্রস্তুত — <code>VITE_TURNSTILE_SITE_KEY</code> ও <code>TURNSTILE_SECRET_KEY</code> যোগ করলেই লাইভ চ্যালেঞ্জ চালু হবে।
        </span>
      </div>
    );
  }

  return <div ref={containerRef} className={className} />;
}
