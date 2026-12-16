# 🚀 Video Downloader

<p align="center">
  <img src="docs/images/banner.png" alt="Video Downloader Banner" width="850">
</p>

<p align="center">
  <strong>Discover, download, and manage online media directly from your browser.</strong>
  <br>
  A simple browser extension powered by a local download engine.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows-0078D4?logo=windows&logoColor=white" alt="Windows">
  <img src="https://img.shields.io/badge/Chrome-Supported-4285F4?logo=googlechrome&logoColor=white" alt="Chrome">
  <img src="https://img.shields.io/badge/Edge-Supported-0078D7?logo=microsoftedge&logoColor=white" alt="Edge">
  <img src="https://img.shields.io/badge/License-See%20Repository-lightgrey" alt="License">
</p>

---

## 📖 Welcome

Video Downloader helps you discover and download supported video and audio content from websites.

It provides a convenient interface for finding available media, selecting quality and format, managing downloads, and choosing where your files are saved.

The download engine runs locally on your computer, while the browser extension provides the interface you use to control it.

**No separate online download website is required.**

> ⚖️ **Responsible Use**
>
> Download only content that you own or have permission to download. Respect copyright laws, website terms of service, and local regulations. This application does not bypass DRM protection or restricted access controls.

---

## 🌐 Supported Browsers

The extension is designed for desktop browsers that support the required extension and Native Messaging features.

You can use it with:

<table>
  <tr>
    <td align="center" width="33%">
      <img src="https://cdn.simpleicons.org/googlechrome/4285F4" width="48" alt="Google Chrome">
      <br><strong>Google Chrome</strong>
    </td>
    <td align="center" width="33%">
      <img src="https://cdn.simpleicons.org/microsoftedge/0078D7" width="48" alt="Microsoft Edge">
      <br><strong>Microsoft Edge</strong>
    </td>
    <td align="center" width="33%">
      <img src="https://cdn.simpleicons.org/brave/FB542B" width="48" alt="Brave</">
      <br><strong>Brave</strong>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="https://cdn.simpleicons.org/opera/FF1B2D" width="48" alt="Opera">
      <br><strong>Opera</strong>
    </td>
    <td align="center">
      <img src="https://cdn.simpleicons.org/vivaldi/EF3939" width="48" alt="Vivaldi">
      <br><strong>Vivaldi</strong>
    </td>
    <td align="center">
      <img src="docs/images/chromium.png" width="48" alt="Chromium">
      <br><strong>Chromium</strong>
    </td>
  </tr>
</table>

**Important:** Browser support depends on the desktop version and correct Native Host registration. Mobile browser versions are not currently covered by these installation instructions.

---

## ✨ What Can You Do?

<table>
  <tr>
    <td width="50%">
      <img src="docs/images/feature-detection.png" alt="Media Detection" width="100%">
      <strong>🔍 Detect Media</strong>
      <br>
      Find supported video and audio sources on the current page.
    </td>
    <td width="50%">
      <img src="docs/images/feature-quality.png" alt="Quality Selection" width="100%">
      <strong>🎬 Choose Quality</strong>
      <br>
      Review available formats and select the quality you need.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/images/feature-downloads.png" alt="Download Management" width="100%">
      <strong>⬇️ Manage Downloads</strong>
      <br>
      Monitor progress, speed, and download status.
    </td>
    <td width="50%">
      <img src="docs/images/feature-settings.png" alt="Extension Settings" width="100%">
      <strong>⚙️ Customize Settings</strong>
      <br>
      Configure the download folder, filename template, and media preferences.
    </td>
  </tr>
</table>

### Main Features

- Detect supported media on the current webpage.
- Display available video and audio formats.
- Download video, audio, or audio-only streams when supported.
- View download progress, speed, and estimated remaining time when available.
- Manage active downloads and download history.
- Choose a custom download directory.
- Automatically clean invalid filename characters.
- Customize filename templates.
- Use browser cookies for supported login-required websites when explicitly enabled.
- Display active download information on the extension toolbar icon.

---

# 🖥️ Installation Guide

## 1. Before You Start

The application requires two components:

1. **The browser extension:** The interface displayed in your browser.
2. **The Native Download Engine:** The local application responsible for extracting and downloading media.

Both components must be installed and configured for the extension to work correctly.

### System Requirements

| Component | Requirement |
|---|---|
| Operating System | Windows desktop |
| Node.js | Required when building from source |
| npm | Required when building from source |
| Python | Python 3.11 or a compatible supported version |
| Deno | Version 2.3 or later recommended |
| FFmpeg | Required for supported merging and conversion operations |
| Browser | A supported desktop browser |

**For regular users:** You should not need Node.js or npm if you are installing a prebuilt release that includes the extension and its Native Host installer.

If you are installing directly from the source repository, follow the developer installation instructions below.

---

## 2. Download the Project

Visit the project's GitHub repository:

<p align="center">
  <a href="https://github.com/SalahPrgrmr/chrome-video-downloader">
    <img src="https://img.shields.io/badge/GitHub-Download%20Project-181717?style=for-the-badge&logo=github&logoColor=white" alt="Download from GitHub">
  </a>
</p>

1. Open the repository.
2. Select **Code**.
3. Choose **Download ZIP**.
4. Extract the downloaded archive to a permanent folder.

Example:

```text
E:\Applications\VideoDownloader\
```

Avoid placing the project in a temporary folder that may be deleted later.

---

## 3. Install the Download Engine

The Native Host connects your browser to the local Python download engine.

The engine must be installed before the extension can perform downloads.

### Step 1: Install Python

Download Python from its official website:

https://www.python.org/downloads/

During installation, enable:

**Add Python to PATH**

After installation, open PowerShell and verify:

```powershell
python --version
```

If the command is unavailable, configure the Python installation path or use the Python launcher:

```powershell
py --version
```

### Step 2: Install Deno

Download Deno from:

https://deno.com/

Verify the installation:

```powershell
deno --version
```

### Step 3: Install FFmpeg

Download FFmpeg from:

https://ffmpeg.org/download.html

Make sure the FFmpeg executable is available through your system PATH.

Verify:

```powershell
ffmpeg -version
```

### Step 4: Configure the Python Environment

Open PowerShell inside the extracted project directory.

Run:

```powershell
if (-not (Test-Path .venv-build\Scripts\python.exe)) {
    py -m venv .venv-build
}
```

Install the required Python packages:

```powershell
& .\.venv-build\Scripts\python.exe -m pip install --upgrade pip

& .\.venv-build\Scripts\python.exe -m pip install -r engine\requirements.txt
```

The installation includes the media extraction engines and their required Python dependencies.

<details>
<summary><strong>📷 Installation reference</strong></summary>

![Python Environment Setup](docs/images/install-python-environment.png)

</details>

---

# 🧩 Installing the Browser Extension

The following instructions apply to desktop browser installations that support loading unpacked extensions.

## 4. Build the Extension

Open PowerShell in the project directory.

Run:

```powershell
npm install
npm run build
```

WXT generates the production extension files in:

```text
.output\chrome-mv3\
```

The generated directory is the one you will select when loading the extension.

> If the generated folder has a different name in your build, select the directory containing the generated `manifest.json` file.

## 5. Install on Google Chrome

1. Open Google Chrome.
2. Navigate to:

   `chrome://extensions/`

3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Browse to the generated extension directory:

   `.output\chrome-mv3\`

6. Select the folder.

Your extension should now appear in the extensions list.

![Google Chrome Extension Installation](docs/images/install-chrome.png)

### Pin the Extension

1. Click the Extensions icon in the browser toolbar.
2. Find Video Downloader.
3. Click the pin icon.

The extension icon will now remain visible in your toolbar.

![Pin Extension](docs/images/pin-extension.png)

## 6. Install on Microsoft Edge

1. Open Microsoft Edge.
2. Navigate to:

   `edge://extensions/`

3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose the generated `.output\chrome-mv3\` directory.
6. Pin Video Downloader to your toolbar.

![Microsoft Edge Installation](docs/images/install-edge.png)

## 7. Install on Brave

1. Open Brave.
2. Navigate to:

   `brave://extensions/`

3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose the generated extension directory.
6. Pin the extension to your toolbar.

![Brave Installation](docs/images/install-brave.png)

## 8. Install on Opera

1. Open Opera.
2. Navigate to:

   `opera://extensions/`

3. Enable Developer mode.
4. Select the option to load an unpacked extension.
5. Choose the generated extension directory.
6. Pin the extension if your Opera version supports toolbar pinning.

![Opera Installation](docs/images/install-opera.png)

## 9. Install on Vivaldi

1. Open Vivaldi.
2. Navigate to:

   `vivaldi://extensions/`

3. Enable Developer mode.
4. Select **Load unpacked**.
5. Choose the generated extension directory.
6. Pin the extension to the browser toolbar if available.

![Vivaldi Installation](docs/images/install-vivaldi.png)

## 10. Other Supported Browsers

For other compatible desktop browsers, open their extension management page and look for the option to load an unpacked extension.

The browser must support the required extension APIs and Native Messaging integration.

---

# 🔗 Connecting the Native Host

**This step is essential.**

Installing the browser extension alone does not install the local download engine.

The Native Host allows the browser to communicate with the Python application running on your computer.

### What Does It Do?

```mermaid id="r4fdw8"
flowchart LR
    A["🌐 Browser Extension"] -->|"Native Messaging"| B["🐍 Native Host"]
    B --> C["🎬 Python Engine"]
    C --> D["📥 Media Download"]
    D --> E["💾 Your Computer"]
```

### Registering the Native Host

The Native Host must be registered in Windows using a valid Native Messaging manifest.

Its identifier is:

```text
com.programmingsolutions.video_downloader
```

The registration must contain:

- The correct Native Host identifier.
- The absolute path to the launcher or packaged executable.
- The correct extension ID in `allowed_origins`.
- A valid registration entry for the browser being used.

**Important:** Native Host registration is browser-specific in practice. A registration configured for one browser should not automatically be assumed to work in another.

Use the supplied installer or registration utility from the project's release package when available.

If you are building from source, follow the instructions in [EXPLAIN.md](./EXPLAIN.md).

![Native Host Setup](docs/images/native-host-setup.png)

### How to Confirm the Connection

After registering the Native Host:

1. Close and reopen the browser.
2. Open Video Downloader.
3. Open a supported webpage.
4. Start media preparation.

If the extension can communicate with the local engine, it should be able to request media analysis.

If you receive a Native Host connection error, review the troubleshooting section below.

---

# 🎥 Using Video Downloader

## 11. Open a Media Page

Navigate to a webpage containing a supported video or audio source.

For some websites, you may need to start playback before the media becomes available.

![Open Media Page](docs/images/usage-open-page.png)

## 12. Open the Extension

Click the Video Downloader icon in your browser toolbar.

The popup displays information about the current webpage and available media.

![Extension Popup](docs/images/usage-popup.png)

## 13. Prepare Media Information

Select the media preparation option.

The extension communicates with the local engine to retrieve supported media information.

Depending on the website, the result may include:

- Media title.
- Thumbnail.
- Duration.
- Available formats.
- Available quality options.

![Media Preparation](docs/images/usage-prepare.png)

## 14. Select Your Download Options

Choose the format and quality you want.

Available options depend on the media source.

Typical download modes include:

| Mode | Description |
|---|---|
| Video + Audio | Download video with audio |
| Video Only | Download the video stream without audio |
| Audio Only | Extract audio when supported |

Some websites provide separate video and audio streams. The engine may use FFmpeg to combine them when required.

![Format and Quality Selection](docs/images/usage-quality.png)

## 15. Start Downloading

Click the Download button.

If this is your first download, the application may ask you to choose a destination folder.

Select your preferred location and confirm.

The download will then appear in the downloads section.

![Download Progress](docs/images/usage-progress.png)

## 16. Monitor Active Downloads

The downloads interface provides information such as:

- Download status.
- Progress percentage.
- Download speed.
- Estimated remaining time, when available.
- File information.

The extension toolbar badge can display the number of active downloads.

When there are no active downloads, the badge should disappear.

![Active Downloads](docs/images/usage-active-downloads.png)

## 17. Manage Download History

Completed and previous download records are displayed in the history section.

Depending on the available task controls, you can manage downloads, cancel active tasks, and remove records.

File deletion and history deletion are separate operations. Removing a history record does not necessarily mean that the downloaded file has also been deleted.

![Download History](docs/images/usage-history.png)

---

# ⚙️ Extension Settings

## 18. Choose the Download Directory

Open the extension settings page.

Select your preferred download directory.

All future downloads should use the configured directory unless you change it.

![Download Directory Settings](docs/images/settings-directory.png)

## 19. Customize Filename Templates

You can customize the filenames generated by the download engine.

The following variables are supported:

| Variable | Description |
|---|---|
| `{title}` | Media title |
| `{site}` | Website name |
| `{id}` | Media identifier |
| `{date}` | Download date |

Example:

```text
{title} - {site} - {date}
```

Example output:

```text
My Video - Example Website - 2026-12-16.mp4
```

The engine automatically removes characters that are invalid in Windows filenames.

If a file with the same name already exists, a numeric suffix can be added instead of overwriting the existing file.

![Filename Settings](docs/images/settings-filename.png)

## 20. Browser Cookies and Login-Required Websites

Some websites require an authenticated browser session before their media can be accessed.

If cookie support is available in your version:

1. Open the extension settings.
2. Select the browser where you are signed in.
3. Return to the media page.
4. Prepare the media again.
5. Start the download if the content is accessible.

### 🔐 Security Notice

Browser cookies can contain sensitive authentication information.

Only enable cookie access when necessary and only on a computer you trust.

Never share browser cookie files, profile databases, or authentication logs.

Cookie access does not guarantee that private, restricted, or protected media can be downloaded.

![Cookie Settings](docs/images/settings-cookies.png)

---

# 🛠️ Troubleshooting

## The Extension Cannot Connect to the Download Engine

Possible causes:

- The Native Host is not installed.
- The Native Host registration is incorrect.
- The registered executable path no longer exists.
- The browser extension ID does not match `allowed_origins`.
- Python or a required dependency is unavailable.

**What to do:**

1. Verify that the Native Host is installed.
2. Check the registration manifest.
3. Verify the executable path.
4. Confirm that the browser's extension ID is correct.
5. Restart the browser.

## No Media Is Detected

Try the following:

1. Refresh the webpage.
2. Start video playback.
3. Wait for the media to load.
4. Open the extension again.
5. Run media preparation again.

Some websites use dynamically generated media streams that may not be directly accessible.

## The Download Fails

Check the following:

- Is the media publicly accessible?
- Does the website require authentication?
- Is the selected format still available?
- Is the download directory accessible?
- Are Deno and FFmpeg installed correctly?
- Is the local download engine running correctly?

You can also update the Python dependencies from the project directory:

```powershell
& .\.venv-build\Scripts\python.exe -m pip install --upgrade -r engine\requirements.txt
```

## The Video and Audio Are Not Combined

Some websites provide separate video and audio streams.

FFmpeg is required for supported merging operations.

Verify that FFmpeg is available:

```powershell
ffmpeg -version
```

## Downloads Are Not Available on a Website

Not every website or media format is supported.

Extraction may fail because of:

- Website changes.
- Regional restrictions.
- Login requirements.
- Private or deleted content.
- Unsupported streaming formats.
- DRM protection.

The fallback engines improve compatibility, but they cannot guarantee support for every website.

---

# 🔒 Privacy and Security

Video Downloader is designed to process media locally through the Native Host installed on your computer.

Important privacy principles:

- Media downloads are processed locally.
- Your downloaded files remain on your computer.
- The project does not require uploading downloaded files to a project server.
- Browser cookies are accessed only when the feature is explicitly configured.
- The extension should only request the permissions required for its functionality.

Always review extension permissions and install software from trusted sources.

---

# 📸 Screenshots and Documentation Assets

All documentation images are stored in:

```text
docs/
└── images/
```

The README references these images directly using relative paths.

This makes the documentation portable and ensures images are displayed correctly on GitHub.

### Recommended Image List

| Image | Purpose |
|---|---|
| `banner.png` | Main project banner |
| `chromium.png` | Chromium browser logo, if used |
| `feature-detection.png` | Media detection feature |
| `feature-quality.png` | Format and quality selection |
| `feature-downloads.png` | Download management |
| `feature-settings.png` | Settings interface |
| `install-python-environment.png` | Python environment setup |
| `install-chrome.png` | Chrome installation |
| `install-edge.png` | Edge installation |
| `install-brave.png` | Brave installation |
| `install-opera.png` | Opera installation |
| `install-vivaldi.png` | Vivaldi installation |
| `pin-extension.png` | Pinning the extension |
| `native-host-setup.png` | Native Host registration |
| `usage-open-page.png` | Opening a media page |
| `usage-popup.png` | Main popup |
| `usage-prepare.png` | Media preparation |
| `usage-quality.png` | Quality selection |
| `usage-progress.png` | Download progress |
| `usage-active-downloads.png` | Active downloads |
| `usage-history.png` | Download history |
| `settings-directory.png` | Download directory settings |
| `settings-filename.png` | Filename settings |
| `settings-cookies.png` | Browser cookie settings |

---

# ❓ Frequently Asked Questions

### Does the extension work without installing the Native Host?

No. The browser extension needs the local Native Host to communicate with the download engine.

### Does it support all websites?

No. Support depends on the website, media format, authentication requirements, and extraction engine capabilities.

### Can I download audio only?

Yes, when the website and selected media source support audio extraction.

### Can I choose where files are saved?

Yes. You can configure a download directory through the extension settings.

### Can I use my browser login session?

Supported browser cookies can be used when explicitly configured. This is subject to browser compatibility and website restrictions.

### Does it work on mobile browsers?

These instructions cover supported desktop browsers. Mobile support is not currently included.

### Why does the extension sometimes detect media but fail to download it?

Detection and extraction are different operations. A media element may exist on the page without providing a source that an external download engine can access.

---

## 📚 Developer Documentation

For the internal architecture, source code, dependencies, Native Messaging protocol, and development instructions, see:

**[EXPLAIN.md – Technical Documentation](./EXPLAIN.md)**

---

<p align="center">
  <img src="docs/images/banner.png" alt="Video Downloader" width="500">
  <br>
  <strong>Video Downloader</strong>
  <br>
  <sub>Discover media. Choose your quality. Manage your downloads.</sub>
  <br><br>
  <a href="https://github.com/SalahPrgrmr/chrome-video-downloader">GitHub Repository</a>
</p>