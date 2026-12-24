// One passive listener covers the page and nested scroll regions, including dialogs.
export function watchScrollProgress() {
  const root = document.documentElement;
  const dirty = new Set<HTMLElement>();
  const regions = [
    '.mobile-nav-body', '.menu-results', '.catalog-products', '.catalog-tiles', '.catalog-sheet',
    '.catalog-popover', '.store-popover', '.shop-screen', '.custom-scrollbar',
    '.orders-dialog', '.auth-dialog', 'dialog .overflow-y-auto',
  ].join(',');
  let frame = 0;

  function ratio(offset: number, range: number) {
    return (range > 0 ? Math.min(100, Math.max(0, 100 * offset / range)) : 0).toFixed(2) + '%';
  }

  function update() {
    frame = 0;
    for (const el of dirty) {
      if (el === root) {
        root.toggleAttribute('data-page-track', el.scrollHeight > el.clientHeight && window.innerWidth === el.clientWidth);
      } else if (el.matches(regions)) {
        const overlayScrollbars = el.offsetWidth - el.clientWidth <= 2;
        el.toggleAttribute('data-scroll-rail', overlayScrollbars && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1);
      }
      const x = ratio(el.scrollLeft, el.scrollWidth - el.clientWidth);
      const y = ratio(el.scrollTop, el.scrollHeight - el.clientHeight);
      el.style.setProperty('--progress-x', x);
      el.style.setProperty('--progress-y', y);
    }
    dirty.clear();
  }

  function schedule(target: EventTarget | null) {
    dirty.add(target instanceof HTMLElement ? target : root);
    if (!frame) frame = requestAnimationFrame(update);
  }
  const onScroll = (event: Event) => schedule(event.target);
  const refreshRegions = () => {
    document.querySelectorAll<HTMLElement>(regions).forEach(schedule);
  };
  const resize = new ResizeObserver(() => {
    schedule(root);
    document.querySelectorAll<HTMLElement>('.category-strip').forEach(schedule);
    refreshRegions();
  });
  const changes = new MutationObserver(refreshRegions);
  changes.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ['open']});
  resize.observe(document.body);
  resize.observe(root);
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => {
    document.removeEventListener('scroll', onScroll, true);
    changes.disconnect();
    resize.disconnect();
    cancelAnimationFrame(frame);
  };
}
