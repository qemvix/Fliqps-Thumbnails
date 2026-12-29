// Background customiser. Loaded in <head> so a saved background is applied before the page paints.
(function () {
  var KEY = "fliqps-background";
  var DEFAULT_COLOR = "#0B0B0B";
  var MAX_IMAGE_BYTES = 1.5 * 1024 * 1024;
  var root = document.documentElement;

  function isLight(hex) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255;
    var g = (n >> 8) & 255;
    var b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
  }

  function apply(saved) {
    if (saved && saved.mode === "image" && typeof saved.value === "string") {
      root.style.setProperty("--bg", DEFAULT_COLOR);
      root.style.setProperty("--fg", "#FFFFFF");
      root.style.setProperty(
        "--page-bg",
        'linear-gradient(rgba(11, 11, 11, 0.72), rgba(11, 11, 11, 0.72)), url("' + saved.value + '") center / cover fixed'
      );
      return;
    }
    var color = saved && saved.mode === "color" && /^#[0-9a-f]{6}$/i.test(saved.value) ? saved.value : DEFAULT_COLOR;
    root.style.setProperty("--bg", color);
    root.style.setProperty("--fg", isLight(color) ? "#0B0B0B" : "#FFFFFF");
    root.style.setProperty("--page-bg", "var(--bg)");
  }

  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY));
    } catch (err) {
      return null;
    }
  }

  function save(value) {
    localStorage.setItem(KEY, JSON.stringify(value));
  }

  apply(load());

  document.addEventListener("DOMContentLoaded", function () {
    var status = document.getElementById("bg-status");
    if (!status) return;

    var presets = Array.prototype.slice.call(document.querySelectorAll("[data-bg]"));
    var color = document.getElementById("bg-color");
    var file = document.getElementById("bg-image");
    var reset = document.getElementById("bg-reset");

    function say(text) {
      status.textContent = text;
    }

    function mark(saved) {
      var current = saved && saved.mode === "color" ? saved.value.toUpperCase() : null;
      presets.forEach(function (btn) {
        btn.setAttribute("aria-pressed", String(btn.dataset.bg.toUpperCase() === current));
      });
    }

    function store(value, message) {
      try {
        save(value);
      } catch (err) {
        say("This background could not be saved. The image may be too large for this browser.");
        return false;
      }
      apply(value);
      mark(value);
      say(message);
      return true;
    }

    var saved = load();
    mark(saved);
    if (saved && saved.mode === "color") color.value = saved.value;

    presets.forEach(function (btn) {
      btn.addEventListener("click", function () {
        store({ mode: "color", value: btn.dataset.bg }, btn.dataset.label + " background applied.");
        color.value = btn.dataset.bg;
      });
    });

    color.addEventListener("change", function () {
      store({ mode: "color", value: color.value }, "Custom colour applied.");
    });

    file.addEventListener("change", function () {
      var picked = file.files[0];
      if (!picked) return;
      if (!/^image\/(png|jpeg|webp)$/.test(picked.type)) {
        say("Please choose a PNG, JPG or WebP image.");
        file.value = "";
        return;
      }
      if (picked.size > MAX_IMAGE_BYTES) {
        say("That image is over 1.5 MB. Please choose a smaller one.");
        file.value = "";
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        store({ mode: "image", value: reader.result }, "Image background applied.");
      };
      reader.readAsDataURL(picked);
    });

    reset.addEventListener("click", function () {
      try {
        localStorage.removeItem(KEY);
      } catch (err) { /* nothing saved to clear */ }
      apply(null);
      mark(null);
      color.value = DEFAULT_COLOR.toLowerCase();
      file.value = "";
      say("Background reset to the default.");
    });
  });
})();
