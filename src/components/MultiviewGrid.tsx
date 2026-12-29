import { useEffect, useRef } from 'react';
import { Radio } from 'lucide-react';
import type { SceneItem } from '../types/scenes';

interface MultiviewGridProps {
  scenes: SceneItem[];
  programSceneId: string;
  previewSceneId: string;
  orientation: 'landscape' | 'portrait';
  onRegisterTileCanvas: (sceneId: string, canvas: HTMLCanvasElement | null) => void;
  onSendToPreview: (sceneId: string) => void;
  onTakeToProgram: (sceneId: string) => void;
}

export function MultiviewGrid({
  scenes,
  programSceneId,
  previewSceneId,
  orientation,
  onRegisterTileCanvas,
  onSendToPreview,
  onTakeToProgram,
}: MultiviewGridProps) {
  return (
    <div
      className={`grid w-full gap-3 ${
        scenes.length <= 2
          ? 'grid-cols-1 sm:grid-cols-2'
          : scenes.length <= 4
            ? 'grid-cols-2'
            : 'grid-cols-2 lg:grid-cols-3'
      }`}
    >
      {scenes.map((scene) => {
        const isProgram = scene.id === programSceneId;
        const isPreview = scene.id === previewSceneId;

        return (
          <MultiviewTile
            key={scene.id}
            scene={scene}
            isProgram={isProgram}
            isPreview={isPreview}
            orientation={orientation}
            onRegister={onRegisterTileCanvas}
            onSendToPreview={() => onSendToPreview(scene.id)}
            onTakeToProgram={() => onTakeToProgram(scene.id)}
          />
        );
      })}
    </div>
  );
}

function MultiviewTile({
  scene,
  isProgram,
  isPreview,
  orientation,
  onRegister,
  onSendToPreview,
  onTakeToProgram,
}: {
  scene: SceneItem;
  isProgram: boolean;
  isPreview: boolean;
  orientation: 'landscape' | 'portrait';
  onRegister: (sceneId: string, canvas: HTMLCanvasElement | null) => void;
  onSendToPreview: () => void;
  onTakeToProgram: () => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onRegister(scene.id, ref.current);
    return () => {
      onRegister(scene.id, null);
    };
  }, [scene.id, onRegister]);

  const width = orientation === 'landscape' ? 320 : 180;
  const height = orientation === 'landscape' ? 180 : 320;

  return (
    <div
      className={`overflow-hidden rounded-lg bg-[#07080b] ring-2 transition-colors ${
        isProgram
          ? 'ring-[#dc2626]'
          : isPreview
            ? 'ring-[#22c55e]'
            : 'ring-[#252b38] hover:ring-[#475569]'
      }`}
    >
      <button
        type="button"
        onClick={onSendToPreview}
        onDoubleClick={onTakeToProgram}
        className={`relative block w-full overflow-hidden bg-[#0b0d11] ${
          orientation === 'landscape' ? 'aspect-video' : 'aspect-[9/16] max-h-[280px]'
        }`}
      >
        <canvas
          ref={ref}
          width={width}
          height={height}
          className="h-full w-full object-contain"
        />

        {(isProgram || isPreview) && (
          <div className="pointer-events-none absolute left-2 top-2 flex gap-1.5">
            {isProgram && (
              <span className="rounded bg-[#dc2626] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                PGM
              </span>
            )}
            {isPreview && (
              <span className="rounded bg-[#16a34a] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                PVW
              </span>
            )}
          </div>
        )}
      </button>

      <div className="flex items-center justify-between gap-2 border-t border-[#1e2430] bg-[#12151c] px-2.5 py-1.5">
        <span className="truncate text-xs font-medium text-[#e8edf5]">{scene.name}</span>
        {!isProgram && (
          <button
            type="button"
            onClick={onTakeToProgram}
            className="inline-flex shrink-0 items-center gap-1 rounded bg-[#1c212b] px-2 py-1 text-[11px] font-medium text-[#e8edf5] transition-colors hover:bg-[#dc2626] hover:text-white"
          >
            <Radio className="h-3 w-3" />
            <span>Antenne</span>
          </button>
        )}
      </div>
    </div>
  );
}
