import { cc } from "sinwan/component";
import { useStoreApi } from "../hooks/context";
import type { Viewport } from "../types/geometry";
import { BackgroundVariant } from "../types/plugins";

/** Props of `Background`. `gap` and `offset` are in flow units, `size` and `lineWidth` in pixels at zoom 1. */
export type BackgroundProps = {
  id?: string | undefined;
  variant?: BackgroundVariant | undefined;
  gap?: number | readonly [number, number] | undefined;
  size?: number | undefined;
  offset?: number | readonly [number, number] | undefined;
  lineWidth?: number | undefined;
  color?: string | undefined;
  bgColor?: string | undefined;
  patternClassName?: string | undefined;
  class?: string | undefined;
  style?: string | undefined;
};

/** One tile of a background pattern, in pane pixels: where it starts, its size, and what it draws. */
export type BackgroundTile = {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  path: string;
};

const DEFAULT_SIZE: Record<BackgroundVariant, number> = { dots: 1, lines: 1, cross: 6 };

const pair = (value: number | readonly [number, number]): readonly [number, number] => (typeof value === "number" ? [value, value] : value);

const wrap = (value: number, period: number) => ((value % period) + period) % period;

/**
 * The pattern tile for a viewport: one tile per `gap` (scaled by the zoom),
 * placed so a grid point falls on every multiple of `gap` from the flow
 * origin, moved by `offset`. Dots get a radius, lines and crosses a path
 * through the tile's center. Internal: `Background`.
 */
export function backgroundTile(
  viewport: Viewport,
  variant: BackgroundVariant,
  gap: number | readonly [number, number],
  size: number,
  offset: number | readonly [number, number],
): BackgroundTile {
  const [gapX, gapY] = pair(gap);
  const [offsetX, offsetY] = pair(offset);
  const width = Math.max(gapX * viewport.zoom, 1);
  const height = Math.max(gapY * viewport.zoom, 1);
  const centerX = width / 2;
  const centerY = height / 2;
  const arm = (size * viewport.zoom) / 2;
  const path =
    variant === BackgroundVariant.Lines
      ? `M${centerX} 0V${height}M0 ${centerY}H${width}`
      : variant === BackgroundVariant.Cross
        ? `M${centerX} ${centerY - arm}V${centerY + arm}M${centerX - arm} ${centerY}H${centerX + arm}`
        : "";
  return {
    x: wrap(viewport.x + offsetX * viewport.zoom - centerX, width),
    y: wrap(viewport.y + offsetY * viewport.zoom - centerY, height),
    width,
    height,
    radius: variant === BackgroundVariant.Dots ? arm : 0,
    path,
  };
}

let backgrounds = 0;

/**
 * A dot, line or cross pattern behind the nodes that pans and zooms with the
 * flow. Colors come from CSS variables (`--sinflow-background-dots`,
 * `-lines`, `-cross`) unless `color`/`bgColor` are given. Put it inside
 * `SinFlow`; give each of several backgrounds its own `id`.
 */
export const Background = cc<BackgroundProps>((props) => {
  const store = useStoreApi();
  backgrounds += 1;
  const fallbackId = String(backgrounds);
  const variant = () => props.variant ?? BackgroundVariant.Dots;
  const patternId = () => `${store.id}-background-${props.id ?? fallbackId}`;
  const tile = () =>
    backgroundTile(store.viewport(), variant(), props.gap ?? 20, props.size ?? DEFAULT_SIZE[variant()], props.offset ?? 0);
  const style = () =>
    `${props.bgColor ? `background-color:${props.bgColor};` : ""}${props.color ? `--sinflow-background-pattern:${props.color};` : ""}${props.style ?? ""}`;
  return (
    <svg class={`sinflow__background ${variant()}${props.class ? ` ${props.class}` : ""}`} style={style()}>
      <pattern
        id={patternId()}
        class={props.patternClassName}
        x={tile().x}
        y={tile().y}
        width={tile().width}
        height={tile().height}
        patternUnits="userSpaceOnUse"
      >
        {variant() === BackgroundVariant.Dots ? (
          <circle cx={tile().width / 2} cy={tile().height / 2} r={tile().radius} />
        ) : (
          <path d={tile().path} stroke-width={props.lineWidth ?? 1} />
        )}
      </pattern>
      <rect x="0" y="0" width="100%" height="100%" fill={`url(#${patternId()})`} />
    </svg>
  );
});
