"use client";

/**
 * A still picture of one parcel on Google's hybrid imagery, drawn like
 * Surfboard's map. Tiles and lines, not a live map, so that it prints.
 */
import { useState } from "react";
import type { LonLat } from "@/ossg/domain/cases";
import { SNAPSHOT, snapshot, type SnapshotTile } from "@/ossg/domain/snapshot";

/** The tiles Surfboard's own map uses for its hybrid layer. */
const hybridTile = ({ x, y, z }: SnapshotTile) =>
  `https://mt1.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}`;

/** Beyond this many corners their names would cover one another. */
const MOST_LABELS = 20;

export function ParcelSnapshot({
  corners,
  labels,
}: {
  /** Where the corners fall on the imagery, not closed. */
  corners: LonLat[];
  labels: string[];
}) {
  const [failed, setFailed] = useState(false);
  const { width, height } = SNAPSHOT;
  const picture = snapshot(corners);
  const middle = [0, 1].map(
    (axis) =>
      picture.corners.reduce((sum, p) => sum + p[axis], 0) / corners.length
  );

  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full border border-black bg-gray-200"
        role="img"
        aria-label={`The parcel on satellite imagery, ${corners.length} corners`}
      >
        {picture.tiles.map((tile) => (
          <image
            key={`${tile.x}-${tile.y}`}
            href={hybridTile(tile)}
            x={tile.left}
            y={tile.top}
            width={256}
            height={256}
            onError={() => setFailed(true)}
          />
        ))}
        <polygon
          points={picture.corners.map((p) => p.join(",")).join(" ")}
          fill="rgb(59 130 246 / 0.2)"
          stroke="#ef4444"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        {picture.corners.map(([x, y], i) => {
          // Each name sits outside the parcel, away from its middle.
          const dx = x - middle[0];
          const dy = y - middle[1];
          const length = Math.hypot(dx, dy) || 1;
          return (
            <g key={i}>
              <circle
                cx={x}
                cy={y}
                r={6}
                fill="#2563eb"
                stroke="#ef4444"
                strokeWidth={2}
              />
              {corners.length <= MOST_LABELS && (
                <text
                  x={x + (dx / length) * 16}
                  y={y + (dy / length) * 22}
                  textAnchor={
                    Math.abs(dx / length) < 0.3
                      ? "middle"
                      : dx > 0
                        ? "start"
                        : "end"
                  }
                  dominantBaseline="middle"
                  fontSize={17}
                  fontWeight={700}
                  fill="#fff"
                  stroke="#000"
                  strokeWidth={3.5}
                  paintOrder="stroke"
                >
                  {labels[i]}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-0.5 text-right text-[10px] text-gray-600">
        {failed && "The imagery could not be loaded. "}Imagery and map data ©
        Google
      </figcaption>
    </figure>
  );
}
