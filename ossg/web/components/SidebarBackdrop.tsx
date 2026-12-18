/**
 * The dim, blurred layer behind the phone drawer; a tap on it closes the drawer.
 *
 * It is hidden from desktop widths (`lg:hidden`), but a printed page is narrower
 * than that, so when the drawer's "open" state was saved in the browser the layer
 * covered the printed page and its blur left every page blank. `print:hidden`
 * keeps it off paper.
 */
export function SidebarBackdrop({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/20 backdrop-blur-xs transition-opacity duration-300 lg:hidden print:hidden"
      onClick={onClose}
      aria-label="Close sidebar"
    />
  );
}
