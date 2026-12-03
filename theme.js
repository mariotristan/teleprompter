"use strict";

const OnCueTheme = (() => {
  const normalize = value => ["light", "dark", "system"].includes(value) ? value : "light";
  const media = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  let choice = "light";

  function apply(value) {
    choice = normalize(value);
    document.documentElement.dataset.theme = choice === "system" ? (media && media.matches ? "dark" : "light") : choice;
  }

  try {
    const stored = JSON.parse(localStorage.getItem("on-cue-v1"));
    if (stored && Array.isArray(stored.scripts) && stored.scripts.length &&
        stored.scripts.every(s => s && typeof s.id === "string" && typeof s.title === "string" && typeof s.body === "string")) {
      choice = normalize(stored.theme);
    }
  } catch (error) {
    console.error("Could not read saved theme:", error);
  }
  apply(choice);
  if (media) {
    const onChange = () => { if (choice === "system") apply(choice); };
    if (media.addEventListener) media.addEventListener("change", onChange);
    else if (media.addListener) media.addListener(onChange);
  }
  return { normalize, apply };
})();
