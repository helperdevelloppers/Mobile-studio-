import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { Lock } from 'lucide-react';
import type { SourceTransform, StudioSource } from '../types/scenes';
import { isAudioOnlySource } from '../types/scenes';

interface CanvasTransformOverlayProps {
  sources: StudioSource[];
  selectedSourceId: string | null;
  showGuides: boolean;
  onSelectSource: (id: string | null) => void;
  onUpdateTransform: (id: string, patch: Partial<SourceTransform>) => void;
}

type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'rotate';

interface DragState {
  mode: DragMode;
  sourceId: string;
  startX: number;
  startY: number;
  rectW: number;
  rectH: number;
  initial: SourceTransform;
  centerClientX: number;
  centerClientY: number;
}

export function CanvasTransformOverlay({
  sources,
  selectedSourceId,
  showGuides,
  onSelectSource,
  onUpdateTransform,
}: CanvasTransformOverlayProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const selectedSource = sources.find((s) => s.id === selectedSourceId) ?? null;

  const isVisibleOnCanvas = (src: StudioSource): boolean => {
    if (!src.visible || isAudioOnlySource(src.type)) return false;
    if (src.parentGroupId) {
      const parent = sources.find((p) => p.id === src.parentGroupId);
      if (!parent || !parent.visible) return false;
    }
    return true;
  };

  const getEffectiveBox = (src: StudioSource): SourceTransform => {
    if (!src.parentGroupId) return src.transform;
    const parent = sources.find((p) => p.id === src.parentGroupId);
    if (!parent) return src.transform;
    const pt = parent.transform;
    return {
      ...src.transform,
      x: pt.x + (src.transform.x - 0.5) * pt.width,
      y: pt.y + (src.transform.y - 0.5) * pt.height,
      width: src.transform.width * pt.width,
      height: src.transform.height * pt.height,
      rotation: src.transform.rotation + pt.rotation,
    };
  };

  const startDrag = (
    event: ReactPointerEvent,
    source: StudioSource,
    mode: DragMode
  ) => {
    if (source.locked) return;
    const container = containerRef.current;
    if (!container) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);

    const rect = container.getBoundingClientRect();
    const eff = getEffectiveBox(source);
    dragRef.current = {
      mode,
      sourceId: source.id,
      startX: event.clientX,
      startY: event.clientY,
      rectW: Math.max(1, rect.width),
      rectH: Math.max(1, rect.height),
      initial: { ...source.transform },
      centerClientX: rect.left + eff.x * rect.width,
      centerClientY: rect.top + eff.y * rect.height,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;

    const dxNorm = (event.clientX - drag.startX) / drag.rectW;
    const dyNorm = (event.clientY - drag.startY) / drag.rectH;

    if (drag.mode === 'move') {
      onUpdateTransform(drag.sourceId, {
        x: Math.round((drag.initial.x + dxNorm) * 1000) / 1000,
        y: Math.round((drag.initial.y + dyNorm) * 1000) / 1000,
      });
      return;
    }

    if (drag.mode === 'rotate') {
      const angle =
        Math.atan2(
          event.clientY - drag.centerClientY,
          event.clientX - drag.centerClientX
        ) *
          (180 / Math.PI) +
        90;
      const snapped = Math.abs(angle % 90) < 3 ? Math.round(angle / 90) * 90 : Math.round(angle);
      const clamped = ((snapped + 180) % 360 + 360) % 360 - 180;
      onUpdateTransform(drag.sourceId, { rotation: clamped });
      return;
    }

    // Corner resize handles
    const signX = drag.mode === 'ne' || drag.mode === 'se' ? 1 : -1;
    const signY = drag.mode === 'sw' || drag.mode === 'se' ? 1 : -1;
    const nextW = Math.max(0.05, Math.min(2.5, drag.initial.width + dxNorm * 2 * signX));
    const nextH = Math.max(0.05, Math.min(2.5, drag.initial.height + dyNorm * 2 * signY));

    onUpdateTransform(drag.sourceId, {
      width: Math.round(nextW * 1000) / 1000,
      height: Math.round(nextH * 1000) / 1000,
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const effectiveSelected =
    selectedSource && isVisibleOnCanvas(selectedSource)
      ? getEffectiveBox(selectedSource)
      : null;

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={() => onSelectSource(null)}
      className="absolute inset-0 select-none touch-none"
    >
      {/* Framing safe guides (never burned into recorded output) */}
      {showGuides && (
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute inset-[10%] border border-white/25" />
          <div className="absolute inset-y-0 left-1/3 border-l border-white/20" />
          <div className="absolute inset-y-0 left-2/3 border-l border-white/20" />
          <div className="absolute inset-x-0 top-1/3 border-t border-white/20" />
          <div className="absolute inset-x-0 top-2/3 border-t border-white/20" />
        </div>
      )}

      {/* Invisible hit targets to select sources directly on canvas */}
      {sources
        .filter((s) => isVisibleOnCanvas(s) && s.type !== 'group' && !s.locked)
        .map((src) => {
          const box = getEffectiveBox(src);
          return (
            <div
              key={src.id}
              onClick={(e) => {
                e.stopPropagation();
                onSelectSource(src.id);
              }}
              onPointerDown={(e) => {
                onSelectSource(src.id);
                if (!src.parentGroupId) {
                  startDrag(e, src, 'move');
                }
              }}
              style={{
                left: `${box.x * 100}%`,
                top: `${box.y * 100}%`,
                width: `${box.width * 100}%`,
                height: `${box.height * 100}%`,
                transform: `translate(-50%, -50%) rotate(${box.rotation}deg)`,
              }}
              className="absolute cursor-move"
            />
          );
        })}

      {/* Active selection bounding box with move, resize & rotate handles */}
      {selectedSource && effectiveSelected && (
        <div
          onPointerDown={(e) => {
            if (!selectedSource.parentGroupId) {
              startDrag(e, selectedSource, 'move');
            }
          }}
          style={{
            left: `${effectiveSelected.x * 100}%`,
            top: `${effectiveSelected.y * 100}%`,
            width: `${effectiveSelected.width * 100}%`,
            height: `${effectiveSelected.height * 100}%`,
            transform: `translate(-50%, -50%) rotate(${effectiveSelected.rotation}deg)`,
          }}
          className={`absolute border-2 ${
            selectedSource.locked
              ? 'pointer-events-none border-dashed border-[#eab308]/80'
              : 'cursor-move border-[#3b82f6]'
          }`}
        >
          {/* Subtle label */}
          <div className="pointer-events-none absolute -top-6 left-0 flex items-center gap-1 whitespace-nowrap rounded bg-[#0e1014]/90 px-1.5 py-0.5 text-[10px] font-medium text-[#e8edf5]">
            {selectedSource.locked && <Lock className="h-2.5 w-2.5 text-[#eab308]" />}
            <span>{selectedSource.name}</span>
          </div>

          {!selectedSource.locked && !selectedSource.parentGroupId && (
            <>
              {/* Rotation handle */}
              <div
                onPointerDown={(e) => startDrag(e, selectedSource, 'rotate')}
                title="Pivoter"
                className="absolute -top-8 left-1/2 flex h-5 w-5 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border-2 border-[#3b82f6] bg-[#0e1014] active:cursor-grabbing"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#3b82f6]" />
              </div>
              <div className="pointer-events-none absolute -top-3 left-1/2 h-3 w-0.5 -translate-x-1/2 bg-[#3b82f6]" />

              {/* 4 Corner resize handles */}
              {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                <div
                  key={corner}
                  onPointerDown={(e) => startDrag(e, selectedSource, corner)}
                  className={`absolute h-4 w-4 rounded-sm border-2 border-[#3b82f6] bg-[#f8fafc] ${
                    corner === 'nw'
                      ? '-left-2 -top-2 cursor-nwse-resize'
                      : corner === 'ne'
                        ? '-right-2 -top-2 cursor-nesw-resize'
                        : corner === 'sw'
                          ? '-bottom-2 -left-2 cursor-nesw-resize'
                          : '-bottom-2 -right-2 cursor-nwse-resize'
                  }`}
                />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
