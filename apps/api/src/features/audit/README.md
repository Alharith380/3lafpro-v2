# Audit — سجل العمليات (B2، Sprint 1)

التقاط تلقائي لكل مسار موسوم 🔐 في `ENDPOINTS.md`، وواجهة `audit.log()` المتفق عليها في القسم 6.

## الاستخدام

### 1) رقّم تلقائي على مسار موسوم 🔐

```ts
import { Audit } from '../../audit/presentation/decorators/audit.decorator';

@Get(':id')
@Audit({ action: 'USER_VIEW', entityType: 'USER', entityIdParam: 'id' })
getOne(@Param('id') id: string) { ... }
```

بعد نجاح المعالج يُسجَّل قيد: `actorId` (من) · `action` + `entityType` + `entityId` (ماذا) · `createdAt` (متى)،
مع `from`/`to` عند تغيير الحالة عبر `withAuditDetails(req, { from, to, metadata })`.

### 2) استدعاء مباشر من أي وحدة

```ts
constructor(private readonly audit: AuditService) {}
await this.audit.log({ actorId, action: 'X', entityType: 'Y', entityId });
```

الوحدة تضيف `AuditApplicationModule` إلى وحداتها وتستورد `AuditService` — لا تعدّل هذه الوحدة من الخارج.

## قاعدة

- فشل كتابة السجل يعني فشل الطلب (لا كشف بلا سجل).
- `/admin/audit-logs` (الفلاتر والعرض) في Sprint 7 — هنا التسجيل فقط.
