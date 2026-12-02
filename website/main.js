(() => {
  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  // Theme toggle. Follows the system until the visitor picks one.
  const themeBtn = document.getElementById("themeBtn");
  const isDark = () =>
    root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  const syncThemeLabel = () =>
    themeBtn.setAttribute("aria-label", isDark() ? "Switch to light theme" : "Switch to dark theme");
  themeBtn.addEventListener("click", () => {
    root.dataset.theme = isDark() ? "light" : "dark";
    try { localStorage.setItem("framenv-site:theme", root.dataset.theme); } catch {}
    syncThemeLabel();
  });
  syncThemeLabel();

  // Copy buttons. Each one shows a "copied" state for 2 seconds.
  const copyStatus = document.getElementById("copyStatus");
  const flash = (btn, message) => {
    btn.classList.add("copied");
    copyStatus.textContent = message;
    clearTimeout(btn._t);
    btn._t = setTimeout(() => {
      btn.classList.remove("copied");
      copyStatus.textContent = "";
    }, 2000);
  };
  // The install buttons copy a prompt that points the user's agent at install.md.
  const installPrompt = "Read https://framenv.com/install.md and install framenv";
  for (const btn of document.querySelectorAll(".js-install")) {
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(installPrompt);
        flash(btn, "Install prompt copied to the clipboard");
      } catch {
        copyStatus.textContent = `Copy failed. Paste this into your agent: ${installPrompt}`;
      }
    });
  }
  for (const btn of document.querySelectorAll(".js-copy")) {
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        flash(btn, `Copied ${btn.dataset.copy}`);
      } catch {
        copyStatus.textContent = "Copy failed. Select the command and copy it by hand.";
      }
    });
  }

  // Sections rise into place once, the first time they enter the viewport.
  const reveals = document.querySelectorAll("[data-reveal]");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    }, { rootMargin: "0px 0px -10% 0px" });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("in"));
  }

  // Tagline: split into words, light them one by one in reading order as the block scrolls through.
  const tagline = document.getElementById("tagline");
  const words = tagline.textContent.trim().split(/\s+/);
  tagline.textContent = "";
  const spans = words.map((w, i) => {
    const s = document.createElement("span");
    s.className = "w";
    s.textContent = w;
    tagline.append(s);
    if (i < words.length - 1) tagline.append(" ");
    return s;
  });

  if (!reduced.matches) {
    let ticking = false;
    // Progress runs from the block's top reaching 85% of the viewport to its bottom reaching 65%,
    // so the last word is lit while the whole sentence is still on screen.
    const update = () => {
      ticking = false;
      const r = tagline.getBoundingClientRect();
      const p = (innerHeight * 0.85 - r.top) / (r.height + innerHeight * 0.2);
      const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const n = atBottom && r.top < innerHeight ? spans.length : Math.round(Math.max(0, Math.min(1, p)) * spans.length);
      for (let i = 0; i < n; i++) spans[i].classList.add("on"); // once lit, a word stays lit
      if (n === spans.length) {
        removeEventListener("scroll", onScroll);
        removeEventListener("resize", onScroll);
      }
    };
    const onScroll = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    addEventListener("load", onScroll); // layout settles once fonts and images are in
    update();
  }

  // Start the entrance once fonts are in, so nothing shifts mid animation.
  const start = () => requestAnimationFrame(() => root.classList.add("ready"));
  (document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 600))]) : Promise.resolve()).then(start);
})();
