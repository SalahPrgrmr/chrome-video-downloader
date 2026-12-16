
import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

try:
    from yt_dlp import YoutubeDL
except ImportError:
    YoutubeDL = None

from fallback_downloaders import (
    download_with_gallery_dl,
    download_with_streamlink,
)
from filename_utils import filename_from_template, filename_from_url


YTDLP_OPTIONS = {
    "ignoreconfig": True,
    "noplaylist": True,
    "no_warnings": True,
    "quiet": True,
    # Deno is yt-dlp's recommended runtime for current JavaScript challenges.
    # Keep Node as a fallback for installations that have not bundled Deno yet.
    "js_runtimes": {
        "deno": {},
        "node": {},
    },
    "remote_components": {
        "ejs:github",
    },
}

def emit_progress(data: dict[str, Any]) -> None:
    print(
        json.dumps(data, ensure_ascii=False),
        file=sys.stderr,
        flush=True,
    )


def validate_url(url: str) -> bool:
    return url.strip().startswith(("https://", "http://"))


def classify_format(item: dict[str, Any]) -> dict[str, Any] | None:
    if (
        item.get("ext") == "mhtml"
        or str(item.get("format_id", "")).startswith("sb")
    ):
        return None

    video_codec = item.get("vcodec")
    audio_codec = item.get("acodec")

    resolution = item.get("resolution")
    width = item.get("width")
    height = item.get("height")

    audio_only = (
        isinstance(resolution, str)
        and resolution.lower() == "audio only"
    )

    has_video = (
        video_codec not in (None, "none")
        or (
            not audio_only
            and width is not None
            and height is not None
        )
    )

    has_audio = (
        audio_codec not in (None, "none")
        or audio_only
    )

    if not has_video and not has_audio:
        return None

    if has_video and has_audio:
        format_type = "video_audio"
    elif has_video:
        format_type = "video_only"
    else:
        format_type = "audio_only"

    return {
        "format_id": str(item.get("format_id", "")),
        "ext": item.get("ext"),
        "resolution": resolution,
        "width": width,
        "height": height,
        "fps": item.get("fps"),
        "format_type": format_type,
        "filesize": item.get("filesize"),
        "filesize_approx": item.get("filesize_approx"),
        "tbr": item.get("tbr"),
        "abr": item.get("abr"),
        "format_note": item.get("format_note"),
    }


def run_analysis(
    url: str,
    cookies_from_browser: str | None = None,
) -> dict[str, Any]:
    url = url.strip()

    if not validate_url(url):
        return {
            "ok": False,
            "error": "Invalid HTTP or HTTPS URL.",
        }

    try:
        if YoutubeDL is None:
            raise RuntimeError("yt-dlp is not installed.")

        analysis_options = {
            **YTDLP_OPTIONS,
            "skip_download": True,
        }
        if cookies_from_browser:
            analysis_options["cookiesfrombrowser"] = (cookies_from_browser,)

        with YoutubeDL(analysis_options) as ydl:
            metadata = ydl.extract_info(
                url,
                download=False,
            )

        if not metadata:
            raise RuntimeError("No media information was returned.")

        formats = []

        for item in metadata.get("formats", []):
            classified = classify_format(item)

            if classified:
                formats.append(classified)

        return {
            "ok": True,
            "video": {
                "id": metadata.get("id"),
                "title": metadata.get("title"),
                "description": metadata.get("description"),
                "thumbnail": metadata.get("thumbnail"),
                "duration": metadata.get("duration"),
                "uploader": metadata.get("uploader"),
                "extractor": metadata.get("extractor"),
                "webpage_url": metadata.get("webpage_url") or url,
            },
            "formats": formats,
            "formats_count": len(formats),
        }

    except Exception as error:
        return {
            "ok": True,
            "fallback": True,
            "extractor": "fallback",
            "video": {
                "title": urlparse(url).hostname or "Video",
                "webpage_url": url,
            },
            "formats": [],
            "formats_count": 0,
            "notice": f"yt-dlp failed; fallback downloaders will be tried: {error}",
        }


def validate_format_id(format_id: str | None) -> bool:
    if not format_id:
        return True

    return re.fullmatch(
        r"[A-Za-z0-9_.-]+",
        format_id,
    ) is not None


def build_format_selector(
    mode: str,
    selected_format: dict[str, Any] | None,
    quality: str,
) -> str:
    if mode == "audio_only":
        if selected_format:
            if selected_format["format_type"] != "audio_only":
                raise ValueError(
                    "Selected format is not audio-only."
                )

            return selected_format["format_id"]

        return "bestaudio/best"

    if selected_format:
        format_type = selected_format["format_type"]
        format_id = selected_format["format_id"]

        if format_type == "audio_only":
            raise ValueError(
                "Audio-only format cannot be used for video."
            )

        if mode == "video_only":
            if format_type == "video_audio":
                return format_id

            return format_id

        if format_type == "video_only":
            return f"{format_id}+bestaudio/best"

        return format_id

    if mode == "video_only":
        if quality == "best":
            return "bestvideo"

        height = int(quality)
        return f"bestvideo[height<={height}]/bestvideo"

    if quality == "best":
        return "bestvideo+bestaudio/best"

    height = int(quality)

    # Some vertical X videos have heights such as 568 rather than one of the
    # usual 360/480/720 values. Always fall back to the best available stream
    # instead of reporting "Requested format is not available".
    return (
        f"bestvideo[height<={height}]/bestvideo+bestaudio/"
        f"best[height<={height}]/best"
    )


def run_download(
    url: str,
    output_dir: str,
    mode: str = "video_audio",
    format_id: str | None = None,
    quality: str = "best",
    video_format: str = "mp4",
    audio_format: str = "mp3",
    audio_bitrate: str = "192",
    ffmpeg_location: str | None = None,
    temp_dir: str | None = None,
    filename_template: str | None = None,
    cookies_from_browser: str | None = None,
) -> dict[str, Any]:

    url = url.strip()

    if not validate_url(url):
        return {
            "ok": False,
            "error": "Invalid HTTP or HTTPS URL.",
        }

    if mode not in ("video_audio", "video_only", "audio_only"):
        return {
            "ok": False,
            "error": "Unsupported download mode.",
        }

    if video_format not in ("mp4", "mkv"):
        return {
            "ok": False,
            "error": "Unsupported video format.",
        }

    if audio_format not in ("mp3", "m4a"):
        return {
            "ok": False,
            "error": "Unsupported audio format.",
        }

    valid_qualities = (
        "best",
        "4320",
        "2160",
        "1440",
        "1080",
        "720",
        "480",
        "360",
    )

    if quality not in valid_qualities and not (
        quality.isdigit() and 144 <= int(quality) <= 4320
    ):
        return {
            "ok": False,
            "error": "Unsupported video quality.",
        }

    if not validate_format_id(format_id):
        return {
            "ok": False,
            "error": "Invalid format ID.",
        }

    try:
        destination = Path(output_dir).expanduser().resolve()
        destination.mkdir(parents=True, exist_ok=True)
        temporary_directory = (
            Path(temp_dir).expanduser().resolve()
            if temp_dir
            else destination
        )
        temporary_directory.mkdir(parents=True, exist_ok=True)

        if YoutubeDL is None:
            raise RuntimeError("yt-dlp is not installed.")

        analysis_options = {
            **YTDLP_OPTIONS,
            "skip_download": True,
        }
        if cookies_from_browser:
            analysis_options["cookiesfrombrowser"] = (cookies_from_browser,)

        with YoutubeDL(analysis_options) as ydl:
            metadata = ydl.extract_info(url, download=False)

        if not metadata:
            raise RuntimeError("Unable to retrieve media information.")

        selected_format = None

        if format_id:
            for item in metadata.get("formats", []):
                if str(item.get("format_id")) == format_id:
                    selected_format = classify_format(item)
                    break

            if not selected_format:
                raise RuntimeError("Selected format was not found.")

        format_selector = build_format_selector(
            mode,
            selected_format,
            quality,
        )

        final_files: list[str] = []

        def progress_hook(data: dict[str, Any]) -> None:
            status = data.get("status")

            if status == "downloading":
                total = (
                    data.get("total_bytes")
                    or data.get("total_bytes_estimate")
                )

                downloaded = data.get("downloaded_bytes", 0)

                percentage = (
                    round(downloaded * 100 / total, 2)
                    if total
                    else None
                )

                emit_progress({
                    "event": "progress",
                    "status": "downloading",
                    "percentage": percentage,
                    "downloaded_bytes": downloaded,
                    "total_bytes": total,
                    "speed": data.get("speed"),
                    "eta": data.get("eta"),
                    "filename": data.get("filename"),
                    "filepath": data.get("filename"),
                })

            elif status == "finished":
                emit_progress({
                    "event": "progress",
                    "status": "processing",
                    "percentage": 100,
                    "filename": data.get("filename"),
                })

        def postprocessor_hook(data: dict[str, Any]) -> None:
            info = data.get("info_dict", {})
            filepath = info.get("filepath")

            if filepath:
                final_files.append(str(filepath))

        output_name = filename_from_template(
            filename_template,
            title=metadata.get("title"),
            site=urlparse(url).hostname,
            media_id=metadata.get("id"),
            url=url,
        )
        output_template = str(destination / f"{output_name}.%(ext)s")

        options: dict[str, Any] = {
            **YTDLP_OPTIONS,
            "format": format_selector,
            "outtmpl": output_template,
            "paths": {
                "home": str(destination),
                "temp": str(temporary_directory),
            },
            "progress_hooks": [progress_hook],
            "postprocessor_hooks": [postprocessor_hook],
            "continuedl": True,
            "retries": 10,
            "fragment_retries": 10,
            "overwrites": False,
            "windowsfilenames": True,
            "restrictfilenames": False,
            "continuedl": True,
            "retries": 20,
            "fragment_retries": 20,
            "concurrent_fragment_downloads": 4,
        }

        if cookies_from_browser:
            options["cookiesfrombrowser"] = (cookies_from_browser,)

        if ffmpeg_location:
            options["ffmpeg_location"] = ffmpeg_location

        if mode == "audio_only":
            options["postprocessors"] = [{
                "key": "FFmpegExtractAudio",
                "preferredcodec": audio_format,
                "preferredquality": audio_bitrate,
            }]

        elif mode == "video_audio":
            options["merge_output_format"] = video_format
            options["postprocessors"] = [{
                "key": "FFmpegVideoRemuxer",
                # yt-dlp's public postprocessor API keeps this historical
                # spelling for compatibility.
                "preferedformat": video_format,
            }]

        emit_progress({
            "event": "started",
            "status": "downloading",
            "title": metadata.get("title"),
            "mode": mode,
        })

        with YoutubeDL(options) as ydl:
            info = ydl.extract_info(
                url,
                download=True,
            )

            prepared_path = Path(
                ydl.prepare_filename(info)
            )

        if not info:
            raise RuntimeError("Download completed without media information.")

        final_path = None

        for candidate in reversed(final_files):
            path = Path(candidate)

            if path.is_file():
                final_path = path
                break

        if final_path is None:
            if prepared_path.is_file():
                final_path = prepared_path
            else:
                possible_files = list(
                    destination.glob(
                        f"{prepared_path.stem}.*"
                    )
                )

                possible_files = [
                    item for item in possible_files
                    if item.is_file()
                    and not item.name.endswith(".part")
                ]

                if possible_files:
                    final_path = max(
                        possible_files,
                        key=lambda item: item.stat().st_mtime,
                    )

        if final_path is None or not final_path.is_file():
            raise RuntimeError("The downloaded file could not be located.")

        result = {
            "ok": True,
            "title": info.get("title"),
            "filepath": str(final_path.resolve()),
            "filename": final_path.name,
            "filesize": final_path.stat().st_size,
            "mode": mode,
            "format": final_path.suffix.lstrip("."),
        }

        emit_progress({
            "event": "completed",
            "status": "completed",
            "percentage": 100,
            "filepath": result["filepath"],
            "filename": result["filename"],
            "filesize": result["filesize"],
        })

        return result

    except Exception as error:
        fallback_errors = [f"yt-dlp: {error}"]

        fallback_downloaders = (
            (("gallery-dl", download_with_gallery_dl),)
            if mode != "audio_only"
            else ()
        )

        for backend, downloader in fallback_downloaders:
            try:
                emit_progress({
                    "event": "progress",
                    "status": "processing",
                    "message": f"yt-dlp failed; trying {backend}.",
                    "extractor": backend,
                })
                result = downloader(url, str(destination), mode)
                result["extractor"] = backend
                emit_progress({
                    "event": "completed",
                    "status": "completed",
                    "percentage": 100,
                    "filepath": result["filepath"],
                    "filename": result["filename"],
                    "filesize": result["filesize"],
                    "extractor": backend,
                })
                return result
            except Exception as fallback_error:
                fallback_errors.append(f"{backend}: {fallback_error}")

        if mode != "audio_only":
            try:
                result = download_with_streamlink(
                    url,
                    str(destination),
                    mode,
                    emit_progress,
                )
                result["extractor"] = "streamlink"
                emit_progress({
                    "event": "completed",
                    "status": "completed",
                    "percentage": 100,
                    "filepath": result["filepath"],
                    "filename": result["filename"],
                    "filesize": result["filesize"],
                    "extractor": "streamlink",
                })
                return result
            except Exception as fallback_error:
                fallback_errors.append(f"streamlink: {fallback_error}")
        else:
            fallback_errors.append("fallback backends do not support audio-only mode")

        error = "\n".join(fallback_errors)
        emit_progress({
            "event": "error",
            "status": "error",
            "message": str(error),
        })

        return {
            "ok": False,
            "error": str(error),
        }


def main() -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(
            encoding="utf-8",
            errors="replace",
        )

    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(
            encoding="utf-8",
            errors="replace",
        )

    parser = argparse.ArgumentParser(
        description="Video Downloader yt-dlp engine",
    )

    subparsers = parser.add_subparsers(
        dest="command",
        required=True,
    )

    analyze_parser = subparsers.add_parser("analyze")
    analyze_parser.add_argument("url")
    analyze_parser.add_argument(
        "--cookies-from-browser",
        choices=["chrome", "edge", "firefox", "brave", "opera", "vivaldi"],
    )

    download_parser = subparsers.add_parser("download")
    download_parser.add_argument("url")
    download_parser.add_argument(
        "--output-dir",
        required=True,
    )
    download_parser.add_argument("--temp-dir")
    download_parser.add_argument(
        "--mode",
        choices=[
            "video_audio",
            "video_only",
            "audio_only",
        ],
        default="video_audio",
    )
    download_parser.add_argument("--format-id")
    download_parser.add_argument(
        "--quality",
        metavar="QUALITY",
        default="best",
    )
    download_parser.add_argument(
        "--video-format",
        choices=["mp4", "mkv"],
        default="mp4",
    )
    download_parser.add_argument(
        "--audio-format",
        choices=["mp3", "m4a"],
        default="mp3",
    )
    download_parser.add_argument(
        "--audio-bitrate",
        choices=["128", "192", "256", "320"],
        default="192",
    )
    download_parser.add_argument("--ffmpeg-location")
    download_parser.add_argument("--filename-template", default="{title}")
    download_parser.add_argument(
        "--cookies-from-browser",
        choices=["chrome", "edge", "firefox", "brave", "opera", "vivaldi"],
    )

    args = parser.parse_args()

    if args.command == "analyze":
        result = run_analysis(args.url, args.cookies_from_browser)
    else:
        result = run_download(
            url=args.url,
            output_dir=args.output_dir,
            mode=args.mode,
            format_id=args.format_id,
            quality=args.quality,
            video_format=args.video_format,
            audio_format=args.audio_format,
            audio_bitrate=args.audio_bitrate,
            ffmpeg_location=args.ffmpeg_location,
            temp_dir=args.temp_dir,
            filename_template=args.filename_template,
            cookies_from_browser=args.cookies_from_browser,
        )

    print(
        json.dumps(
            result,
            ensure_ascii=False,
        )
    )

    if not result.get("ok"):
        sys.exit(1)


if __name__ == "__main__":
    main()
