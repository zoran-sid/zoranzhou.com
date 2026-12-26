/** The server renders the complete wallet pass first. Only replace it once the
 * poster is usable, including images that finished before this script ran. */
export function initMovieTicket(root: HTMLElement) {
  const image = root.querySelector<HTMLImageElement>("[data-film-poster]");
  const pass = root.querySelector<HTMLElement>(".ticket-pass");
  const cinema = root.querySelector<HTMLElement>(".cinema");
  if (!image || !pass || !cinema) return;
  const caption = root.querySelector<HTMLElement>(".cinema-caption");
  const button = caption?.querySelector("button");
  const front = cinema.querySelector<HTMLElement>(".cinema__front");
  const back = cinema.querySelector<HTMLElement>(".cinema__back");
  const show = (ready: boolean) => {
    pass.hidden = ready;
    cinema.hidden = !ready;
    if (caption) caption.hidden = !ready;
  };
  image.addEventListener("load", () => show(image.naturalWidth > 0));
  image.addEventListener("error", () => show(false));
  if (image.complete) show(image.naturalWidth > 0);

  if (button && front && back) {
    button.addEventListener("click", () => {
      const showBack = back.hidden;
      front.hidden = showBack;
      back.hidden = !showBack;
      button.setAttribute("aria-pressed", String(showBack));
      const text = button.querySelector("span");
      if (text)
        text.textContent =
          (showBack ? button.dataset.back : button.dataset.front) ?? "";
    });
  }
}
