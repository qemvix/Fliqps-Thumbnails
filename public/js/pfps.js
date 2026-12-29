(function () {
  var panel = document.getElementById("example");
  if (!panel) return;

  var tiles = Array.prototype.slice.call(document.querySelectorAll(".tile"));
  var avatar = document.getElementById("example-avatar");
  var nameEl = document.getElementById("example-name");
  var textEl = document.getElementById("example-text");
  var closeBtn = document.getElementById("example-close");
  var current = null;

  function show(tile) {
    var img = tile.querySelector("img");
    avatar.src = img.getAttribute("src");
    avatar.alt = img.getAttribute("alt") || "";
    nameEl.textContent = tile.getAttribute("data-name") || "";
    textEl.textContent = tile.getAttribute("data-message") || "";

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
