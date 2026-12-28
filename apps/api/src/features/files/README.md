# Files — الملفات (B2، Sprint 1)

المسارات كما في العقد (القسم 4.3):

| Method | Path | الدور |
|---|---|---|
| POST | `/files/upload-url` | ANY |
| POST | `/files/:id/confirm` | ANY |
| GET | `/files/:id` | مالك الملف أو الإدارة |

## القواعد

- **رفع مباشر**: `upload-url` يعيد رابطاً موقّعاً HMAC ينتهي خلال 15 دقيقة، ثم `confirm`.
- **حدود القبول** (`domain/file.policy.ts`): الحد الأقصى **10 ميجابايت**، والأنواع
  `image/jpeg` `image/png` `image/webp` `application/pdf` — المخالفة `FILE_TOO_LARGE` / `UNSUPPORTED_FILE`.
- **الملكية**: قراءة ملف شخص آخر تعيد `NOT_FOUND` (لا يُكشف وجود الملف)، والإدارة تستطيع القراءة.
- روابط القراءة موقّعة وقصيرة العمر (10 دقائق) ومرتبطة بنوع المحتوى.

## مساعد التخزين المحلي (ليس جزءاً من العقد)

`PUT /files/local-upload/:storageKey` و`GET /files/content/:storageKey` ينفّذان الرفع
والقراءة على القرص محلياً بروابط موقّعة — بمثابة `PUT /mock-upload` في الـ Mock.
في الإنتاج يُستبدل `LocalStorageAdapter` بمزوّد سحابي (S3/R2) خلف `StoragePort`
دون تغيير المسارات المعتمدة في العقد.

متغيرات البيئة: `UPLOAD_DIR` · `PUBLIC_BASE_URL` · `FILE_SIGNING_SECRET`.
