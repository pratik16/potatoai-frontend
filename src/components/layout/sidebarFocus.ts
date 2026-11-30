/** Puts focus back on the visible "Open sidebar" button (after the phone drawer closes). */
export function focusSidebarToggle() {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>('[data-sidebar-toggle]')?.focus();
  });
}
