# Technical explanation

هذا الملف موجه للمطورين الذين يريدون فهم المشروع أو تطويره. شرح الاستخدام النهائي موجود في [README.md](./README.md).

## الفكرة العامة

المشروع إضافة متصفح مبنية بـ WXT وReact وTypeScript، مع محرك تنزيل محلي مكتوب بـ Python. الإضافة لا تنفذ تنزيلات الفيديو المعقدة داخل صفحة الويب نفسها؛ بل تكتشف الصفحة وترسل الطلب إلى Native Messaging Host، ثم يشغل الـHost محرك Python والاعتماديات الخارجية.

```text
Web page
   ↓
Content script / performance detector
   ↓ browser.runtime messages
Background service worker
   ↓ Native Messaging (JSON frames)
Python native host
   ↓
yt-dlp + Deno/EJS
gallery-dl / Streamlink fallbacks
   ↓
FFmpeg + local output directory
```

## التقنيات والاعتماديات

### واجهة الإضافة

- WXT: بناء إضافة Manifest V3 وإدارة entrypoints.
- React: واجهة popup وصفحة الإعدادات.
- TypeScript: الأنواع والمنطق الخاص بالمتصفح.
- WebExtension APIs: storage وdownloads وtabs وnativeMessaging وaction badge.

### محرك التنزيل

- `yt-dlp`: المحلل ومحرك التنزيل الأساسي.
- `yt-dlp-ejs`: ملفات JavaScript الخارجية المطلوبة لبعض تحديات المواقع الحديثة.
- Deno: Runtime مفضل لتشغيل EJS داخل yt-dlp، مع Node كبديل.
- `gallery-dl`: بديل لمنشورات ومجموعات الوسائط التي يدعمها.
- `Streamlink`: بديل للبث المباشر والمواقع التي يدعمها عبر plugins.
- FFmpeg: دمج مسار الفيديو مع الصوت، وإعادة التغليف والتحويل.

الاعتماديات Python معرفة في [engine/requirements.txt](./engine/requirements.txt)، والاعتماديات الأمامية في [package.json](./package.json).

## بنية المجلدات

```text
downloader/
├── entrypoints/
│   ├── background.ts          # الخدمة الخلفية وإدارة التنزيلات
│   ├── content.ts             # تشغيل كود الاكتشاف في الصفحة
│   ├── popup/                 # واجهة الإضافة الرئيسية
│   └── options/               # واجهة الإعدادات
├── services/detector/
│   └── video-detector.ts      # اكتشاف video/audio وHLS/DASH والروابط الديناميكية
├── engine/
│   ├── native_host.py         # بروتوكول Native Messaging وتشغيل العمليات
│   ├── native_host_launcher.py# اختيار Python المناسب
│   ├── yt_dlp_service.py      # التحليل والتنزيل والـfallbacks
│   ├── fallback_downloaders.py# gallery-dl وStreamlink
│   ├── filename_utils.py      # قوالب الأسماء وتنظيفها
│   └── requirements.txt
├── types/                     # أنواع TypeScript والإعدادات
├── public/icon/               # أيقونات الإضافة PNG
├── native-host-dist/          # نواتج التجميع والتسجيل المحلي
├── wxt.config.ts
├── package.json
└── README.md
```

مجلدات `.output` و`.wxt` و`native-host-build*` و`native-host-dist` نواتج محلية أو ملفات توزيع، وليست مصدرًا أساسيًا للتطوير.

## دورة اكتشاف الوسائط

1. يحقن WXT ملف [content.ts](./entrypoints/content.ts) في الصفحة.
2. يراقب الكود عناصر `video` و`audio` ومصادر `source` وبعض طلبات الأداء.
3. يحفظ العناصر المكتشفة مؤقتًا حسب رقم التبويب.
4. يطلب popup من `background.ts` تحليل رابط الصفحة.
5. يفتح background اتصالًا مؤقتًا إلى Native Host ويرسل JSON.
6. يشغل Python أمر `analyze`.
7. يستدعي `yt-dlp` مع `skip_download` ويعيد العنوان والصورة والمدة والصيغ.
8. يعرض popup الصيغ المتاحة للمستخدم.

اكتشاف رابط `blob:` لا يعني أنه رابط قابل للتنزيل؛ في هذه الحالة يجب إرسال رابط الصفحة الأصلي إلى yt-dlp بدل محاولة تنزيل قيمة blob مباشرة.

## دورة التنزيل

عند اختيار المستخدم للتنزيل:

1. يرسل popup `DOWNLOAD_MEDIA` مع الرابط والإعدادات.
2. ينشئ background سجلًا في storage بحالة `queued`.
3. يفتح اتصال Native Messaging مستمرًا ويضع المهمة في `activeJobs`.
4. يرسل الأمر `download` مع الجودة والصيغة وقالب الاسم ومصدر الكوكيز.
5. يشغل Python عملية yt-dlp مستقلة.
6. يقرأ Native Host رسائل التقدم من stderr ونتيجة JSON من stdout.
7. يحول background الرسائل إلى حالات `downloading` و`processing` و`completed` أو `error`.
8. يغلق الاتصال ويزيل المهمة من `activeJobs` عند انتهاء العملية.

## Native Messaging

يستخدم [native_host.py](./engine/native_host.py) إطار Chrome Native Messaging التقليدي:

```text
4 bytes: unsigned little-endian payload length
N bytes: UTF-8 JSON payload
```

كل طلب يحتوي على `id` و`action` و`payload`. الإجراءات الحالية:

- `analyze`
- `download`
- `choose_directory`
- `delete_file`
- `pause`
- `resume`
- `cancel`

يقوم [native_host_launcher.py](./engine/native_host_launcher.py) باختيار `.venv-build` إذا كانت تحتوي على المحركات الثلاثة، ثم يفحص `VIDEO_DOWNLOADER_PYTHON` وPython الموجود في `PATH`.

## إعداد yt-dlp

الإعداد الأساسي موجود في `YTDLP_OPTIONS` داخل [yt_dlp_service.py](./engine/yt_dlp_service.py):

- `noplaylist: true` حتى لا تتحول عملية فيديو منفرد إلى قائمة كاملة.
- Deno وNode كـJavaScript runtimes.
- `ejs:github` كمصدر مسموح لمكونات EJS.
- إعادة المحاولة و`fragment_retries` للبث المجزأ.
- `continuedl` لاستكمال الملفات الجزئية.
- `concurrent_fragment_downloads` لتحسين تنزيل fragments عندما يسمح الموقع.

لا ينبغي إضافة extractor جديد لمجرد تكرار وظيفة yt-dlp. قبل إضافة محرك جديد يجب التأكد من أنه يغطي نوعًا مختلفًا، مثل gallery-dl للمنشورات أو Streamlink للبث.

## اختيار الصيغ والجودة

يدعم المحرك الأوضاع:

- `video_audio`: فيديو مع أفضل مسار صوت متوافق.
- `video_only`: مسار فيديو فقط.
- `audio_only`: استخراج الصوت عبر FFmpeg.

عند طلب جودة غير موجودة، يستخدم selector مسارًا احتياطيًا مثل `bestvideo` أو `best` بدل إيقاف التنزيل. هذا مهم للفيديوهات العمودية التي تستخدم ارتفاعات غير قياسية مثل 568px.

إذا اختار المستخدم `formatId` من نتيجة التحليل، يكون هذا المعرّف هو المصدر الأساسي للاختيار، ولا ينبغي إجباره على قيمة جودة قياسية غير مطابقة.

## أسماء الملفات

يطبق [filename_utils.py](./engine/filename_utils.py) الخطوات التالية قبل إنشاء `outtmpl`:

1. توسيع `{title}` و`{site}` و`{id}` و`{date}`.
2. تطبيع Unicode وفك ترميز URL.
3. استبدال رموز Windows المحظورة مثل `< > : " / \\ | ? *`.
4. إزالة محارف التحكم والمسافات أو النقاط الزائدة.
5. منع أسماء Windows المحجوزة مثل `CON` و`PRN` و`NUL`.
6. تقصير الاسم إلى طول عملي.
7. إضافة رقم لاحق عند وجود ملف بالاسم نفسه.

لا تمرر عنوان الموقع أو عنوان الفيديو إلى `outtmpl` مباشرة دون المرور بهذه الطبقة.

## كوكيز المتصفح

يستطيع المستخدم اختيار `chrome` أو `edge` أو `firefox` أو `brave` أو `opera` أو `vivaldi`. يمرر background الاختيار إلى Python، ثم يستخدم yt-dlp:

```python
options["cookiesfrombrowser"] = (browser_name,)
```

هذا الخيار حساس أمنيًا؛ كوكيز المتصفح قد تمنح صلاحية كاملة للحساب. لا تسجل قيم الكوكيز في logs ولا تضف قاعدة بيانات المتصفح إلى Git.

## شارة عدد التنزيلات

تعتمد الشارة على `activeJobs.size` وليس على عدد سجلات history؛ لذلك لا تحسب الملفات المكتملة أو الفاشلة. عند إنشاء اتصال تنزيل:

```text
activeJobs.set(id, job)
↓
action.setBadgeText({ text: count })
```

وعند `completed` أو `error` أو `cancelled` أو انقطاع الاتصال، تحذف المهمة وتحدث الشارة. عندما يصبح العدد صفرًا ترسل الإضافة نصًا فارغًا، فتختفي الشارة.

## التطوير والبناء

```powershell
npm install
npm run compile
npm run dev
npm run build
```

- `npm run compile`: فحص TypeScript دون إنتاج ملفات.
- `npm run dev`: بناء تطويري وإخراج مناسب للتحميل غير المضغوط.
- `npm run build`: بناء نسخة إنتاج.

لفحص Python:

```powershell
& .\.venv-build\Scripts\python.exe -m compileall -q engine
```

## Native Host والتوزيع

عند توزيع الإضافة يجب أن يحتوي Native Messaging manifest على:

- اسم المضيف `com.programmingsolutions.video_downloader`.
- مسار مطلق إلى `native_host_launcher.py` أو الملف التنفيذي المجمّع.
- `allowed_origins` لمعرّف الإضافة الفعلي.

لا تضع مسارات جهاز المطور أو معرّف تطوير مؤقت في نسخة الإنتاج. يجب إنشاء manifest مناسب لكل بيئة توزيع، كما يجب عدم رفع مفاتيح أو كوكيز أو ملفات تعريف مستخدم.

## حدود الدعم

لا يمكن ضمان كل المواقع لأن extractor يتأثر بتغييرات الموقع، الحساب، البلد، نوع البث، أو DRM. لا يحاول المشروع تجاوز DRM أو كسر التشفير أو تجاوز أنظمة المصادقة. عند الفشل، يجب الاحتفاظ برسالة الخطأ المفيدة بدل عرض رسالة عامة فقط.

## إضافة محرك جديد

قبل إضافة backend جديد:

1. حدد نوع المواقع التي لا يغطيها yt-dlp وgallery-dl وStreamlink.
2. اعزل backend في ملف داخل `engine`.
3. أعد نتيجة موحدة تحتوي على `ok` و`filepath` و`filename` و`extractor`.
4. أرسل التقدم إلى stderr بصيغة JSON فقط.
5. لا تسمح للـbackend بالكتابة خارج `outputDir`.
6. أضف اختبارًا لرابط عام وقابل للتنزيل.
7. حدّث README للمستخدم وEXPLAIN للمطور.
