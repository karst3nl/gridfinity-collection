import { useEffect, useId, useState } from "react";
import type { ModelRecord } from "../lib/types";
import { resolveAssetUrl } from "../lib/catalog";

interface ModelPreviewProps {
  model: ModelRecord;
  variant?: "card" | "detail";
}

function clampCells(value: number | null, fallback: number): number {
  if (value === null || !Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(Math.max(Math.round(value * 2) / 2, 0.5), 8);
}

export function ModelPreview({ model, variant = "card" }: ModelPreviewProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const patternId = `dots-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  useEffect(() => {
    setImageFailed(false);
  }, [model.preview]);

  if (model.preview && !imageFailed) {
    return (
      <img
        className={`model-preview-image model-preview-image--${variant}`}
        src={resolveAssetUrl(model.preview)}
        alt={`Preview of ${model.name}`}
        loading="lazy"
        decoding="async"
        onError={() => setImageFailed(true)}
      />
    );
  }

  const cols = clampCells(model.grid.width, 3);
  const rows = clampCells(model.grid.depth, 2);
  const cell = 26;
  const gap = 6;
  const maxW = 210;
  const maxH = 126;
  const rawW = cols * cell + (cols - 1) * gap;
  const rawH = rows * cell + (rows - 1) * gap;
  const scale = Math.min(maxW / rawW, maxH / rawH, 1);
  const cellSize = cell * scale;
  const gapSize = gap * scale;
  const totalW = cols * cellSize + (cols - 1) * gapSize;
  const totalH = rows * cellSize + (rows - 1) * gapSize;
  const originX = (240 - totalW) / 2;
  const originY = (150 - totalH) / 2;

  const cells = [];
  for (let r = 0; r < Math.ceil(rows); r += 1) {
    for (let c = 0; c < Math.ceil(cols); c += 1) {
      const w = Math.min(cellSize, totalW - c * (cellSize + gapSize));
      const h = Math.min(cellSize, totalH - r * (cellSize + gapSize));
      const x = originX + c * (cellSize + gapSize);
      const y = originY + r * (cellSize + gapSize);
      cells.push(
        <rect
          key={`${r}-${c}`}
          x={x}
          y={y}
          width={Math.max(w, 0)}
          height={Math.max(h, 0)}
          rx={Math.max(3, cellSize * 0.18)}
        />,
      );
    }
  }

  return (
    <div
      className={`preview-placeholder preview-placeholder--${model.type} preview-placeholder--${variant}`}
      role="img"
      aria-label={`No preview image available for ${model.name}. Schematic grid placeholder.`}
      data-testid="preview-placeholder"
    >
      <svg viewBox="0 0 240 150" aria-hidden="true" className="preview-placeholder__svg">
        <defs>
          <pattern id={patternId} width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1" className="preview-dot" />
          </pattern>
        </defs>
        <rect width="240" height="150" fill={`url(#${patternId})`} className="preview-grid-bg" />
        <g className="preview-cells">{cells}</g>
      </svg>
      <span className="preview-placeholder__label">No preview image</span>
    </div>
  );
}
