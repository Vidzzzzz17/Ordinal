const one = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
for (const btn of all("[data-step]"))
  btn.onclick = () => {
    for (const b of all("[data-step]"))
      b.setAttribute("aria-expanded", b === btn);
    const img = one("#step-image");
    img.src = "/" + btn.dataset.step + ".jpg";
    img.alt = btn.querySelector("strong").textContent;
    if (!reduced.matches)
      img.animate(
        [
          { opacity: 0.35, transform: "translateY(7px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 320 },
      );
  };
for (const btn of all("[data-shift]"))
  btn.onclick = () => {
    const track = btn.closest("section").querySelector(".track"),
      distance = track.children[0].getBoundingClientRect().width + 20;
    const next = track.scrollLeft + Number(btn.dataset.shift) * distance;
    track.scrollTo({
      left:
        next < -2
          ? track.scrollWidth
          : track.scrollLeft >= track.scrollWidth - track.clientWidth - 2 &&
              btn.dataset.shift === "1"
            ? 0
            : next,
      behavior: reduced.matches ? "instant" : "smooth",
    });
  };
const toggles = all("[role=switch]");
toggles.forEach(
  (b) =>
    (b.onclick = () => {
      b.setAttribute("aria-checked", b.getAttribute("aria-checked") !== "true");
      const [block, include, priv] = toggles.map(
        (t) => t.getAttribute("aria-checked") === "true",
      );
      toggles[1].disabled = priv;
      if (priv) toggles[1].setAttribute("aria-checked", "false");
      one("#demo").textContent =
        (block
          ? "Known ad and tracker domains are blocked. "
          : "Domain blocking is paused. ") +
        (priv
          ? "Cookies are separate. Ask is disabled."
          : include
            ? "Ask includes text from the current page."
            : "Ask receives only your question unless you attach a tab.");
    }),
);
if (one("#filter"))
  one("#filter").oninput = (e) => {
    const rows = all(".app-list a");
    rows.forEach(
      (a) =>
        (a.hidden = !a.textContent
          .toLowerCase()
          .includes(e.target.value.trim().toLowerCase())),
    );
    one("#empty").hidden = rows.some((a) => !a.hidden);
  };
if (one("#tour")) {
  const film = one("#film"),
    pages = [
      ["ordinal", "Start on Coral Reef"],
      ["commands", "Find a tab or run a command"],
      ["prompts", "Edit a saved prompt"],
      ["private", "Browse in a separate window"],
      ["phone", "Take Ordinal to Android"],
    ];
  let current = 0,
    timer;
  function show(i) {
    current = (i + pages.length) % pages.length;
    const [pic, caption] = pages[current];
    one("#frame").src = "/" + pic + ".jpg";
    one("#frame").alt = caption;
    one("#subtitle").textContent = current + 1 + " / 5 · " + caption;
  }
  function play(on) {
    clearInterval(timer);
    timer = on ? setInterval(() => show(current + 1), 3500) : null;
    one("#play").textContent = on ? "Pause" : "Play";
    one("#play").setAttribute("aria-label", on ? "Pause tour" : "Play tour");
  }
  one("#tour").onclick = () => {
    show(0);
    film.showModal();
    play(!reduced.matches);
  };
  one("#dismiss").onclick = () => film.close();
  film.onclose = () => play(false);
  one("#play").onclick = () => play(!timer);
  one("#next").onclick = () => {
    play(false);
    show(current + 1);
  };
  one("#prev").onclick = () => {
    play(false);
    show(current - 1);
  };
  film.onkeydown = (e) => {
    if (e.key === "ArrowLeft") one("#prev").click();
    if (e.key === "ArrowRight") one("#next").click();
  };
}
if (one("#check")) {
  one("#check").onclick = async () => {
    one("#check").disabled = true;
    one("#health").textContent = "Checking release files…";
    try {
      const manifest = await (
        await fetch("/downloads/manifest.json", { cache: "no-store" })
      ).json();
      const parts = Object.values(manifest).flatMap((f) => f.parts);
      const results = await Promise.all(
        parts.map(
          async (part) =>
            (
              await fetch("/downloads/" + part, {
                method: "HEAD",
                cache: "no-store",
              })
            ).ok,
        ),
      );
      one("#health").textContent =
        results.length && results.every(Boolean)
          ? "All " + parts.length + " release files are reachable."
          : "Some release files are unavailable.";
    } catch {
      one("#health").textContent = "Could not reach the release files.";
    } finally {
      one("#check").disabled = false;
    }
  };
  one("#check").click();
}
if (one("#download-progress")) {
  let controller = null;
  const progress = document.getElementById("progress"),
    label = document.getElementById("download-label"),
    statusBox = document.getElementById("download-progress");
  const base = statusBox.dataset.release === "workspace"
    ? "/workspace-preview/files/"
    : "/downloads/";
  document.getElementById("cancel-download").onclick = () =>
    controller?.abort();
  async function download(platform) {
    if (controller) return;
    controller = new AbortController();
    const signal = controller.signal;
    statusBox.hidden = false;
    document.getElementById("cancel-download").hidden = false;
    progress.hidden = false;
    progress.value = 0;
    label.textContent = "Preparing your download…";
    document
      .querySelectorAll("[data-download]")
      .forEach((b) => (b.disabled = true));
    try {
      const response = await fetch(base + "manifest.json", { signal, cache: "no-store" });
      if (!response.ok)
        throw Error("Download information is unavailable. Please try again.");
      const manifest = await response.json(),
        file = manifest[platform],
        parts = [];
      let loaded = 0;
      for (const part of file.parts) {
        const res = await fetch(base + part, { signal });
        if (!res.ok)
          throw Error("A download was interrupted. Please try again.");
        const data = await res.arrayBuffer();
        parts.push(data);
        loaded += data.byteLength;
        progress.value = (loaded / file.size) * 100;
        label.textContent =
          "Downloading Ordinal… " + Math.round(progress.value) + "%";
      }
      const blob = new Blob(parts, { type: "application/octet-stream" });
      if (blob.size !== file.size)
        throw Error("The download was incomplete. Please retry.");
      label.textContent = "Checking your download…";
      const hash = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()),
        ),
      )
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      if (hash !== file.sha256)
        throw Error("The download could not be verified. Please retry.");
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      label.textContent =
        "Your download is ready. Check your browser’s downloads.";
    } catch (e) {
      label.textContent =
        e.name === "AbortError" ? "Download cancelled." : e.message;
    } finally {
      controller = null;
      document.getElementById("cancel-download").hidden = true;
      progress.hidden = true;
      document
        .querySelectorAll("[data-download]")
        .forEach((b) => (b.disabled = false));
    }
  }
  document
    .querySelectorAll("[data-download]")
    .forEach(
      (button) => (button.onclick = () => download(button.dataset.download)),
    );
}
