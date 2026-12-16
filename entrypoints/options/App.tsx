
import { useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  type DownloaderSettings,
} from '../../types/settings';

type Section =
  | 'formats'
  | 'audio'
  | 'paths'
  | 'downloads'
  | 'engine'
  | 'detection'
  | 'general';

const SETTINGS_KEY = 'downloader-settings';

const sections: {
  id: Section;
  title: string;
  icon: string;
}[] = [
  { id: 'formats', title: 'الصيغ والجودات', icon: '▣' },
  { id: 'audio', title: 'إعدادات الصوت', icon: '♫' },
  { id: 'paths', title: 'مسارات التنزيل', icon: '▤' },
  { id: 'downloads', title: 'إعدادات التنزيل', icon: '↓' },
  { id: 'engine', title: 'محرك المعالجة', icon: '⚙' },
  { id: 'detection', title: 'اكتشاف الفيديوهات', icon: '⌕' },
  { id: 'general', title: 'الإعدادات العامة', icon: '☷' },
];

function App() {
  const [settings, setSettings] =
    useState<DownloaderSettings>(DEFAULT_SETTINGS);

  const [section, setSection] = useState<Section>('formats');
  const [menuOpen, setMenuOpen] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [folderBusy, setFolderBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    browser.storage.local.get(SETTINGS_KEY).then((result) => {
      const stored = result[SETTINGS_KEY] as
        | Partial<DownloaderSettings>
        | undefined;

      setSettings({
        ...DEFAULT_SETTINGS,
        ...stored,
      });

      setLoaded(true);
    }).catch(() => {
      setSettings(DEFAULT_SETTINGS);
      setLoaded(true);
      setMessage('تعذر تحميل الإعدادات المحفوظة.');
    });
  }, []);

  useEffect(() => {
    if (!loaded) return;

    setSaved(false);

    const timer = window.setTimeout(() => {
      browser.storage.local.set({
        [SETTINGS_KEY]: settings,
      }).then(() => {
        setSaved(true);
      }).catch(() => {
        setMessage('تعذر حفظ الإعدادات.');
      });
    }, 400);

    return () => window.clearTimeout(timer);
  }, [settings, loaded]);

  function update<K extends keyof DownloaderSettings>(
    key: K,
    value: DownloaderSettings[K],
  ) {
    setSettings((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function selectField<K extends keyof DownloaderSettings>(
    label: string,
    key: K,
    options: { value: string; label: string }[],
  ) {
    return (
      <label className="field">
        <span>{label}</span>

        <select
          value={String(settings[key])}
          onChange={(event) =>
            update(
              key,
              event.target.value as DownloaderSettings[K],
            )
          }
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    );
  }

  function textField<K extends keyof DownloaderSettings>(
    label: string,
    key: K,
    placeholder = '',
  ) {
    return (
      <label className="field">
        <span>{label}</span>

        <input
          value={String(settings[key] ?? '')}
          placeholder={placeholder}
          onChange={(event) =>
            update(
              key,
              event.target.value as DownloaderSettings[K],
            )
          }
        />
      </label>
    );
  }

  function numberField<K extends keyof DownloaderSettings>(
    label: string,
    key: K,
    min: number,
    max: number,
  ) {
    return (
      <label className="field">
        <span>{label}</span>

        <input
          type="number"
          min={min}
          max={max}
          value={Number(settings[key])}
          onChange={(event) => {
            const value = Number(event.target.value);

            update(
              key,
              Math.min(max, Math.max(min, value)) as DownloaderSettings[K],
            );
          }}
        />
      </label>
    );
  }

  function toggle(
    label: string,
    key: keyof DownloaderSettings,
    description?: string,
  ) {
    return (
      <label className="toggle-row">
        <span>
          <strong>{label}</strong>
          {description && <small>{description}</small>}
        </span>

        <input
          type="checkbox"
          checked={Boolean(settings[key])}
          onChange={(event) =>
            update(
              key,
              event.target.checked as DownloaderSettings[typeof key],
            )
          }
        />
      </label>
    );
  }

  async function chooseFolder(target: 'downloadPath' | 'tempPath') {
    setFolderBusy(true);
    setMessage('');

    try {
      const response = await browser.runtime.sendMessage({
        type: 'CHOOSE_DOWNLOAD_DIRECTORY',
        payload: {
          target,
          title: target === 'tempPath' ? 'اختر مجلد الملفات المؤقتة' : 'اختر مجلد التنزيلات',
        },
      });

      if (!response?.success || !response.path) {
        setMessage('لم يتم اختيار مجلد.');
        return;
      }

      update(target, response.path);
      setMessage(target === 'tempPath' ? 'تم تحديث مجلد الملفات المؤقتة.' : 'تم تحديث مجلد التنزيل.');
    } catch {
      setMessage('تعذر فتح نافذة اختيار المجلد.');
    } finally {
      setFolderBusy(false);
    }
  }

  function resetSettings() {
    if (!window.confirm('هل تريد استعادة جميع الإعدادات الافتراضية؟')) {
      return;
    }

    setSettings(DEFAULT_SETTINGS);
    setMessage('تمت استعادة الإعدادات الافتراضية.');
  }

  function exportSettings() {
    const blob = new Blob(
      [JSON.stringify(settings, null, 2)],
      { type: 'application/json' },
    );

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = 'video-downloader-settings.json';
    anchor.click();

    URL.revokeObjectURL(url);
  }

  function importSettings(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = () => {
      try {
        const imported = JSON.parse(String(reader.result));

        if (
          !imported ||
          typeof imported !== 'object' ||
          Array.isArray(imported)
        ) {
          throw new Error('Invalid settings object.');
        }

        setSettings({
          ...DEFAULT_SETTINGS,
          ...imported,
        });

        setMessage('تم استيراد الإعدادات.');
      } catch {
        setMessage('ملف الإعدادات غير صالح.');
      }
    };

    reader.readAsText(file);
    event.target.value = '';
  }

  if (!loaded) {
    return (
      <div className="loading">
        جارٍ تحميل الإعدادات...
      </div>
    );
  }

  return (
    <div className={`${menuOpen ? 'layout' : 'layout menu-closed'} ${settings.theme === 'light' ? 'theme-light' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">▶</div>

          <div>
            <strong>Video Downloader</strong>
            <small>مركز التحكم والإعدادات</small>
          </div>
        </div>

        <div className="nav-label">الإعدادات</div>

        <nav>
          {sections.map((item) => (
            <button
              key={item.id}
              className={
                section === item.id
                  ? 'nav-item active'
                  : 'nav-item'
              }
              onClick={() => setSection(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.title}

              {section === item.id && (
                <span className="nav-arrow">‹</span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <span className="online-dot" />
          الإعدادات المحلية
          <small>Video Downloader · v1.0</small>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button
            className="menu-button"
            type="button"
            aria-label={menuOpen ? 'إخفاء القائمة' : 'إظهار القائمة'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <div>
            <span className="breadcrumb">
              Video Downloader / Settings
            </span>

            <h1>
              {sections.find((item) => item.id === section)?.title}
            </h1>
          </div>

          <div className="save-status">
            <span
              className={saved ? 'save-dot saved' : 'save-dot'}
            />
            {saved ? 'تم حفظ الإعدادات' : 'جارٍ الحفظ...'}
          </div>
        </header>

        <div className="content">
          {message && (
            <div className="settings-message">
              {message}
              <button onClick={() => setMessage('')}>×</button>
            </div>
          )}

          {section === 'formats' && (
            <>
              <div className="intro">
                <h2>صيغ الملفات وجودة الفيديو</h2>
                <p>
                  حدد صيغة وجودة الفيديو الافتراضية.
                </p>
              </div>

              <div className="panel">
                <h3>صيغة الفيديو</h3>

                <div className="choice-grid">
                  <button
                    className={
                      settings.videoFormat === 'mp4'
                        ? 'choice selected'
                        : 'choice'
                    }
                    onClick={() => update('videoFormat', 'mp4')}
                  >
                    <b>MP4</b>
                    <small>توافق واسع مع الأجهزة</small>
                  </button>

                  <button
                    className={
                      settings.videoFormat === 'mkv'
                        ? 'choice selected'
                        : 'choice'
                    }
                    onClick={() => update('videoFormat', 'mkv')}
                  >
                    <b>MKV</b>
                    <small>حاوية مرنة للمسارات</small>
                  </button>
                </div>

                {selectField('جودة الفيديو', 'videoQuality', [
                  { value: 'best', label: 'أفضل جودة متاحة' },
                  { value: '4320', label: '4320p - 8K' },
                  { value: '2160', label: '2160p - 4K' },
                  { value: '1440', label: '1440p - 2K' },
                  { value: '1080', label: '1080p - Full HD' },
                  { value: '720', label: '720p - HD' },
                  { value: '480', label: '480p' },
                  { value: '360', label: '360p' },
                ])}

                <p className="hint">
                  الجودة النهائية تعتمد على ما يوفره الموقع.
                </p>
              </div>

              <div className="panel">
                <h3>محتوى التنزيل</h3>

                {selectField('نوع المحتوى', 'downloadMode', [
                  { value: 'video_audio', label: 'الفيديو والصوت' },
                  { value: 'video_only', label: 'الفيديو فقط' },
                  { value: 'audio_only', label: 'الصوت فقط' },
                ])}
              </div>
            </>
          )}

          {section === 'audio' && (
            <>
              <div className="intro">
                <h2>إعدادات الصوت</h2>
                <p>صيغة الصوت والجودة المستهدفة.</p>
              </div>

              <div className="panel">
                <h3>صيغة الصوت</h3>

                <div className="choice-grid">
                  <button
                    className={
                      settings.audioFormat === 'mp3'
                        ? 'choice selected'
                        : 'choice'
                    }
                    onClick={() => update('audioFormat', 'mp3')}
                  >
                    <b>MP3</b>
                    <small>توافق واسع</small>
                  </button>

                  <button
                    className={
                      settings.audioFormat === 'm4a'
                        ? 'choice selected'
                        : 'choice'
                    }
                    onClick={() => update('audioFormat', 'm4a')}
                  >
                    <b>M4A</b>
                    <small>صيغة AAC</small>
                  </button>
                </div>

                {selectField('معدل ترميز الصوت بعد التحويل', 'audioBitrate', [
                  { value: '320', label: '320 kbps' },
                  { value: '256', label: '256 kbps' },
                  { value: '192', label: '192 kbps' },
                  { value: '128', label: '128 kbps' },
                ])}
              </div>
            </>
          )}

          {section === 'paths' && (
            <>
              <div className="intro">
                <h2>مجلدات حفظ الملفات</h2>
                <p>
                  اختر مكان حفظ الملفات على جهازك.
                </p>
              </div>

              <div className="panel">
                <label className="field">
                  <span>مجلد التنزيلات</span>

                  <div className="folder-picker">
                    <input
                      value={settings.downloadPath}
                      readOnly
                      placeholder="لم يتم اختيار مجلد"
                    />

                    <button
                      className="secondary-button"
                      disabled={folderBusy}
                      onClick={() => void chooseFolder('downloadPath')}
                    >
                      {folderBusy
                        ? 'جارٍ الفتح...'
                        : 'اختيار مجلد'}
                    </button>
                  </div>
                </label>

                {textField(
                  'مجلد الصوت',
                  'audioPath',
                  'اتركه فارغًا لاستخدام مجلد التنزيل',
                )}

                <label className="field">
                  <span>مجلد الملفات المؤقتة</span>
                  <div className="folder-picker">
                    <input value={settings.tempPath} readOnly placeholder="استخدم مجلد التنزيلات افتراضيًا" />
                    <button className="secondary-button" disabled={folderBusy} onClick={() => void chooseFolder('tempPath')}>
                      {folderBusy ? 'جارٍ الفتح...' : 'اختيار مجلد'}
                    </button>
                  </div>
                </label>

                {textField(
                  'قالب اسم الملف',
                  'filenameTemplate',
                  '{title}',
                )}

                {selectField('مصدر كوكيز تسجيل الدخول', 'cookiesFromBrowser', [
                  { value: '', label: 'بدون كوكيز (افتراضي)' },
                  { value: 'chrome', label: 'Google Chrome' },
                  { value: 'edge', label: 'Microsoft Edge' },
                  { value: 'firefox', label: 'Mozilla Firefox' },
                  { value: 'brave', label: 'Brave' },
                  { value: 'opera', label: 'Opera' },
                  { value: 'vivaldi', label: 'Vivaldi' },
                ])}

                <p className="hint">
                  المتغيرات: {'{title}'} و{'{site}'} و{'{date}'} و{'{id}'}.
                </p>
                <p className="hint">
                  اختر المتصفح الذي سجلت الدخول إليه لتحسين X وFacebook. تُقرأ الكوكيز محليًا فقط وقد تطلب المنصة تحققًا إضافيًا.
                </p>

                {toggle(
                  'تنظيم الملفات حسب الموقع',
                  'organizeBySite',
                )}

                {toggle(
                  'تنظيم الملفات حسب التاريخ',
                  'organizeByDate',
                )}

                {toggle(
                  'استبدال الملفات الموجودة',
                  'overwriteFiles',
                )}
              </div>
            </>
          )}

          {section === 'downloads' && (
            <>
              <div className="intro">
                <h2>إدارة التنزيلات</h2>
                <p>إعدادات الأداء وإعادة المحاولة.</p>
              </div>

              <div className="panel">
                {numberField(
                  'عدد التنزيلات المتزامنة',
                  'concurrentDownloads',
                  1,
                  10,
                )}

                {numberField(
                  'محاولات إعادة التنزيل',
                  'retryCount',
                  0,
                  20,
                )}

                {numberField(
                  'مهلة الاتصال بالثواني',
                  'timeoutSeconds',
                  10,
                  600,
                )}

                {numberField(
                  'أجزاء التنزيل المتوازية',
                  'parallelFragments',
                  1,
                  16,
                )}

                {toggle(
                  'استكمال التنزيلات المتوقفة',
                  'resumeDownloads',
                )}

                {toggle(
                  'إشعارات التنزيل',
                  'notifications',
                )}

                {toggle(
                  'تنزيل الترجمات',
                  'saveSubtitles',
                )}

                {toggle(
                  'دمج الترجمة داخل الفيديو',
                  'embedSubtitles',
                )}

                {toggle(
                  'دمج مسارات الصوت والفيديو',
                  'mergeStreams',
                )}
              </div>
            </>
          )}

          {section === 'engine' && (
            <>
              <div className="intro">
                <h2>محرك المعالجة المحلي</h2>
                <p>
                  إعداد FFmpeg وFFprobe.
                </p>
              </div>

              <div className="panel">
                {toggle(
                  'تفعيل FFmpeg',
                  'useFFmpeg',
                  'مطلوب لدمج المسارات والتحويل.',
                )}

                {textField(
                  'مسار FFmpeg',
                  'ffmpegPath',
                  'اتركه فارغًا لاكتشافه تلقائيًا',
                )}

                {textField(
                  'مسار FFprobe',
                  'ffprobePath',
                  'اتركه فارغًا لاكتشافه تلقائيًا',
                )}

                <p className="hint">
                  يجب أن تكون ملفات FFmpeg متاحة للمحرك المحلي.
                </p>
              </div>
            </>
          )}

          {section === 'detection' && (
            <>
              <div className="intro">
                <h2>اكتشاف الفيديوهات</h2>
                <p>
                  تحكم في طريقة فحص صفحات الويب.
                </p>
              </div>

              <div className="panel">
                {toggle(
                  'تجهيز الصفحة تلقائيًا',
                  'autoScan',
                  'عند فتح نافذة الإضافة، يبدأ تجهيز الصفحة إذا كان هذا الخيار مفعّلًا.',
                )}

                {toggle(
                  'اكتشاف ملفات الفيديو المباشرة',
                  'detectDirectFiles',
                )}

                {toggle(
                  'اكتشاف تدفقات HLS',
                  'detectHLS',
                )}

                {toggle(
                  'اكتشاف تدفقات DASH',
                  'detectDASH',
                )}

                {toggle(
                  'اكتشاف مصادر الصوت',
                  'detectAudio',
                )}

                {toggle(
                  'مراقبة الفيديوهات الديناميكية',
                  'detectDynamicSources',
                )}

                {toggle(
                  'إزالة العناصر المكررة',
                  'removeDuplicates',
                )}

                <p className="hint">
                  لن تُعرض موارد الشبكة التقنية في قائمة الفيديوهات.
                </p>
              </div>
            </>
          )}

          {section === 'general' && (
            <>
              <div className="intro">
                <h2>الإعدادات العامة</h2>
                <p>اللغة والمظهر ونسخ الإعدادات.</p>
              </div>

              <div className="panel">
                {selectField('لغة الواجهة', 'language', [
                  { value: 'ar', label: 'العربية' },
                  { value: 'en', label: 'English' },
                ])}

                {selectField('المظهر', 'theme', [
                  { value: 'dark', label: 'داكن' },
                  { value: 'light', label: 'فاتح' },
                  { value: 'system', label: 'حسب النظام' },
                ])}

                <div className="button-row">
                  <button
                    className="secondary-button"
                    onClick={exportSettings}
                  >
                    تصدير الإعدادات
                  </button>

                  <label className="secondary-button file-button">
                    استيراد الإعدادات
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={importSettings}
                    />
                  </label>

                  <button
                    className="danger-button"
                    onClick={resetSettings}
                  >
                    استعادة الافتراضي
                  </button>
                </div>
              </div>
            </>
          )}

          <footer className="page-footer">
            Video Downloader · Settings
          </footer>
        </div>
      </main>
    </div>
  );
}

export default App;
