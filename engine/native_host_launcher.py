
import os
import shutil
import subprocess
import sys
from pathlib import Path


def find_python() -> str | None:
    configured = os.environ.get("VIDEO_DOWNLOADER_PYTHON", "").strip()

    if configured and Path(configured).is_file():
        return configured

    if getattr(sys, "frozen", False):
        executable_dir = Path(sys.executable).resolve().parent
        project_roots = [executable_dir.parent, executable_dir]
    else:
        project_roots = [Path(__file__).resolve().parent.parent]

    local_candidates = [
        root / ".venv-build" / ("Scripts" if os.name == "nt" else "bin") / (
            "python.exe" if os.name == "nt" else "python"
        )
        for root in project_roots
    ]
    path_candidates = [
        shutil.which("python"),
        shutil.which("python3"),
    ]
    candidates = [
        str(path)
        for path in (*local_candidates, *path_candidates)
        if path and Path(path).is_file()
    ]

    # Prefer an environment that actually has the primary and fallback engines.
    import_check = (
        "import yt_dlp, gallery_dl, streamlink"
    )
    for candidate in candidates:
        try:
            result = subprocess.run(
                [candidate, "-c", import_check],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=10,
                check=False,
                creationflags=(
                    subprocess.CREATE_NO_WINDOW
                    if os.name == "nt"
                    else 0
                ),
            )
            if result.returncode == 0:
                return candidate
        except (OSError, subprocess.TimeoutExpired):
            continue

    return candidates[0] if candidates else None


def main() -> int:
    if getattr(sys, "frozen", False):
        base_dir = Path(sys.executable).resolve().parent
        bundled_dir = Path(
            getattr(sys, "_MEIPASS", base_dir)
        )

        possible_host = [
            bundled_dir / "engine" / "native_host.py",
            base_dir / "engine" / "native_host.py",
            base_dir / "native_host.py",
        ]

        host_script = next(
            (path for path in possible_host if path.is_file()),
            None,
        )
    else:
        host_script = Path(__file__).resolve().with_name(
            "native_host.py"
        )

    if host_script is None or not host_script.is_file():
        print(
            "Native messaging host script was not found.",
            file=sys.stderr,
        )
        return 1

    python_exe = find_python()

    if not python_exe:
        print(
            "Python 3 was not found. Install Python or set "
            "VIDEO_DOWNLOADER_PYTHON.",
            file=sys.stderr,
        )
        return 1

    try:
        return subprocess.call(
            [
                python_exe,
                "-u",
                str(host_script),
            ],
            stdin=sys.stdin,
            stdout=sys.stdout,
            stderr=sys.stderr,
        )
    except Exception as error:
        print(
            f"Unable to start native messaging host: {error}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
