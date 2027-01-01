(function () {
  function parseScore(btn) {
    var n = parseInt(btn.getAttribute("data-value"), 10);
    return isNaN(n) ? 0 : n;
  }
  function paint(btn) {
    var n = parseScore(btn);
    btn.textContent = String(n);
  }
  document.querySelectorAll(".sj-score").forEach(function (btn) {
    paint(btn);
    btn.addEventListener("click", function () {
      var next = window.prompt("Card total for " + btn.getAttribute("data-player") + " (tap to type)", String(parseScore(btn)));
      if (next == null) return;
      var n = parseInt(String(next).replace(/[^\d-]/g, ""), 10);
      if (isNaN(n)) return;
      btn.setAttribute("data-value", String(n));
      paint(btn);
      var minus = btn.parentElement.querySelector(".sj-minus");
      if (minus) minus.setAttribute("aria-pressed", n < 0 ? "true" : "false");
    });
  });
  document.querySelectorAll(".sj-minus").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var score = btn.parentElement.querySelector(".sj-score");
      var n = -parseScore(score);
      score.setAttribute("data-value", String(n));
      paint(score);
      btn.setAttribute("aria-pressed", n < 0 ? "true" : "false");
    });
  });
  document.querySelectorAll(".sj-out-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".sj-out-btn").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
      btn.setAttribute("aria-pressed", "true");
    });
  });
})();
