# -*- mode: python ; coding: utf-8 -*-


a = Analysis(
    ['E:/WWW/downloader/engine/native_host_launcher.py'],
    pathex=[],
    binaries=[],
    datas=[('E:/WWW/downloader/engine/native_host.py', 'engine'), ('E:/WWW/downloader/engine/yt_dlp_service.py', 'engine'), ('E:/WWW/downloader/engine/fallback_downloaders.py', 'engine'), ('E:/WWW/downloader/engine/filename_utils.py', 'engine')],
    hiddenimports=[],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name='VideoDownloaderHostV2',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
