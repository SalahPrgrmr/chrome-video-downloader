import { defineContentScript } from '#imports';

import {
  scanPerformanceResources,
  scanVideoElements,
} from '../services/detector/video-detector';

import type { DetectedVideo } from '../types/video';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',

  main() {
    const detected = new Map<string, string>();

    let scanTimer: ReturnType<typeof setTimeout> | undefined;

    function sendVideo(video: DetectedVideo) {
      const previousUrl = detected.get(video.id);

      if (previousUrl === video.url) {
        return;
      }

      detected.set(video.id, video.url);

      browser.runtime.sendMessage({
        type: 'VIDEO_DETECTED',
        video,
      }).catch(() => undefined);
    }

    function scanPage() {
      const videos = [
        ...scanVideoElements(),
        ...scanPerformanceResources(),
      ];

      for (const video of videos) {
        sendVideo(video);
      }
    }

    function scheduleScan(delay = 250) {
      if (scanTimer) {
        clearTimeout(scanTimer);
      }

      scanTimer = setTimeout(() => {
        scanPage();
      }, delay);
    }

    function scanElement(element: Element) {
      if (
        element instanceof HTMLVideoElement ||
        element instanceof HTMLAudioElement ||
        element.querySelector('video, audio')
      ) {
        scheduleScan();
      }
    }

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach((node) => {
            if (node instanceof Element) {
              scanElement(node);
            }
          });
        }

        if (
          mutation.type === 'attributes' &&
          (mutation.target instanceof HTMLVideoElement ||
            mutation.target instanceof HTMLAudioElement)
        ) {
          scheduleScan();
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    });

    if ('PerformanceObserver' in window) {
      try {
        const resourceObserver = new PerformanceObserver(() => scheduleScan(150));
        resourceObserver.observe({ type: 'resource', buffered: true });
      } catch {
        // بعض المتصفحات لا تدعم مراقبة موارد الأداء.
      }
    }

    const mediaEvents = [
      'loadedmetadata',
      'loadeddata',
      'canplay',
      'play',
      'playing',
      'emptied',
    ];

    for (const eventName of mediaEvents) {
      document.addEventListener(
        eventName,
        (event) => {
          if (event.target instanceof HTMLMediaElement) {
            scheduleScan(100);
          }
        },
        true,
      );
    }

    // YouTube يستخدم التنقل الداخلي دون إعادة تحميل الصفحة.
    window.addEventListener('yt-navigate-finish', () => {
      detected.clear();
      scheduleScan(500);
    });

    window.addEventListener('popstate', () => {
      scheduleScan(500);
    });

    // إعادة الفحص عند العودة إلى التبويب.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        scheduleScan(200);
      }
    });

    scanPage();
  },
});
