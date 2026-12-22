# CodeMentor AI: دليل النشر

آخر تحقق: 2026-11-27. النسخة المنشورة (`dotnet publish -c Release`) جُرّبت محلياً بوضع `Production`: تقلع، والمناطق التجريبية تعطي 404، وقواعد الأمان تعمل. **لم تُجرَّب على استضافة حقيقية.**

## 1. قرارات تحتاجها قبل البدء

| القرار | خيارات | ملاحظة |
|---|---|---|
| الاستضافة | Azure App Service + Azure SQL، أو VPS (Windows/Linux) + SQL Server | تحتاج .NET 10 Runtime (ASP.NET Core) |
| الدومين و HTTPS | دومين + شهادة (Let's Encrypt أو شهادة المنصة) | بدونه لا تعمل الكوكيز الآمنة |
| مزود الإيميل | SendGrid / Resend / Mailgun / Gmail SMTP للتجربة فقط | مطلوب لتأكيد الإيميل واستعادة كلمة المرور |
| المساعد الذكي | تفعيله بمفتاح Gemini أو OpenAI، أو تركه معطلاً | بدون مفتاح يعمل الموقع والمساعد يعطي ردوداً جاهزة |

## 2. الإعدادات (متغيرات بيئة؛ الشرطة المزدوجة تعني مستوى جديد)

**إلزامي**

| المتغير | القيمة |
|---|---|
| `ASPNETCORE_ENVIRONMENT` | `Production` |
| `ConnectionStrings__DefaultConnection` | نص اتصال قاعدة الإنتاج (لا يوضع في الملفات) |
| `Auth__Origins__0` | عنوان الموقع بالضبط، مثل `https://your-domain.com` (بدونه كل طلب POST يُرفض 403) |
| `Auth__PublicBaseUrl` | نفس العنوان؛ يُستخدم في روابط الإيميل (بدونه يفشل إرسال روابط التأكيد والاستعادة) |
| `Email__Host` / `Email__Port` / `Email__User` / `Email__Password` / `Email__From` | بيانات SMTP (`Email__EnableSsl` الافتراضي true) |

**إذا كان خلف proxy أو Azure أو nginx**

| المتغير | القيمة | السبب |
|---|---|---|
| `ASPNETCORE_FORWARDEDHEADERS_ENABLED` | `true` | وإلا يرى التطبيق كل الزوار بنفس الـ IP فيتعطل تحديد المحاولات |
| `ASPNETCORE_HTTPS_PORT` | `443` | يُسكت تحذير "Failed to determine the https port" |

**اختياري**

| المتغير | القيمة |
|---|---|
| `GEMINI_API_KEY` (+ `GEMINI_MODEL`) أو `OPENAI_API_KEY` + `OPENAI_MODEL` | تفعيل المساعد الحي |
| `Features__Preview` | `false` (الافتراضي). `true` يعيد الأقسام التجريبية (أدمن، شركات، mentoring...) وهي غير جاهزة للجمهور |
| `Auth__RequireEmailVerification` | `true` (الافتراضي). لا تعطّله إلا إن لم يكن SMTP جاهزاً بعد |

لا تضع أسراراً في `appsettings.json`.

## 3. قاعدة البيانات

1. **خذ نسخة احتياطية** (أو تأكد أن القاعدة جديدة).
2. ولّد سكربت الـ migrations (آمن لإعادة التشغيل، 14 migration):
   ```powershell
   cd CodeMentorAI.Mvc\src\CodeMentorAI.Mvc
   dotnet ef migrations script --idempotent -o deploy.sql
   ```
3. **راجع `deploy.sql` ثم نفّذه على قاعدة الإنتاج** (SSMS أو sqlcmd). التطبيق لا يطبّق migrations من نفسه.
4. **ازرع المنهج** (في الإنتاج لا يعمل الزرع تلقائياً، والمنهج مطلوب لعمل الموقع):
   ```powershell
   dotnet CodeMentorAI.Mvc.dll --seed-curriculum
   ```
   النتيجة الصحيحة: كود الخروج 0 و"0 mismatch(es)".
5. حساب الأدمن (اختياري الآن: لوحة الأدمن مغلقة وقت `Features__Preview=false`):
   ```powershell
   $env:CM_ADMIN_PASSWORD = "<14+ حرفاً>"
   dotnet CodeMentorAI.Mvc.dll --create-admin --email you@your-domain.com --name "Your Name"
   ```

## 4. البناء والنشر

```powershell
dotnet publish CodeMentorAI.Mvc\src\CodeMentorAI.Mvc -c Release -o publish
```

الحجم حوالي 150MB (معظمه Pyodide لتشغيل Python في المتصفح). انسخ مجلد `publish` للسيرفر وشغّل `dotnet CodeMentorAI.Mvc.dll`.

**شغّل نسخة واحدة فقط**: تحديد المحاولات ومحادثات المساعد في ذاكرة العملية. تعدد النسخ يُضعف الحماية ويُضيّع المحادثات.

## 5. فحص ما بعد النشر (10 دقائق)

- [ ] `GET /api/health` يرد `{"ok":true,...}`
- [ ] الصفحة الرئيسية وصفحة التسجيل تفتحان بـ HTTPS بلا أخطاء في الـ console
- [ ] `/pages/admin/admin-dashboard.html` و`/pages/services/showcase.html` يعطيان 404
- [ ] سجّل حساباً حقيقياً: يصل إيميل التأكيد، والرابط يعمل، ثم الدخول ينجح
- [ ] "نسيت كلمة المرور" يرسل إيميلاً والرابط يغيّر الكلمة
- [ ] أنهِ درساً وتأكد أن التقدم يُحفظ بعد تسجيل خروج ودخول
- [ ] شغّل كود Python وJavaScript في مساحة العمل (يتأكد من CSP)
- [ ] إن فعّلت المساعد: اسأله سؤالاً، وراجع لوحة المزوّد

## 6. بعد الإطلاق

- **ميزانية المساعد**: اضبط حد إنفاق وتنبيهاً عند المزوّد. السقف الداخلي (30 رسالة/15 دقيقة، 200/يوم لكل حساب) يُصفَّر عند إعادة تشغيل التطبيق.
- **نسخ احتياطي يومي** للقاعدة، وجرّب الاستعادة مرة.
- **سجلات**: راقب أخطاء `Reset email failed` و`Confirmation email failed` (تعني مشكلة SMTP).
- **تحديثات**: غيّر الكود، ثم `dotnet test`، ثم publish، ثم migrations جديدة عبر سكربت.

## 7. التراجع

- الكود: أعد نشر المجلد السابق.
- القاعدة: الـ migrations لا تُلغى تلقائياً. الرجوع = استعادة النسخة الاحتياطية.

## 8. حدود معروفة

- Passkeys غير مفعّلة، وتسجيل الدخول بكلمة مرور فقط.
- الأقسام التجريبية (أدمن، شركات، معلمون، mentoring، community، خدمات حرة، المحفظة المحلية، التدريب الافتراضي، الاشتراك) مغلقة. تعمل بالمتصفح فقط ولا تصل لمستخدمين آخرين.
- المستوى 6 من Python يظهر "Coming soon".
- ترويسة CSP تسمح بـ `unsafe-eval` لأن مشغّلات الكود في المتصفح تحتاجه.
- الاختبارات: `dotnet test CodeMentorAI.Mvc\CodeMentorAI.Mvc.sln` (70 اختباراً للمصادقة والصلاحيات والوضع المغلق).
