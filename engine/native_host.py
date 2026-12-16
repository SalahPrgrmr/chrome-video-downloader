
import ctypes
import json
import os
import struct
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any

HOST_DIR = Path(__file__).resolve().parent
ENGINE_SCRIPT = HOST_DIR / "yt_dlp_service.py"

write_lock = threading.Lock()
process_lock = threading.RLock()

active_processes: dict[str, subprocess.Popen] = {}
paused_processes: set[str] = set()
cancelled_processes: set[str] = set()


def read_exact(stream, size: int) -> bytes:
    data = bytearray()

    while len(data) < size:
        chunk = stream.read(size - len(data))

        if not chunk:
            if not data:
                return b""
            raise EOFError("Incomplete native messaging frame.")

        data.extend(chunk)

    return bytes(data)


def read_message() -> dict[str, Any] | None:
    header = read_exact(sys.stdin.buffer, 4)

    if not header:
        return None

    length = struct.unpack("<I", header)[0]

    if length > 4 * 1024 * 1024:
        raise ValueError("Message exceeds the maximum allowed size.")

    payload = read_exact(sys.stdin.buffer, length)
    message = json.loads(payload.decode("utf-8"))

    if not isinstance(message, dict):
        raise ValueError("Native message must be a JSON object.")

    return message


def send_message(message: dict[str, Any]) -> None:
    payload = json.dumps(
        message,
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode("utf-8")

    with write_lock:
        sys.stdout.buffer.write(struct.pack("<I", len(payload)))
        sys.stdout.buffer.write(payload)
        sys.stdout.buffer.flush()


def send_error(request_id: str, message: str) -> None:
    send_message({
        "id": request_id,
        "event": "error",
        "message": message,
    })


def send_result(
    request_id: str,
    data: dict[str, Any],
    ok: bool = True,
) -> None:
    send_message({
        "id": request_id,
        "event": "result",
        "ok": ok,
        "data": data,
    })


def choose_directory(
    request_id: str,
    payload: dict[str, Any],
) -> None:
    root = None

    try:
        import tkinter as tk
        from tkinter import filedialog

        root = tk.Tk()
        root.withdraw()
        root.attributes("-topmost", True)

        selected = filedialog.askdirectory(
            title=str(
                payload.get(
                    "title",
                    "Choose download folder",
                )
            ),
            mustexist=True,
        )

        if not selected:
            send_result(
                request_id,
                {
                    "ok": False,
                    "cancelled": True,
                },
                False,
            )
            return

        directory = Path(selected).expanduser().resolve()
        directory.mkdir(parents=True, exist_ok=True)

        send_result(
            request_id,
            {
                "ok": True,
                "path": str(directory),
            },
        )

    except Exception as error:
        send_error(request_id, str(error))

    finally:
        if root is not None:
            try:
                root.destroy()
            except Exception:
                pass


def delete_file(
    request_id: str,
    payload: dict[str, Any],
) -> None:
    try:
        raw_path = str(payload.get("filepath", "")).strip()
        raw_directory = str(payload.get("outputDir", "")).strip()

        if not raw_path or not raw_directory:
            raise ValueError(
                "File path or download directory is missing."
            )

        allowed_directory = Path(raw_directory).expanduser().resolve()
        target = Path(raw_path).expanduser().resolve()

        try:
            target.relative_to(allowed_directory)
        except ValueError:
            raise PermissionError(
                "The requested file is outside the download directory."
            )

        candidates = [
            target,
            target.with_name(target.name + ".part"),
            target.with_name(target.name + ".ytdl"),
            *target.parent.glob(target.name + ".part-Frag*"),
        ]
        deleted = False
        for candidate in candidates:
            if candidate.is_file():
                candidate.unlink()
                deleted = True

        send_result(
            request_id,
            {
                "ok": True,
                "deleted": deleted,
            },
        )

    except Exception as error:
        send_result(
            request_id,
            {
                "ok": False,
                "error": str(error),
            },
            False,
        )


def suspend_process(process: subprocess.Popen) -> None:
    if os.name != "nt":
        raise OSError(
            "Pause and resume are currently supported on Windows only."
        )

    if process.poll() is not None:
        raise RuntimeError(
            "The download process has already ended."
        )

    PROCESS_SUSPEND_RESUME = 0x0800

    kernel32 = ctypes.WinDLL(
        "kernel32",
        use_last_error=True,
    )
    ntdll = ctypes.WinDLL("ntdll")

    kernel32.OpenProcess.argtypes = [
        ctypes.c_ulong,
        ctypes.c_int,
        ctypes.c_ulong,
    ]
    kernel32.OpenProcess.restype = ctypes.c_void_p
    kernel32.CloseHandle.argtypes = [ctypes.c_void_p]

    handle = kernel32.OpenProcess(
        PROCESS_SUSPEND_RESUME,
        False,
        process.pid,
    )

    if not handle:
        raise ctypes.WinError(ctypes.get_last_error())

    try:
        ntdll.NtSuspendProcess.argtypes = [ctypes.c_void_p]
        ntdll.NtSuspendProcess.restype = ctypes.c_long

        status = ntdll.NtSuspendProcess(handle)

        if status != 0:
            raise OSError(
                f"Unable to pause process. NTSTATUS: {status}"
            )

    finally:
        kernel32.CloseHandle(handle)


def resume_process(process: subprocess.Popen) -> None:
    if os.name != "nt":
        raise OSError(
            "Pause and resume are currently supported on Windows only."
        )

    if process.poll() is not None:
        raise RuntimeError(
            "The download process has already ended."
        )

    PROCESS_SUSPEND_RESUME = 0x0800

    kernel32 = ctypes.WinDLL(
        "kernel32",
        use_last_error=True,
    )
    ntdll = ctypes.WinDLL("ntdll")

    kernel32.OpenProcess.argtypes = [
        ctypes.c_ulong,
        ctypes.c_int,
        ctypes.c_ulong,
    ]
    kernel32.OpenProcess.restype = ctypes.c_void_p
    kernel32.CloseHandle.argtypes = [ctypes.c_void_p]

    handle = kernel32.OpenProcess(
        PROCESS_SUSPEND_RESUME,
        False,
        process.pid,
    )

    if not handle:
        raise ctypes.WinError(ctypes.get_last_error())

    try:
        ntdll.NtResumeProcess.argtypes = [ctypes.c_void_p]
        ntdll.NtResumeProcess.restype = ctypes.c_long

        status = ntdll.NtResumeProcess(handle)

        if status != 0:
            raise OSError(
                f"Unable to resume process. NTSTATUS: {status}"
            )

    finally:
        kernel32.CloseHandle(handle)


def terminate_process(process: subprocess.Popen) -> None:
    if process.poll() is not None:
        return

    if os.name == "nt":
        subprocess.run(
            [
                "taskkill",
                "/PID",
                str(process.pid),
                "/T",
                "/F",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
    else:
        process.terminate()

    try:
        process.wait(timeout=10)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait(timeout=5)


def handle_process_control(
    request_id: str,
    action: str,
    payload: dict[str, Any],
) -> None:
    target_id = str(
        payload.get("requestId", "")
    ).strip()

    if not target_id:
        send_error(
            request_id,
            "A download request ID is required.",
        )
        return

    with process_lock:
        process = active_processes.get(target_id)

    if not process or process.poll() is not None:
        send_error(
            request_id,
            "The download is no longer active.",
        )
        return

    try:
        if action == "pause":
            suspend_process(process)

            with process_lock:
                paused_processes.add(target_id)

            send_message({
                "id": request_id,
                "event": "control_result",
                "ok": True,
                "action": "pause",
                "requestId": target_id,
            })
            return

        if action == "resume":
            resume_process(process)

            with process_lock:
                paused_processes.discard(target_id)

            send_message({
                "id": request_id,
                "event": "control_result",
                "ok": True,
                "action": "resume",
                "requestId": target_id,
            })
            return

        if action == "cancel":
            # نسجل الإلغاء أولاً حتى لا تسبقنا نتيجة العملية.
            with process_lock:
                cancelled_processes.add(target_id)
                paused_processes.discard(target_id)

            terminate_process(process)

            send_message({
                "id": request_id,
                "event": "control_result",
                "ok": True,
                "action": "cancel",
                "requestId": target_id,
            })
            return

        send_error(
            request_id,
            "Unsupported control action.",
        )

    except Exception as error:
        send_error(request_id, str(error))


def build_command(
    action: str,
    payload: dict[str, Any],
) -> list[str]:
    if not ENGINE_SCRIPT.is_file():
        raise FileNotFoundError(
            f"Engine script not found: {ENGINE_SCRIPT}"
        )

    url = str(payload.get("url", "")).strip()

    if not url.startswith(("http://", "https://")):
        raise ValueError(
            "A valid HTTP or HTTPS URL is required."
        )

    command = [
        sys.executable,
        "-u",
        str(ENGINE_SCRIPT),
    ]

    if action == "analyze":
        cookies_browser = str(payload.get("cookiesFromBrowser", "")).strip()
        result = command + ["analyze", url]
        if cookies_browser:
            result.extend(["--cookies-from-browser", cookies_browser])
        return result

    if action != "download":
        raise ValueError(
            f"Unsupported action: {action}"
        )

    output_dir = str(
        payload.get("outputDir", "")
    ).strip()

    if not output_dir:
        raise ValueError(
            "A download directory must be selected."
        )

    destination = Path(
        output_dir
    ).expanduser().resolve()

    destination.mkdir(
        parents=True,
        exist_ok=True,
    )

    mode = str(
        payload.get("mode", "video_audio")
    )

    if mode not in (
        "video_audio",
        "video_only",
        "audio_only",
    ):
        raise ValueError(
            "Unsupported download mode."
        )

    command += [
        "download",
        url,
        "--output-dir",
        str(destination),
        "--mode",
        mode,
    ]

    options = [
        ("formatId", "--format-id"),
        ("quality", "--quality"),
        ("videoFormat", "--video-format"),
        ("audioFormat", "--audio-format"),
        ("audioBitrate", "--audio-bitrate"),
        ("ffmpegLocation", "--ffmpeg-location"),
        ("tempPath", "--temp-dir"),
        ("filenameTemplate", "--filename-template"),
        ("cookiesFromBrowser", "--cookies-from-browser"),
    ]

    for key, argument in options:
        value = payload.get(key)

        if value is not None and str(value).strip():
            command.extend([
                argument,
                str(value),
            ])

    return command


def read_progress(
    request_id: str,
    stream,
) -> None:
    for raw_line in iter(stream.readline, b""):
        line = raw_line.decode(
            "utf-8",
            errors="replace",
        ).strip()

        if not line:
            continue

        try:
            event = json.loads(line)
        except json.JSONDecodeError:
            continue

        if isinstance(event, dict):
            send_message({
                **event,
                "id": request_id,
            })


def run_request(
    request_id: str,
    action: str,
    payload: dict[str, Any],
) -> None:
    process = None

    try:
        command = build_command(
            action,
            payload,
        )

        environment = os.environ.copy()
        environment["PYTHONIOENCODING"] = "utf-8"

        process = subprocess.Popen(
            command,
            cwd=str(HOST_DIR.parent),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            env=environment,
            creationflags=(
                subprocess.CREATE_NO_WINDOW
                if os.name == "nt"
                else 0
            ),
        )

        with process_lock:
            active_processes[request_id] = process

        stderr_thread = threading.Thread(
            target=read_progress,
            args=(request_id, process.stderr),
            daemon=True,
        )
        stderr_thread.start()

        stdout_data = process.stdout.read()
        exit_code = process.wait()

        stderr_thread.join()

        output = stdout_data.decode(
            "utf-8",
            errors="replace",
        ).strip()

        try:
            result = json.loads(output) if output else {}
        except json.JSONDecodeError:
            result = {
                "ok": False,
                "error": "Engine returned invalid JSON.",
            }

        # هذا هو مكان فحص الإلغاء الذي سألت عنه.
        # يأتي بعد انتهاء العملية وقراءة النتيجة،
        # وقبل إرسال نتيجة التنزيل العادية.
        with process_lock:
            was_cancelled = (
                request_id in cancelled_processes
            )
            cancelled_processes.discard(request_id)

        if was_cancelled:
            send_message({
                "id": request_id,
                "event": "cancelled",
                "status": "cancelled",
            })
            return

        if exit_code != 0 or not result.get("ok"):
            send_message({
                "id": request_id,
                "event": "result",
                "ok": False,
                "data": result,
            })
        else:
            send_message({
                "id": request_id,
                "event": "result",
                "ok": True,
                "data": result,
            })

    except Exception as error:
        with process_lock:
            was_cancelled = (
                request_id in cancelled_processes
            )
            cancelled_processes.discard(request_id)

        if was_cancelled:
            send_message({
                "id": request_id,
                "event": "cancelled",
                "status": "cancelled",
            })
        else:
            send_error(request_id, str(error))

    finally:
        with process_lock:
            active_processes.pop(request_id, None)
            paused_processes.discard(request_id)
            cancelled_processes.discard(request_id)


def main() -> None:
    if not ENGINE_SCRIPT.is_file():
        return

    while True:
        try:
            message = read_message()

            if message is None:
                break

            request_id = str(
                message.get("id", "")
            ).strip()

            action = str(
                message.get("action", "")
            ).strip()

            payload = message.get("payload", {})

            if not request_id:
                continue

            if not isinstance(payload, dict):
                send_error(
                    request_id,
                    "payload must be an object.",
                )
                continue

            if action in (
                "pause",
                "resume",
                "cancel",
            ):
                handle_process_control(
                    request_id,
                    action,
                    payload,
                )
                continue

            if action == "choose_directory":
                choose_directory(
                    request_id,
                    payload,
                )
                continue

            if action == "delete_file":
                delete_file(
                    request_id,
                    payload,
                )
                continue

            if action not in (
                "analyze",
                "download",
            ):
                send_error(
                    request_id,
                    "Unsupported action.",
                )
                continue

            thread = threading.Thread(
                target=run_request,
                args=(
                    request_id,
                    action,
                    payload,
                ),
                daemon=True,
            )
            thread.start()

        except (
            EOFError,
            BrokenPipeError,
        ):
            break

        except Exception as error:
            try:
                send_error(
                    "host",
                    str(error),
                )
            except Exception:
                break

    with process_lock:
        processes = list(
            active_processes.values()
        )

    for process in processes:
        try:
            terminate_process(process)
        except Exception:
            pass


if __name__ == "__main__":
    main()
