// One passive listener covers the page and nested scroll regions, including dialogs.
export function watchScrollProgress() {
  const root = document.documentElement;
  const dirty = new Set<HTMLElement>();
  let frame = 0;

  function ratio(offset: number, range: number) {
    return (range > 0 ? Math.min(100, Math.max(0, 100 * offset / range)) : 0).toFixed(2) + '%';
  }

  function update() {
    frame = 0;
    for (const el of dirty) {
      if (el === root) {
        root.toggleAttribute('data-page-track', el.scrollHeight > el.clientHeight && window.innerWidth === el.clientWidth);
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
  const resize = new ResizeObserver(() => {
    schedule(root);
    document.querySelectorAll<HTMLElement>('.category-strip, dialog[open] [style*="--progress-"]').forEach(schedule);
  });
  resize.observe(document.body);
  resize.observe(root);
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => {
    document.removeEventListener('scroll', onScroll, true);
    resize.disconnect();
    cancelAnimationFrame(frame);
  };
}
