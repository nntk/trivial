import React from 'react';
import { Eraser, PenTool, Trash2, Undo2 } from 'lucide-react';
import { PEN_COLORS } from './canvasHelpers';
import type { UiTextMap } from '../../../i18n';

export interface ProofDrawTabProps {
  containerRef: React.RefObject<HTMLDivElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  canvasVisible: boolean;
  compact: boolean;
  strokesCount: number;
  penColor: string;
  penSize: number;
  eraserOn: boolean;
  stylusOnly: boolean;
  t: UiTextMap;
  onSelectColor: (hex: string) => void;
  onTogglePenSize: () => void;
  onToggleEraser: () => void;
  onToggleStylusOnly: () => void;
  onUndo: () => void;
  onClear: () => void;
  onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerFinish: (e: React.PointerEvent<HTMLCanvasElement>) => void;
}

export function ProofDrawTab({
  containerRef,
  canvasRef,
  canvasVisible,
  compact,
  strokesCount,
  penColor,
  penSize,
  eraserOn,
  stylusOnly,
  t,
  onSelectColor,
  onTogglePenSize,
  onToggleEraser,
  onToggleStylusOnly,
  onUndo,
  onClear,
  onPointerDown,
  onPointerMove,
  onPointerFinish
}: ProofDrawTabProps) {
  return (
    <div ref={containerRef} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          {PEN_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectColor(c.hex)}
              title={c.label}
              aria-label={c.label}
              aria-pressed={!eraserOn && penColor === c.hex}
              className={`w-7 h-7 sm:w-6 sm:h-6 rounded-full border-2 transition ${
                !eraserOn && penColor === c.hex
                  ? 'border-brand scale-110 shadow-sm'
                  : 'border-line-strong opacity-80 hover:opacity-100'
              }`}
              style={{
                backgroundColor: c.id === 'chalk' ? 'var(--canvas-ink-default)' : c.hex
              }}
            />
          ))}
          <button
            type="button"
            onClick={onTogglePenSize}
            aria-label={`Stroke width ${penSize === 2.6 ? '1x' : '2x'}`}
            className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-300 hover:text-white"
          >
            {penSize === 2.6 ? '1×' : '2×'}
          </button>
          <button
            type="button"
            onClick={onToggleEraser}
            aria-label="Eraser"
            aria-pressed={eraserOn}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border transition ${
              eraserOn
                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Eraser className="w-3 h-3" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleStylusOnly}
            aria-pressed={stylusOnly}
            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition inline-flex items-center gap-1 ${
              stylusOnly
                ? 'bg-success/15 text-success border-success/40'
                : 'bg-surface text-ink-muted border-line-subtle hover:text-ink'
            }`}
          >
            <PenTool className="w-3 h-3" />
            <span>{t.proofStylusOnly}</span>
          </button>
          <button
            type="button"
            disabled={strokesCount === 0}
            onClick={onUndo}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-300 border border-slate-800 text-[11px]"
            title={t.proofUndo}
            aria-label={t.proofUndo}
          >
            <Undo2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            disabled={strokesCount === 0}
            onClick={onClear}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 hover:bg-rose-950/60 disabled:opacity-40 text-slate-300 hover:text-rose-300 border border-slate-800 text-[11px]"
            title={t.proofClear}
            aria-label={t.proofClear}
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {canvasVisible ? (
        <canvas
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerFinish}
          onPointerCancel={onPointerFinish}
          className={`w-full rounded-xl border border-slate-800 cursor-crosshair block ${
            compact ? 'h-[200px]' : 'h-[260px]'
          }`}
          style={{
            touchAction: stylusOnly ? 'pan-y' : 'none',
            backgroundColor: 'var(--canvas-bg)',
            backgroundImage:
              'linear-gradient(to right, var(--canvas-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--canvas-grid) 1px, transparent 1px)',
            backgroundSize: '28px 28px'
          }}
        />
      ) : (
        <div
          className={`w-full rounded-xl border border-slate-800 bg-[var(--canvas-bg)] ${
            compact ? 'h-[200px]' : 'h-[260px]'
          }`}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
