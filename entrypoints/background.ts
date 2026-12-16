
import { defineBackground } from '#imports';
import type { DetectedVideo } from '../types/video';

const STORAGE_PREFIX = 'detected-videos-';
const DETECTED_HISTORY_KEY = 'video-downloader-detected-media-history';
const HISTORY_KEY = 'video-downloader-download-history';
const SETTINGS_KEY = 'downloader-settings';
const PAGE_ANALYSIS_KEY = 'video-downloader-last-page-analysis';
const NATIVE_HOST = 'com.programmingsolutions.video_downloader';
//const MAX_HISTORY = 200;

type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'processing'
  | 'paused'
  | 'completed'
  | 'cancelled'
  | 'error';

type DownloadRecord = {
  id: string;
  source: 'engine';
  url: string;
  title: string;
  outputDir?: string;
  filename?: string;
  filepath?: string;
  mode?: string;
  quality?: string;
  formatId?: string;
  videoFormat?: string;
  audioFormat?: string;
  audioBitrate?: string;
  tempPath?: string;
  status: DownloadStatus;
  percentage: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speed?: number;
  eta?: number;
  error?: string;
  createdAt: number;
  updatedAt: number;
};

type NativeMessage = {
  id?: string;
  event?: string;
  action?: string;
  ok?: boolean;
  data?: any;
  message?: string;
  requestId?: string;
  percentage?: number;
  downloaded_bytes?: number;
  total_bytes?: number;
  speed?: number;
  eta?: number;
  filename?: string;
  filepath?: string;
  status?: string;
  [key: string]: any;
};

type ExtensionMessage = {
  type?: string;
  video?: DetectedVideo;
  tabId?: number;
  url?: string;
  payload?: Record<string, unknown>;
};

type ActiveJob = {
  port: ReturnType<typeof browser.runtime.connectNative>;
  historyId: string;
};

const activeJobs = new Map<string, ActiveJob>();

let requestCounter = 0;

function createId(prefix = 'vd'): string {
  requestCounter += 1;
  return `${prefix}-${Date.now()}-${requestCounter}`;
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

async function readHistory(): Promise<DownloadRecord[]> {
  const stored = await browser.storage.local.get(HISTORY_KEY);

  return (
    (stored[HISTORY_KEY] as DownloadRecord[] | undefined) || []
  );
}

async function saveHistory(records: DownloadRecord[]): Promise<void> {
  await browser.storage.local.set({
    [HISTORY_KEY]: records.sort(
      (a, b) => b.createdAt - a.createdAt,
    ),
  });
}

async function addHistory(record: DownloadRecord): Promise<void> {
  const records = await readHistory();

  records.unshift(record);

  await saveHistory(records);
}

async function updateHistory(
  id: string,
  changes: Partial<DownloadRecord>,
): Promise<void> {
  const records = await readHistory();
  const index = records.findIndex((item) => item.id === id);

  if (index < 0) return;

  const record = records[index];

  if (record) {
    records[index] = {
      ...record,
      ...changes,
      id: record.id,
      updatedAt: Date.now(),
    };
  }

  await saveHistory(records);
}

async function removeHistory(id: string): Promise<void> {
  const records = await readHistory();

  await saveHistory(
    records.filter((item) => item.id !== id),
  );
}

async function getSettings(): Promise<Record<string, any>> {
  const stored = await browser.storage.local.get(SETTINGS_KEY);

  return (
    (stored[SETTINGS_KEY] as Record<string, any> | undefined) || {}
  );
}

async function savePageAnalysis(url: string, entry: Record<string, unknown>): Promise<void> {
  const stored = await browser.storage.local.get(PAGE_ANALYSIS_KEY);
  const existing = stored[PAGE_ANALYSIS_KEY];
  const analyses = existing && typeof existing === 'object' && !Array.isArray(existing)
    ? existing as Record<string, { updatedAt?: number }>
    : {};
  analyses[url] = { ...entry, updatedAt: Date.now() };

  const retained = Object.entries(analyses)
    .sort(([, a], [, b]) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 20);
  await browser.storage.local.set({ [PAGE_ANALYSIS_KEY]: Object.fromEntries(retained) });
}

function connectNative() {
  return browser.runtime.connectNative(NATIVE_HOST);
}

function sendNative(
  port: ReturnType<typeof browser.runtime.connectNative>,
  action: string,
  payload: Record<string, unknown>,
  id = createId(),
): string {
  port.postMessage({
    id,
    action,
    payload,
  });

  return id;
}

function requestNative(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<any> {
  return new Promise((resolve, reject) => {
    let port: ReturnType<typeof browser.runtime.connectNative>;

    try {
      port = connectNative();
    } catch {
      reject(new Error('تعذر الاتصال بمحرك التنزيل.'));
      return;
    }

    const id = createId('request');
    let settled = false;

    const timeout = setTimeout(() => {
      finish(new Error('انتهت مهلة تنفيذ الطلب.'));
    }, action === 'analyze' ? 180_000 : 60_000);

    function finish(error?: Error, result?: any) {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);

      try {
        port.disconnect();
      } catch {
        // الاتصال قد يكون انتهى بالفعل.
      }

      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    }

    port.onMessage.addListener((message: NativeMessage) => {
      if (message.id !== id) return;

      if (message.event === 'result') {
        if (!message.ok || !message.data?.ok) {
          finish(
            new Error(
              message.data?.error || 'تعذر تنفيذ الطلب.',
            ),
          );
          return;
        }

        finish(undefined, message.data);
        return;
      }

      if (message.event === 'error') {
        finish(
          new Error(message.message || 'تعذر تنفيذ الطلب.'),
        );
      }
    });

    port.onDisconnect.addListener(() => {
      if (settled) return;

      finish(
        new Error('انقطع الاتصال بمحرك التنزيل.'),
      );
    });

    try {
      port.postMessage({
        id,
        action,
        payload,
      });
    } catch {
      finish(new Error('تعذر إرسال الطلب إلى المحرك.'));
    }
  });
}

async function startEngineDownload(
  payload: Record<string, unknown>,
) {
  const url = String(payload.url || '').trim();

  if (!isHttpUrl(url)) {
    throw new Error('رابط التنزيل غير صالح.');
  }

  const settings = await getSettings();

  let outputDir = String(
    payload.outputDir || settings.downloadPath || '',
  ).trim();

  // إذا لم يتم اختيار مجلد فعلي، نطلب من المحرك اختياره.
  if (!outputDir || !/^[a-zA-Z]:[\\/]/.test(outputDir)) {
    const selected = await requestNative('choose_directory', {
      title: 'اختر مجلد حفظ الفيديوهات',
    });

    if (!selected?.path) {
      throw new Error('لم يتم اختيار مجلد التنزيل.');
    }

    outputDir = selected.path;

    await browser.storage.local.set({
      [SETTINGS_KEY]: {
        ...settings,
        downloadPath: outputDir,
      },
    });
  }

  const id = createId('engine');

  const record: DownloadRecord = {
    id,
    source: 'engine',
    url,
    title: String(payload.title || 'تنزيل جديد'),
    outputDir,
    mode: String(payload.mode || settings.downloadMode || 'video_audio'),
    quality: String(payload.quality || settings.videoQuality || 'best'),
    formatId: String(payload.formatId || ''),
    videoFormat: String(payload.videoFormat || settings.videoFormat || 'mp4'),
    audioFormat: String(payload.audioFormat || settings.audioFormat || 'mp3'),
    audioBitrate: String(payload.audioBitrate || settings.audioBitrate || '192'),
    tempPath: String(payload.tempPath || settings.tempPath || ''),
    status: 'queued',
    percentage: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  await addHistory(record);

  let port: ReturnType<typeof browser.runtime.connectNative>;

  try {
    port = connectNative();
  } catch {
    await updateHistory(id, {
      status: 'error',
      error: 'تعذر الاتصال بمحرك التنزيل.',
    });

    throw new Error('تعذر الاتصال بمحرك التنزيل.');
  }

  const job: ActiveJob = {
    port,
    historyId: id,
  };

  activeJobs.set(id, job);

  port.onMessage.addListener((message: NativeMessage) => {
    if (message.id !== id) return;
      if (message.event === 'cancelled') {
      activeJobs.delete(id);

      void updateHistory(id, {
        status: 'cancelled',
        error: undefined,
      });

      try {
        port.disconnect();
      } catch {
        // انتهى الاتصال بالفعل.
      }

      return;
    }

    if (
      message.event === 'progress' ||
      message.event === 'started' ||
      message.event === 'completed'
    ) {
      const percentage =
        typeof message.percentage === 'number'
          ? Math.max(0, Math.min(100, message.percentage))
          : undefined;

      const status: DownloadStatus =
        message.event === 'completed'
          ? 'completed'
          : message.status === 'processing'
            ? 'processing'
            : message.status === 'paused'
              ? 'paused'
              : 'downloading';

      void updateHistory(id, {
        status,
        percentage:
          status === 'completed' ? 100 : percentage,
        downloadedBytes: message.downloaded_bytes,
        totalBytes: message.total_bytes,
        speed: message.speed,
        eta: message.eta,
        filename: message.filename,
        filepath: message.filepath,
      });

      return;
    }

    if (message.event === 'result') {
      if (message.ok && message.data?.ok) {
        void updateHistory(id, {
          status: 'completed',
          percentage: 100,
          filename: message.data.filename,
          filepath: message.data.filepath,
        });
      } else {
        void updateHistory(id, {
          status: 'error',
          error: message.data?.error || 'فشل التنزيل.',
        });
      }

      activeJobs.delete(id);

      try {
        port.disconnect();
      } catch {
        // انتهى الاتصال.
      }

      return;
    }

    if (message.event === 'error') {
      void updateHistory(id, {
        status: 'error',
        error: message.message || 'فشل التنزيل.',
      });

      activeJobs.delete(id);

      try {
        port.disconnect();
      } catch {
        // انتهى الاتصال.
      }
    }
  });

  port.onDisconnect.addListener(() => {
    if (!activeJobs.has(id)) return;

    activeJobs.delete(id);

    void updateHistory(id, {
      status: 'error',
      error: 'انقطع اتصال محرك التنزيل.',
    });
  });

  try {
    port.postMessage({
      id,
      action: 'download',
      payload: {
        ...settings,
        ...payload,
        url,
        outputDir,
      },
    });
  } catch {
    activeJobs.delete(id);

    try {
      port.disconnect();
    } catch {
      // انتهى الاتصال.
    }

    await updateHistory(id, {
      status: 'error',
      error: 'تعذر بدء التنزيل.',
    });

    throw new Error('تعذر بدء التنزيل.');
  }

  return {
    success: true,
    id,
  };
}

async function controlEngineDownload(
  id: string,
  action: 'pause' | 'resume' | 'cancel',
) {
  const job = activeJobs.get(id);

  if (!job) {
    throw new Error('التنزيل غير نشط.');
  }

  const commandId = createId('control');

  job.port.postMessage({
    id: commandId,
    action,
    payload: {
      requestId: id,
    },
  });

  if (action === 'pause') {
    await updateHistory(id, {
      status: 'paused',
    });
  }

  if (action === 'resume') {
    await updateHistory(id, {
      status: 'downloading',
    });
  }

  if (action === 'cancel') {
    await updateHistory(id, {
      status: 'cancelled',
    });
  }

  return { success: true };
}

async function deleteEngineDownload(id: string) {
  const records = await readHistory();
  const record = records.find((item) => item.id === id);

  if (!record) {
    throw new Error('سجل التنزيل غير موجود.');
  }

  const activeJob = activeJobs.get(id);

  if (activeJob) {
    try {
      activeJob.port.postMessage({
        id: createId('control'),
        action: 'cancel',
        payload: { requestId: id },
      });
    } catch {
      // نحذف السجل حتى لو انتهى اتصال المحرك بالتزامن.
    }
  }

  if (record.filepath && record.outputDir) {
    await requestNative('delete_file', {
      filepath: record.filepath,
      outputDir: record.outputDir,
    });
  }

  await removeHistory(id);

  return { success: true };
}

async function retryEngineDownload(id: string) {
  const record = (await readHistory()).find((item) => item.id === id);
  if (!record || record.source !== 'engine' || !['error', 'cancelled'].includes(record.status)) {
    throw new Error('لا يمكن إعادة محاولة هذا التنزيل الآن.');
  }

  return startEngineDownload({ ...record });
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener(
    async (message: ExtensionMessage, sender) => {
      if (!message || typeof message !== 'object') {
        return;
      }

      if (
        message.type === 'VIDEO_DETECTED' &&
        message.video &&
        sender.tab?.id !== undefined
      ) {
        const tabId = sender.tab.id;
        const key = `${STORAGE_PREFIX}${tabId}`;

        const stored = await browser.storage.local.get(key);

        const videos = (
          stored[key] as DetectedVideo[] | undefined
        ) || [];

        const existing = videos.findIndex(
          (item) => item.id === message.video!.id,
        );

        if (existing >= 0) {
          videos[existing] = message.video;
        } else {
          videos.push(message.video);
        }

        await browser.storage.local.set({
          [key]: videos.slice(-30),
        });

        const historyStored = await browser.storage.local.get(DETECTED_HISTORY_KEY);
        const detectedHistory = (
          historyStored[DETECTED_HISTORY_KEY] as DetectedVideo[] | undefined
        ) || [];
        const historyIndex = detectedHistory.findIndex(
          (item) => item.id === message.video!.id,
        );
        if (historyIndex >= 0) detectedHistory.splice(historyIndex, 1);
        detectedHistory.unshift(message.video);
        await browser.storage.local.set({
          [DETECTED_HISTORY_KEY]: detectedHistory.slice(0, 100),
        });

        return { success: true };
      }

      if (
        message.type === 'GET_TAB_VIDEOS' &&
        typeof message.tabId === 'number'
      ) {
        const key = `${STORAGE_PREFIX}${message.tabId}`;

        const stored = await browser.storage.local.get(key);

        return {
          success: true,
          videos: stored[key] || [],
        };
      }

      if (message.type === 'GET_DETECTED_MEDIA_HISTORY') {
        const stored = await browser.storage.local.get(DETECTED_HISTORY_KEY);
        return {
          success: true,
          videos: stored[DETECTED_HISTORY_KEY] || [],
        };
      }

      if (message.type === 'ANALYZE_PAGE') {
        const url = String(message.url || '').trim();

        if (!isHttpUrl(url)) {
          throw new Error('رابط الصفحة غير صالح.');
        }

        await savePageAnalysis(url, { status: 'analyzing' });

        let data: any;
        try {
          const settings = await getSettings();
          data = await requestNative('analyze', {
            url,
            cookiesFromBrowser: settings.cookiesFromBrowser || '',
          });
        } catch (error) {
          await savePageAnalysis(url, { status: 'error', error: error instanceof Error ? error.message : String(error) });
          throw error;
        }

        await savePageAnalysis(url, { status: data?.ok ? 'completed' : 'error', data });

        return {
          success: true,
          data,
        };
      }

      if (message.type === 'GET_PAGE_ANALYSIS') {
        const url = String(message.url || '').trim();
        const stored = await browser.storage.local.get(PAGE_ANALYSIS_KEY);
        const analyses = stored[PAGE_ANALYSIS_KEY] as Record<string, { status?: string; data?: unknown }> | undefined;
        const entry = analyses?.[url];
        return { success: true, status: entry?.status, data: entry?.data };
      }

      if (message.type === 'DOWNLOAD_MEDIA') {
        return startEngineDownload(message.payload || {});
      }

      if (message.type === 'CONTROL_ENGINE_DOWNLOAD') {
        const payload = message.payload || {};

        return controlEngineDownload(
          String(payload.id || ''),
          payload.action as 'pause' | 'resume' | 'cancel',
        );
      }

      if (message.type === 'DELETE_ENGINE_DOWNLOAD') {
        const payload = message.payload || {};

        return deleteEngineDownload(
          String(payload.id || ''),
        );
      }

      if (message.type === 'REMOVE_DOWNLOAD_HISTORY') {
        const payload = message.payload || {};
        await removeHistory(String(payload.id || ''));
        return { success: true };
      }

      if (message.type === 'RETRY_ENGINE_DOWNLOAD') {
        const payload = message.payload || {};
        return retryEngineDownload(String(payload.id || ''));
      }

      if (message.type === 'GET_DOWNLOAD_HISTORY') {
        return {
          success: true,
          records: await readHistory(),
        };
      }

      if (message.type === 'CHOOSE_DOWNLOAD_DIRECTORY') {
        const request = message.payload || {};
        const result = await requestNative('choose_directory', {
          title: String(request.title || 'اختر مجلد حفظ الفيديوهات'),
        });

        if (!result?.path) {
          return {
            success: false,
          };
        }

        const settings = await getSettings();

        const target = request.target === 'tempPath' ? 'tempPath' : 'downloadPath';
        await browser.storage.local.set({
          [SETTINGS_KEY]: {
            ...settings,
            [target]: result.path,
          },
        });

        return {
          success: true,
          path: result.path,
        };
      }

      return;
    },
  );

  browser.tabs.onRemoved.addListener(async (tabId) => {
    await browser.storage.local.remove(
      `${STORAGE_PREFIX}${tabId}`,
    );
  });

  browser.downloads.onChanged.addListener((delta) => {
    // تحديث السجلات القديمة التي قد تكون موجودة من تنزيلات Chrome.
    if (
      delta.state?.current === 'complete' ||
      delta.state?.current === 'interrupted'
    ) {
      void browser.downloads.search({
        id: delta.id,
      }).then((items) => {
        const item = items[0];

        if (!item) return;

        const percentage =
          item.totalBytes > 0
            ? Math.min(
                100,
                (item.bytesReceived / item.totalBytes) * 100,
              )
            : 0;

        const changes: Partial<DownloadRecord> = {
          percentage:
            delta.state?.current === 'complete'
              ? 100
              : percentage,
          status:
            delta.state?.current === 'complete'
              ? 'completed'
              : 'error',
        };

        void updateHistory(`direct-${delta.id}`, changes);
      });
    }
  });

  console.log('Video Downloader background started');
});
