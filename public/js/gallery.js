(function () {
  var panel = document.getElementById("video-example");
  if (!panel) return;

  var tiles = Array.prototype.slice.call(document.querySelectorAll(".thumb-tile"));
  var thumb = document.getElementById("video-thumb");
  var nameEl = document.getElementById("video-name");
  var viewsEl = document.getElementById("video-views");
  var timeEl = document.getElementById("video-time");
  var closeBtn = document.getElementById("video-close");
  var current = null;

  function show(tile) {
    var img = tile.querySelector("img");
    thumb.src = img.getAttribute("src");
    thumb.alt = img.getAttribute("alt") || "";
    nameEl.textContent = tile.getAttribute("data-title") || "";
    viewsEl.textContent = tile.getAttribute("data-views") || "";
    timeEl.textContent = tile.getAttribute("data-time") || "";

    if (current && current !== tile) current.setAttribute("aria-pressed", "false");
    tile.setAttribute("aria-pressed", "true");
    current = tile;

    panel.hidden = false;
    panel.scrollIntoView({ block: "nearest" });
  }

  function hide(returnFocus) {
    if (current) current.setAttribute("aria-pressed", "false");
    var tile = current;
    current = null;
    panel.hidden = true;
    if (returnFocus && tile) tile.focus();
  }

  tiles.forEach(function (tile) {
    tile.addEventListener("click", function () {
      show(tile);
    });
  });

  closeBtn.addEventListener("click", function () {
    hide(true);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !panel.hidden) hide(true);
  });
})();
