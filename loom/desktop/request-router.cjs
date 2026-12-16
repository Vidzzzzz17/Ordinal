"use strict";

const routes = new WeakMap();

// Electron keeps just one onBeforeRequest listener per Session.
function routeTabRequests(session, contents, { onPage, shouldBlock }) {
  let owners = routes.get(session);
  if (!owners) {
    owners = new Map();
    routes.set(session, owners);
    session.webRequest.onBeforeRequest((details, done) => {
      const owner = owners.get(details.webContentsId ?? details.webContents?.id);
      if (!owner) return done({});
      if (details.resourceType === "mainFrame") {
        owner.onPage(details.url);
        return done({});
      }
      return done({ cancel: owner.shouldBlock(details) });
    });
  }
  const owner = { onPage, shouldBlock };
  const id = contents.id;
  owners.set(id, owner);
  contents.once("destroyed", () => {
    if (owners.get(id) === owner) owners.delete(id);
  });
}

module.exports = { routeTabRequests };
