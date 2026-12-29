// Accent colour customiser. Loaded in <head> so a saved accent is applied before the page paints.
(function () {
  var KEY = "fliqps-accent";
  var DEFAULT_ACCENT = "#D4AF37";
  var root = document.documentElement;

  function isValid(value) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  }

  // Text on the accent colour: dark on light colours, white on dark ones.
  function textOn(hex) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255;
    var g = (n >> 8) & 255;
    var b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#0B0B0B" : "#FFFFFF";
  }

  function apply(color) {
    if (!isValid(color) || color.toUpperCase() === DEFAULT_ACCENT) {
      root.style.removeProperty("--accent");
      root.style.removeProperty("--on-accent");
      return;
    }
    root.style.setProperty("--accent", color);
    root.style.setProperty("--on-accent", textOn(color));
  }

  function load() {
    try {
      var value = localStorage.getItem(KEY);
      return isValid(value) ? value : null;
    } catch (err) {
      return null;
    }
  }

  apply(load());

  document.addEventListener("DOMContentLoaded", function () {
    var input = document.getElementById("accent-color");
    var reset = document.getElementById("accent-reset");
    var status = document.getElementById("accent-status");
    if (!input || !reset || !status) return;

    input.value = (load() || DEFAULT_ACCENT).toLowerCase();

    input.addEventListener("change", function () {
      try {
        localStorage.setItem(KEY, input.value.toUpperCase());
      } catch (err) {
        status.textContent = "This colour could not be saved on this device.";
        return;
      }
      apply(input.value);
      status.textContent = "Accent colour applied.";
    });

    reset.addEventListener("click", function () {
      try {
        localStorage.removeItem(KEY);
      } catch (err) { /* nothing saved to clear */ }
      apply(null);
      input.value = DEFAULT_ACCENT.toLowerCase();
      status.textContent = "Accent reset to gold.";
    });
  });
})();
