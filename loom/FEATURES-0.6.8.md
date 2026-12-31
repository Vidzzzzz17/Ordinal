# Ordinal Workspace Preview 0.6.8

Preserves the installed preview identity, original appearance, protection system, seven default search engines and reviewed bookmark migration from 0.6.7.

- **Search once:** open “Search with another engine” from the new-tab page, Settings, or command palette. Choose one of the seven web engines and submit a query. The default search engine is unchanged, including in private browsing. No suggestions or query transmission before submission. The selected provider receives the submitted text.
- **Open a batch of links:** search for this command in Find or run, or choose it in the mobile tools menu. Paste one explicit HTTP(S) address per line. Review invalid and duplicate counts, select up to 12 new links, then open. Only the first new tab immediately loads; other tabs remain asleep until selected. No clipboard read or saved collection; private mode omits this command.
- Both tools use existing native navigation and lazy tab restoration rather than opening external browser windows. No additional network permissions or background jobs.

Windows and Android preview packaging retains separate app identity; releases remain unsigned/debug-signed. Automated verification includes the existing navigation, privacy and migration tests, pure URL/batch validation, native Windows review and lazy-navigation workflows, and Android one-time search routing against a recording WebView.

## Reported Windows regressions
- Alt+Left and Alt+Right work from focused webpages and the browser shell. Ctrl+H opens a searchable, bounded current-window history (private windows retain none).
- Native page visibility waits for the shell to render the matching active tab/address; stale snapshots and stale readiness acknowledgements are rejected. During a document transition the previous page is hidden until the new page commits.
- Enter explicitly submits both address input and new-tab search; IME composition and repeated key events are not used to trigger duplicate submissions.
- Standard protection now evaluates explicit first-party YouTube network-list rules as well as the bundled targeted ad endpoint and sponsored-card rules. It does not indiscriminately block the video delivery host or claim to remove server-inserted video ads. The triggered ad itself has not been reproduced on a physical session.
