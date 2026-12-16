
export type DownloadFormat = 'mp4' | 'mkv' | 'mp3' | 'm4a';

export type VideoQuality =
  | 'best'
  | '4320'
  | '2160'
  | '1440'
  | '1080'
  | '720'
  | '480'
  | '360';

export type AudioQuality =
  | 'best'
  | '320'
  | '256'
  | '192'
  | '128';

export interface DownloaderSettings {
  videoFormat: 'mp4' | 'mkv';
  audioFormat: 'mp3' | 'm4a';
  videoQuality: VideoQuality;
  audioQuality: AudioQuality;
  audioBitrate: '320' | '256' | '192' | '128';
  downloadMode: 'video_audio' | 'video_only' | 'audio_only';

  downloadPath: string;
  audioPath: string;
  tempPath: string;

  organizeBySite: boolean;
  organizeByDate: boolean;
  filenameTemplate: string;
  overwriteFiles: boolean;

  concurrentDownloads: number;
  retryCount: number;
  timeoutSeconds: number;
  resumeDownloads: boolean;
  parallelFragments: number;

  notifications: boolean;
  saveSubtitles: boolean;
  embedSubtitles: boolean;
  mergeStreams: boolean;

  useFFmpeg: boolean;
  ffmpegPath: string;
  ffprobePath: string;
  cookiesFromBrowser: '' | 'chrome' | 'edge' | 'firefox' | 'brave' | 'opera' | 'vivaldi';

  detectDirectFiles: boolean;
  detectHLS: boolean;
  detectDASH: boolean;
  detectAudio: boolean;
  detectDynamicSources: boolean;
  autoScan: boolean;
  removeDuplicates: boolean;

  language: 'ar' | 'en';
  theme: 'dark' | 'light' | 'system';
}

export const DEFAULT_SETTINGS: DownloaderSettings = {
  videoFormat: 'mp4',
  audioFormat: 'mp3',
  videoQuality: 'best',
  audioQuality: 'best',
  audioBitrate: '192',
  downloadMode: 'video_audio',

  // يختار المستخدم المجلد الفعلي عند أول تنزيل.
  downloadPath: '',
  audioPath: '',
  tempPath: '',

  organizeBySite: false,
  organizeByDate: false,
  filenameTemplate: '{title}',
  overwriteFiles: false,

  concurrentDownloads: 2,
  retryCount: 3,
  timeoutSeconds: 60,
  resumeDownloads: true,
  parallelFragments: 4,

  notifications: true,
  saveSubtitles: false,
  embedSubtitles: false,
  mergeStreams: true,

  useFFmpeg: true,
  ffmpegPath: '',
  ffprobePath: '',
  cookiesFromBrowser: '',

  detectDirectFiles: true,
  detectHLS: true,
  detectDASH: true,
  detectAudio: false,
  detectDynamicSources: true,
  autoScan: true,
  removeDuplicates: true,

  language: 'ar',
  theme: 'dark',
};
