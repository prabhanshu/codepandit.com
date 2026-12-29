"use strict";
/* Home page quiz: read the graph, pick the cause. Colours come from the --bar tokens in site.css. */
(() => {
  const REPLIES = {
    traffic: "Not this one. Requests per minute stayed flat, so extra load didn’t cause it.",
    query: "Not this one. Queries stayed fast, so the database isn’t what’s holding pages up.",
    service: "Yes. Traffic is flat and queries are fast, so the wait is outside our own system. Calls to the recommendations service were taking 8.7 seconds.",
    leak: "Not this one. A leak builds up over hours, and this jumped within minutes."
  };
  const ANSWER = "service", COUNT = 60, RISE = 28, PEAK = 32;
  const host = document.getElementById("bars");
  const buttons = [...document.querySelectorAll("[data-cause]")];
  const bars = Array.from({ length: COUNT }, () => host.appendChild(document.createElement("span")));

  function draw(solved) {
    bars.forEach((bar, i) => {
      const noise = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1); // same shape on every load
      const up = i < RISE ? 0 : i < PEAK ? (i - RISE + 1) / 5 : 1;
      const low = 6 + noise * 4, high = 80 + noise * 20;
      bar.style.height = (solved ? low : low * (1 - up) + high * up).toFixed(1) + "%";
      bar.style.backgroundColor = `var(${solved ? "--bar-calm" : up === 0 ? "--bar" : up < 1 ? "--bar-rise" : "--bar-high"})`;
    });
    host.setAttribute("aria-label", solved
      ? "Response times back to about 200 milliseconds."
      : "Response time from 2:00 to 2:30 am. About 200 milliseconds until 2:14, then about 9 seconds.");
  }
  function pick(cause) {
    const solved = cause === ANSWER;
    buttons.forEach(b => {
      b.setAttribute("aria-pressed", b.dataset.cause === cause);
      b.classList.toggle("is-right", solved && b.dataset.cause === cause);
    });
    document.getElementById("reply").textContent = REPLIES[cause];
    document.getElementById("continue").hidden = !solved;
    draw(solved);
  }
  buttons.forEach(b => b.addEventListener("click", () => pick(b.dataset.cause)));
  draw(false);
})();
