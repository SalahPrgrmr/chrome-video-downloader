
import type {
  DetectedVideo,
  VideoFormat,
  VideoSource,
} from '../../types/video';

const VIDEO_EXTENSIONS: Record<string, VideoFormat> = {
  mp4: 'mp4',
  webm: 'webm',
  mov: 'mov',
  m4v: 'm4v',
  m3u8: 'm3u8',
  mpd: 'mpd',
  ogg: 'ogg',
  mp3: 'mp3',
  m4a: 'm4a',
  aac: 'aac',
  wav: 'wav',
  oga: 'oga',
  opus: 'opus',
};

function normalizeMediaUrl(url: string): string {
  const value = url.trim();

  try {
    const parsedUrl = new URL(value, window.location.href);

    if (parsedUrl.protocol === 'blob:') {
      return parsedUrl.href;
    }

    parsedUrl.hash = '';
    return parsedUrl.href;
  } catch {
    return value;
  }
}

export function getVideoFormat(url: string): VideoFormat {
  try {
    const parsedUrl = new URL(url, window.location.href);

    const pathname = parsedUrl.pathname.toLowerCase();
    const filename = pathname.split('/').pop() || '';
    const extension = filename.includes('.')
      ? filename.split('.').pop() || ''
      : '';

    return VIDEO_EXTENSIONS[extension] || 'unknown';
  } catch {
    return 'unknown';
  }
}

export function isVideoUrl(url: string): boolean {
  if (!url) {
    return false;
  }

  const value = url.trim();

  if (
    value.startsWith('data:') ||
    value.startsWith('javascript:')
  ) {
    return false;
  }

  if (value.startsWith('blob:')) {
    return true;
  }

  try {
    const parsedUrl = new URL(value, window.location.href);

    if (
      parsedUrl.protocol !== 'http:' &&
      parsedUrl.protocol !== 'https:'
    ) {
      return false;
    }

    return getVideoFormat(parsedUrl.href) !== 'unknown';
  } catch {
    return false;
  }
}

export function createDetectedVideo(
  url: string,
  source: VideoSource,
): DetectedVideo | null {
  const normalizedUrl = normalizeMediaUrl(url);

  const isMediaElementSource = source === 'video-element' || source === 'audio-element' || source === 'performance';
  if (!isVideoUrl(normalizedUrl) && !isMediaElementSource) {
    return null;
  }

  return {
    id: `media:${normalizedUrl}`,
    url: normalizedUrl,
    pageUrl: window.location.href,
    pageTitle: document.title,
    format: getVideoFormat(normalizedUrl),
    source,
    isBlob: normalizedUrl.startsWith('blob:'),
    detectedAt: Date.now(),
  };
}

function getVideoUrl(element: HTMLVideoElement): string {
  const currentUrl = element.currentSrc || element.src;

  if (currentUrl) {
    return currentUrl;
  }

  const sources = Array.from(
    element.querySelectorAll<HTMLSourceElement>('source[src]'),
  );

  for (const source of sources) {
    const url = source.src || source.getAttribute('src') || '';

    if (url && isVideoUrl(url)) {
      return url;
    }
  }

  return '';
}

function isVisibleVideo(element: HTMLVideoElement): boolean {
  if (!element.isConnected) {
    return false;
  }

  const rect = element.getBoundingClientRect();

  if (rect.width <= 0 || rect.height <= 0) {
    return false;
  }

  const style = window.getComputedStyle(element);

  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.visibility === 'collapse' ||
    Number(style.opacity) === 0
  ) {
    return false;
  }

  return true;
}

function getVideoArea(element: HTMLVideoElement): number {
  const rect = element.getBoundingClientRect();

  return rect.width * rect.height;
}

function getYouTubeVideo(
  elements: HTMLVideoElement[],
): HTMLVideoElement | undefined {
  // استبعاد الفيديوهات غير المتصلة بالصفحة أو غير المرئية
  const visibleVideos = elements.filter(
    (video) => video.isConnected && isVisibleVideo(video),
  );

  // لا توجد فيديوهات مرئية
  if (visibleVideos.length === 0) {
    return undefined;
  }

  // إعطاء الأولوية للفيديو الذي يعمل حاليًا
  const playingVideo = visibleVideos.find(
    (video) => !video.paused && !video.ended,
  );

  if (playingVideo) {
    return playingVideo;
  }

  // ترتيب الفيديوهات حسب المساحة، من الأكبر إلى الأصغر
  const sortedVideos = [...visibleVideos].sort((a, b) => {
    const areaA = a.clientWidth * a.clientHeight;
    const areaB = b.clientWidth * b.clientHeight;

    return areaB - areaA;
  });

  // إرجاع أكبر فيديو، أو undefined إذا لم يوجد
  return sortedVideos.at(0);
}

export function scanVideoElements(): DetectedVideo[] {
  const elements = Array.from(
    document.querySelectorAll<HTMLVideoElement>('video'),
  );

  const hostname = location.hostname.toLowerCase();

  const isYouTube =
    hostname === 'youtube.com' ||
    hostname.endsWith('.youtube.com') ||
    hostname === 'youtu.be';

  const targetVideos = isYouTube
    ? getYouTubeVideo(elements)
    : elements;

  const results: DetectedVideo[] = [];
  const detectedUrls = new Set<string>();

  if (targetVideos) {
  const videos = Array.isArray(targetVideos)
    ? targetVideos
    : [targetVideos];

  for (const element of videos) {
    const mediaUrl = getVideoUrl(element);

    if (!mediaUrl) {
      continue;
    }

    const normalizedUrl = normalizeMediaUrl(mediaUrl);

    if (detectedUrls.has(normalizedUrl)) {
      continue;
    }

    detectedUrls.add(normalizedUrl);

    const detected = createDetectedVideo(
      normalizedUrl,
      'video-element',
    );

    if (detected) {
      results.push(detected);
    }
  }
  }

  for (const element of document.querySelectorAll<HTMLAudioElement>('audio')) {
    const mediaUrl = element.currentSrc || element.src;
    if (!mediaUrl) continue;
    const detected = createDetectedVideo(mediaUrl, 'audio-element');
    if (detected && !detectedUrls.has(detected.url)) {
      detectedUrls.add(detected.url);
      results.push(detected);
    }
  }

  return results;
}

/**
 * لا يتم فحص موارد الشبكة.
 * نحتفظ بالدالة للتوافق مع الملفات القديمة.
 */
export function scanPerformanceResources(): DetectedVideo[] {
  const seen = new Set<string>();
  const results: DetectedVideo[] = [];

  for (const entry of performance.getEntriesByType('resource')) {
    const resource = entry as PerformanceResourceTiming;
    if (!isVideoUrl(resource.name) || seen.has(resource.name)) continue;
    seen.add(resource.name);

    const detected = createDetectedVideo(resource.name, 'performance');
    if (detected) results.push(detected);
  }

  return results;
}
