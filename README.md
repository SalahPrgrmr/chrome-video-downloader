# Video Downloader

Browser extension and native Python download engine.

## Download engine setup

Install the Python extractors into the project environment. The native host prefers `.venv-build` when it contains all three engines; otherwise it checks the configured `VIDEO_DOWNLOADER_PYTHON` and Python on `PATH`.

```powershell
if (-not (Test-Path .venv-build\Scripts\python.exe)) { py -m venv .venv-build }
& .\.venv-build\Scripts\python.exe -m pip install -r engine/requirements.txt
```

The engine keeps `yt-dlp` as its primary extractor. If its extraction or download fails, it tries `gallery-dl` (social posts and media collections) and then `Streamlink` (plugin-backed streams, especially live streams). The popup allows a fallback download attempt even when the initial `yt-dlp` analysis fails.

All three download engines prefer the media slug/ID in the source URL for the saved filename. The stem is normalized and sanitized for Windows and common filesystems; when the URL has no useful slug, the media title is used instead. Existing files are not overwritten; a numeric suffix is added when a name is already taken.

The fallback extractors are best-effort: availability depends on each site's current implementation, public/access permissions, and stream type. DRM-protected, private, deleted, region-restricted, or otherwise inaccessible media may remain unavailable. `Streamlink` may save streams as `.ts`; fallback downloads do not currently apply the selected quality or audio-conversion settings.

To run the extension locally, use `npm install` followed by `npm run dev`.
