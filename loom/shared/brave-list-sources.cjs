"use strict";

// Desktop text sources from the three default ad/content protection entries
// in Brave's upstream catalog, excluding URLhaus and Android-specific input.
const catalog = "https://github.com/brave/adblock-resources/blob/b5bca2ff2c8f1ab34ca2c173a8f2ba44a5058b68/filter_lists/list_catalog.json";
const brave = "https://raw.githubusercontent.com/brave/adblock-lists/e09dd572a031dbd3fe508e41d4d97e88e1431eae/";
const ubo = "https://raw.githubusercontent.com/uBlockOrigin/uAssets/dd90caadb84982b0a2541e6d09ffbd24d4789d42/filters/";
const community = ["filters", ...Array.from({length: 7}, (_, i) => "filters-" + (2020 + i)),
  "filters-general", "badware", "resource-abuse", "unbreak", "quick-fixes",
  "ubo-link-shorteners", "privacy"];
const sources = [
  ...community.map(name => ({ name: "ubo-" + name + ".txt", url: ubo + name + ".txt", group: "default" })),
  ...["easylist", "easyprivacy"].map(name => ({ name: name + ".txt", url: "https://easylist.to/easylist/" + name + ".txt", group: "default" })),
  ...[
    ["brave-unbreak-base", "brave-unbreak.txt"],
    ["brave-specific", "brave-lists/brave-specific.txt"],
    ["brave-social", "brave-lists/brave-social.txt"],
    ["brave-unbreak", "brave-lists/brave-unbreak.txt"],
    ["brave-sugarcoat", "brave-lists/brave-sugarcoat.txt"],
    ["brave-firstparty", "brave-lists/brave-firstparty.txt", "first-party"],
    ["brave-firstparty-regional", "brave-lists/brave-firstparty-regional.txt", "first-party"],
  ].map(([name, file, group = "default"]) => ({ name: name + ".txt", url: brave + file, group })),
];
module.exports = { catalog, sources, maxListBytes: 4 * 1024 * 1024, maxSnapshotBytes: 24 * 1024 * 1024 };
