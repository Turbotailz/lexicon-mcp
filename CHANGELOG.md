# Changelog

## 0.3.0

Support for the Lexicon Local API in v1.12, including the 1.12.11 control changes.

- Send `X-Lexicon-App` on every request. `Authorization: Bearer` comes from `LEXICON_TOKEN`, or from the token file saved by pairing when that variable is unset.
- `lexicon-mcp pair` and `lexicon_pair` call `POST /v1/auth/pair`, wait for the approval popup, and store the token with mode 0600. The token is not printed.
- Auth failures for a blocked app, a missing token, a closed popup, an app that is already allowed, and an oversized body name Settings → Local API.
- New tools for the selected tracks and playlists, playlist and tag edits, adding and deleting tracks, updating a track location, and the player queue.
- Track list and search forward `limit`, `offset`, `source`, `fields`, and `sort`. Defaults stay on one page.
- `lexicon_control` accepts `release` (Lexicon 1.12.11) so a press-and-hold action such as `MusicPlayer_Cue` or `MusicPlayer_Hotcue` can end.
- Control docs cover `MusicPlayer_PreviewSelected`, `MusicPlayer_StopPreview`, `MusicPlayer_ResetCueWithCueTemplate`, and `DeckConnect_*`. Lexicon renamed `Direct2Cdj_*` to `DeckConnect_*`.
- The reported version is read from `package.json`.
- `npm run smoke` is a read-only check against a running Lexicon. GitHub Actions runs the build and tests on Node 18, 20, and 22.
