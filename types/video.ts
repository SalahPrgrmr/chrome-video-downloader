export type VideoFormat =
  | 'mp4'
  | 'webm'
  | 'mov'
  | 'm4v'
  | 'm3u8'
  | 'mpd'
  | 'ogg'
  | 'mp3'
  | 'm4a'
  | 'aac'
  | 'wav'
  | 'oga'
  | 'opus'
  | 'unknown';

export type VideoSource =
  | 'video-element'
  | 'audio-element'
  | 'source-element'
  | 'performance'
  | 'mutation';

export interface DetectedVideo {
  id: string;
  url: string;
  pageUrl: string;
  pageTitle: string;
  format: VideoFormat;
  source: VideoSource;
  isBlob: boolean;
  detectedAt: number;
}

export interface VideoDetectedMessage {
  type: 'VIDEO_DETECTED';
  video: DetectedVideo;
}

export interface GetTabVideosMessage {
  type: 'GET_TAB_VIDEOS';
  tabId: number;
}
