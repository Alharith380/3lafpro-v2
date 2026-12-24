# ENDPOINTS.md: العقد المشترك لمنصة 3LAF PRO

**الأطراف:** Backend (NestJS) · Mobile (React Native) · Web Admin (Next.js) · Mock Server (NestJS)

> **التقنيات المعتمدة:** الباك-إند كله **NestJS** (TypeScript، ويشمل الـ Mock Server والـ Jobs والـ Webhooks) مع PostgreSQL · لوحة الإدارة **Next.js** (واجهة فقط) · الموبايل **React Native**. لا منطق أعمال في الواجهات.
**القاعدة:** هذا الملف هو المرجع الوحيد. أي خلاف يُصحَّح في الكود لا في العقد، وأي تغيير في العقد يمرّ بموافقة الفريق كله ويُسجَّل في آخر الملف (سجل التغييرات).

> **ملاحظة مهمة:** المبالغ ونسب الربح والرسوم والمهل المذكورة هنا **أمثلة تقنية فقط**. القيم الحقيقية قرارات مفتوحة في عرض المستثمر، وتُخزَّن في `PlatformSettings` وتُقرأ من `GET /config` و`/admin/settings`، ولا تُكتب في الكود أبداً.

---

## 0. اتفاقيات عامة

| البند | القاعدة |
|---|---|
| Base URL | `/api/v1` |
| المصادقة | `Authorization: Bearer <accessToken>` (صلاحية 15 دقيقة) + `refreshToken` يُدوَّر عند كل تجديد (30 يوماً) |
| الصيغة | JSON بترميز UTF-8، والتواريخ ISO 8601 بتوقيت UTC، والمعرّفات نصوص (`string`) |
| اللغة | `Accept-Language: ar` افتراضياً، ورسائل الخطأ `message` بالعربية، والمعتمد في الكود هو `error.code` |
| المال | **أعداد صحيحة بالليرة السورية الجديدة** في حقول تنتهي بـ `Syp` (مثلاً `5000` = 5,000 ل.س، بلا كسور). العملة `SYP` وتُقرأ من `/config`، وكل الأرصدة والدفتر بها وحدها. الحساب والتقريب (نصف للأعلى إلى الليرة) في الخادم فقط. تُخزَّن بنوع `BIGINT` |
| سعر الدولار | **للعرض المرجعي** (`≈ $`) ولا يغيّر رصيداً ولا ديناً ولا قسطاً. **الاستثناء الوحيد:** الحد الأدنى للاستثمار (50 دولاراً) يُحوَّل بسعر وقت الإيداع ويُسجَّل المبلغ بالليرة. يأتي من `GET /fx/rate` |
| النسب | أعداد عشرية بالمئة (`7.5` = 7.5%) وتنتهي أسماء حقولها بـ `Percent` |
| الترقيم | `?page=1&limit=20` (الأقصى 100) و`?sort=createdAt:desc` |
| منع التكرار (Idempotency) | الترويسة `Idempotency-Key: <uuid>` **إجبارية** على كل `POST` مالي (موسوم بـ 💲 أدناه). تكرار نفس المفتاح بنفس الطلب يعيد الاستجابة الأولى نفسها، وبطلب مختلف يعيد `IDEMPOTENCY_CONFLICT` |
| الحد من الطلبات | عند التجاوز: HTTP 429 و`RATE_LIMITED` مع ترويسة `Retry-After` |
| **حماية الهوية** | لا يعيد أي endpoint لغير الإدارة `fullName` أو `phone` أو `email` أو `nationalId` لمستخدم آخر. الطرف الآخر يظهر **فقط** كـ `PublicParty` (alias + دور + منطقة). الإدارة وحدها ترى الهويات عبر `/admin/*`، وكل كشف يُسجَّل في سجل العمليات |

### غلاف الاستجابة

```json
// نجاح
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 87, "totalPages": 5 } }

// فشل
{ "success": false, "error": { "code": "CREDIT_LIMIT_EXCEEDED", "message": "تجاوزت سقف الدين المتاح", "details": { "availableSyp": 120000 } } }
```

`meta` يظهر في القوائم فقط. `details` اختياري.

### الأدوار

`FARMER` `TRADER` `MILL` `MILK_TRADER` `INVESTOR` `ADMIN`
في الجداول: **MEMBER** = أي دور من الأربعة الأولى (أعضاء السوق)، **ANY** = أي مستخدم مسجّل الدخول، **PUBLIC** = بلا تسجيل دخول.

### قواعد العمل الملزمة (تُفرض في الخادم)

- **الحليب:** الفلاح يبيع الحليب ولا يشتريه. تاجر الحليب يشتري الحليب فقط ولا يبيع أبداً. المخالفة: `MILK_RULE_VIOLATION`.
- **الدين:** للفلاح فقط وضمن سقف عضويته. المخالفة: `CREDIT_NOT_ALLOWED` أو `CREDIT_LIMIT_EXCEEDED`.
- **الإلغاء:** خلال ساعة من إنشاء الطلب فقط.
- **العروض:** لا تظهر قبل اعتماد الإدارة.
- **الدفع:** كل مال يدخل المنصة يمر عبر بوابة الدفع، ويُؤكَّد بالـ Webhook فقط، ويصدر له إيصال.
- **تأكيد الشراء بثلاث خطوات مسجّلة:** (1) المشتري يؤكد الطلب، (2) البائع يقبل، (3) المشتري يدفع.
- **الاشتراك السنوي:** لأعضاء السوق الأربعة، ولا يدفعه المستثمر.

---

## 1. الـ Enums (أسماؤها ثابتة)

| الاسم | القيم |
|---|---|
| `UserStatus` | `PENDING_VERIFICATION` `ACTIVE` `SUSPENDED` `BANNED` `CLOSED` |
| `KycStatus` | `NOT_SUBMITTED` `PENDING` `APPROVED` `REJECTED` |
| `ListingStatus` | `PENDING_APPROVAL` `ACTIVE` `PAUSED` `SOLD_OUT` `REJECTED` `REMOVED` |
| `PaymentStatus` | `PENDING` `SUCCEEDED` `FAILED` `EXPIRED` |
| `PaymentPurpose` | `WALLET_TOPUP` `INVESTMENT` |
| `Unit` | `KG` `TON` `BAG` `LITER` |
| `PaymentMode` | `CASH` `CREDIT` |
| `DeliveryMethod` | `PICKUP` `SELLER_DELIVERY` |
| `OrderStatus` | `PENDING_SELLER` `ACCEPTED` `AWAITING_PAYMENT` `AWAITING_CONTRACT` `FUNDED` `DELIVERED` `COMPLETED` `CANCELLED` `REJECTED` `EXPIRED` `DISPUTED` |
| `ContractStatus` | `PENDING_SIGNATURE` `SIGNED` `ACTIVE` `COMPLETED` `LATE` `DEFAULTED` `CANCELLED` |
| `InstallmentStatus` | `UPCOMING` `DUE` `PAID` `OVERDUE` |
| `InvestmentStatus` | `PENDING_CONFIRMATION` `ACTIVE` `MATURED` `WITHDRAWN` `REJECTED` |
| `AllocationStatus` | `FUNDED` `REPAYING` `REPAID` `COVERED_BY_RESERVE` |
| `RequestStatus` (إيداع/سحب) | `PENDING` `APPROVED` `REJECTED` `PAID` |
| `WithdrawalSource` | `PROFIT` `PRINCIPAL` `WALLET` |
| `DisputeType` | `WEIGHT` `QUALITY` `PAYMENT` `OTHER` |
| `DisputeStatus` | `OPEN` `UNDER_REVIEW` `RESOLVED` `REJECTED` |
| `DisputeOutcome` | `BUYER_FAVOR` `SELLER_FAVOR` `SPLIT` |
| `PenaltyLevel` | `WARNING` `CAP_REDUCTION` `SUSPENSION` `BAN` |
| `PenaltyReason` | `LATE_PAYMENT` `PRICE_MANIPULATION` `POOR_GOODS` `FRAUD` `OTHER` |
| `FxRateType` | `OFFICIAL` `MARKET` `MANUAL` |
| `LedgerAccountType` | `TREASURY` `USER_WALLET` `ESCROW` `PLATFORM_REVENUE` `RESERVE_FUND` `INVESTOR_PAYABLE` |
| `RevenueSource` | `SUBSCRIPTION` `FINANCE_MARGIN` `COMMISSION` `ADS` `SERVICES` |
| `NotificationType` | `KYC` `ORDER` `CONTRACT` `INSTALLMENT` `INVESTMENT` `WALLET` `DISPUTE` `PENALTY` `SYSTEM` |

---

## 2. أكواد الأخطاء (ثابتة)

### عامة
| الكود | HTTP | متى |
|---|---|---|
| `VALIDATION_ERROR` | 400 | بيانات ناقصة أو غير صالحة (`details.fields`) |
| `UNAUTHORIZED` | 401 | لا توكن أو منتهي |
| `FORBIDDEN` | 403 | الدور لا يملك الصلاحية |
| `NOT_FOUND` | 404 | غير موجود أو لا يخصّك |
| `CONFLICT` | 409 | تعارض عام |
| `IDEMPOTENCY_CONFLICT` | 409 | نفس المفتاح بطلب مختلف |
| `INVALID_STATE_TRANSITION` | 409 | الإجراء غير مسموح في الحالة الحالية |
| `RATE_LIMITED` | 429 | تجاوز الحد |
| `INTERNAL_ERROR` | 500 | خطأ غير متوقع |

### الهوية والحساب
| الكود | HTTP | متى |
|---|---|---|
| `INVALID_CREDENTIALS` | 401 | هاتف أو كلمة سر خاطئة |
| `OTP_INVALID` / `OTP_EXPIRED` | 400 | رمز التحقق خاطئ أو منتهٍ |
| `ACCOUNT_NOT_ACTIVE` | 403 | الحساب بانتظار التفعيل (`details.status`) |
| `ACCOUNT_SUSPENDED` | 403 | موقوف أو محظور |
| `DUPLICATE_IDENTITY` | 409 | هاتف أو بريد أو هوية وطنية أو جهاز مستعمل (لا حساب جديد بنفس البيانات) |
| `KYC_REQUIRED` | 403 | عملية تحتاج توثيقاً معتمداً |
| `KYC_ALREADY_SUBMITTED` | 409 | طلب توثيق قيد المراجعة |
| `MEMBERSHIP_REQUIRED` | 403 | يحتاج عضوية فعّالة |
| `MEMBERSHIP_CLOSE_BLOCKED` | 409 | لا إغلاق مع وجود دين أو طلب مفتوح (`details`) |

### السوق والطلبات
| الكود | HTTP | متى |
|---|---|---|
| `PRICE_OUT_OF_RANGE` | 400 | السعر خارج الحدّين (`details.minSyp`, `maxSyp`) |
| `LISTING_NOT_AVAILABLE` | 409 | العرض موقوف أو محذوف |
| `INSUFFICIENT_STOCK` | 409 | الكمية أكبر من المتاح (`details.availableQuantity`) |
| `MIN_ORDER_NOT_MET` | 400 | أقل من الحد الأدنى للطلب |
| `OWN_LISTING` | 400 | لا تشتري من نفسك |
| `CANCEL_NOT_ALLOWED` | 409 | الإلغاء غير مسموح في هذه الحالة |
| `DISPUTE_WINDOW_CLOSED` | 409 | انتهت مهلة فتح النزاع |
| `DISPUTE_EXISTS` | 409 | يوجد نزاع مفتوح لهذا الطلب |
| `MILK_RULE_VIOLATION` | 403 | مخالفة قاعدة الحليب |
| `CREDIT_NOT_ALLOWED` | 403 | الشراء بالدين لغير الفلاح |

### المال والدين
| الكود | HTTP | متى |
|---|---|---|
| `INSUFFICIENT_BALANCE` | 409 | رصيد المحفظة لا يكفي |
| `CREDIT_LIMIT_EXCEEDED` | 409 | تجاوز سقف الدين (`details.availableSyp`) |
| `TREASURY_INSUFFICIENT` | 409 | الخزينة لا تغطي التمويل الآن |
| `CONTRACT_NOT_SIGNED` | 409 | العملية تحتاج عقداً موقّعاً |
| `CONTRACT_EXPIRED` | 409 | انتهت مهلة توقيع العقد |
| `ALREADY_PAID` | 409 | القسط مسدَّد |
| `MIN_INVESTMENT` | 400 | أقل من الحد الأدنى للإيداع (`details.minSyp`) |
| `WITHDRAWAL_LOCKED` | 409 | السحب قبل انتهاء المدة (`details.unlockAt`) |
| `PAYMENT_PROVIDER_ERROR` | 502 | تعذّر إنشاء العملية لدى بوابة الدفع |
| `PAYMENT_SIGNATURE_INVALID` | 401 | توقيع Webhook غير صحيح |

### الملفات
| الكود | HTTP | متى |
|---|---|---|
| `FILE_TOO_LARGE` / `UNSUPPORTED_FILE` | 400 | حجم أو نوع غير مسموح |

### سعر الصرف
| الكود | HTTP | متى |
|---|---|---|
| `FX_PROVIDER_ERROR` | 502 | فشل المزوّد أو قيمته مرفوضة (يظهر للإدارة فقط عند التحديث اليدوي، ولا يوقف أي عملية مالية) |

---

## 3. الأشكال المشتركة (Schemas)

```jsonc
// PublicParty: الشكل الوحيد لطرف آخر
{ "alias": "تاجر #4821", "role": "TRADER", "region": "ريف دمشق", "membershipTier": "GOLD" }

// User (للمستخدم نفسه فقط)
{ "id": "u_1", "role": "FARMER", "fullName": "…", "phone": "+963…", "email": "…", "alias": "فلاح #1032",
  "region": "ريف دمشق", "status": "ACTIVE", "kycStatus": "APPROVED",
  "membership": { "planCode": "FARMER_BASIC", "expiresAt": "2027-01-01T00:00:00Z" },
  "createdAt": "…" }

// Listing
{ "id": "l_1", "title": "شعير علف", "description": "…", "categoryId": "c_1", "categoryName": "شعير",
  "quantity": 20000, "availableQuantity": 18000, "unit": "KG",
  "unitPriceSyp": 60, "minOrderQuantity": 500, "region": "ريف دمشق", "images": ["https://…"],
  "paymentOptions": { "cash": true, "credit": { "enabled": true, "termsDays": [30, 60, 90] } },
  "depositPercent": 10, "isPromoted": false, "status": "ACTIVE", "rejectionReason": null,
  "seller": { /* PublicParty */ }, "createdAt": "…" }

// FxSnapshot: سعر الدولار لحظة إنشاء العملية (أو null). يظهر في الحقل fx في Order وContract وInvestment وLedgerTx
{ "rateId": "fx_1", "sypPerUsd": 122.5, "rateType": "OFFICIAL", "at": "…" }

// Order
{ "id": "o_1", "reference": "ORD-2026-000123", "listing": { "id": "l_1", "title": "…", "unit": "KG" },
  "counterparty": { /* PublicParty للطرف الآخر */ }, "myRole": "BUYER",
  "quantity": 1000, "unitPriceSyp": 60, "subtotalSyp": 60000,
  "depositSyp": 6000, "commissionSyp": 1200,          // commissionSyp يراها البائع فقط وإلا null
  "paymentMode": "CREDIT", "deliveryMethod": "PICKUP", "note": "…",
  "status": "AWAITING_CONTRACT", "contractId": "k_1",
  "timeline": [ { "status": "PENDING_SELLER", "at": "…", "note": null } ],
  "createdAt": "…", "expiresAt": "…", "cancelDeadlineAt": "…" }   // createdAt + ساعة

// Contract
{ "id": "k_1", "reference": "CTR-2026-000045", "orderId": "o_1",
  "principalSyp": 54000, "markupPercent": 6, "totalDueSyp": 57240, "termDays": 60,
  "status": "PENDING_SIGNATURE", "termsVersion": "1.0", "termsText": "…", "signedAt": null,
  "installments": [ { "id": "i_1", "seq": 1, "dueDate": "…", "amountSyp": 28620, "paidSyp": 0, "status": "UPCOMING" } ] }

// Investment
{ "id": "inv_1", "principalSyp": 500000, "status": "ACTIVE", "currentRound": 1, "roundsCompleted": 0,
  "earnedProfitSyp": 0, "depositedAt": "…", "unlockAt": "…",    // unlockAt = depositedAt + 360 يوماً
  "createdAt": "…" }

// Allocation (لا تكشف الفلاح: مرجع صفقة وفئة فقط)
{ "id": "al_1", "dealRef": "CTR-2026-000045", "categoryName": "شعير", "amountSyp": 200000,
  "expectedProfitSyp": 15000, "dueDate": "…", "status": "REPAYING", "round": 1 }

// Wallet
{ "balanceSyp": 150000, "heldSyp": 6000, "availableSyp": 144000, "currency": "SYP" }

// LedgerTx (ما يراه المستخدم من دفتره)
{ "id": "tx_1", "type": "TOPUP", "amountSyp": 50000, "direction": "IN", "balanceAfterSyp": 150000,
  "ref": { "type": "TOPUP", "id": "tp_1" }, "description": "إيداع", "createdAt": "…" }

// Notification
{ "id": "n_1", "type": "ORDER", "title": "…", "message": "…", "isRead": false,
  "data": { "entity": "ORDER", "id": "o_1" }, "createdAt": "…" }

// FileRef
{ "id": "f_1", "url": "https://…", "mimeType": "image/jpeg", "sizeBytes": 183422 }
```

---

## 4. الـ Endpoints

الرمز 💲 = يتطلب `Idempotency-Key`. الرمز 🔐 = يُسجَّل في سجل العمليات تلقائياً.
عمود **الملكية**: B1 أو B2 (مطوّر الباك المسؤول).

### 4.1 المنصة (B1)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| GET | `/health` | PUBLIC | | `{ status:"ok", version, time }` |
| GET | `/config` | PUBLIC | | `{ currency:"SYP", minInvestmentUsd:50, minInvestmentSyp, creditTermsDays:[…], regions:[…], units:[…], investmentRounds:3, principalLockDays:360, orderCancelMinutes:60, supportContact, minAppVersion:{android,ios} }` (`minInvestmentSyp` محسوب بالسعر الحالي أو `null`) |
| GET | `/fx/rate` | ANY | | `{ sypPerUsd, rateType, source, fetchedAt, stale }` (`sypPerUsd=null` إن لم يتوفر سعر) |
| GET | `/admin/fx/rates` | ADMIN | `?from=&to=` | سجل الأسعار المقبولة والمرفوضة |
| POST | `/admin/fx/refresh` 🔐 | ADMIN | | السعر الجديد · `FX_PROVIDER_ERROR` |
| PUT | `/admin/fx/override` 🔐 | ADMIN | `{ sypPerUsd, reason, expiresAt }` | سعر `MANUAL` (`sypPerUsd:null` يلغيه) |

**ربط مزوّد سعر الدولار (B1):**

- واجهة داخلية واحدة `FxProvider.fetch() → { sypPerUsd, rateType, providerTime }`، ولكل مزوّد محوّل (Adapter). تغيير المزوّد لا يمس العقد ولا التطبيق.
- المتغيرات: `FX_PROVIDER` و`FX_API_URL` و`FX_API_KEY` (سرّ في الخادم فقط) و`FX_PROVIDER_UNIT=NEW|OLD`. منذ 1/1/2026 تساوي 100 ليرة قديمة ليرة جديدة والرمز بقي `SYP`، فإن أعاد المزوّد القديمة يقسم المحوّل على 100.
- Job دوري يجلب السعر ويخزّنه (`fxRefreshMinutes`). كل السجلات تبقى ولا تُعدَّل.
- حماية: السعر الذي يختلف عن آخر سعر مقبول بأكثر من `fxMaxChangePercent` يُرفض ويُنبَّه المدير، ويعتمده يدوياً إن كان صحيحاً. أول سعر يعتمده المدير.
- عند الانقطاع يبقى آخر سعر مقبول مع `stale=true` بعد `fxStaleAfterMinutes`.
- في Mock وStaging محوّل ثابت لا يحتاج مفتاحاً.

### 4.2 المصادقة (B1)

| Method | Path | الدور | الطلب | `data` / الأخطاء |
|---|---|---|---|---|
| POST | `/auth/register` | PUBLIC | `{ role, fullName, phone, email, password, region, nationalId, deviceId }` (الأدوار المسموحة: `FARMER` `TRADER` `MILL` `MILK_TRADER` `INVESTOR`) | `201` `{ user, otpSent:true }` · `DUPLICATE_IDENTITY` `VALIDATION_ERROR` |
| POST | `/auth/otp/send` | PUBLIC | `{ phone, purpose:"REGISTER"\|"RESET" }` | `{ sent:true, resendAfterSeconds }` · `RATE_LIMITED` |
| POST | `/auth/otp/verify` | PUBLIC | `{ phone, code, purpose }` | تسجيل: `{ user, accessToken, refreshToken, expiresIn }` · `OTP_INVALID` `OTP_EXPIRED` |
| POST | `/auth/login` | PUBLIC | `{ phone, password, deviceId }` | `{ user, accessToken, refreshToken, expiresIn }` · `INVALID_CREDENTIALS` `ACCOUNT_SUSPENDED` |
| POST | `/auth/refresh` | PUBLIC | `{ refreshToken }` | `{ accessToken, refreshToken, expiresIn }` · `UNAUTHORIZED` |
| POST | `/auth/logout` | ANY | `{ refreshToken }` | `{ ok:true }` |
| POST | `/auth/forgot-password` | PUBLIC | `{ phone }` | `{ sent:true }` |
| POST | `/auth/reset-password` | PUBLIC | `{ phone, code, newPassword }` | `{ ok:true }` · `OTP_INVALID` |
| GET | `/auth/me` | ANY | | `User` |
| PATCH | `/auth/me` | ANY | `{ fullName?, email?, region? }` (لا يُعدَّل الهاتف ولا الدور) | `User` |
| POST | `/auth/change-password` | ANY | `{ currentPassword, newPassword }` | `{ ok:true }` · `INVALID_CREDENTIALS` |

### 4.3 الملفات (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| POST | `/files/upload-url` | ANY | `{ purpose:"KYC"\|"LISTING"\|"RECEIPT"\|"DISPUTE", mimeType, sizeBytes }` | `{ fileId, uploadUrl, expiresAt }` · `FILE_TOO_LARGE` `UNSUPPORTED_FILE` |
| POST | `/files/:id/confirm` | ANY | | `FileRef` (بعد الرفع المباشر) |
| GET | `/files/:id` | ANY (مالك الملف أو الإدارة) | | `FileRef` برابط موقّع مؤقت |

الرفع مباشر إلى التخزين عبر `uploadUrl` (تجنباً لحد حجم الطلب في الاستضافة)، ثم `confirm`.

### 4.4 التوثيق KYC (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| POST | `/kyc` | ANY (غير الإدارة) | `{ nationalId, fullNameOnId, idFrontFileId, idBackFileId, selfieFileId, businessDocFileId? }` | `{ id, status:"PENDING" }` · `KYC_ALREADY_SUBMITTED` |
| GET | `/kyc/me` | ANY | | `{ status, rejectionReason?, submittedAt }` |
| GET | `/admin/kyc` | ADMIN | `?status=&role=` | قائمة `{ id, userId, role, status, submittedAt }` |
| GET | `/admin/kyc/:id` | ADMIN 🔐 | | التفاصيل مع روابط الملفات والهوية الكاملة |
| POST | `/admin/kyc/:id/approve` | ADMIN 🔐 | | `{ status:"APPROVED" }` ويصبح المستخدم `ACTIVE` |
| POST | `/admin/kyc/:id/reject` | ADMIN 🔐 | `{ reason }` | `{ status:"REJECTED" }` |

### 4.5 العضويات (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| GET | `/memberships/plans` | ANY | `?role=` | `[ { id, code, role, name, annualFeeSyp, creditLimitSyp, freeAdsPerMonth, priorityLevel, features:[…] } ]` |
| POST | `/memberships/subscribe` 💲 | MEMBER | `{ planId }` (يُخصم من المحفظة) | `{ membership }` · `INSUFFICIENT_BALANCE` `KYC_REQUIRED` `CONFLICT` (عضوية فعّالة) |
| GET | `/memberships/me` | MEMBER | | `{ planCode, creditLimitSyp, usedCreditSyp, availableCreditSyp, expiresAt, freeAdsLeft }` |
| POST | `/memberships/renew` 💲 | MEMBER | `{}` (تجديد الخطة نفسها قبل الانتهاء أو بعده، من المحفظة) | `{ membership }` · `INSUFFICIENT_BALANCE` `INVALID_STATE_TRANSITION` |
| POST | `/memberships/close-request` | MEMBER | `{ reason }` | `{ id, status:"PENDING" }` · `MEMBERSHIP_CLOSE_BLOCKED` |
| POST | `/admin/membership-closures/:id/approve` | ADMIN 🔐 | | `{ status:"APPROVED" }` |
| GET | `/admin/membership-closures` | ADMIN | `?status=` | قائمة |
| POST | `/admin/membership-closures/:id/reject` | ADMIN 🔐 | `{ reason }` | `{ status:"REJECTED" }` |
| GET/POST/PATCH | `/admin/membership-plans[/:id]` | ADMIN 🔐 | حقول الخطة | الخطة |

لا تغيير عضوية إلا بإغلاق كامل وتسديد كل الدين ثم اشتراك جديد.

### 4.6 المحفظة (B1)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| GET | `/wallet` | ANY | | `Wallet` |
| GET | `/wallet/transactions` | ANY | `?type=&from=&to=` | قائمة `LedgerTx` |
| POST | `/wallet/topups` 💲 | ANY | `{ amountSyp }` | `201 { paymentId, checkoutUrl, status:"PENDING" }` · `PAYMENT_PROVIDER_ERROR` |
| GET | `/wallet/topups` | ANY | | قائمة عمليات الإيداع |
| POST | `/wallet/withdrawals` 💲 | ANY | `{ amountSyp, source, payoutDetails:{ method, accountRef } }` | `{ id, status:"PENDING" }` · `INSUFFICIENT_BALANCE` `WITHDRAWAL_LOCKED` |
| GET | `/wallet/withdrawals` | ANY | | قائمة طلباتي |
| GET | `/admin/payments` · `/admin/withdrawals` | ADMIN | `?status=` | قوائم |
| POST | `/admin/withdrawals/:id/approve` 🔐 | ADMIN | | يحجز المبلغ |
| POST | `/admin/withdrawals/:id/mark-paid` 💲🔐 | ADMIN | `{ payoutRef }` | يقيّد الصرف النهائي |
| POST | `/admin/withdrawals/:id/reject` 🔐 | ADMIN | `{ reason }` | |

### 4.7 المستثمرون (B1)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| POST | `/investments` 💲 | INVESTOR (`ACTIVE` فقط) | `{ amountSyp }` | `201 { investment, paymentId, checkoutUrl }` بحالة `PENDING_CONFIRMATION` · `MIN_INVESTMENT` `KYC_REQUIRED` `CONFLICT` (لا سعر صرف) `PAYMENT_PROVIDER_ERROR` |
| GET | `/investments` | INVESTOR | | قائمة `Investment` |
| GET | `/investments/:id` | INVESTOR | | `{ investment, allocations:[Allocation], rounds:[{ round, status, profitSyp, settledAt }] }` |
| GET | `/investor/dashboard` | INVESTOR | | `{ totalInvestedSyp, activeAllocatedSyp, idleSyp, earnedProfitSyp, expectedProfitSyp, nextDueDate, nextUnlockAt, upcoming:[{ dealRef, dueDate, amountSyp }] }` |
| GET | `/investor/statement` | INVESTOR | `?from=&to=&format=json\|csv` | كشف الدفتر المركزي لحسابه |
| GET | `/admin/investments` | ADMIN | `?status=` | قائمة |

المستثمر لا يختار صفقة بعينها، والمنصة توزّع أمواله تلقائياً. يصبح الاستثمار `ACTIVE` عند نجاح الدفع.

### 4.7.1 الدفع والإيصالات (B1)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| GET | `/payments/:id` | صاحب العملية | | `{ id, purpose, amountSyp, status, createdAt, invoiceId? }` |
| POST | `/payments/webhook/:provider` | PUBLIC (موقَّع) | حمولة المزوّد | `{ ok:true }` · `PAYMENT_SIGNATURE_INVALID`. تكرار الإشعار لا يقيّد مرتين |
| GET | `/invoices` | ANY | `?from=&to=` | قائمة إيصالاتي وفواتيري |
| GET | `/invoices/:id` | صاحبها أو الإدارة | | `{ id, number, type, amountSyp, ref, issuedAt }` |

المزوّد قرار مفتوح: واجهة `PaymentProvider` واحدة، ومحوّل تجريبي في Mock وStaging. لا مال حقيقي قبل حسم المزوّد والوضع القانوني.

### 4.8 التصنيفات وسياسة الأسعار (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| GET | `/categories` | ANY | | `[ { id, name, unit, parentId?, isMilk } ]` |
| GET | `/price-policies` | ANY | `?categoryId=` | `[ { categoryId, minPriceSyp, maxPriceSyp, updatedAt } ]` (السعر لكل وحدة) |
| POST/PATCH | `/admin/categories[/:id]` | ADMIN 🔐 | `{ name, unit, isMilk }` | |
| PUT | `/admin/price-policies/:categoryId` 🔐 | ADMIN | `{ minPriceSyp, maxPriceSyp }` | `VALIDATION_ERROR` إن كان الأدنى أكبر من الأعلى |

### 4.9 العروض (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| POST | `/listings` | MEMBER عدا `MILK_TRADER` (`ACTIVE` + عضوية) | `{ title, description, categoryId, quantity, unit, unitPriceSyp, minOrderQuantity, region, imageFileIds:[…], paymentOptions, depositPercent }` | `201 Listing` بحالة `PENDING_APPROVAL` · `PRICE_OUT_OF_RANGE` `MEMBERSHIP_REQUIRED` `MILK_RULE_VIOLATION` |
| GET | `/listings` | ANY | `?q=&categoryId=&region=&sellerRole=&minPriceSyp=&maxPriceSyp=&paymentMode=&sort=price\|date\|promoted` | قائمة `Listing` (المميّزة أولاً ثم حسب أولوية عضوية البائع) |
| GET | `/listings/mine` | MEMBER | `?status=` | قائمة |
| GET | `/listings/:id` | ANY | | `Listing` |
| PATCH | `/listings/:id` | المالك | حقول العرض | `Listing` ويعود `PENDING_APPROVAL` · `PRICE_OUT_OF_RANGE` |
| PATCH | `/listings/:id/status` | المالك | `{ status:"ACTIVE"\|"PAUSED" }` | `Listing` |
| DELETE | `/listings/:id` | المالك | | `{ ok:true }` (حذف منطقي) |
| POST | `/listings/:id/promote` 💲 | المالك | `{ days }` (يستهلك الحصة المجانية ثم يخصم من المحفظة) | `{ isPromoted:true, promotedUntil, chargedSyp }` |
| GET | `/admin/listings` | ADMIN | `?status=` | قائمة |
| POST | `/admin/listings/:id/approve` 🔐 | ADMIN | | `Listing` ← `ACTIVE` |
| POST | `/admin/listings/:id/reject` 🔐 | ADMIN | `{ reason }` | `Listing` ← `REJECTED` |

`GET /listings` يعيد المعتمد فقط.

### 4.10 الطلبات (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| POST | `/orders` 💲 | MEMBER (مشترٍ) | `{ listingId, quantity, paymentMode, creditTermDays?, deliveryMethod, note? }` | `201 Order` بحالة `PENDING_SELLER` · `INSUFFICIENT_STOCK` `MIN_ORDER_NOT_MET` `OWN_LISTING` `LISTING_NOT_AVAILABLE` `CREDIT_LIMIT_EXCEEDED` `CREDIT_NOT_ALLOWED` `MILK_RULE_VIOLATION` |
| GET | `/orders` | MEMBER | `?as=buyer\|seller&status=` | قائمة `Order` |
| GET | `/orders/:id` | طرف في الطلب | | `Order` |
| POST | `/orders/:id/accept` | البائع | | `Order` ← `AWAITING_PAYMENT` |
| POST | `/orders/:id/reject` | البائع | `{ reason }` | `Order` ← `REJECTED` وتُحرَّر الكمية |
| POST | `/orders/:id/pay` 💲 | المشتري | `{}` (العربون ثم المتبقي نقداً من المحفظة إلى الضمان) | نقدي: `Order` ← `FUNDED` · دين: يدفع العربون فقط ← `AWAITING_CONTRACT` · `INSUFFICIENT_BALANCE` |
| POST | `/orders/:id/deliver` | البائع | `{ note? }` | `Order` ← `DELIVERED` |
| POST | `/orders/:id/confirm-delivery` 💲 | المشتري | | `Order` ← `COMPLETED` وتُحرَّر أموال الضمان للبائع بعد خصم العمولة، ويفعَّل العقد إن وُجد. والتأكيد التلقائي بعد مهلة من الإعدادات |
| POST | `/orders/:id/cancel` 💲 | طرف | `{ confirm:boolean, reason? }` | خلال ساعة من الإنشاء فقط. `confirm=false` معاينة `{ allowed, refundSyp, forfeitSyp:0, reason }` · `confirm=true` ينفّذ · `CANCEL_NOT_ALLOWED` |

مسار الحالات: `PENDING_SELLER → ACCEPTED/REJECTED/EXPIRED`، ثم `AWAITING_PAYMENT`، ثم (دين فقط) `AWAITING_CONTRACT`، ثم `FUNDED → DELIVERED → COMPLETED`. من `DELIVERED` يمكن فتح نزاع فيصبح `DISPUTED`.

### 4.11 الدين والعقود (B1)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| GET | `/credit/limit` | FARMER | | `{ limitSyp, usedSyp, availableSyp, standing:"GOOD"\|"WARNED"\|"REDUCED" }` |
| POST | `/credit/quote` | FARMER | `{ listingId, quantity, termDays }` | `{ cashTotalSyp, depositSyp, financedSyp, markupPercent, markupSyp, totalDueSyp, installmentsCount, schedulePreview:[{ seq, dueDate, amountSyp }] }` · `CREDIT_LIMIT_EXCEEDED` `CREDIT_NOT_ALLOWED` |
| POST | `/contracts` 💲 | المشتري | `{ orderId, termDays }` | `201 Contract` بحالة `PENDING_SIGNATURE` (يُنشأ بعد `AWAITING_CONTRACT`) · `CREDIT_LIMIT_EXCEEDED` `TREASURY_INSUFFICIENT` |
| GET | `/contracts` | MEMBER | `?status=` | قائمة |
| GET | `/contracts/:id` | المشتري | | `Contract` |
| POST | `/contracts/:id/sign-otp` | المشتري | | `{ sent:true }` |
| POST | `/contracts/:id/sign` 💲 | المشتري | `{ otpCode }` | `Contract` ← `SIGNED`، يُموَّل الضمان من الخزينة، والطلب ← `FUNDED` · `OTP_INVALID` `CONTRACT_EXPIRED` `TREASURY_INSUFFICIENT` |
| GET | `/contracts/:id/installments` | المشتري | | `[ Installment ]` |
| POST | `/installments/:id/pay` 💲 | المشتري | `{ amountSyp? }` (الافتراضي كامل القسط، ويجوز الجزئي) | `{ installment, contract }` · `INSUFFICIENT_BALANCE` `ALREADY_PAID` |
| POST | `/contracts/:id/settle` 💲 | المشتري | `{}` (سداد مبكر كامل) | `Contract` ← `COMPLETED` |
| GET | `/admin/contracts` | ADMIN | `?status=&overdue=true` | قائمة |
| GET | `/admin/contracts/:id` | ADMIN 🔐 | | العقد وأقساطه وسجل القضية |
| POST | `/admin/contracts/:id/mark-default` 💲🔐 | ADMIN | `{ reason }` | `Contract` ← `DEFAULTED`، تدفع الخزينة المستثمرين فوراً |
| PATCH | `/admin/contracts/:id/legal-case` 🔐 | ADMIN | `{ status, notes, recoveredSyp? }` | سجل القضية |

### 4.12 النزاعات (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| POST | `/disputes` | طرف في طلب `DELIVERED` أو `COMPLETED` | `{ orderId, type, description, evidenceFileIds:[…] }` | `201 Dispute` · `DISPUTE_WINDOW_CLOSED` `DISPUTE_EXISTS` |
| GET | `/disputes` | MEMBER | `?status=` | قائمة |
| GET | `/disputes/:id` | طرف | | `{ dispute, messages:[{ id, author:"ME"\|"OTHER"\|"ADMIN", text, fileIds, createdAt }] }` |
| POST | `/disputes/:id/messages` | طرف | `{ text, fileIds? }` | الرسالة |
| GET | `/admin/disputes` | ADMIN | `?status=` | قائمة |
| GET | `/admin/disputes/:id` | ADMIN 🔐 | | النزاع ورسائله وأدلته |
| POST | `/admin/disputes/:id/messages` | ADMIN 🔐 | `{ text, fileIds? }` | الرسالة |
| POST | `/admin/disputes/:id/resolve` 💲🔐 | ADMIN | `{ outcome, buyerRefundSyp?, sellerReleaseSyp?, penalty?:{ userId, level, reason }, notes }` | `Dispute` ← `RESOLVED` |

فتح النزاع يجمّد أموال الضمان ويضع الطلب `DISPUTED` حتى القرار.

### 4.13 العقوبات (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| GET | `/penalties/me` | MEMBER | | `{ standing, active:[{ id, level, reason, createdAt, expiresAt? }], creditLimitAfterPenaltySyp }` |
| GET | `/admin/penalties` | ADMIN | `?userId=&level=` | قائمة |
| POST | `/admin/penalties` 🔐 | ADMIN | `{ userId, level, reason, notes }` | العقوبة |
| POST | `/admin/penalties/:id/revoke` 🔐 | ADMIN | `{ reason }` | |

التدرّج: `WARNING → CAP_REDUCTION → SUSPENSION → BAN`، ويُطبَّق تلقائياً عند التأخر حسب عتبات الإعدادات.

### 4.14 الإشعارات والأجهزة (B2)

| Method | Path | الدور | الطلب | `data` |
|---|---|---|---|---|
| GET | `/notifications` | ANY | `?isRead=&type=` | قائمة `Notification` + `meta.unreadCount` |
| PATCH | `/notifications/:id/read` | ANY | | `Notification` |
| POST | `/notifications/read-all` | ANY | | `{ updated }` |
| GET/PUT | `/notifications/preferences` | ANY | `{ push:boolean, types:{ ORDER:true, … } }` | التفضيلات (إشعارات الأمان والمال لا تُعطَّل) |
| POST | `/devices` | ANY | `{ pushToken, platform:"android"\|"ios", deviceId }` | `{ ok:true }` |
| DELETE | `/devices/:pushToken` | ANY | | `{ ok:true }` |
| POST | `/admin/notifications/broadcast` 🔐 | ADMIN | `{ title, message, roles?:[…] }` | `{ queued }` |

### 4.15 الإدارة والتشغيل

| Method | Path | الدور | الملكية | الطلب / `data` |
|---|---|---|---|---|
| GET | `/admin/users` | ADMIN | B2 | `?role=&status=&q=` قائمة بالهويات الكاملة |
| GET | `/admin/users/:id` | ADMIN 🔐 | B2 | ملف 360: الهوية، العضوية، الدين، العقوبات، الطلبات |
| PATCH | `/admin/users/:id/status` | ADMIN 🔐 | B2 | `{ status, reason }` |
| GET | `/admin/orders/:id/parties` | ADMIN 🔐 | B2 | يكشف هويتي الطرفين، ويُسجَّل الكشف دائماً |
| GET | `/admin/orders` | ADMIN | B2 | `?status=&from=&to=` قائمة |
| GET | `/admin/audit-logs` | ADMIN | B2 | `?userId=&entityType=&action=&from=&to=` |
| GET | `/admin/treasury` | ADMIN | B1 | `{ totalFundsSyp, allocatedSyp, availableSyp, reserveSyp, reserveTargetSyp, utilizationPercent, investorsCount, exposureByStatus }` |
| POST | `/admin/treasury/adjustments` 💲🔐 | ADMIN | B1 | `{ type:"RESERVE_TOPUP"\|"CORRECTION", amountSyp, reason }` |
| GET | `/admin/ledger/entries` | ADMIN | B1 | `?account=&refType=&from=&to=` |
| GET | `/admin/ledger/integrity` | ADMIN | B1 | `{ balanced:boolean, debitsSyp, creditsSyp, mismatches:[…], checkedAt }` |
| GET/PUT | `/admin/settings` | ADMIN 🔐 | B1 | المفاتيح أدناه |

**مفاتيح `PlatformSettings`** (القيم قرارات مفتوحة، لا تُثبَّت في الكود):

```jsonc
{ "investorProfitPercentPerRound": null,        // قرار مفتوح
  "investmentRounds": 3, "principalLockDays": 360, "minInvestmentUsd": 50,
  "orderCancelMinutes": 60,
  "fxRateType": null,                           // قرار مفتوح: OFFICIAL أو MARKET
  "fxRefreshMinutes": 60, "fxStaleAfterMinutes": 180, "fxMaxChangePercent": 15,
  "treasuryMaxSyp": null, "reserveTargetPercent": null,
  "creditMarkupByTermDays": { "30": null, "60": null, "90": null },
  "commissionPercent": null, "depositDefaultPercent": null,
  "orderSellerResponseHours": 24, "deliveryAutoConfirmHours": 48, "contractSignMinutes": 30,
  "disputeWindowHours": 72, "defaultAfterOverdueDays": null,
  "penaltyThresholds": { "warningAfterOverdueDays": null, "capReductionAfter": null, "suspensionAfter": null, "banAfter": null },
  "allowProfitReinvest": null, "allowPartialWithdraw": null }
```

### 4.16 التقارير

| Method | Path | الدور | الملكية | `data` |
|---|---|---|---|---|
| GET | `/admin/reports/summary` | ADMIN | B2 | `{ usersByRole, activeListings, ordersCount, gmvSyp, completedOrders, openDisputes, pendingKyc }` |
| GET | `/admin/reports/marketplace` | ADMIN | B2 | `?groupBy=day\|category\|region&from=&to=` |
| GET | `/admin/reports/portfolio` | ADMIN | B1 | `{ financedSyp, repaidSyp, outstandingSyp, overdueSyp, defaultRatePercent, aging:{ "0-30", "31-60", "61-90", "90+" } }` |
| GET | `/admin/reports/revenue` | ADMIN | B1 | `?from=&to=&format=json\|csv` ← `{ bySource:{ SUBSCRIPTION, FINANCE_MARGIN, COMMISSION, ADS, SERVICES }, totalSyp }` |

---

## 5. الأحداث الداخلية (Backend فقط)

تُنشر عبر ناقل أحداث داخلي مع جدول Outbox لضمان عدم ضياعها، ومستمعوها في وحداتهم فقط، ولا يستدعي أحد وحدة الآخر مباشرة.

| الحدث | يُطلقه | يستمع إليه |
|---|---|---|
| `kyc.approved` / `kyc.rejected` | B2 | B1 (تفعيل المستثمر)، B2 (إشعار) |
| `order.created` `order.accepted` `order.rejected` `order.cancelled` | B2 | B2 (إشعارات) |
| `order.delivered` / `order.completed` | B2 | B1 (تفعيل العقد وتحرير الضمان وتسجيل العمولة) |
| `contract.signed` | B1 | B2 (الطلب ← `FUNDED`) |
| `financing.funded` | B1 | B2 (إشعار البائع) |
| `installment.dueSoon` `installment.overdue` `installment.paid` | B1 | B2 (إشعارات + العقوبات) |
| `contract.defaulted` | B1 | B2 (عقوبة ومنع) |
| `investment.confirmed` `investment.roundSettled` | B1 | B2 (إشعار) |
| `withdrawal.approved` | B1 | B2 (إشعار) |
| `dispute.opened` / `dispute.resolved` | B2 | B1 (تجميد وتحرير الضمان) |
| `penalty.applied` | B2 | B1 (سقف الدين الفعّال) |
| `membership.activated` `membership.expired` | B2 | B1 (قيد الإيراد) |
| `payment.succeeded` `payment.failed` | B1 | B1 (قيد الدفتر والإيصال)، B2 (إشعار) |
| `listing.approved` / `listing.rejected` | B2 | B2 (إشعار) |

## 6. الواجهات الداخلية بين الوحدتين (تُسلَّم مبكراً)

**يوفّرها B1:**
`ledger.post(entries, { idempotencyKey })` · `wallet.getBalance(userId)` · `escrow.hold|release|refund(orderId, amountSyp)` · `credit.availableLimit(userId)` · `revenue.record(source, amountSyp, ref)` · `requireRole(...roles)` وحماية JWT.

**يوفّرها B2:**
`userStanding.assertActive(userId)` · `membership.getCreditLimit(userId)` · `notify(userId, template, data)` · `audit.log(actor, action, entity)` · `generateAlias(role)` · `penalty.apply(userId, level, reason)`.

## 7. قواعد الـ Mock Server

1. يطابق هذا الملف حرفياً في المسارات والأشكال والأخطاء.
2. كلمة `mock-error: <CODE>` في ترويسة الطلب تجبره على إعادة ذلك الخطأ (لاختبار الواجهات).
3. رمز OTP في Mock و Staging هو `123456`.
4. يحاكي الحالات: طلب يمرّ من `PENDING_SELLER` إلى `COMPLETED` بتأخير بسيط، وقسط متأخر، ومستثمر بأربع صفقات.

## 8. سجل التغييرات

| التاريخ | التغيير | بواسطة |
|---|---|---|
| 2026-12-21 | الإصدار الأول | |
| 2026-12-21 | 1.1: العملة ليرة سورية (`Cents` ← `Syp`)، سعر الدولار المرجعي (`/fx`)، ومسارات إدارة ناقصة للوحة الويب | |
| 2026-12-23 | تغيير إطار الباك-إند من Next.js إلى NestJS (خادم فقط، Express) — المسارات وأشكال الاستجابة `{success,data,meta,error}` وجداول الأكواد والأحداث كما هي **دون أي تغيير على العقد**؛ معمارية Feature-First بأربع طبقات كما هي. (بانتظار إبلاغ B2 قبل الدفع) | B1 |
| 2026-12-24 | 2.0: اعتماد قواعد ملف التعريف (الحليب، دين الفلاح فقط، إلغاء الساعة، اعتماد العروض، ثلاث خطوات)، بوابة الدفع والإيصالات بدل الإيداع اليدوي، تجديد الاشتراك، حد الاستثمار 50$. **تغيير كاسر للعقد، يحتاج موافقة B2 ومطوّر الموبايل** | B1 |
