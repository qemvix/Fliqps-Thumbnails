// Marks the tab for the section the visitor is reading.
(function () {
  if (!("IntersectionObserver" in window)) return;

  var pairs = Array.prototype.slice
    .call(document.querySelectorAll('.tabs a[href^="#"]'))
    .map(function (link) {
      return { link: link, section: document.getElementById(link.getAttribute("href").slice(1)) };
    })
    .filter(function (pair) { return pair.section; });

  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      pairs.forEach(function (pair) {
        pair.link.setAttribute("aria-current", pair.section === entry.target ? "true" : "false");
      });
    });
  }, { rootMargin: "-40% 0px -55% 0px" });

  pairs.forEach(function (pair) { observer.observe(pair.section); });
})();
