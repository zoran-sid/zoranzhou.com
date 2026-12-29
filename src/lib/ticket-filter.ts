export function initTicketFilters() {
  document
    .querySelectorAll<HTMLElement>("[data-ticket-browser]")
    .forEach((root) => {
      const grid = root.querySelector<HTMLElement>(".ticket-grid");
      const toggle = root.querySelector<HTMLButtonElement>(
        "[data-ticket-toggle]",
      );
      if (!grid || !toggle) return;
      const controls = root.querySelector<HTMLElement>(".ticket-filters");
      const buttons = root.querySelectorAll<HTMLButtonElement>(
        "[data-ticket-filter]",
      );
      const items = grid.querySelectorAll<HTMLElement>("[data-ticket-item]");
      const count = root.querySelector<HTMLElement>("[data-ticket-count]");
      const zh = root.dataset.locale === "zh-CN";
      let selected = "all";
      let rows = 2;
      let complete = false;

      // Follow the actual auto-fill tracks, including on rotation or zoom.
      const render = () => {
        const columns =
          getComputedStyle(grid).gridTemplateColumns.split(" ").length;
        const limit = columns * rows;
        let total = 0;
        items.forEach((item) => {
          const matches =
            selected === "all" || item.dataset.ticketItem === selected;
          if (matches) total++;
          item.hidden = !matches || total > limit;
          if (!item.hidden) {
            const poster = item.querySelector<HTMLImageElement>(
              "[data-film-poster][data-src]",
            );
            if (poster?.dataset.src) {
              poster.src = poster.dataset.src;
              delete poster.dataset.src;
            }
          }
        });
        if (count)
          count.textContent = zh
            ? `${total} 张票根 · 按日期由近到远`
            : `${total} ${total === 1 ? "ticket" : "tickets"} · newest first`;
        complete = total <= limit;
        toggle.hidden = total <= columns * 2;
        const expanded = rows > 2;
        toggle.setAttribute("aria-expanded", String(expanded));
        toggle.textContent = complete
          ? zh
            ? "收起"
            : "Show less"
          : zh
            ? "显示更多"
            : "Show more";
      };
      if (controls) controls.hidden = false;
      buttons.forEach((button) =>
        button.addEventListener("click", () => {
          selected = button.dataset.ticketFilter ?? "all";
          rows = 2;
          buttons.forEach((control) =>
            control.setAttribute("aria-pressed", String(control === button)),
          );
          render();
        }),
      );
      toggle.addEventListener("click", () => {
        rows = complete ? 2 : rows + 2;
        render();
        if (rows === 2) toggle.scrollIntoView({ block: "nearest" });
      });
      render();
      new ResizeObserver(render).observe(grid);
    });
}
