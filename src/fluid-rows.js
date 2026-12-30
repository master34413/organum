import "./fluid-rows.css";

// Keep the overlay out of list children so reordering and pagination stay intact.
const targets =
  ".al tbody tr,.card-links .card-link-row,.row-links .row-entry,.link-card-grid .link-card,.dash-directory li>a,.dash-recent-row,.dash-ranking li>a,.navigation .nav-link,.navigation .space-entry,.tag-option,.tag-list .directory-item,.tag-picks label";
const lists =
  ".al .results,.card-links,.row-links,.link-card-grid,.dash-directory,.dash-recent ul,.dash-ranking ol,.rail .navigation,.tag-options,.tag-list,.tag-picks";
export function setupFluidRows(app) {
  let active,
    host,
    frame,
    blocked = false;
  function clear() {
    cancelAnimationFrame(frame);
    if (host) delete host.dataset.fluid;
    active = host = null;
  }
  function place() {
    if (!active?.isConnected || !host.contains(active)) return clear();
    const r = active.getBoundingClientRect(),
      b = host.getBoundingClientRect();
    const x = r.left - b.left - host.clientLeft + host.scrollLeft;
    const y = r.top - b.top - host.clientTop + host.scrollTop;
    host.style.setProperty(
      "--row-offset",
      "translate3d(" + x + "px," + y + "px,0)",
    );
    host.style.setProperty("--row-width", r.width + "px");
    host.style.setProperty("--row-height", r.height + "px");
    host.style.setProperty(
      "--row-radius",
      getComputedStyle(active).borderRadius,
    );
  }
  function follow(e) {
    if (blocked || e.pointerType === "touch" || e.buttons) return;
    const row = e.target.closest(".navigation .space-entry") || e.target.closest(targets);
    if (!row && host?.matches(".navigation") && host.contains(e.target) && active &&
        (e.target===host || e.target.matches(".space-links"))) {
      const box=active.getBoundingClientRect()
      if(e.clientY>=box.top-5 && e.clientY<=box.bottom+5 && e.clientX>=box.left && e.clientX<=box.right)return
    }
    if (!row) {
      if (
        host &&
        e.target === host &&
        host.matches(".link-card-grid,.row-links")
      )
        return;
      return clear();
    }
    if (active === row) return;
    const list = row.closest(lists);
    if (list !== host) {
      clear();
      host = list;
      host.dataset.fluid = "enter";
      active = row;
      place();
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (host) host.dataset.fluid = "on";
        });
      });
    } else {
      active = row;
      place();
    }
  }
  app.addEventListener("pointerover", follow);
  app.addEventListener("pointermove", follow);
  app.addEventListener("focusin", follow);
  app.addEventListener("focusout", (e) => {
    if (!e.relatedTarget || !host?.contains(e.relatedTarget)) clear();
  });
  for (const name of ["pointerleave", "pointercancel", "dragstart"])
    app.addEventListener(name, clear);
  app.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.target.closest(".drag-handle,.box")) {
      blocked = true;
      clear();
    }
  });
  for (const name of ["pointerup", "pointercancel", "dragend", "blur"])
    window.addEventListener(name, () => {
      blocked = false;
      if (name === "blur") clear();
    });
  window.addEventListener("resize", clear);
  window.addEventListener("hashchange", clear);
  new MutationObserver(() => {
    if (active && !active.isConnected) clear();
  }).observe(app, { childList: true, subtree: true });
}
