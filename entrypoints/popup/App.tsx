
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DetectedVideo } from '../../types/video';
import './App.css';

type Tab = 'videos' | 'downloads' | 'detected';

type VideoInfo = {
  id?: string;
  title?: string;
  thumbnail?: string;
  duration?: number;
  uploader?: string;
  webpage_url?: string;
};

type MediaFormat = {
  format_id: string;
  ext?: string;
  resolution?: string;
  height?: number;
  fps?: number;
  format_type: 'video_audio' | 'video_only' | 'audio_only';
  filesize?: number;
  filesize_approx?: number;
  tbr?: number;
  abr?: number;
  format_note?: string;
};

type AnalysisResult = {
  ok: boolean;
  fallback?: boolean;
  notice?: string;
  video?: VideoInfo;
  formats?: MediaFormat[];
  error?: string;
};

type DownloadRecord = {
  id: string;
  source: 'engine' | 'direct';
  url: string;
  title: string;
  filename?: string;
  filepath?: string;
  outputDir?: string;
  mode?: string;
  quality?: string;
  status: string;
  percentage?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speed?: number;
  eta?: number;
  error?: string;
  createdAt: number;
  updatedAt: number;
};

type Settings = {
  videoFormat?: 'mp4' | 'mkv';
  audioFormat?: 'mp3' | 'm4a';
  videoQuality?: string;
  audioBitrate?: string;
  downloadMode?: 'video_audio' | 'video_only' | 'audio_only';
  downloadPath?: string;
  tempPath?: string;
  ffmpegPath?: string;
  filenameTemplate?: string;
  cookiesFromBrowser?: '' | 'chrome' | 'edge' | 'firefox' | 'brave' | 'opera' | 'vivaldi';
  autoScan?: boolean;
};

const SETTINGS_KEY = 'downloader-settings';
const HISTORY_KEY = 'video-downloader-download-history';

function formatDuration(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) {
    return 'المدة غير معروفة';
  }

  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${minutes}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';

  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let index = 0;

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }

  return `${value.toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatSpeed(speed?: number): string {
  return speed && speed > 0
    ? `${formatBytes(speed)}/ث`
    : '';
}

function formatEta(eta?: number): string {
  if (typeof eta !== 'number' || !Number.isFinite(eta) || eta < 0) {
    return '';
  }

  const minutes = Math.floor(eta / 60);
  const seconds = Math.floor(eta % 60);

  return minutes > 0
    ? `${minutes} د ${seconds} ث`
    : `${seconds} ث`;
}

function getStatus(status: string): string {
  const labels: Record<string, string> = {
    queued: 'في قائمة الانتظار',
    downloading: 'جارٍ التنزيل',
    processing: 'جارٍ تجهيز الملف',
    paused: 'متوقف مؤقتًا',
    completed: 'اكتمل التنزيل',
    cancelled: 'تم الإلغاء',
    error: 'تعذر التنزيل',
  };

  return labels[status] || 'غير معروف';
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('ar', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function App() {
  const [tab, setTab] = useState<Tab>('videos');
  const [tabUrl, setTabUrl] = useState('');
  const [tabTitle, setTabTitle] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [downloadMode, setDownloadMode] = useState<'video_audio' | 'audio_only'>('video_audio');
  const [selectedFormatId, setSelectedFormatId] = useState('');
  const [history, setHistory] = useState<DownloadRecord[]>([]);
  const [detectedVideos, setDetectedVideos] = useState<DetectedVideo[]>([]);
  const [historyQuery, setHistoryQuery] = useState('');
  const [settings, setSettings] = useState<Settings>({});
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const activeDownloads = useMemo(
    () => history.filter((item) =>
      ['queued', 'downloading', 'processing', 'paused'].includes(item.status),
    ),
    [history],
  );

  const visibleHistory = useMemo(() => {
    const query = historyQuery.trim().toLocaleLowerCase();
    if (!query) return history;
    return history.filter((item) =>
      [item.title, item.url, item.filename, item.status]
        .some((value) => value?.toLocaleLowerCase().includes(query)),
    );
  }, [history, historyQuery]);

  const loadSettings = useCallback(async () => {
    const stored = await browser.storage.local.get(SETTINGS_KEY);
    setSettings((stored[SETTINGS_KEY] || {}) as Settings);
  }, []);

  const loadHistory = useCallback(async () => {
    const response = await browser.runtime.sendMessage({
      type: 'GET_DOWNLOAD_HISTORY',
    });

    if (response?.success && Array.isArray(response.records)) {
      setHistory(
        [...response.records].sort(
          (a: DownloadRecord, b: DownloadRecord) =>
            b.createdAt - a.createdAt,
        ),
      );
    } else {
      const stored = await browser.storage.local.get(HISTORY_KEY);
      setHistory(
        (stored[HISTORY_KEY] || []) as DownloadRecord[],
      );
    }
  }, []);

  const loadDetectedVideos = useCallback(async () => {
    const response = await browser.runtime.sendMessage({
      type: 'GET_DETECTED_MEDIA_HISTORY',
    });
    if (response?.success && Array.isArray(response.videos)) {
      setDetectedVideos(response.videos as DetectedVideo[]);
    }
  }, []);

  const loadCurrentTab = useCallback(async () => {
    const [activeTab] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    });

    setTabUrl(activeTab?.url || '');
    setTabTitle(activeTab?.title || '');
  }, []);

  const prepareDownload = useCallback(async (automatic = false) => {
    if (!tabUrl || !/^https?:\/\//i.test(tabUrl)) {
      setError('هذه الصفحة لا تحتوي على رابط ويب قابل للتجهيز.');
      return;
    }

    if (automatic && settings.autoScan === false) {
      return;
    }

    setAnalyzing(true);
    setError('');
    setNotice('');
    setAnalysis(null);

    try {
      const response = await browser.runtime.sendMessage({
        type: 'ANALYZE_PAGE',
        url: tabUrl,
      });

      if (!response?.success) {
        throw new Error(response?.error || 'تعذر الاتصال بمحرك تحليل الفيديو.');
      }

      if (!response.data?.ok) {
        throw new Error(response.data?.error || 'لم يعثر محرك التحليل على فيديو قابل للتنزيل.');
      }

      setAnalysis(response.data as AnalysisResult);
      setSelectedFormatId('');
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause);
      setError(`تعذر تحليل الرابط: ${detail}`);
    } finally {
      setAnalyzing(false);
    }
  }, [tabUrl, settings.autoScan]);

  useEffect(() => {
    if (!tabUrl || loading) return;
    void browser.runtime.sendMessage({ type: 'GET_PAGE_ANALYSIS', url: tabUrl })
      .then((response) => {
        if (response?.success && response.data?.ok) {
          setAnalysis(response.data as AnalysisResult);
          setSelectedFormatId('');
        }
      }).catch(() => undefined);
  }, [loading, tabUrl]);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      try {
        await Promise.all([
          loadSettings(),
          loadHistory(),
          loadDetectedVideos(),
          loadCurrentTab(),
        ]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void initialize();

    return () => {
      cancelled = true;
    };
  }, [loadSettings, loadHistory, loadDetectedVideos, loadCurrentTab]);

  useEffect(() => {
    if (loading || !tabUrl || settings.autoScan !== true) {
      return;
    }

    void prepareDownload(true);
  }, [loading, tabUrl, settings.autoScan, prepareDownload]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadHistory();
      void loadDetectedVideos();
    }, 1000);

    return () => window.clearInterval(timer);
  }, [loadHistory, loadDetectedVideos]);

  async function startDownload(source?: DetectedVideo) {
    const sourceIsAudio = source && (
      source.source === 'audio-element' ||
      ['mp3', 'm4a', 'aac', 'wav', 'oga', 'opus'].includes(source.format)
    );
    const requestedMode = sourceIsAudio ? 'audio_only' : downloadMode;
    const video = source
      ? { title: source.pageTitle, webpage_url: source.url.startsWith('blob:') ? source.pageUrl : source.url }
      : analysis?.video;

    if (!video) {
      setError('جهّز الفيديو أولًا.');
      return;
    }

    const url = video.webpage_url || source?.pageUrl || tabUrl;

    if (!/^https?:\/\//i.test(url)) {
      setError('رابط الفيديو غير صالح.');
      return;
    }

    setBusy('start');
    setError('');
    setNotice('');

    const availableFormats = source ? [] : analysis?.formats || [];
    const compatibleFormats = availableFormats
      .filter((item) => requestedMode === 'audio_only'
        ? item.format_type === 'audio_only'
        : item.format_type !== 'audio_only')
      .sort((a, b) => requestedMode === 'audio_only'
        ? (b.abr || b.tbr || 0) - (a.abr || a.tbr || 0)
        : (b.height || 0) - (a.height || 0));
    const selectedFormat = compatibleFormats.find((item) => item.format_id === selectedFormatId)
      || compatibleFormats[0];

    try {
      const response = await browser.runtime.sendMessage({
        type: 'DOWNLOAD_MEDIA',
        payload: {
          url,
          title: video.title || tabTitle || 'Video',
          mode: requestedMode,
          formatId: selectedFormat?.format_id || '',
          // The selected format ID is authoritative. For unusual vertical
          // sizes (for example X's 568px stream), use best rather than sending
          // an unsupported preset to the native CLI.
          quality: selectedFormat?.height && [360, 480, 720, 1080, 1440, 2160, 4320].includes(selectedFormat.height)
            ? String(selectedFormat.height)
            : settings.videoQuality || 'best',
          videoFormat: settings.videoFormat || 'mp4',
          audioFormat: settings.audioFormat || 'mp3',
          audioBitrate: settings.audioBitrate || '192',
          outputDir: settings.downloadPath || '',
          tempPath: settings.tempPath || '',
          ffmpegLocation: settings.ffmpegPath || '',
          filenameTemplate: settings.filenameTemplate || '{title}',
          cookiesFromBrowser: settings.cookiesFromBrowser || '',
        },
      });

      if (!response?.success) {
        throw new Error('Download could not be started.');
      }

      setAnalysis(null);
      setTab('downloads');
      setNotice('تمت إضافة الفيديو إلى قائمة التنزيلات.');
      await loadHistory();
    } catch {
      setError('تعذر بدء التنزيل. تحقق من تثبيت محرك التنزيل.');
    } finally {
      setBusy('');
    }
  }

  async function controlDownload(
    item: DownloadRecord,
    action: 'pause' | 'resume' | 'cancel',
  ) {
    setBusy(item.id);
    setError('');

    try {
      const response = await browser.runtime.sendMessage({
        type: 'CONTROL_ENGINE_DOWNLOAD',
        payload: {
          id: item.id,
          action,
        },
      });

      if (!response?.success) {
        throw new Error('Control operation failed.');
      }

      await loadHistory();
    } catch {
      setError('تعذر تنفيذ الأمر على التنزيل.');
    } finally {
      setBusy('');
    }
  }

  async function removeDownloadRecord(item: DownloadRecord) {
    setBusy(item.id);
    setError('');
    try {
      const response = await browser.runtime.sendMessage({
        type: 'REMOVE_DOWNLOAD_HISTORY',
        payload: { id: item.id },
      });
      if (!response?.success) throw new Error('History removal failed.');
      await loadHistory();
      setNotice('تمت إزالة السجل، والملف ما زال محفوظًا على الجهاز.');
    } catch {
      setError('تعذرت إزالة سجل التنزيل.');
    } finally {
      setBusy('');
    }
  }

  async function deleteDownload(item: DownloadRecord) {
    if (!window.confirm('سيتم حذف سجل التنزيل والملف من الجهاز نهائيًا. هل تريد المتابعة؟')) return;
    setBusy(item.id);
    setError('');

    try {
      const response = await browser.runtime.sendMessage({
        type: 'DELETE_ENGINE_DOWNLOAD',
        payload: {
          id: item.id,
        },
      });

      if (!response?.success) {
        throw new Error('Delete operation failed.');
      }

      await loadHistory();
    } catch {
      setError('تعذر حذف الملف أو السجل.');
    } finally {
      setBusy('');
    }
  }

  async function retryDownload(item: DownloadRecord) {
    setBusy(item.id);
    setError('');
    try {
      const response = await browser.runtime.sendMessage({
        type: 'RETRY_ENGINE_DOWNLOAD',
        payload: { id: item.id },
      });
      if (!response?.success) throw new Error('Retry failed.');
      await loadHistory();
      setNotice('أُضيفت محاولة جديدة إلى قائمة التنزيلات.');
    } catch {
      setError('تعذرت إعادة محاولة التنزيل.');
    } finally {
      setBusy('');
    }
  }

  async function openSettings() {
    const width = Math.min(1360, Math.max(1100, window.screen.availWidth - 80));
    const height = Math.min(960, Math.max(850, window.screen.availHeight - 80));
    await browser.windows.create({
      url: browser.runtime.getURL('/options.html'),
      type: 'popup',
      width,
      height,
      focused: true,
    });
  }

  async function refreshAll() {
    await Promise.all([
      loadHistory(),
      loadSettings(),
    ]);
  }

  function renderDownload(item: DownloadRecord) {
    const percentage = Math.max(
      0,
      Math.min(100, Number(item.percentage || 0)),
    );

    const active = [
      'queued',
      'downloading',
      'processing',
      'paused',
    ].includes(item.status);

    const isBusy = busy === item.id;

    return (
      <article className="download-card" key={item.id}>
        <div className="download-card-top">
          <div className="file-icon">▶</div>

          <div className="download-info">
            <strong title={item.title}>{item.title}</strong>
            <small>{getStatus(item.status)}</small>
          </div>

          <button
            className="icon-button delete-button"
            disabled={isBusy}
            title="إزالة السجل فقط مع الإبقاء على الملف"
            onClick={() => void removeDownloadRecord(item)}
          >
            ×
          </button>
        </div>

        <div className="progress-area">
          <div className="progress-label">
            <span>
              {item.status === 'processing'
                ? 'معالجة الملف'
                : 'نسبة التنزيل'}
            </span>
            <strong>{percentage.toFixed(0)}%</strong>
          </div>

          <div className="progress-track">
            <div
              className={`progress-value ${item.status}`}
              style={{ width: `${percentage}%` }}
            />
          </div>

          {(item.downloadedBytes || item.totalBytes) && (
            <div className="progress-details">
              <span>
                {formatBytes(item.downloadedBytes)}
                {item.totalBytes
                  ? ` / ${formatBytes(item.totalBytes)}`
                  : ''}
              </span>

              <span>
                {formatSpeed(item.speed)}
                {item.eta !== undefined
                  ? ` · متبقٍ ${formatEta(item.eta)}`
                  : ''}
              </span>
            </div>
          )}
        </div>

        <div className="download-card-footer">
          <small>{formatDate(item.createdAt)}</small>

          {item.filename && (
            <small className="filename" title={item.filename}>
              {item.filename.split(/[\\/]/).pop()}
            </small>
          )}
        </div>

        {item.error && (
          <p className="download-error">
            تعذر إكمال هذا التنزيل.
          </p>
        )}

        {active && (
          <div className="download-actions">
            {item.status === 'paused' ? (
              <button
                disabled={isBusy}
                onClick={() => void controlDownload(item, 'resume')}
              >
                استمرار
              </button>
            ) : (
              <button
                disabled={isBusy || item.status === 'processing'}
                onClick={() => void controlDownload(item, 'pause')}
              >
                إيقاف مؤقت
              </button>
            )}

            <button
              className="cancel-button"
              disabled={isBusy}
              onClick={() => void controlDownload(item, 'cancel')}
            >
              إلغاء
            </button>
          </div>
        )}

        <div className="download-card-bottom-actions">
          {['error', 'cancelled'].includes(item.status) && (
            <button disabled={isBusy} onClick={() => void retryDownload(item)}>
              إعادة المحاولة
            </button>
          )}
          <button className="delete-forever-button" disabled={isBusy} onClick={() => void deleteDownload(item)}>
            حذف السجل والملف نهائيًا
          </button>
        </div>
      </article>
    );
  }

  if (loading) {
    return (
      <main className="app loading-screen">
        <div className="loader" />
        <span>جارٍ تحميل مدير التنزيلات...</span>
      </main>
    );
  }

  return (
    <main className="app">
      <header className="app-header">
        <div className="brand">
          <div className="brand-logo">▶</div>
          <div>
            <strong>Video Downloader</strong>
            <small>مدير تنزيل الفيديوهات</small>
          </div>
        </div>

        <button
          className="icon-button settings-button"
          onClick={() => void openSettings()}
          title="الإعدادات"
        >
          ⚙
        </button>
      </header>

      <section className="current-page">
        <div className="section-caption">الصفحة الحالية</div>
        <strong title={tabTitle}>
          {tabTitle || 'لا توجد صفحة نشطة'}
        </strong>
        <small title={tabUrl}>{tabUrl}</small>
      </section>

      <nav className="tabs">
        <button
          className={tab === 'videos' ? 'active' : ''}
          onClick={() => setTab('videos')}
        >
          الفيديو الحالي
          {analysis?.video && <span>1</span>}
        </button>

        <button
          className={tab === 'downloads' ? 'active' : ''}
          onClick={() => setTab('downloads')}
        >
          التنزيلات
          <span>{activeDownloads.length}</span>
        </button>

        <button
          className={tab === 'detected' ? 'active' : ''}
          onClick={() => setTab('detected')}
        >
          الوسائط المرصودة
          <span>{detectedVideos.length}</span>
        </button>
      </nav>

      {(error || notice) && (
        <div className={error ? 'error-message' : 'notice-message'}>
          <span>{error || notice}</span>
          <button
            onClick={() => {
              setError('');
              setNotice('');
            }}
          >
            ×
          </button>
        </div>
      )}

      {tab === 'videos' && (
        <section className="content">
          <div className="section-heading">
            <div>
              <h2>الفيديو المتاح</h2>
              <p>جهّز الفيديو قبل بدء التنزيل</p>
            </div>

            <button
              className="refresh-button"
              disabled={analyzing}
              onClick={() => void prepareDownload(false)}
            >
              {analyzing ? 'جارٍ التجهيز...' : 'تجهيز الروابط'}
            </button>
          </div>

          {analyzing && (
            <div className="loading-state">
              <div className="loader" />
              <span>جارٍ تجهيز معلومات الفيديو...</span>
            </div>
          )}

          {!analyzing && analysis?.video && (
            <article className="video-card">
              {analysis.video.thumbnail ? (
                <img
                  className="video-thumbnail"
                  src={analysis.video.thumbnail}
                  alt=""
                />
              ) : (
                <div className="video-placeholder">▶</div>
              )}

              <div className="video-details">
                <strong>
                  {analysis.video.title || tabTitle || 'فيديو'}
                </strong>

                <div className="video-meta">
                  <span>
                    {analysis.video.uploader || 'مصدر الفيديو'}
                  </span>
                  <span>
                    {formatDuration(analysis.video.duration)}
                  </span>
                </div>

                {analysis.fallback && (
                  <small className="format-hint">
                    فشل الاستخراج الأساسي؛ سيجرب التنزيل محركات احتياطية عند الضغط على زر التنزيل.
                  </small>
                )}

                <label className="format-control">
                  <span>نوع التنزيل</span>
                  <select value={downloadMode} onChange={(event) => {
                    setDownloadMode(event.target.value as 'video_audio' | 'audio_only');
                    setSelectedFormatId('');
                  }}>
                    <option value="video_audio">فيديو مع الصوت</option>
                    <option value="audio_only">الصوت فقط</option>
                  </select>
                </label>

                <label className="format-control">
                  <span>{downloadMode === 'audio_only' ? 'جودة الصوت المتاحة' : 'جودة الفيديو المتاحة'}</span>
                  <select value={selectedFormatId} onChange={(event) => setSelectedFormatId(event.target.value)}>
                    {(analysis.formats || []).filter((format) => downloadMode === 'audio_only'
                      ? format.format_type === 'audio_only'
                      : format.format_type !== 'audio_only')
                      .sort((a, b) => downloadMode === 'audio_only'
                        ? (b.abr || b.tbr || 0) - (a.abr || a.tbr || 0)
                        : (b.height || 0) - (a.height || 0))
                      .map((format) => <option key={format.format_id} value={format.format_id}>
                        {format.height ? `${format.height}p` : downloadMode === 'audio_only'
                          ? `${Math.round(format.abr || format.tbr || 0)} kbps`
                          : format.resolution || format.format_note || 'أفضل جودة'}
                        {format.fps ? ` · ${format.fps}fps` : ''} · {(format.ext || '').toUpperCase()}
                      </option>)}
                    {!(analysis.formats || []).some((format) => downloadMode === 'audio_only'
                      ? format.format_type === 'audio_only' : format.format_type !== 'audio_only') &&
                      <option value="">أفضل جودة متاحة</option>}
                  </select>
                </label>
                {downloadMode === 'video_audio' && <small className="format-hint">سيُضاف أفضل مسار صوتي متوافق إلى جودة الفيديو المحددة.</small>}

                <button
                  className="primary-button"
                  disabled={busy === 'start'}
                  onClick={() => void startDownload()}
                >
                  {busy === 'start'
                    ? 'جارٍ بدء التنزيل...'
                    : downloadMode === 'audio_only' ? 'تنزيل الصوت' : 'تنزيل الفيديو'}
                </button>
              </div>
            </article>
          )}

          {!analyzing && !analysis?.video && (
            <div className="empty-state">
              <div className="empty-icon">▶</div>
              <strong>لم يتم تجهيز فيديو بعد</strong>
              <p>
                اضغط على تجهيز الروابط لفحص الصفحة الحالية.
              </p>
            </div>
          )}
        </section>
      )}

      {tab === 'downloads' && (
        <section className="content">
          <div className="section-heading">
            <div>
              <h2>إدارة التنزيلات</h2>
              <p>{activeDownloads.length} عملية نشطة · تستمر عند الانتقال إلى صفحة أخرى</p>
            </div>

            <button
              className="refresh-button"
              onClick={() => void refreshAll()}
            >
              تحديث
            </button>
          </div>

          <label className="history-search">
            <span>البحث في التنزيلات</span>
            <input value={historyQuery} onChange={(event) => setHistoryQuery(event.target.value)} placeholder="ابحث بالاسم أو الرابط" />
          </label>

          {visibleHistory.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">↓</div>
              <strong>لا توجد تنزيلات</strong>
              <p>ستظهر عمليات التنزيل هنا بعد بدئها.</p>
            </div>
          ) : (
            <div className="download-list">
              {visibleHistory.map(renderDownload)}
            </div>
          )}
        </section>
      )}

      {tab === 'detected' && (
        <section className="content">
          <div className="section-heading">
            <div>
              <h2>الوسائط التي رصدتها الإضافة</h2>
              <p>تبقى هذه القائمة محفوظة حتى بعد إغلاق التبويب أو الانتقال لموقع آخر.</p>
            </div>
            <button className="refresh-button" onClick={() => void loadDetectedVideos()}>تحديث</button>
          </div>

          {detectedVideos.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">▶</div>
              <strong>لم تُرصد وسائط بعد</strong>
              <p>شغّل الفيديو قليلًا ثم افتح الإضافة. بعض المشغلات المخفية أو المحمية لا تكشف رابطًا مباشرًا.</p>
            </div>
          ) : (
            <div className="detected-list">
              {detectedVideos.map((item) => (
                <article className="detected-card" key={item.id}>
                  <div className="detected-card-info">
                    <strong title={item.pageTitle}>{item.pageTitle || 'وسيط بدون عنوان'}</strong>
                    <small>{item.format.toUpperCase()} · {new URL(item.pageUrl).hostname}</small>
                    <small className="detected-url" title={item.url}>{item.url}</small>
                  </div>
                  <button
                    className="primary-button"
                    disabled={busy === item.id}
                    title={item.isBlob ? 'سيحاول المحرك تحليل صفحة الفيديو الأصلية' : 'إضافة إلى قائمة التنزيلات'}
                    onClick={() => {
                      setBusy(item.id);
                      void startDownload(item).finally(() => setBusy(''));
                    }}
                  >
                    {item.isBlob ? 'تجربة الصفحة' : 'تنزيل'}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <footer className="app-footer">
        <span className="status-dot" />
        مدير التنزيلات المحلي
      </footer>
    </main>
  );
}

export default App;
