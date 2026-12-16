"""Cross-platform output filename helpers shared by all extractors."""

from __future__ import annotations

import re
import unicodedata
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse


WINDOWS_RESERVED_NAMES = {
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{number}" for number in range(1, 10)),
    *(f"LPT{number}" for number in range(1, 10)),
}


def safe_filename_component(value: str, fallback: str = "video") -> str:
    """Return a portable filename stem safe for Windows and common filesystems."""
    value = unicodedata.normalize("NFKC", unquote(value)).strip()
    # Windows rejects these characters and control characters; replace them
    # before the name reaches yt-dlp/FFmpeg so every backend behaves alike.
    value = re.sub(r'[<>:"/\\|?*\x00-\x1f\x7f]', "_", value)
    value = re.sub(r"\s+", "-", value)
    value = re.sub(r"[. ]+$", "", value)
    value = re.sub(r"[-_]{2,}", "-", value)
    # At most 120 code points: even astral Unicode characters fit Windows limits.
    value = value.strip(" .-_")[:120].rstrip(" .")

    if not value or value in {".", ".."}:
        value = fallback

    if value.split(".", 1)[0].upper() in WINDOWS_RESERVED_NAMES:
        value = f"_{value}"

    return value or "video"


def filename_from_template(
    template: str | None,
    *,
    title: str | None,
    site: str | None = None,
    media_id: str | None = None,
    url: str = "",
) -> str:
    """Expand the user template and always return a safe filename stem."""
    fallback = filename_from_url(url, title)
    raw_template = (template or "{title}").strip() or "{title}"
    values = {
        "title": title or fallback,
        "site": site or (urlparse(url).hostname or "video"),
        "id": media_id or "",
        "date": date.today().isoformat(),
    }
    try:
        rendered = raw_template.format_map(values)
    except (KeyError, ValueError):
        rendered = values["title"]
    return safe_filename_component(rendered, fallback)


def filename_from_url(url: str, title: str | None = None) -> str:
    """Prefer a media slug/ID from the URL, then use a sanitized title."""
    parsed = urlparse(url)
    segments = [unquote(segment) for segment in parsed.path.split("/") if segment]
    query = parse_qs(parsed.query)

    candidate = next((
        query[key][0]
        for key in ("v", "video_id", "item_id", "id")
        if query.get(key) and query[key][0].strip()
    ), None)

    if candidate is None:
        # Covers common routes such as /reel/<id>, /status/<id>/video/1,
        # Instagram /p/<shortcode>, and TikTok /video/<id>.
        for marker in ("status", "reel", "reels", "p", "video", "videos", "clip"):
            for index, segment in enumerate(segments[:-1]):
                if segment.lower() == marker:
                    candidate = segments[index + 1]
                    break
            if candidate:
                break

    if candidate is None and segments:
        candidate = segments[-1]
        if "." in candidate:
            candidate = candidate.rsplit(".", 1)[0]

    if not candidate or candidate.lower() in {
        "watch", "video", "videos", "reel", "reels", "status", "embed",
    }:
        candidate = title or parsed.hostname or "video"

    return safe_filename_component(
        candidate,
        safe_filename_component(title or "video"),
    )


def unique_output_path(directory: Path, stem: str, suffix: str) -> Path:
    """Choose a path without overwriting an existing download."""
    stem = safe_filename_component(stem)
    candidate = directory / f"{stem}{suffix}"
    counter = 2

    while candidate.exists():
        candidate = directory / f"{stem}-{counter}{suffix}"
        counter += 1

    return candidate
