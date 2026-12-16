# Video Downloader

A Chrome browser extension with a local Python download engine. It detects supported media on the current page, prepares available download formats, and manages downloads through a single extension interface.

> **Important:** This project is intended for media you own or are allowed to download. Respect copyright, website terms, privacy, and local laws. The extension does not bypass DRM or access controls.

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Installation](#installation)
- [Build and load the extension](#build-and-load-the-extension)
- [Using the extension](#using-the-extension)
- [Download engine configuration](#download-engine-configuration)
- [Fallback engines and limitations](#fallback-engines-and-limitations)
- [Cookies and login-required websites](#cookies-and-login-required-websites)
- [Troubleshooting](#troubleshooting)
- [Project structure](#project-structure)
- [Privacy and security](#privacy-and-security)

## Features

- Detects video elements on the current page.
- Uses `yt-dlp` as the primary media extractor.
- Uses `gallery-dl` and `Streamlink` as best-effort fallback extractors.
- Supports choosing available formats and quality options exposed by the selected extractor.
- Provides configurable output format, quality, filename template, and download directory where supported by the engine.
- Shows download progress and keeps a download history in the extension.
- Uses Chrome Native Messaging to communicate with the local Python process.
- Can use FFmpeg for merging, remuxing, and audio/video post-processing when the selected operation requires it.

Available formats and quality options depend on the website and the media itself. The extension cannot create a quality or format that the source does not provide.

## How it works

The browser extension handles the user interface and page detection. A native messaging host starts the local Python engine and passes requests to the available extractors.

![Video Downloader architecture](docs/images/architecture.svg)

Typical download flow:

![Video Downloader download workflow](docs/images/download-workflow.svg)

1. Open a page containing supported media.
2. Open the extension popup.
3. Prepare the media details when required.
4. Select an available format or quality.
5. Start the download.
6. Follow progress and manage the item from the download history.

## Requirements

Install the following tools on the computer where the extension will run:

| Requirement | Purpose |
|---|---|
| Google Chrome or another Chromium browser that supports Native Messaging | Runs the extension |
| Node.js and npm | Installs dependencies and runs the WXT development server |
| Python 3.11 or a compatible supported Python version | Runs the local download engine |
| Deno 2.3+ | Helps yt-dlp handle current JavaScript-dependent site challenges |
| FFmpeg | Merges separate audio/video streams and performs supported conversions |

Make sure `python`, `node`, `npm`, `deno`, and `ffmpeg` are available in `PATH`, or configure the Python executable as described below.

## Installation

### 1. Get the project

Open PowerShell in the project directory:

```powershell
cd E:\WWW\downloader
```

Install the Node.js dependencies:

```powershell
npm install
```

### 2. Create the Python environment

The native host prefers `.venv-build` when it contains the required extractor packages. Create it and install the engine requirements:

```powershell
if (-not (Test-Path .venv-build\Scripts\python.exe)) {
    py -m venv .venv-build
}

& .\.venv-build\Scripts\python.exe -m pip install --upgrade pip
& .\.venv-build\Scripts\python.exe -m pip install -r engine/requirements.txt
```

If the project uses a different Python executable, set `VIDEO_DOWNLOADER_PYTHON` to its full path before launching the browser. For example:

```powershell
$env:VIDEO_DOWNLOADER_PYTHON = "C:\Path\To\Python\python.exe"
```

Use the actual path on your computer. Do not copy the example path unchanged.

### 3. Install browser native messaging registration

The native messaging host must be registered with the browser and its manifest must point to the native host launcher. The host identifier used by this project is:

```text
com.programmingsolutions.video_downloader
```

The registered manifest must contain the correct absolute path to the launcher and must allow the installed extension's ID in `allowed_origins`.

For a packaged Windows installation, use the project's native-host installation/registration script if one is included in the current checkout. If no installer script is present, register the native messaging manifest manually using the Chrome Native Messaging documentation. Do not guess the extension ID or the launcher path.

After changing the extension ID or moving the project folder, update the native host manifest and its Windows registry registration.

## Build and load the extension

### Development mode

Run:

```powershell
npm run dev
```

WXT prints the output directory and starts the development build. Load the generated Chrome Manifest V3 directory from:

```text
.output\chrome-mv3-dev
```

In Chrome:

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Choose **Load unpacked**.
4. Select the `.output\chrome-mv3-dev` directory.
5. Pin the extension to the toolbar if you want quick access.

### Production build

Run:

```powershell
npm run build
```

Load the generated production directory shown by WXT. The exact output directory can vary with the configured browser target.

## Using the extension

### Detect and prepare media

1. Navigate to a page containing media.
2. Open the Video Downloader popup.
3. Review the detected media.
4. Select the media item and prepare its available download information if the interface asks you to.
5. Choose the available format and quality, then start the download.

Detection is based on media the extension can identify on the page. Some websites use protected playback, encrypted streams, or custom players that do not expose a usable media source.

### Download settings

The Options page may provide settings such as:

- Preferred download format.
- Preferred video or audio quality.
- Download directory.
- Filename template.
- Browser cookie source for sites that require an authenticated session.
- Automatic media scanning.

The options shown by the installed version are the source of truth. A setting only affects an extractor when that extractor supports the corresponding option.

### Download history

Use the history area in the popup to review downloads and their status. Available actions depend on the current state of each download. A completed item is not a running download, so pause/resume controls do not apply to it.

Deleting a history entry and deleting a downloaded file are separate operations conceptually. The application should report clearly if the file cannot be removed because it is locked, inaccessible, or outside the configured download directory.

## Download engine configuration

The Python engine uses these components:

| Component | Role |
|---|---|
| `yt-dlp` | Primary extractor and downloader |
| `yt-dlp-ejs` | JavaScript challenge support used by yt-dlp |
| Deno / Node.js | JavaScript runtimes used by yt-dlp where needed |
| `gallery-dl` | Fallback for supported social posts and media collections |
| `Streamlink` | Fallback for supported plugin-backed streams, especially live streams |
| FFmpeg | Merging, remuxing, and supported media processing |

The native host prefers `.venv-build` when it contains the required extractor packages. Otherwise, it checks the configured `VIDEO_DOWNLOADER_PYTHON` executable and then Python available on `PATH`.

### Filename templates

The filename is expanded from the configured template and sanitized before saving.

Supported template variables:

| Variable | Meaning |
|---|---|
| `{title}` | Media title |
| `{site}` | Website or extractor name |
| `{id}` | Media identifier |
| `{date}` | Download date |

The default filename is based on the media title. Existing files are not overwritten; a numeric suffix is added when a filename is already taken.

Example template:

```text
{title}_{site}_{date}
```

The engine sanitizes filenames to remove characters that are invalid or unsafe for the target operating system.

## Fallback engines and limitations

If extraction or downloading fails with `yt-dlp`, the engine can attempt `gallery-dl` and then `Streamlink`.

Fallback support is best-effort. It depends on:

- The website's current implementation.
- Whether the content is public or accessible to the current account.
- The type of media or stream.
- The installed extractor version and its supported site plugins.

Important limitations:

- DRM-protected media is not supported.
- Private, deleted, region-restricted, or otherwise inaccessible content may not be available.
- `Streamlink` may save streams as `.ts`.
- Fallback downloads do not currently apply all selected quality or audio-conversion settings.
- Some live streams and segmented media may not provide a conventional downloadable file.
- A media item detected in the browser is not necessarily downloadable by the local extractor.
- Browser-only `blob:` media URLs are not ordinary remote media URLs and may not be usable by yt-dlp.

## Cookies and login-required websites

Some sites require an authenticated browser session. For supported sites, choose the matching browser in the cookie setting so yt-dlp can attempt to read that browser's session cookies.

**Security warning:** browser cookies can grant access to your accounts. Allowing the local engine to read them exposes those cookies to the local download process. Only use this option on a computer and browser profile you trust. Do not share cookie databases, exported cookies, or logs containing authentication data.

Using cookies may also trigger website rate limits or account security checks. It does not guarantee that private or protected media can be downloaded.

## Troubleshooting

### The extension cannot connect to the download engine

- Confirm that the native messaging host is installed and registered.
- Confirm that the native host ID matches `com.programmingsolutions.video_downloader`.
- Confirm that the native host manifest points to the correct launcher path.
- Confirm that the extension ID is listed in `allowed_origins`.
- Restart Chrome after changing native messaging registration.
- Confirm that the selected Python environment contains the packages in `engine/requirements.txt`.

### `yt_dlp` cannot be imported

Run these commands from the project directory:

```powershell
& .\.venv-build\Scripts\python.exe -m pip show yt-dlp
& .\.venv-build\Scripts\python.exe -c "from yt_dlp import YoutubeDL; print('yt-dlp OK')"
```

If the package is missing, install the requirements again:

```powershell
& .\.venv-build\Scripts\python.exe -m pip install -r engine/requirements.txt
```

In VS Code, select the same Python interpreter used by the engine so Pylance can resolve the import.

### Extraction fails on a website

- Update the extractor packages:

```powershell
& .\.venv-build\Scripts\python.exe -m pip install --upgrade -r engine/requirements.txt
```

- Install or update Deno and FFmpeg.
- Check whether the media is public and accessible in a normal browser session.
- If the site requires login, configure the matching browser cookie source carefully.
- Remember that website changes can temporarily break extractor support.

### FFmpeg is not found

Check:

```powershell
ffmpeg -version
```

If PowerShell cannot find the command, add the FFmpeg `bin` directory to `PATH` and restart the terminal and browser.

### No media is detected

- Confirm that the page has finished loading and playback has started if required.
- Try refreshing the page.
- Some sites render media inside protected or custom playback systems that do not expose a detectable video element.
- Detection does not guarantee that the media can be downloaded.

## Project structure

The main project areas are:

```text
downloader/
├── entrypoints/
│   ├── background.ts
│   ├── content.ts
│   ├── popup/
│   └── options/
├── services/
│   └── detector/
├── types/
├── engine/
│   ├── native_host.py
│   ├── native_host_launcher.py
│   ├── yt_dlp_service.py
│   └── requirements.txt
├── wxt.config.ts
├── package.json
└── README.md
```

Some files or directories may differ between branches or development stages.

## Privacy and security

- Downloads run through a local Python process on your computer.
- The extension uses Chrome Native Messaging to communicate with that process.
- The engine may access browser cookies only when the user configures a browser cookie source.
- Keep the native host restricted to the intended extension ID.
- Do not publish logs, configuration files, browser profiles, cookies, or personal download paths.
- Review the permissions requested by the extension before installing it.

## License

Add the project's license and attribution details here before publishing or distributing the repository.
