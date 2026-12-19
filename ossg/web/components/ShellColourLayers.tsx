import "@/ossg/web/shell-colours.css";

/**
 * The two paints behind the sidebar and behind the top bar. The second fades in
 * and out over the first, see `ossg/web/shell-colours.css`. They carry no text and
 * are hidden from screen readers; the content is drawn above them.
 */
export function RailColourLayers() {
  return (
    <div aria-hidden="true" data-testid="rail-colour-layers">
      <div className="ossg-layer ossg-rail-1" />
      <div className="ossg-layer ossg-rail-2 ossg-loop" />
    </div>
  );
}

export function HeaderColourLayers() {
  return (
    <div aria-hidden="true" data-testid="header-colour-layers">
      <div className="ossg-layer ossg-head-1" />
      <div className="ossg-layer ossg-head-2 ossg-loop" />
    </div>
  );
}
