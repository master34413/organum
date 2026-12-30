import "./all-links.css";
import { locale } from "./i18n.js";
import { html as h, linkTint, siteIcon, originHint } from "./views.js";
import { icon } from "./icons.js";
import { allLinks, domain } from "./library.js";
import { organizationRoute } from "./organizations.js";
import { linkTags, assignTagNames } from "./tags.js";
import { archiveItem } from "./archive.js";
import { transferLink } from "./collection-actions.js";
import { isLater } from "./organize-later.js";
import { uiFragment } from "./ui-fragment.js";

const t = (es, en) => (locale === "en" ? en : es);
const norm = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const size = 60;
const options = (entries, current) =>
  entries
    .map(
      ([v, label]) =>
        `<option value="${h(v)}" ${v === current ? "selected" : ""}>${h(label)}</option>`,
    )
    .join("");
const button = (a, label, g = "", cls = "") =>
  `<button data-al="${a}" class="${cls}">${g ? icon(g) : ""}${label}</button>`;
const startDay = (n) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.setDate(d.getDate() - n);
};
export function setupAllLinks(commit, notify) {
  let state;
  return function render(main, org) {
    if (state?.org !== org.id || (!main.querySelector(".al") && !state?.saving))
      state = {
        org: org.id,
        q: "",
        filters: {},
        page: 0,
        sort: "new",
        mode: false,
        ids: new Set(),
      };
    const s = state;
    const rows = allLinks(org).map(({ link: l, collection: c, space }) => {
      const tags = linkTags(org, l),
        sources = (l.references || []).map((r) => domain(r.url));
      return {
        l,
        c,
        space,
        tags,
        sources,
        time: Date.parse(l.createdAt) || 0,
        key: norm(
          [
            l.title,
            l.url,
            c.name,
            space.name,
            ...tags.map((x) => x.name),
            ...sources,
          ].join(" "),
        ),
      };
    });
    const alive = new Set(rows.map((x) => x.l.id));
    for (const id of s.ids) if (!alive.has(id)) s.ids.delete(id);
    const places = org.spaces.flatMap((space) =>
      space.collections.map((c) => [c.id, space.name + " / " + c.name, c]),
    );
    const fields = {
      source: [
        t("Encontrado en", "Found on"),
        [...new Set(rows.flatMap((r) => r.sources))].sort().map((d) => [d, d]),
      ],
      place: [t("Ubicación", "Location"), places],
      tag: [t("Etiqueta", "Tag"), (org.tags || []).map((x) => [x.id, x.name])],
      date: [
        t("Fecha de guardado", "Date saved"),
        [
          ["1", t("Hoy", "Today")],
          ["7", t("Últimos 7 días", "Last 7 days")],
          ["30", t("Últimos 30 días", "Last 30 days")],
        ],
      ],
    };
    const title = t("Todos los enlaces", "All links"),
      search = t(
        "Buscar por título, dominio o colección",
        "Search by title, domain or collection",
      );
    main.replaceChildren(
      uiFragment(`<section class="al"><header><div><h1>${title}</h1><span role="status"></span></div>
 ${button("mode", "")}<button class="strong" data-action="add-link" aria-label="${t("Añadir enlace", "Add link")}">${icon("plus")}<span>${t("Añadir enlace", "Add link")}</span></button></header>
 <div class="tools"><label>${icon("search")}<input type="search" placeholder="${search}" aria-label="${search}" value="${h(s.q)}"></label>
 ${button("filters", t("Filtros", "Filters"), "settings")}
 <select aria-label="${t("Ordenar", "Sort")}">${options(
   [
     ["new", t("Más recientes primero", "Newest first")],
     ["old", t("Más antiguos primero", "Oldest first")],
     ["az", "A–Z"],
   ],
   s.sort,
 )}</select></div>
 <div class="chips"></div><div class="bulk"></div><div class="results"></div></section>`),
    );
    const root = main.querySelector(".al"),
      $ = (q) => root.querySelector(q),
      boxes = () => [...root.querySelectorAll("tbody input")];
    let visible = [],
      total = 0;
    const fmt = new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
    const today = startDay(0),
      yesterday = startDay(1);
    function match(f) {
      const q = norm(s.q.trim()),
        after = f.date ? startDay(Number(f.date) - 1) : 0;
      return rows.filter(
        (r) =>
          (!q || r.key.includes(q)) &&
          (!f.source || r.sources.includes(f.source)) &&
          (!f.place || r.c.id === f.place) &&
          (!f.tag || r.tags.some((x) => x.id === f.tag)) &&
          (!f.date || r.time >= after),
      );
    }
    function paint() {
      const list = match(s.filters);
      list.sort((a, b) =>
        s.sort === "az"
          ? a.l.title.localeCompare(b.l.title, locale)
          : s.sort === "old"
            ? a.time - b.time
            : b.time - a.time,
      );
      total = list.length;
      s.page = Math.max(0, Math.min(s.page, Math.ceil(total / size) - 1));
      visible = list.slice(s.page * size, (s.page + 1) * size);
      $("header span").textContent =
        (total === rows.length ? "" : total + t(" de ", " of ")) +
        rows.length.toLocaleString(locale) +
        (rows.length === 1 ? t(" enlace", " link") : t(" enlaces", " links"));
      $("[data-al=mode]").textContent = s.mode
        ? t("Cancelar", "Cancel")
        : t("Seleccionar", "Select");
      const chips = Object.entries(s.filters)
        .map(([k, v]) =>
          button(
            "remove-" + k,
            h(fields[k][1].find((e) => e[0] === v)?.[1] || v),
            "close",
          ),
        )
        .join("");
      $(".chips").replaceChildren(
        uiFragment(
          chips
            ? chips + button("clear", t("Quitar filtros", "Clear filters"))
            : "",
        ),
      );
      $(".bulk").replaceChildren(
        uiFragment(
          s.mode
            ? `<b aria-live="polite"></b>${button("move", t("Mover a…", "Move to…"), "move")}${button("tag", t("Etiquetar", "Tag"), "tags")}${button("archive", t("Archivar", "Archive"), "archive")}`
            : "",
        ),
      );
      $(".results").replaceChildren(
        uiFragment(
          total
            ? `<table><thead><tr>${s.mode ? '<th class="box"><input type="checkbox" aria-label="' + t("Seleccionar página", "Select page") + '"></th>' : ""}<th>${t("Enlace", "Link")}</th><th class="loc">${fields.place[0]}</th><th class="src">${fields.source[0]}</th><th class="date">${t("Guardado", "Saved")}</th><th class="ops"></th></tr></thead><tbody>${visible
                .map(({ l, c, space, tags, time, sources }, i) => {
                  const attrs =
                      'data-id="' +
                      h(l.id) +
                      '" data-collection="' +
                      h(c.id) +
                      '"',
                    url = h(l.url);
                  return `<tr ${linkTint(l)} data-link-id="${h(l.id)}" data-collection="${h(c.id)}">
 ${s.mode ? '<td class="box"><input type="checkbox" data-index="' + i + '" aria-label="' + h(l.title) + '"></td>' : ""}
 <td><div class="entry">${siteIcon(l)}<div><a href="${url}" target="_blank" rel="noopener noreferrer" title="${h(l.title)}">${h(l.title)}</a><small>${h(domain(l.url))}${tags.length ? " · " + h(tags[0].name) + (tags.length > 1 ? " +" + (tags.length - 1) : "") : ""}</small><small class="mini">${h(c.name)}</small></div></div></td>
 <td class="loc"><a href="${isLater(c) ? organizationRoute(org.id, "later") : organizationRoute(org.id, "collection", c.id)}">${h(c.name)}</a><small>${h(space.name)}</small></td>
 <td class="src">${sources.length ? originHint(l) : "—"}</td><td class="date">${time >= today ? t("Hoy", "Today") : time >= yesterday ? t("Ayer", "Yesterday") : time ? fmt.format(time) : "—"}</td>
 <td class="ops"><div><button data-action="copy-link" ${attrs} aria-label="${t("Copiar", "Copy")}">${icon("copy")}</button><a href="${url}" target="_blank" rel="noopener noreferrer" aria-label="${t("Abrir", "Open")}">${icon("arrow")}</a><button data-action="link-menu" aria-haspopup="true" ${attrs} aria-label="${t("Acciones de ", "Actions for ")}${h(l.title)}">${icon("more")}</button></div></td></tr>`;
                })
                .join(
                  "",
                )}</tbody></table>${total > size ? "<footer>" + button("prev", t("Anterior", "Previous")) + (s.page + 1) + " / " + Math.ceil(total / size) + button("next", t("Siguiente", "Next")) + "</footer>" : ""}`
            : `<center><h2>${rows.length ? t("No hay coincidencias", "No matches") : t("Todavía no hay enlaces", "No links yet")}</h2>${rows.length ? button("reset", t("Limpiar búsqueda y filtros", "Clear search and filters")) : t("Añade tu primer enlace para empezar.", "Add your first link to get started.")}</center>`,
        ),
      );
      if ($("footer")) {
        $("[data-al=prev]").disabled = !s.page;
        $("[data-al=next]").disabled = (s.page + 1) * size >= total;
      }
      key = null;
      sync();
    }
    function sync() {
      if (!s.mode) return;
      let count = 0;
      boxes().forEach((b, i) => {
        b.checked = s.ids.has(visible[i].l.id);
        count += Number(b.checked);
        b.closest("tr").classList.toggle("picked", b.checked);
      });
      const all = $("thead input");
      if (all) {
        all.indeterminate = count > 0 && count < visible.length;
        all.checked = count === visible.length;
      }
      $(".bulk b").textContent =
        s.ids.size +
        (s.ids.size === 1
          ? t(" seleccionado", " selected")
          : t(" seleccionados", " selected"));
      $(".bulk")
        .querySelectorAll("button")
        .forEach((b) => (b.disabled = !s.ids.size));
    }
    function reset() {
      s.page = 0;
      s.ids.clear();
      paint();
    }
    $("input").oninput = (e) => {
      s.q = e.target.value;
      reset();
    };
    $("select").onchange = (e) => {
      s.sort = e.target.value;
      s.page = 0;
      paint();
    };
    root.onclick = (e) => {
      const a = e.target.closest("[data-al]")?.dataset.al;
      if (!a) return;
      if (a === "mode") {
        s.mode = !s.mode;
        s.ids.clear();
        paint();
        return;
      }
      if (a === "next" || a === "prev") {
        s.page += a === "next" ? 1 : -1;
        paint();
        root.scrollIntoView();
        $("tbody a").focus({ preventScroll: true });
        return;
      }
      if (a.startsWith("remove-")) delete s.filters[a.slice(7)];
      else if (a === "reset" || a === "clear") {
        s.filters = {};
        if (a === "reset") s.q = $("input").value = "";
      } else return panel(a);
      reset();
    };
    const mark = (i, on) => s.ids[on ? "add" : "delete"](visible[i].l.id);
    root.onchange = (e) => {
      if (e.target.matches("thead input"))
        visible.forEach((_, i) => mark(i, e.target.checked));
      else if (e.target.matches("tbody input"))
        mark(+e.target.dataset.index, e.target.checked);
      sync();
    };
    // Range selection, adapted from microinteractions.dev/drag-select/
    let drag, key;
    function range(d, j) {
      s.ids = new Set(d.before);
      for (let k = Math.min(d.i, j); k <= Math.max(d.i, j); k++) mark(k, d.on);
      sync();
    }
    root.onkeydown = (e) => {
      if (e.key === "Escape" && s.mode) {
        $("[data-al=mode]").click();
        $("[data-al=mode]").focus();
        return;
      }
      if (
        !e.shiftKey ||
        !e.target.matches("tbody input") ||
        !["ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        key = null;
        return;
      }
      e.preventDefault();
      const i = +e.target.dataset.index,
        j = i + (e.key === "ArrowUp" ? -1 : 1);
      if (!visible[j]) return;
      key ??= { i, before: new Set(s.ids), on: true };
      range(key, j);
      boxes()[j].focus();
    };
    root.onkeyup = (e) => {
      if (!e.shiftKey) key = null;
    };
    // Touch browsers can send a second click to the checkbox after pointer capture.
    root.addEventListener("touchend", e=>{
      if(e.target.closest("tbody .box") && e.cancelable) e.preventDefault()
    },{passive:false})
    root.onpointerdown = (e) => {
      const cell = e.target.closest("tbody .box");
      if (
        !cell ||
        !e.isPrimary ||
        e.button ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return;
      if (drag) return;
      const b = cell.querySelector("input"),
        i = +b.dataset.index;
      b.focus({ preventScroll: true });
      root.setPointerCapture(e.pointerId);
      drag = {
        i,
        on: !b.checked,
        before: new Set(s.ids),
        y: e.clientY,
        id: e.pointerId,
        last: i,
      };
      key = null;
      root.classList.add("dragging");
      range(drag, i);
      const d = drag;
      let scroller = main;
      while (
        scroller.parentElement &&
        !/auto|scroll/.test(getComputedStyle(scroller).overflowY)
      )
        scroller = scroller.parentElement;
      function tick() {
        if (d !== drag || !root.isConnected) return;
        const els = boxes(),
          first = els[0]?.closest("tr");
        if (!first) return;
        const rect = first.getBoundingClientRect(),
          bounds = scroller.getBoundingClientRect();
        const j = Math.max(
          0,
          Math.min(els.length - 1, Math.floor((d.y - rect.top) / rect.height)),
        );
        if (d.last !== j) {
          range(d, j);
          d.last = j;
        }
        const delta =
          d.y < Math.max(0, bounds.top) + 48
            ? -10
            : d.y > Math.min(innerHeight, bounds.bottom) - 48
              ? 10
              : 0;
        if (delta)
          (scroller.scrollHeight > scroller.clientHeight
            ? scroller
            : window
          ).scrollBy(0, delta);
        requestAnimationFrame(tick);
      }
      tick();
    };
    root.onpointermove = (e) => {
      if (drag?.id === e.pointerId) drag.y = e.clientY;
    };
    root.onpointercancel = () => {
      if (drag) {
        s.ids = drag.before;
        sync();
        root.classList.remove("dragging");
        drag = null;
      }
    };
    root.onlostpointercapture = (e) => {
      root.classList.remove("dragging");
      if (drag?.id === e.pointerId) drag = null;
    };
    paint();
    function panel(action) {
      const d = document.createElement("dialog"),
        filter = action === "filters",
        move = action === "move",
        tag = action === "tag";
      d.className = "al-dialog";
      const name = $("[data-al=" + action + "]").textContent.replace("…", "");
      const ids = new Set(s.ids);
      d.setAttribute("aria-label", name);
      d.append(
        uiFragment(`<form><h2>${name}</h2>${
          filter
            ? Object.entries(fields)
                .map(
                  ([k, [label, entries]]) =>
                    "<label>" +
                    label +
                    '<select name="' +
                    k +
                    '">' +
                    options(
                      [["", t("Cualquiera", "Any")], ...entries],
                      s.filters[k],
                    ) +
                    "</select></label>",
                )
                .join("")
            : move
              ? "<label>" +
                t("Colección", "Collection") +
                '<select required name="value"><option value="">' +
                t("Elegir colección", "Choose collection") +
                "</option>" +
                options(places.filter((x) => !isLater(x[2]))) +
                "</select></label>"
              : tag
                ? "<label>" +
                  t("Etiqueta", "Tag") +
                  '<input required name="value" maxlength="64"></label>'
                : t(
                    "Podrás restaurar los enlaces desde el archivo.",
                    "You can restore links from the archive.",
                  )
        }
 <p role="alert"></p><footer><button type="button">${t("Cancelar", "Cancel")}</button>${filter ? '<button type="reset">' + t("Restablecer", "Reset") + "</button>" : ""}<button class="strong" type="submit">${name} (${ids.size})</button></footer></form>`),
      );
      document.body.append(d);
      d.onclose = () => d.remove();
      const form = d.querySelector("form"),
        submit = d.querySelector(".strong");
      d.querySelector("button").onclick = () => d.close();
      const values = () =>
        Object.fromEntries([...new FormData(form)].filter((x) => x[1]));
      if (filter) {
        form.onchange = () =>
          (submit.textContent =
            t("Ver resultados", "Show results") +
            " (" +
            match(values()).length +
            ")");
        form.onreset = (e) => {
          e.preventDefault();
          form.querySelectorAll("select").forEach((x) => (x.value = ""));
          form.onchange();
        };
        form.onchange();
      }
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (filter) {
          s.filters = values();
          reset();
          d.close();
          return;
        }
        if (!root.isConnected) {
          d.close();
          return;
        }
        if (submit.disabled) return;
        const v = values().value?.trim();
        if (tag && !v) {
          form.querySelector("input").value = "";
          form.reportValidity();
          return;
        }
        submit.disabled = true;
        let skipped = 0;
        s.saving = true;
        s.mode = false;
        let ok = false;
        try {
          ok = await commit((current) => {
            const selected = allLinks(current).filter((x) =>
              ids.has(x.link.id),
            );
            if (selected.length !== ids.size)
              throw Error(t("La selección cambió", "Selection changed"));
            const seen = new Set(
              move
                ? current.spaces
                    .flatMap((x) => x.collections)
                    .find((c) => c.id === v)
                    ?.links.map((l) => new URL(l.url).href)
                : [],
            );
            for (const { link } of selected) {
              if (tag) assignTagNames(current, link, [v], { merge: true });
              else if (move) {
                const href = new URL(link.url).href;
                if (seen.has(href)) {
                  skipped++;
                  continue;
                }
                transferLink(current, link.id, v);
                seen.add(href);
              } else archiveItem(current, "link", link.id);
            }
          });
        } catch (err) {
          console.error(err);
        } finally {
          s.saving = false;
          if (!ok) s.mode = true;
          submit.disabled = false;
        }
        if (ok) {
          d.close();
          s.ids.clear();
          notify(
            skipped
              ? t("Ya estaban en destino", "Already at destination") +
                  " · " +
                  skipped
              : t("Cambios guardados", "Changes saved"),
          );
        } else
          d.querySelector("p").textContent = t(
            "Revisa la selección e inténtalo de nuevo.",
            "Check the selection and try again.",
          );
      };
      d.showModal();
    }
  };
}
