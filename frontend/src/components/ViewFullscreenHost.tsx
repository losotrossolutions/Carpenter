import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAppStore, type FullscreenEditorView } from '@/store/useAppStore';

function ExpandIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
    </svg>
  );
}

type Props = {
  view: FullscreenEditorView;
  children: ReactNode;
  /** Clases del host (contenedor que entra en fullscreen). */
  className?: string;
  /** Clases del wrapper interno alrededor de children. */
  innerClassName?: string;
  hideButton?: boolean;
};

export function ViewFullscreenHost({
  view,
  children,
  className = '',
  innerClassName = '',
  hideButton = false,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [isNodeFs, setIsNodeFs] = useState(false);

  const setFullscreenView = useAppStore((s) => s.setFullscreenView);
  const exitFullscreen = useAppStore((s) => s.exitFullscreen);
  const requestFurniture2DFitToView = useAppStore((s) => s.requestFurniture2DFitToView);

  useEffect(() => {
    const onFsChange = () => {
      const el = hostRef.current;
      const active = el != null && document.fullscreenElement === el;
      setIsNodeFs(active);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const enterOrExit = useCallback(async () => {
    const el = hostRef.current;
    if (!el) return;
    if (document.fullscreenElement === el) {
      await exitFullscreen();
      return;
    }
    const req = el.requestFullscreen?.bind(el);
    if (!req) return;
    try {
      setFullscreenView(view);
      await req();
      if (view === '2D') {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => requestFurniture2DFitToView());
        });
      }
      if (view === '3D' || view === 'BOARD') {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        });
      }
    } catch {
      setFullscreenView(null);
    }
  }, [view, setFullscreenView, exitFullscreen, requestFurniture2DFitToView]);

  const hostClasses = [
    'relative flex min-h-0 flex-col',
    isNodeFs
      ? 'fixed inset-0 z-[200] m-0 box-border rounded-none border-0 p-0 shadow-none'
      : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const innerClasses = ['min-h-0 flex-1', isNodeFs ? 'flex h-full min-h-0 flex-col' : '', innerClassName]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={hostRef} data-fullscreen-host={view} className={hostClasses}>
      {!hideButton ? (
        <button
          type="button"
          data-furniture-fullscreen-ui
          onClick={() => void enterOrExit()}
          className="absolute right-2 top-2 z-20 flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 bg-white/95 text-stone-700 shadow-sm backdrop-blur hover:bg-stone-50"
          title={isNodeFs ? 'Salir de pantalla completa' : 'Pantalla completa'}
          aria-label={isNodeFs ? 'Salir de pantalla completa' : 'Pantalla completa'}
        >
          <ExpandIcon />
        </button>
      ) : null}
      <div className={innerClasses}>{children}</div>
      {isNodeFs ? (
        <div className="pointer-events-none absolute bottom-4 left-0 right-0 z-20 flex justify-center">
          <span className="rounded-full bg-stone-900/75 px-3 py-1 text-[11px] text-white/95">
            Pulsa ESC para salir de pantalla completa
          </span>
        </div>
      ) : null}
    </div>
  );
}
