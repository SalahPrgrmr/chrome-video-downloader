"""Optional download backends used after yt-dlp fails."""

from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlparse

from filename_utils import filename_from_url, unique_output_path


VIDEO_EXTENSIONS = {".mp4", ".m4v", ".mov", ".mkv", ".webm", ".ts"}


def _existing_files(directory: Path) -> set[Path]:
    return {path.absolute() for path in directory.rglob("*") if path.is_file()}


def _result(path: Path, title: str, mode: str) -> dict[str, Any]:
    return {
        "ok": True,
        "title": title,
        "filepath": str(path.absolute()),
        "filename": path.name,
        "filesize": path.stat().st_size,
        "mode": mode,
        "format": path.suffix.lstrip("."),
        "extractor": "fallback",
    }


def _find_video(directory: Path, previous: set[Path]) -> Path | None:
    candidates = [
        path for path in _existing_files(directory) - previous
        if path.suffix.lower() in VIDEO_EXTENSIONS and not path.name.endswith(".part")
    ]
    return max(candidates, key=lambda path: path.stat().st_mtime) if candidates else None


def download_with_gallery_dl(
    url: str,
    output_dir: str,
    mode: str,
) -> dict[str, Any]:
    """Try gallery-dl's social-media extractors for a single post URL."""
    from gallery_dl import config, job

    destination = Path(output_dir).resolve()
    destination.mkdir(parents=True, exist_ok=True)

    # Isolate fallback output so unrelated downloads are never overwritten.
    with tempfile.TemporaryDirectory(prefix=".gallery-dl-", dir=destination) as work_dir:
        work_directory = Path(work_dir)
        config.set(("extractor",), "base-directory", str(work_directory))
        config.set(("extractor",), "directory", [])
        config.set(
            ("extractor",),
            "file-filter",
            "extension.lower() in ('mp4', 'm4v', 'mov', 'mkv', 'webm', 'ts')",
        )

        job.DownloadJob(url).run()
        path = _find_video(work_directory, set())
        if path is None:
            raise RuntimeError("gallery-dl found no downloadable video for this post.")

        target = unique_output_path(
            destination,
            filename_from_url(url, path.stem),
            path.suffix,
        )
        path.rename(target)

    return _result(target, target.stem, mode)


def download_with_streamlink(
    url: str,
    output_dir: str,
    mode: str,
    emit_progress: Callable[[dict[str, Any]], None],
) -> dict[str, Any]:
    """Try Streamlink plugins for live and plugin-backed streaming URLs."""
    from streamlink import Streamlink

    destination = Path(output_dir).resolve()
    destination.mkdir(parents=True, exist_ok=True)

    streams = Streamlink().streams(url)
    stream = streams.get("best")
    if stream is None:
        raise RuntimeError("Streamlink has no compatible stream for this URL.")

    host = urlparse(url).hostname or "video"
    target = unique_output_path(
        destination,
        filename_from_url(url, host),
        ".ts",
    )
    downloaded = 0
    emit_progress({
        "event": "started",
        "status": "downloading",
        "title": host,
        "mode": mode,
        "extractor": "streamlink",
    })

    try:
        with stream.open() as source, target.open("wb") as output:
            while True:
                chunk = source.read(1024 * 1024)
                if not chunk:
                    break
                output.write(chunk)
                downloaded += len(chunk)
                emit_progress({
                    "event": "progress",
                    "status": "downloading",
                    "downloaded_bytes": downloaded,
                    "filename": target.name,
                    "filepath": str(target),
                    "extractor": "streamlink",
                })
    except Exception:
        target.unlink(missing_ok=True)
        raise

    if not target.is_file() or target.stat().st_size == 0:
        target.unlink(missing_ok=True)
        raise RuntimeError("Streamlink returned an empty stream.")

    return _result(target, host, mode)
