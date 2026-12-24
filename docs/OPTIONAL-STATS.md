# Optional Team Stats (development feature — issue #3)

JiggaGrid remains FOSS, local-control-first and usable offline. Internet
analytics are never required for event desk, pit notes, readiness, backup
or CJ/EC Bluetooth sync. This is experimental work on a separate feature
branch and does not alter released 1.1.0.

## Using the Team Stats card

Open Cards and add **Team Stats** if it is not already visible on your layout.
Enter the season and optionally a TBA event key (for example `2026miya`).
When the existing TBA dashboard has found an event, that key can be used
automatically until a different selection is entered. Tap **Refresh online
stats** only when internet is available.

- **Statbotics:** public read-only team-season and team-event endpoints.
  Estimated Points Added (EPA), derived scoring contributions and EPA ranks
  are estimates, not official standings. No Statbotics API key is needed.
- **The Blue Alliance:** the event rankings endpoint supplies qualification
  rank, win/loss/tie record and provider-labelled scoring/ranking values.
  This uses the optional existing TBA read key in Settings. When available,
  matching existing TBA dashboard data is also displayed as a snapshot.
  Treat the event's official FIRST scoreboard as authoritative.
- The inherited Match13 key and Cloudflare proxy flow are removed.
  No custom proxy or credential is required for Statbotics.

Each source is cached locally after a successful, validated response, with
its retrieval time. A failed fetch, missing season, malformed result or
offline device does not erase a previous successful snapshot. When data is
missing, the card reports that it is unavailable rather than showing zeros.
Caches are separated by team, season and event and bounded in size. These
analytics caches are not included in editable pit records or Bluetooth
exchanges. On-demand requests are coalesced and limited to one attempt per
source/selection every 30 seconds; no continuous Statbotics polling occurs.
No data or key is sent to Statbotics beyond the requested public team, season
and event identifiers.

## Provider interfaces

- [Statbotics REST API v3](https://api.statbotics.io/docs):
  `GET /v3/team_year/{team}/{year}` and `GET /v3/team_event/{team}/{event}`.
  See the official [team-year response model](https://github.com/avgupta456/statbotics/blob/master/backend/src/db/models/team_year.py)
  and [team-event response model](https://github.com/avgupta456/statbotics/blob/master/backend/src/db/models/team_event.py).
- [The Blue Alliance API v3](https://www.thebluealliance.com/apidocs/v3):
  `GET /api/v3/event/{event}/rankings`. Read key is sent only to TBA.
- The Android wrapper permits the exact Statbotics GET path shapes on
  `https://api.statbotics.io`. It does not permit arbitrary proxy hosts or
  outbound writes. The original TBA allowlist is retained.

## Validation

2026-12-23: official Statbotics team-year request for team 6344 returned HTTP
500. Tests use synthetic responses shaped from the official models, not
invented live team results. Verify a successful live response, real Android
WebView connectivity, TBA rank retrieval, airplane-mode/failed-provider
cache fallback, and unaffected manual pit operation before any release.
