# Ordinal 0.7.1 workspace preview

### Local browser profiles (Windows)
The Personal profile keeps the original preview browsing data and existing app identity. Use the sidebar switcher or Settings → Browser profiles to create up to seven additional named profiles. Each has a persistent Chromium website partition and a separate browser-shell partition, independent bookmarks, search-engine choice, protection preferences, optional protected tab recovery, and model connection settings. Each profile has at most one active window; another request focuses that window.

Private windows remain disposable and do not expose the profiles registry. Clear website data operates on the current website partition, not every profile. New profiles never migrate or delete existing data. The local Search companion is restricted to Personal; the downloaded local AI engine/model files and filter-list cache remain shared installation resources. Model endpoints are separately configured per profile but external servers may have their own data retention. Profiles are local organization, not authenticated users or an OS-level access boundary. No sync, automatic profiles migration, profile deletion, or Android profile parity.

### Evidence scan (Windows and Android)
Choose one to six already loaded pages, enter search terms, then run a local bounded scan. Returns up to two literal excerpts per source, with visible source URLs and a no-match/unavailable state. Sources are never opened automatically, the tool does not read sleeping pages or navigate, and no model, cloud or connector is called. Read-only evidence is not a factual verdict. Reports can be selected for manual copying; Windows also offers an editable Ask draft after explicit review. Scan can be stopped and results are removed when the panel closes. No background polling, saved page text, autonomous websites/actions, or automatic Ask submission.

### Release boundary
Windows unsigned NSIS and Android debug preview only, preserve 0.7.0 data on normal upgrades. Verify real Windows browser/profile workflows, exact packaged installer and Android WebView evidence scan in CI. Physical device testing, signed distribution, real autonomous browser-agent execution, extension compatibility and full product parity remain separate milestones.
