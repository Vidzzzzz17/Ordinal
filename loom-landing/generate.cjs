// Generate independent static routes with one visual language and no client router.
const fs = require("node:fs"),
  path = require("node:path");
const out = path.join(__dirname, "dist");
const routes = new Set();
const appLogos = require("./app-logos.cjs");
const siteName = "Ordinal Browser";
const workspace = process.env.ORDINAL_WORKSPACE_STAGE === "1";
const repo = "https://github.com/Vidzzzzz17/Ordinal";
const branch = repo;
const installers = require("./release-manifest.json");
const link = (url, text, cls = "") =>
  '<a class="' + cls + '" href="' + url + '">' + text + "</a>";
const cta = link(
  "/download/",
  'Download Ordinal for free <span data-icon="arrow-down"></span>',
  "button",
);
const dog = '<img class="pip" src="/pip.svg" alt="Pip the dog">';
const cat = '<img class="pip" src="/miso.svg" alt="Miso reading">';
const bird = '<img class="pip" src="/fig.svg" alt="Fig carrying a sprig">';
const mark = '<img src="/mark.svg" alt="">';
const nav =
  '<nav aria-label="Main navigation">' +
  '<a href="/" aria-label="' + siteName + ' home">' +
  mark +
  "<span>" + siteName + "</span></a>" +
  link("/release-notes/latest/", "What’s New") +
  link("/apps/", "Apps") +
  link("/security/", "Security") +
  "</nav>";
const groups = {
  Product: [
    ["forwork", "For work"],
    ["students", "Students"],
    ["plans", "Plans"],
    ["windows", "Windows"],
    ["macos", "macOS"],
    ["android", "Android"],
    ["download", "Download"],
  ],
  Resources: [
    ["help", "Help"],
    ["status", "Status"],
    ["privacy", "Privacy"],
    ["termsofuse", "Terms of use"],
    ["security", "Security"],
    ["trust", "Trust center"],
  ],
  Journal: [
    ["release-notes", "Release notes"],
    ["changelog", "Changelog"],
    ["parallax", "Field guide"],
    ["earlybirds", "Early birds"],
    ["newsletter", "Updates"],
  ],
  Project: [
    ["about", "About"],
    ["careers", "Contribute"],
    [branch, "GitHub"],
    [repo + "/issues", "Feedback"],
    ["apps", "Apps"],
  ],
};
const footer =
  '<footer><div class="columns">' +
  Object.entries(groups)
    .map(
      ([label, links]) =>
        "<section><h3>" +
        label +
        "</h3>" +
        links
          .map(([url, name]) =>
            link(url.startsWith("https:") ? url : "/" + url + "/", name),
          )
          .join("") +
        "</section>",
    )
    .join("") +
  '</div><div class="sign">' +
  link("/", mark + siteName, "brand") +
  '<div class="companions">' +
  dog +
  cat +
  bird +
  "</div>" +
  link("#top", "Back to top ↑") +
  "</div></footer>";
const end =
  '<section class="ending"><h2>Take Ordinal for a spin.</h2>' +
  cta +
  "<small>Windows and Android · Preview 0.6.0</small></section>";
function page(route, title, content, cls = "") {
  const dir = path.join(out, route);
  fs.mkdirSync(dir, { recursive: true });
  routes.add("/" + route + (route ? "/" : ""));
  const html =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    (route ? title + " — " + siteName : siteName) +
    '</title><meta property="og:site_name" content="' + siteName + '"><meta name="description" content="Ordinal Browser for Windows and Android. Split two websites, search open tabs and ask a model you choose."><link rel="icon" href="/mark.svg"><link rel="stylesheet" href="/site.css"></head><body id="top" class="' +
    cls +
    '">' +
    nav +
    "<main>" +
    content +
    "</main>" +
    footer +
    '<script src="/icons.js"></script><script src="/site.js"></script></body></html>';
  fs.writeFileSync(path.join(dir, "index.html"), html);
}
const tabs = [
  [
    "commands",
    "Find the tab you need",
    "Press Ctrl K, then type part of a page title, an address or a command. Use the arrow keys and Enter to open a result.",
  ],
  [
    "prompts",
    "Keep your best questions",
    "Save prompts you use often. Start with a brief or a comparison, edit the draft and choose which pages to attach.",
  ],
  [
    "private",
    "Open a private window",
    "Give a search its own cookies. Ask and recently closed pages stay out of private windows.",
  ],
];
const features = [
  [
    "Split view",
    "Read two pages together",
    "Open two sites and pick Split view. Swap their positions or select the pane you want to navigate.",
    "split",
  ],
  [
    "Ask Ordinal",
    "Compare up to three tabs",
    "Attach your sources and send a question to your Ollama model. Choose a saved prompt to start a draft.",
    "orchard",
  ],
  [
    "Vertical tabs",
    "A home for open pages",
    "Fold the sidebar away with Ctrl S, then bring it back when you need it.",
    "ordinal",
  ],
  [
    "Tab recovery",
    "Bring a page back",
    "Press Ctrl Shift T to reopen the last closed address, up to ten per regular window.",
    "commands",
  ],
  [
    "Android",
    "Keep tabs within reach",
    "Tap the count in the bottom bar to open your drawer. On a phone, split pages stack vertically.",
    "drawer",
  ],
  [
    "Private windows",
    "Separate site data",
    "Open the sidebar and choose Private window. Bookmarks, Ask and downloads are disabled in that window.",
    "private",
  ],
];
function picture(pic, title) {
  if (pic === "paintings")
    return (
      '<div class="paintings">' +
      [
        ["reef", "Coral Reef"],
        ["garden", "Wild Garden"],
        ["tide", "High Tide"],
      ]
        .map(
          ([name, label]) =>
            '<figure><img src="/' +
            name +
            '.png" loading="lazy" alt="The painted Ordinal O on ' +
            label +
            '"><figcaption>' +
            label +
            "</figcaption></figure>",
        )
        .join("") +
      "</div>"
    );
  if (pic === "split")
    return '<div class="pair" role="img" aria-label="Illustration of two sites side by side"><div><small>01 &nbsp; / &nbsp; Field notes</small><h3>Kite Hill</h3></div><div><small>02 &nbsp; / &nbsp; Field notes</small><h3>Cypress Grove</h3></div></div>';
  return (
    '<img loading="lazy" class="shot ' +
    pic +
    '" src="/' +
    pic +
    '.jpg" alt="' +
    title +
    '">'
  );
}
const walk =
  '<section class="walk wrap"><h2>From one tab to the next.</h2><div class="steps"><div>' +
  tabs
    .map(
      ([pic, title, copy], i) =>
        '<button data-step="' +
        pic +
        '" aria-expanded="' +
        !i +
        '"><small>0' +
        (i + 1) +
        "</small><strong>" +
        title +
        "</strong><span>" +
        copy +
        "</span></button>",
    )
    .join("") +
  '</div><img class="shot" id="step-image" alt="Find or run menu" src="/commands.jpg"></div></section>';
const rail =
  '<section class="showcase"><div class="heading wrap"><h2>Inside Ordinal.</h2>' +
  arrows() +
  '</div><div class="track">' +
  features
    .map(
      ([tag, title, copy, pic]) =>
        "<article><small>" +
        tag +
        "</small><h3>" +
        title +
        "</h3><p>" +
        copy +
        '</p><div class="art">' +
        picture(pic, title) +
        "</div></article>",
    )
    .join("") +
  "</div></section>";
function arrows() {
  return '<div class="arrows"><button data-shift="-1" data-icon="arrow-left" aria-label="Previous"></button><button data-shift="1" data-icon="arrow-right" aria-label="Next"></button></div>';
}
const privacyDemo =
  '<section class="privacy"><h2>What stays private?</h2><div class="toggles">' +
  [
    "Block ad and tracker domains",
    "Include current page in Ask",
    "Private window",
  ]
    .map(
      (v, i) =>
        '<button role="switch" aria-checked="' +
        !i +
        '">' +
        v +
        "<i></i></button>",
    )
    .join("") +
  '</div><small>Interactive preview · These switches only change this example.</small><p id="demo" aria-live="polite">Known ad and tracker domains are blocked. Ask receives only your question unless you attach a tab.</p>' +
  link("/privacy/", "Read about privacy →") +
  "</section>";
page(
  "",
  "A browser for Windows and Android",
  '<section class="splash"><h1>Two pages. One train of thought.</h1><button id="tour" aria-label="Play the Ordinal tour"><img src="/ordinal.jpg" alt="Ordinal on Coral Reef"><span>▶ &nbsp; Watch the tour</span></button><div class="arc">' +
    cta +
    "<small>Ordinal Browser for Windows and Android</small></div></section>" +
    '<dialog id="film" aria-label="Ordinal tour"><button id="dismiss" data-icon="x" aria-label="Close tour"></button><img id="frame" src="/ordinal.jpg" alt="Ordinal browser"><div><button id="prev" data-icon="arrow-left" aria-label="Previous slide"></button><span id="subtitle"></span><button id="play" aria-label="Pause tour">Pause</button><button id="next" data-icon="arrow-right" aria-label="Next slide"></button></div></dialog>' +
    walk +
    rail +
    privacyDemo +
    end,
  "home",
);
const apps = [
  [
    "figma",
    "Figma",
    "Design",
    "Review a layout",
    "Keep a design file beside the live site. Check spacing and typography in both panes before leaving a comment.",
    "www.figma.com",
    "Figma",
  ],
  [
    "notion",
    "Notion",
    "Knowledge",
    "Write alongside a source",
    "Open your project page and the original article in a split. Draft a short summary in Ask and verify it against the text.",
    "www.notion.so",
    "Notion",
  ],
  [
    "google",
    "Google",
    "Productivity",
    "Follow a brief",
    "Keep a document open beside your search results. Use Ctrl K to switch to a related spreadsheet by name.",
    "www.google.com",
    "Google",
  ],
  [
    "slack",
    "Slack",
    "Communication",
    "Return to a conversation",
    "Open a channel in the web app beside its linked document. Use Find or run to get back to that channel later.",
    "slack.com",
    "Slack",
  ],
  [
    "linkedin",
    "LinkedIn",
    "People",
    "Prepare for a conversation",
    "Read a public profile beside a company page. Compare the most recent work with the position you are researching.",
    "www.linkedin.com",
    "LinkedIn",
  ],
  [
    "granola",
    "Granola",
    "Meetings",
    "Turn meeting notes into a plan",
    "Open a shared meeting note beside the project brief. Review any permissions before you attach the page to a question.",
    "www.granola.ai",
    "Granola",
  ],
  [
    "github",
    "GitHub",
    "Development",
    "Read the change in context",
    "Place a pull request next to its issue. Check each acceptance criterion against the proposed changes.",
    "github.com",
    "Github",
  ],
  [
    "gmail",
    "Gmail",
    "Communication",
    "Draft a reply",
    "Open a message and its supporting document. Review any sensitive details before attaching the message to Ask.",
    "mail.google.com",
    "Gmail",
  ],
  [
    "linear",
    "Linear",
    "Development",
    "Triage an issue",
    "Open a ticket beside its design reference. Swap panes to keep the page you edit on your preferred side.",
    "linear.app",
    "Linear",
  ],
  [
    "wikipedia",
    "Wikipedia",
    "Research",
    "Check a citation",
    "Keep an article beside its source. Compare the claims and check the publication date.",
    "wikipedia.org",
    "Wikipedia",
  ],
  [
    "youtube",
    "YouTube",
    "Video",
    "Watch and take notes",
    "Place a tutorial next to your own notes. Ask uses visible page text and cannot listen to the video.",
    "youtube.com",
    "Youtube",
  ],
  [
    "drive",
    "Google Drive",
    "Knowledge",
    "Organize a project",
    "Place the shared folder beside your project checklist. Open the document you need in another tab.",
    "drive.google.com",
    "Googledrive",
  ],
];
const badge = ([id, , , , , , glyph]) => {
  const artwork = id === "granola"
    ? '<img src="/app-marks/granola.png" alt="" width="32" height="32">'
    : '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + appLogos[glyph] + "</svg>";
  if (id !== "granola" && !appLogos[glyph]) throw new Error("Missing app mark: " + id);
  return '<span aria-hidden="true" class="badge ' + id + '">' + artwork + "</span>";
};
const appsHeader =
  '<div class="fade"></div><section class="lead floating">' +
  apps.slice(0, 8).map(badge).join("") +
  "<h1>Bring your apps<br>side by side.</h1><p>Review a design next to the live site. Keep a brief beside meeting notes. Open the tools you already use without leaving your browser.</p>" +
  cta +
  "</section>";
page(
  "apps",
  "Apps",
  appsHeader +
    '<section class="directory wrap"><div class="heading"><h2>Featured apps</h2>' +
    arrows() +
    '</div><div class="track">' +
    apps
      .slice(0, 6)
      .map((a) =>
        link(
          "/apps/" + a[0] + "/",
          badge(a) + "<strong>" + a[1] + "</strong>" + a[3],
          "tile",
        ),
      )
      .join("") +
    '</div><div class="heading"><h2>All apps</h2><input id="filter" type="search" placeholder="Find an app" aria-label="Find an app"></div><div class="app-list">' +
    apps
      .map((a) =>
        link(
          "/apps/" + a[0] + "/",
          badge(a) +
            "<span>" +
            a[1] +
            "<small>" +
            a[2] +
            "</small></span><span>↗</span>",
        ),
      )
      .join("") +
    '</div><p id="empty" hidden>No apps match your search.</p><p class="muted">These are links to web apps, not Ordinal integrations. Sign-in and available features depend on each service.</p></section>' +
    '<section class="article"><h2>Keep the source in sight</h2><p>Open the app and its reference in two tabs. Use Split view to put them side by side, then keep the pane you are editing in focus. On Android, look under the three-dot menu.</p><h2>Compare tabs without sending your whole session</h2><p>In Workspace Preview, Ask lets you attach up to three tabs to a question. Review the list before sending. A follow-up does not automatically attach those tabs again.</p>' +
    link(workspace ? "/workspace-preview/" : "/download/", workspace ? "See the Workspace Preview →" : "See browser downloads →") +
    '<h2>Save a project setup</h2><p>Use Spaces in Workspace Preview to save a collection of links on this device. For example, put a pull request, its issue and the design reference in one Space. Export a Markdown backup when you want to keep a portable copy.</p>' +
    link("/vpn/", "Set up a free VPN →") + "</section>" +
    end,
);
for (const a of apps) {
  const [id, name, category, title, copy, host] = a;
  page(
    "apps/" + id,
    name + " in Ordinal",
    '<div class="fade"></div><section class="lead">' +
      badge(a) +
      "<h1>" +
      name +
      " in Ordinal</h1><p>" +
      copy +
      "</p>" +
      link("https://" + host + "/", "Visit " + name + " ↗", "button") +
      '</section><section class="article"><small>' +
      category +
      "</small><h2>" +
      title +
      "</h2>" +
      picture("split", "Split view") +
      "<p>Open " +
      host +
      " in Ordinal. Open a second website and use Split view to choose the first tab. On a phone, look in the three-dot menu.</p><p>This uses the website directly. Ordinal has no dedicated " +
      name +
      " connector. Your sign-in, page access and available text depend on the service.</p>" +
      link("/apps/", "← Browse all apps") +
      "</section>" +
      end,
  );
}

const releases = [
  [
    "0.6.0",
    "A hand-painted O",
    "Look for the white brushstroke on your new tab, in the sidebar and on your home screen.",
    "Three new wallpapers",
    "Choose Coral Reef, Wild Garden or High Tide from the picture button on a new tab. Your previous wallpaper stays selected until you change it.",
    "paintings",
    "Pip has company. Miso reads in Bookmarks, and Fig brings a sprig to Ask. You can meet all three in About Ordinal.",
  ],
  [
    "0.5.0",
    "A shield for each site",
    "Open the shield beside the address bar to see which requests Ordinal stopped on this page. Expand the count to see the domains.",
    "Choose how much to block",
    "Standard filters known third-party ads and trackers. Aggressive also catches common ads served by the site itself. If a page stops working, choose Off and apply the change to reload just that site.",
    null,
    "Open the shield on a new tab to set your default. Choose Use default on a website to remove its exception. Private window choices disappear when you close the window.",
  ],
  [
    "0.4.0",
    "Two tabs, one window",
    "Open a reference next to your draft. The active pane controls the address bar, so you can follow a link without disturbing the other page.",
    "Split view",
    "Choose another open website, then use the arrows to swap pages. Close the split with × to keep both tabs open.",
    "commands",
    "Find or run searches open titles, addresses, bookmarks and commands. Saved prompts let you reuse a question without sending it until you are ready.",
  ],
  [
    "0.3.0",
    "A new name and a new view",
    "Loom became Ordinal. A painted landscape replaces the old dashboard, and Pip has found a spot beside the sidebar.",
    "A quieter new tab",
    "Choose Kite Hill, Cypress Grove or plain Paper in Settings. Switch between Web and Ask in the same field.",
    "ordinal",
    "The Android drawer moves tabs off the page, freeing up the width of the screen. Private windows have their own dark palette.",
  ],
  [
    "0.2.0",
    "Ask across your tabs",
    "The second Loom preview added a shared composer for web search and questions about open pages.",
    "Choose your sources",
    "Attach up to three tabs and ask Ollama to compare the visible text. The model runs on a server you select.",
    null,
    "The download page started checking the file size and SHA-256 digest before saving either build.",
  ],
  [
    "0.1.0",
    "The first browser preview",
    "The first Loom builds brought native browsing to Windows and Android.",
    "A starting point",
    "The desktop app uses Electron and the phone app uses Android WebView.",
    null,
    "These early builds established the shared browser shell. Download the current version for the latest interface.",
  ],
];
const issueUrl = (v) => "/release-notes/" + v.replaceAll(".", "-") + "/";
const archive =
  '<section class="archive wrap"><h2>All issues</h2>' +
  releases
    .map(([v, title], i) =>
      link(
        issueUrl(v),
        "<small>Issue 0" +
          (releases.length - i) +
          "</small><b>" +
          title +
          "</b><span>v" +
          v +
          " ↗</span>",
      ),
    )
    .join("") +
  "</section>";
const dock =
  '<div class="dock">' +
  link("/release-notes/", "Field notes") +
  link("/changelog/", "Changelog") +
  "</div>";
page(
  "release-notes",
  "Field notes",
  '<section class="lead">' +
    cat +
    "<h1>Field notes</h1><p>What’s changed in Ordinal, one release at a time.</p></section>" +
    archive +
    dock,
);
for (const [i, [v, title, desc, sub, copy, pic, body]] of releases.entries()) {
  const issue =
    '<section class="issue"><small>Ordinal field notes &nbsp; / &nbsp; Issue 0' +
    (releases.length - i) +
    " &nbsp; / &nbsp; v" +
    v +
    "</small><h1>" +
    title +
    "</h1><p>" +
    desc +
    "</p>" +
    cat +
    '</section><article class="article"><h2>' +
    sub +
    "</h2><p>" +
    copy +
    "</p>" +
    (pic ? picture(pic, title) : "") +
    "<p>" +
    body +
    "</p>" +
    cta +
    "</article>" +
    archive +
    dock;
  page(issueUrl(v).slice(1, -1), title, issue, "journal");
  if (!i) page("release-notes/latest", title, issue, "journal");
}
const platforms = { windows: "Windows", macos: "macOS", android: "Android" };
function logEntry(row, os) {
  const [v, title, desc, sub, copy, , body] = row;
  return (
    '<article id="v' +
    v.replaceAll(".", "-") +
    '"><small>' +
    os +
    " / " +
    v +
    "</small><h2>" +
    title +
    "</h2><p>" +
    desc +
    "</p><p>" +
    copy +
    " " +
    body +
    "</p>" +
    link(issueUrl(v), "Read the issue →") +
    "</article>"
  );
}
const logNav = ["", "windows", "android"]
  .map((key) =>
    link(
      "/changelog/" + (key ? key + "/" : ""),
      platforms[key] || "All platforms",
    ),
  )
  .join("");
for (const key of ["", "windows", "android"]) {
  const route = "changelog" + (key ? "/" + key : "");
  const entries = releases
    .map((r) => {
      const targets = key ? [key] : ["windows", "android"];
      return (
        logEntry(r, platforms[key] || "Windows + Android") +
        '<div class="links">' +
        targets
          .map((k) =>
            link(
              "/changelog/" + k + "/" + r[0].replaceAll(".", "-") + "/",
              platforms[k] + " details ↗",
            ),
          )
          .join("") +
        "</div>"
      );
    })
    .join("");
  page(
    route,
    "Changelog",
    '<section class="doc wrap"><h1>Changelog</h1><div class="reading"><aside>' +
      logNav +
      "</aside><div>" +
      entries +
      "</div></div></section>" +
      dock,
  );
  if (key)
    for (const row of releases)
      page(
        route + "/" + row[0].replaceAll(".", "-"),
        platforms[key] + " " + row[0],
        '<section class="article single">' +
          link("/" + route + "/", "← " + platforms[key] + " changes") +
          logEntry(row, platforms[key])
            .replace("<h2>", "<h1>")
            .replace("</h2>", "</h1>") +
          "<p>" +
          (key === "android"
            ? "Android uses the system WebView. The current APK is a debug build for Android 9 and later."
            : "Windows uses Chromium through Electron. The current portable build is unsigned and requires 64-bit Windows.") +
          "</p>" +
          cta +
          "</section>" +
          dock,
      );
}
function doc(route, title, sections) {
  page(
    route,
    title,
    '<section class="doc wrap"><div class="brand">' +
      mark +
      "Ordinal</div><h1>" +
      title +
      '</h1><div class="reading"><aside>' +
      sections.map(([heading], i) => link("#topic-" + i, heading)).join("") +
      "</aside><div>" +
      sections
        .map(
          ([heading, body], i) =>
            '<article id="topic-' +
            i +
            '"><h2>' +
            heading +
            "</h2><p>" +
            body +
            "</p></article>",
        )
        .join("") +
      "</div></div></section>",
  );
}
doc("security", "Security", [
  [
    "VPN setup",
    "Ordinal does not include a built-in VPN. You can use a separate free VPN app on your device. " +
      link("/vpn/", "See free VPN setup →"),
  ],
  [
    "Browser boundaries",
    "Websites open in separate browsing views. The Windows app turns off Node access for websites. Android exposes the app controls only to its bundled interface. Camera, microphone, location and notification permissions are disabled in this preview.",
  ],
  [
    "Blocking",
    "The shield filters ads and trackers on your device using bundled HaGeZi and Ordinal rules. Standard blocks known third-party requests. Aggressive also checks same-site requests for common ad patterns. Some ads can get through. Filter updates ship with browser releases.",
  ],
  [
    "Ask and attachments",
    "Only send material you have permission to share. Ask sends questions and selected text to the configured Ollama endpoint. A reply can be wrong. The model cannot click, submit forms or change pages. " +
      link("/privacy/", "Read the data guide →"),
  ],
  [
    "Reporting a problem",
    "Keep account data, tokens and sensitive details out of public issues. Use the repository’s private reporting option if available. " +
      link(repo + "/security", "View repository security ↗"),
  ],
  [
    "Preview limitations",
    "The Windows release is unsigned, and Android uses a debug signature. Manual updates are required. " +
      link("/security/bulletins/", "Read security bulletins →"),
  ],
]);
doc("security/bulletins", "Security bulletins", [
  [
    "Current preview",
    "No dedicated security advisories are included in the Ordinal 0.6.0 release notes. This preview has not had an independent security audit.",
  ],
  [
    "Updates",
    "Review the changes for your platform and replace older builds manually. " +
      link("/changelog/", "Browse updates →"),
  ],
]);
const privacySections = [
  [
    "Browsing data",
    "Regular windows store cookies and website data on this device. Bookmarks, custom prompts, model settings, wallpaper choices and site-specific blocking preferences can persist locally. The shield keeps blocked-domain counts in memory. Choose Use default on a site to remove its saved hostname. Reopening closed tabs uses up to ten addresses in memory for this window.",
  ],
  [
    "Private windows",
    "Windows uses a temporary session. Android uses a separate process and clears private cookies, cache and web storage when entering and leaving a session. After an interruption, data may remain until the next private launch. Websites and your network can still see visits.",
  ],
  [
    "Using Ask",
    "Questions and recent conversation turns go to the Ollama server you choose. Explicitly attached tabs provide their URLs and up to 5,500 characters of visible text each. Attachments stay selected until you remove them, close the tabs or clear chat. Server logging depends on your configuration.",
  ],
  [
    "Search and downloads",
    "Web searches go to DuckDuckGo. Visiting a site connects to that provider. Downloading Ordinal contacts the website host, which receives ordinary request data such as your IP address.",
  ],
  [
    "Clear your data",
    "Settings can clear cookies and the website cache. Remove saved prompts individually in Ask. Toggle a saved bookmark on its page to remove it. Clear chat removes the conversation from the current window.",
  ],
];
for (const key of ["privacy", "privacy-policy"])
  doc(key, "Privacy", privacySections);
doc("trust", "Trust center", [
  [
    "Review the code",
    "Inspect the desktop and Android sources, bundled blocklist and integration tests. " +
      link(branch, "View on GitHub ↗"),
  ],
  [
    "Check a download",
    "Downloads are hosted on GitHub Releases. Compare the published SHA-256 checksums before installing. These preview installers are unsigned. " +
      link("/downloads/manifest.json", "View checksums →"),
  ],
  [
    "Read the limits",
    link("/security/", "Security") +
      " · " +
      link("/privacy/", "Privacy") +
      " · " +
      link("/security/bulletins/", "Bulletins"),
  ],
]);
doc("termsofuse", "Preview use", [
  [
    "Using the preview",
    "Ordinal is experimental software. Keep a separate copy of important work and use a stable browser for sensitive accounts. This page describes the preview and does not establish service guarantees.",
  ],
  [
    "Source and artwork",
    "See the repository for source files and applicable license notices. Third-party brands belong to their respective owners. " +
      link("/credits.txt", "Font and icon notices →"),
  ],
  [
    "External services",
    "Websites, search engines and model servers have their own terms. Review them before sharing information. The app provides no paid service or account subscription.",
  ],
]);
doc("help", "Help", [
  [
    "Install Ordinal",
    "Choose your platform on the " +
      link("/download/", "download page") +
      ". The Windows file runs as a portable app. Android needs version 9 or newer. Both are test builds.",
  ],
  [
    "Arrange a split",
    "Open two websites. Select the split icon in the Windows toolbar, or More → Split view on your phone. Pick the second page. Select a pane header to direct navigation, use the arrow to swap or × to exit.",
  ],
  [
    "Find or run",
    "Press Ctrl K on Windows or choose Find or run in the drawer. Type part of a URL, bookmark or action. Ctrl Shift T reopens a closed page in a regular window. Ctrl S folds the sidebar.",
  ],
  [
    "Set up Ask",
    "In Settings → Ollama connection, enter your server and installed model. The default address points to this device. For a phone connecting to another computer, use a reachable HTTPS endpoint. " +
      link("https://ollama.com/download", "Get Ollama ↗"),
  ],
  [
    "Use saved prompts",
    "Open Ask → Saved prompts. Choose a starter or save a new prompt. Edit the draft and review attachments before sending. Use the × beside a custom prompt to delete it.",
  ],
  [
    "When a site breaks",
    "Try reloading the page. Choose Off in the shield and select Apply and reload to pause blocking for just this site. Some sites restrict embedded browsers. Android page downloads, camera and microphone access are unavailable in this preview.",
  ],
]);
const progress =
  '<div id="download-progress" role="status" hidden><span id="download-label"></span><progress id="progress" value="0" max="100"></progress><button id="cancel-download">Cancel</button></div>';
function platformCard(key) {
  const name = platforms[key];
  return (
    '<article><span data-icon="' +
    (key === "android" ? "smartphone" : "monitor") +
    '"></span><h2>' +
    name +
    "</h2><p>" +
    (key === "windows"
      ? "64-bit Windows · EXE installer<br>Unsigned preview"
      : key === "macos"
        ? "Universal macOS · DMG installer<br>Unsigned preview"
        : "Android 9 or later · APK<br>Debug-signed preview") +
    '</p>' + link(installers[key].url, 'Download for ' + name, "button") +
    link("/" + key + "/", "See " + name + " details →") +
    "</article>"
  );
}
page(
  "download",
  "Download",
  '<div class="fade"></div><section class="lead"><h1>Get Ordinal</h1><p>Free preview · Windows, macOS and Android</p></section><section class="choices platforms wrap">' +
    platformCard("windows") +
    platformCard("macos") +
    platformCard("android") +
    "</section>" +
    (workspace
      ? '<section class="article"><h2>Try Workspace Preview 0.6.6</h2><p>Try Spaces and tab comparison without replacing your existing Ordinal preview.</p>' +
        link("/workspace-preview/", "See the test builds →") + '</section>'
      : "") +
    '<section class="article"><h2>Before you install</h2><p>These are unsigned preview installers. Windows and macOS may show operating-system security warnings. Updates are manual. Check the ' +
    link("/trust/", "release details") +
    " before installing.</p></section>",
);
if (workspace)
  page(
    "workspace-preview",
    "Workspace Preview 0.6.6",
    '<div class="fade"></div><section class="lead"><h1>Ordinal Workspace Preview</h1>' +
      '<p>0.6.6 · Optional test build for Windows and Android</p></section>' +
      '<section class="choices wrap"><article><h2>Windows</h2><p>64-bit portable EXE. The publisher is not signed; Windows may warn you. Uses a separate browsing profile.</p>' +
      '<button class="button" data-download="windows">Download Windows preview</button></article>' +
      '<article><h2>Android</h2><p>Android 9 or later. Debug-signed APK with a separate app ID. It can sit alongside Ordinal 0.6.0 and does not copy its data.</p>' +
      '<button class="button" data-download="android">Download Android preview</button></article></section>' +
      progress.replace('id="download-progress"', 'id="download-progress" data-release="workspace"') +
      '<section class="article"><h2>What to try</h2><p>Import bookmarks in Settings, organize vertical tabs into groups and collect page notes in the Research desk. Use @find to search inside loaded pages, @recent to switch tabs or @closed to recover a page. The tab switcher also lets you put background tabs to sleep and review duplicates. On Android, open More to find text or review a clean link before sharing. On Windows, press Ctrl Shift R for Reader view or turn on session recovery in Settings. Use Ctrl K to find commands. The shield menu shows the filter update status. Standard and Aggressive filter cross-site cookie headers. Regular windows check easylist.to for updates. Save pages in Spaces and export or restore a Markdown backup. Ask Ordinal lets you choose tabs for a comparison, then review the question before sending it to your configured Ollama server.</p>' +
      '<p>Spaces store links and titles, not logins or browsing profiles. Imports do not open links or upload the file. Backups may contain private URLs; choose where you save them.</p>' +
      '<h2>Before installing</h2><p>These are test packages, not a stable release or an in-place update. Check the build results before installing. Device testing is still in progress. Updates are manual.</p>' +
      link("/workspace-preview/files/manifest.json", "File sizes and SHA-256 checksums →") + " · " +
      link("/download/", "Keep using Ordinal 0.6.0 →") + "</section>",
  );
for (const [key, name] of Object.entries(platforms))
  page(
    key,
    name,
    '<div class="fade"></div><section class="lead"><h1>Ordinal for ' +
      name +
      "</h1><p>" +
      (key === "windows"
        ? "64-bit Windows installer · Unsigned EXE"
        : key === "macos" ? "Universal macOS installer · Unsigned DMG" : "Android 9 or later · Debug-signed APK") +
      '</p>' + link(installers[key].url, 'Download for ' + name, "button") +
        '</section><section class="platform">' +
      picture(key === "android" ? "phone" : "ordinal", name) +
      "<p>" +
      (key === "windows"
        ? "Run the Windows installer to install Ordinal. Updates are manual."
        : key === "macos" ? "Open the DMG and move Ordinal to Applications. Updates are manual." : "Download the preview APK for Android 9 or later. Updates are manual.") +
      "</p>" +
      link("/help/", "Installation help →") +
      "</section>",
  );

page(
  "plans",
  "Plans",
  '<div class="fade"></div><section class="lead"><h1>One free browser.</h1><p>Choose how you want to use it.</p></section><section class="choices wrap"><article><small>Included</small><h2>Browse</h2><p>Vertical tabs, split view, private windows, ad blocking and the command menu.</p>' +
    cta +
    "</article><article><small>Optional setup</small><h2>Browse + Ask</h2><p>Connect your own Ollama model. Ordinal charges no subscription. Your server may have its own costs.</p>" +
    link("/help/#topic-3", "Set up Ask →", "button") +
    "</article></section>",
);
const specials = {
  forwork: [
    "Ordinal for work",
    "Put a project brief beside the document you’re writing. Keep the meeting notes a keystroke away.",
    "split",
    "A workspace for a single device",
    "Use Ctrl K to jump to a tab or reopen the last page. Save a weekly review prompt and attach the tabs you need. Ordinal has no managed team accounts, SSO or organization controls.",
  ],
  students: [
    "Keep the source in sight.",
    "Read an article while you check its references. Try a question in your own words, then compare it with the text.",
    "prompts",
    "Study with a second page",
    "Open two papers and choose Split view. Attach them in Ask and choose Compare sources. Check any answer against the original before citing it. Your school’s rules on AI still apply.",
  ],
  earlybirds: [
    "Try the preview.",
    "Test a new feature and tell us which part needs work.",
    "ordinal",
    "How to give useful feedback",
    "Include the build number, platform and the steps that led to the problem. Keep personal information out of public reports. " +
      link(repo + "/issues", "Open GitHub issues ↗"),
  ],
  about: [
    "Meet Ordinal.",
    "A Windows and Android browser with painted tabs and three companions. Meet Pip, Miso and Fig.",
    "orchard",
    "From Loom to Ordinal",
    "A warm sidebar and a single search field carried over from the first builds. The latest release adds paired pages, reusable drafts and command search. " +
      link("/release-notes/", "Read field notes →"),
  ],
  careers: [
    "Build with us.",
    "There are no open positions listed here. You can explore the preview and contribute through GitHub.",
    "commands",
    "Start with a small change",
    "Read the setup notes in the browser folder. Run the tests and explain what changes for Windows and Android in your pull request. " +
      link(branch + "/loom", "Open the browser source ↗"),
  ],
  newsletter: [
    "Follow the next release.",
    "Read the latest issue here, or watch the GitHub repository for updates.",
    "ordinal",
    "Stay in the loop",
    "Bookmark " +
      link("/release-notes/latest/", "the newest issue") +
      " or use Watch on " +
      link(repo, "GitHub") +
      ". Ordinal does not collect email addresses on this site.",
  ],
};
for (const [key, [title, desc, pic, heading, copy]] of Object.entries(specials))
  page(
    key,
    title,
    '<div class="fade"></div><section class="lead">' +
      (key === "earlybirds" ? bird : key === "about" ? dog : "") +
      "<h1>" +
      title +
      "</h1><p>" +
      desc +
      "</p>" +
      cta +
      '</section><section class="article">' +
      picture(pic, title) +
      "<h2>" +
      heading +
      "</h2><p>" +
      copy +
      "</p></section>",
  );
page(
  "status",
  "Download status",
  '<section class="lead">' +
    bird +
    '<h1>Download status</h1><p id="health" role="status">Checking release files…</p><button class="button" id="check">Check again</button></section><section class="article"><p>This checks the published installer manifest. You can check installer availability on GitHub Releases.</p>' +
    link(repo + "/releases", "View GitHub Releases") + " · " + link("/download/", "Go to downloads →") +
    "</section>",
);
page(
  "parallax",
  "A field guide to split view",
  '<section class="guide"><small>Ordinal / A field guide</small><h1>Two ways of seeing.</h1>' +
    cat +
    ["The question", "The source", "The comparison", "The conclusion"]
      .map((title, i) => link("#chapter-" + i, "0" + (i + 1) + " " + title))
      .join("") +
    '</section><article class="article">' +
    [
      "Pick something specific you want to know. Try asking which two designs use the same layout rather than which design is better.",
      "Put the original on the left. Keep its title, date and author visible. If the page is long, start with the paragraph that contains the claim.",
      "Open another source on the right. Swap positions and read the second one first. Does the order change which details you notice?",
      "Use a saved prompt to compare the pages if you like. Check the quotations yourself, then write what you learned in your own words.",
    ]
      .map(
        (s, i) =>
          '<h2 id="chapter-' +
          i +
          '">0' +
          (i + 1) +
          "</h2><p>" +
          s +
          "</p>" +
          (i === 1 ? picture("split", "An illustrated comparison") : ""),
      )
      .join("") +
    link("#top", "↑ Index") +
    "</article>",
  "field",
);
page(
  "vpn",
  "Free VPN setup",
  '<div class="fade"></div><section class="lead"><h1>Use Ordinal with a VPN.</h1><p>A free, device-level option for Windows and Android.</p></section>' +
    '<section class="article"><h2>Connect with Proton VPN Free</h2><p>Ordinal does not have a built-in VPN. Proton’s separate app sets up the connection, and the VPN applies to Ordinal when your device routes the browser through it. Ordinal never connects or shows VPN status on your behalf.</p><ol><li>Download the free app from Proton for your device.</li><li>Open Proton VPN, choose the free option and connect. Approve the operating-system VPN prompt if it appears.</li><li>Check that Proton shows Connected, then open Ordinal. If you enable split tunneling, make sure Ordinal is not excluded.</li></ol><p>' +
    link("https://protonvpn.com/free-vpn/windows", "Proton VPN Free for Windows ↗") +
    " · " + link("https://protonvpn.com/free-vpn/android", "Proton VPN Free for Android ↗") +
    '</p><h2>What changes and what doesn’t</h2><p>Private browsing is separate from a VPN. A VPN changes the network route; it does not hide you from a site you sign into or stop Ask from sending information you choose to share with your model.</p>' +
    link("/privacy/", "Read Ordinal’s privacy guide →") + "</section>",
);
page(
  "404",
  "Page missing",
  '<section class="lead">' +
    dog +
    "<h1>Lost the trail?</h1><p>This page isn’t here.</p>" +
    link("/", "Back to Ordinal", "button") +
    "</section>",
);
fs.copyFileSync(path.join(out, "404/index.html"), path.join(out, "404.html"));
fs.writeFileSync(
  path.join(out, "routes.json"),
  JSON.stringify([...routes], null, 2),
);
console.log(routes.size + " static Ordinal routes");
