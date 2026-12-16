# 🚀 Video Downloader
## Technical Architecture & Developer Documentation

<p align="center">
  <strong>A browser extension powered by WXT, React, TypeScript, and Python.</strong>
  <br />
  A modular media extraction and download solution with a native desktop engine.
</p>

---

## 📚 About This Document

This document is intended for developers who want to understand the project's architecture, explore its implementation, or contribute to its development.

For end-user installation and usage instructions, see [README.md](./README.md).

## 🧭 1. Project Overview

Video Downloader is a browser extension built with **WXT, React, and TypeScript**, supported by a local Python-based download engine.

Instead of performing complex media extraction directly inside the browser page, the extension delegates these operations to a local Native Messaging Host.

The extension is responsible for detecting media, managing user interactions, and coordinating download tasks. The Python engine handles extraction, downloading, file processing, and communication with external media tools.

### 🏗️ High-Level Architecture

```mermaid
flowchart TD
    A["🌐 Web Page"] --> B["🔍 Content Script"]
    B --> C["⚙️ Background Service Worker"]
    C -->|"Native Messaging"| D["🐍 Python Native Host"]
    D --> E["🎬 yt-dlp + EJS"]
    D --> F["🖼️ gallery-dl"]
    D --> G["📡 Streamlink"]
    E --> H["🛠️ FFmpeg"]
    F --> H
    G --> H
    H --> I["💾 Local Output Directory"]
```

The architecture separates browser responsibilities from media processing, making the application easier to maintain and extend.

## 🧰 2. Technology Stack & Dependencies

### 🖥️ Browser Extension

| Technology | Purpose |
|---|---|
| WXT | Extension framework, Manifest V3 configuration, and build management |
| React | Popup interface and settings page |
| TypeScript | Type safety and browser-side application logic |
| WebExtension APIs | Browser storage, tabs, downloads, messaging, and extension actions |

The frontend dependencies are defined in [`package.json`](./package.json).

### 🐍 Python Download Engine

| Dependency | Purpose |
|---|---|
| `yt-dlp` | Primary media extraction and download engine |
| `yt-dlp-ejs` | External JavaScript components required by certain modern website extractors |
| `gallery-dl` | Extraction of supported social media posts and media collections |
| `Streamlink` | Extraction of supported streaming services and live streams |

Python dependencies are maintained in [`engine/requirements.txt`](./engine/requirements.txt).

### ⚡ External System Tools

| Tool | Purpose |
|---|---|
| Deno | Preferred JavaScript runtime for yt-dlp EJS components |
| Node.js | Alternative JavaScript runtime |
| FFmpeg | Audio/video merging, conversion, and remuxing |
| FFprobe | Media metadata and output inspection |
| Python 3 | Native Host execution environment |
| PyInstaller | Packaging Python components into Windows executables, when the distribution build uses it |

These are system-level tools, not npm packages.

## 📂 3. Project Structure

```text
chrome-video-downloader/
│
├── entrypoints/
│   ├── background.ts
│   │   └── Background service worker and task management
│   │
│   ├── content.ts
│   │   └── Page-level media detection
│   │
│   ├── popup/
│   │   └── Main extension interface
│   │
│   └── options/
│       └── User settings interface
│
├── services/
│   └── detector/
│       └── video-detector.ts
│           └── Media detection and filtering logic
│
├── engine/
│   ├── native_host.py
│   │   └── Native Messaging protocol and process management
│   │
│   ├── native_host_launcher.py
│   │   └── Python runtime selection and startup
│   │
│   ├── yt_dlp_service.py
│   │   └── Primary extraction and download service
│   │
│   ├── fallback_downloaders.py
│   │   └── gallery-dl and Streamlink integrations
│   │
│   ├── filename_utils.py
│   │   └── Filename templates and sanitization
│   │
│   └── requirements.txt
│       └── Python dependencies
│
├── types/
│   └── TypeScript interfaces and settings definitions
│
├── public/
│   └── icon/
│       └── Extension icon assets
│
├── native-host-dist/
│   └── Native Host distribution files
│
├── wxt.config.ts
├── package.json
├── package-lock.json
├── README.md
└── EXPLAIN.md
```

> **Note:** Directories such as `.output`, `.wxt`, and native-host build folders may contain generated artifacts. They are not the primary source code.

## 🔍 4. Media Detection Lifecycle

Media detection begins inside the active browser tab.

### Detection Workflow

1. WXT injects [`content.ts`](./entrypoints/content.ts) into the web page.
2. The content script monitors supported HTML media elements, including `video`, `audio`, and their associated `source` elements.
3. Detected media information is communicated to the background service worker.
4. The popup requests the current tab's media information.
5. The background service worker coordinates page analysis through the Native Host.
6. Python executes the analysis operation.
7. `yt-dlp` extracts available metadata and formats without downloading the media.
8. The extension displays the available information and download options.

### Important: Blob URLs

A `blob:` URL is a browser-managed object URL. It is not necessarily a publicly accessible media URL.

Detecting a blob URL does not guarantee that it can be passed directly to `yt-dlp`.

The original page URL may be required for extraction. Some blob-based or dynamically generated streams may remain inaccessible to external download engines.

### Detection Principles

- Prefer actual media elements over unrelated network resources.
- Avoid treating individual streaming fragments as independent videos.
- Filter out unsupported or irrelevant media resources.
- Do not assume that detecting a media element guarantees successful extraction.

## ⬇️ 5. Download Lifecycle

When the user starts a download, the popup sends a `DOWNLOAD_MEDIA` message to the background service worker.

### Download Sequence

```mermaid
sequenceDiagram
    participant U as 👤 User
    participant P as 🪟 Popup
    participant B as ⚙️ Background
    participant N as 🐍 Native Host
    participant E as 🎬 Download Engine
    participant F as 💾 File System

    U->>P: Start Download
    P->>B: DOWNLOAD_MEDIA
    B->>B: Create Download Record
    B->>N: Native Messaging Request
    N->>E: Start Download Process
    E-->>N: Progress Information
    N-->>B: Progress Events
    B-->>P: Update Download Status
    E->>F: Save Media File
    E-->>N: Final Result
    N-->>B: Completion Event
    B-->>P: Update History
```

### Processing Stages

1. **Queued:** A new download record is created.
2. **Downloading:** The extraction engine retrieves media data.
3. **Processing:** FFmpeg may merge, convert, or remux media streams.
4. **Completed:** The final output file is available.
5. **Error / Cancelled:** The task terminates without a successful completion.

The background service worker maintains active download connections through the `activeJobs` collection.

## 🔌 6. Native Messaging Architecture

The extension communicates with the local Python application using the browser's Native Messaging API.

The Native Host identifier is:

```text
com.programmingsolutions.video_downloader
```

### Message Framing

Native Messaging uses a length-prefixed binary message format:

```text
┌────────────────────────────────────┐
│ 4-byte unsigned little-endian size │
├────────────────────────────────────┤
│ UTF-8 encoded JSON payload         │
└────────────────────────────────────┘
```

The first four bytes specify the size of the JSON payload.

### Request Structure

```json
{
  "id": "unique-request-id",
  "action": "download",
  "payload": {
    "url": "https://example.com/media"
  }
}
```

Every request should have a unique identifier so that responses and progress events can be associated with the correct task.

### Supported Operations

The Native Host handles operations such as:

| Operation | Description |
|---|---|
| `analyze` | Extract media metadata and available formats |
| `download` | Start a download process |
| `choose_directory` | Open a directory selection dialog |
| `delete_file` | Remove a downloaded file |
| `pause` | Attempt to suspend an active process |
| `resume` | Resume a suspended process |
| `cancel` | Terminate a download process |

### Communication Rules

- Standard output (`stdout`) must contain Native Messaging frames only.
- Diagnostic messages must be written to standard error (`stderr`).
- Requests and responses must preserve their identifiers.
- Invalid messages must not crash the Native Host.
- File operations must validate paths before execution.

## 🐍 7. Python Runtime Selection

The launcher is implemented in [`native_host_launcher.py`](./engine/native_host_launcher.py).

It searches for a suitable Python environment using the following priority:

1. `.venv-build`, when it contains all required download engines.
2. The Python executable specified by `VIDEO_DOWNLOADER_PYTHON`.
3. A compatible Python installation available through the system `PATH`.

The selected environment must provide the required Python dependencies.

### Development Environment Setup

```powershell
if (-not (Test-Path .venv-build\Scripts\python.exe)) {
    py -m venv .venv-build
}

& .\.venv-build\Scripts\python.exe -m pip install --upgrade pip

& .\.venv-build\Scripts\python.exe -m pip install -r engine\requirements.txt
```

## 🎬 8. yt-dlp Integration

[`yt_dlp_service.py`](./engine/yt_dlp_service.py) provides the primary extraction and download functionality.

The service uses yt-dlp to retrieve:

- Media title and description.
- Thumbnail information.
- Duration and metadata.
- Available video and audio formats.
- Format identifiers and quality information.

### JavaScript Runtime Support

Modern websites may require JavaScript execution during extraction.

The engine supports JavaScript runtimes such as Deno and Node.js, together with yt-dlp EJS components.

This improves compatibility with websites that use JavaScript-based extraction challenges.

### Extraction Configuration

The service configures yt-dlp to:

- Avoid downloading playlists when a single media item is requested.
- Use supported JavaScript runtimes.
- Enable the configured EJS remote components.
- Retry selected network and fragment operations.
- Continue eligible interrupted downloads when supported.

Extractor behavior depends on the website's implementation and may change over time.

## 🧩 9. Fallback Download Engines

The project uses multiple extraction engines to improve coverage across different media platforms.

### Engine Priority

```mermaid
flowchart TD
    A["Start Download"] --> B["yt-dlp"]
    B -->|Success| Z["Completed"]
    B -->|Failure| C["gallery-dl"]
    C -->|Success| Z
    C -->|Failure| D["Streamlink"]
    D -->|Success| Z
    D -->|Failure| E["Download Failed"]
```

| Engine | Primary Use |
|---|---|
| yt-dlp | General media extraction and downloading |
| gallery-dl | Supported social media posts and media collections |
| Streamlink | Supported streaming platforms and live streams |

These engines are complementary rather than interchangeable.

Fallback attempts are best-effort operations. A fallback engine may not support every feature offered by the primary engine, including all quality selection and audio conversion settings.

Some Streamlink downloads may be saved in the `.ts` container format.

## 🎚️ 10. Format and Quality Selection

The download engine supports three primary download modes.

| Mode | Description |
|---|---|
| `video_audio` | Download video with a compatible audio stream |
| `video_only` | Download the video stream without audio |
| `audio_only` | Extract audio using the supported processing tools |

### Format Selection

When the user selects a specific `formatId` from the analysis results, the engine should prioritize that exact format.

Quality labels are not always equivalent to actual video dimensions.

For example, a vertical video may have a non-standard resolution such as `568px` in height.

The format selector should therefore prefer actual available format information and use sensible fallback selectors when the requested quality is unavailable.

## 🗂️ 11. Filename Management

Filename handling is implemented in [`filename_utils.py`](./engine/filename_utils.py).

The engine supports customizable filename templates.

### Supported Variables

| Variable | Description |
|---|---|
| `{title}` | Media title |
| `{site}` | Website name |
| `{id}` | Media identifier |
| `{date}` | Download date |

### Filename Processing

Before generating an output path, the filename utilities should:

1. Expand supported template variables.
2. Normalize Unicode characters.
3. Decode URL-encoded values where appropriate.
4. Replace characters prohibited by Windows.
5. Remove control characters and unnecessary trailing spaces or dots.
6. Handle reserved Windows filenames such as `CON`, `PRN`, and `NUL`.
7. Limit filename length to a practical value.
8. Prevent accidental overwriting of existing files.

Example:

```text
{title} - {site} - {date}
```

The final output filename is sanitized before being passed to the download engine.

## 🔐 12. Browser Cookie Integration

The engine can use browser cookies when the user explicitly selects a supported browser as the cookie source.

Supported browser choices may include:

- Chrome
- Edge
- Firefox
- Brave
- Opera
- Vivaldi

The selected browser is passed to Python and used by yt-dlp through its `cookiesfrombrowser` option.

Example:

```python
options["cookiesfrombrowser"] = (browser_name,)
```

### Security Considerations

Browser cookies may contain active authentication sessions.

Therefore:

- Never print cookie values to logs.
- Never commit browser profile databases to Git.
- Never upload session data to external services.
- Only access cookies when the user explicitly enables the feature.
- Clearly explain the security implications to users.

Cookie access does not guarantee access to private, restricted, deleted, or DRM-protected content.

## ⚙️ 13. Settings Management

User preferences are stored through `browser.storage.local`.

The settings storage key is:

```text
downloader-settings
```

Settings include:

- Video format.
- Audio format.
- Video quality.
- Audio bitrate.
- Download directory.
- Temporary directory.
- FFmpeg executable path.
- Filename template.
- Browser cookie source.
- Automatic media scanning.

Default values should always be merged with stored settings to maintain compatibility when new configuration options are introduced.

## 📊 14. Download History and Task Management

Download records are stored locally using browser storage.

The background service worker manages active tasks and communicates their progress to the popup interface.

Typical task states include:

| Status | Meaning |
|---|---|
| `queued` | Waiting to start |
| `downloading` | Receiving media data |
| `processing` | Merging or converting media |
| `paused` | Process suspended |
| `completed` | Download finished |
| `cancelled` | Task cancelled |
| `error` | Download failed |

### Pause and Resume Limitations

Process suspension is platform-dependent.

Suspending the main yt-dlp process does not necessarily suspend every child process it may have started, including FFmpeg.

Therefore, pause and resume behavior should be tested against different download types and should not be presented as universally guaranteed.

### Safe File Deletion

Deleting a history record and deleting its associated file are separate operations.

File deletion must validate the resolved target path and ensure that it remains inside the permitted download directory.

A missing file should not prevent the application from removing its history record when the user requests that action.

## 🔔 15. Extension Icon Download Counter

The extension can use the browser's `browser.action` API to display a small badge over its toolbar icon.

### Expected Behavior

- Display the number of currently active downloads.
- Update the number when tasks start or finish.
- Exclude completed, failed, cancelled, and paused tasks.
- Hide the badge when there are no active downloads.

### Implementation Example

```ts
await browser.action.setBadgeText({
  text: activeCount > 0
    ? String(activeCount)
    : '',
});
```

> **Implementation status:** This describes the intended badge behavior. It should only be marked as implemented after the background service worker has been updated and the behavior verified.

The badge count must be based on active download tasks, not the total number of history records.

## 🛠️ 16. Development and Build Commands

### Install Frontend Dependencies

```powershell
npm install
```

### Start Development Mode

```powershell
npm run dev
```

### Build the Production Extension

```powershell
npm run build
```

### TypeScript Compilation

```powershell
npm run compile
```

### Install or Update Python Dependencies

```powershell
& .\.venv-build\Scripts\python.exe -m pip install --upgrade -r engine\requirements.txt
```

### Python Compilation Check

```powershell
& .\.venv-build\Scripts\python.exe -m compileall -q engine
```

Build output and generated files should not be treated as the primary source code.

## 📦 17. Native Host Packaging and Distribution

The Native Messaging manifest must contain:

- The correct host name: `com.programmingsolutions.video_downloader`.
- A valid absolute executable path.
- The correct `stdio` communication type.
- The extension origin in `allowed_origins`.

Example structure:

```json
{
  "name": "com.programmingsolutions.video_downloader",
  "description": "Video Downloader Native Host",
  "path": "C:\\VideoDownloader\\VideoDownloaderHost.exe",
  "type": "stdio",
  "allowed_origins": [
    "chrome-extension://YOUR_EXTENSION_ID/"
  ]
}
```

The example above is illustrative. Actual paths and extension IDs must be generated for the target installation.

### Distribution Checklist

Before publishing a release:

- [ ] Build the production extension.
- [ ] Verify the generated Manifest V3 configuration.
- [ ] Include the required extension icons.
- [ ] Package the Python engine or provide a reliable runtime setup.
- [ ] Configure the Native Messaging manifest.
- [ ] Register the Native Host correctly on the target operating system.
- [ ] Replace development paths and temporary extension IDs.
- [ ] Verify that required external tools are available.
- [ ] Document installation and troubleshooting steps.
- [ ] Review permissions and privacy requirements.

## 🛡️ 18. Security and Reliability

Security is a core requirement because the project interacts with browser sessions and the local file system.

Important principles:

- Validate all incoming Native Messaging requests.
- Associate responses with unique request identifiers.
- Keep diagnostic output separate from protocol output.
- Validate file paths before deletion or modification.
- Prevent output paths from escaping the configured download directory.
- Never expose browser cookies or authentication data.
- Avoid unnecessary browser permissions.
- Handle process termination and connection loss safely.

## ⚠️ 19. Known Limitations

The project depends on external websites and their media delivery implementations.

Some limitations are expected:

- Website changes may temporarily break extraction.
- Some media requires authentication.
- Regional restrictions may prevent access.
- Deleted or private media cannot be retrieved.
- DRM-protected media is not supported.
- Some streaming formats do not support reliable pause and resume.
- Fallback engines may not support every quality or conversion option.
- Native Messaging requires local installation and registration.
- Detecting a media element does not guarantee that its source is downloadable.

The project does not attempt to bypass DRM or defeat access-control mechanisms.

## 🧑‍💻 20. Contributing and Extending the Project

Developers can extend the project by improving detection, adding supported extraction backends, or enhancing the user interface.

### Adding a New Download Backend

Before introducing another engine:

1. Identify a media platform or format not adequately supported by existing engines.
2. Implement the integration in a separate module under `engine/`.
3. Normalize its output into the project's download result structure.
4. Send progress events through the established communication channel.
5. Validate output paths and file handling.
6. Handle errors without exposing sensitive information.
7. Update the documentation.

### Recommended Development Principles

- Keep browser logic separate from Python processing.
- Preserve compatibility between message contracts.
- Use clear request identifiers.
- Avoid unnecessary dependencies.
- Keep file operations secure.
- Handle process failures gracefully.
- Update both user and developer documentation when behavior changes.

---

## 🔗 Project Resources

| Resource | Link |
|---|---|
| 📦 GitHub Repository | [chrome-video-downloader](https://github.com/SalahPrgrmr/chrome-video-downloader) |
| 📖 User Documentation | [README.md](./README.md) |
| 🧰 Python Dependencies | [requirements.txt](./engine/requirements.txt) |
| ⚙️ Frontend Dependencies | [package.json](./package.json) |

---

<p align="center">
  <strong>🚀 Video Downloader</strong>
  <br />
  <sub>Built to make media discovery and downloading easier, with a modular and extensible architecture.</sub>
</p>
