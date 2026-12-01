# تركيب نسخة تعدد المتاجر على Windows (بلا ما تمسّ قاعدتك قبل المراجعة)

> المبدأ: النسخة القديمة `zinor-project-1b794f5` تبقى تخدم على `localhost:3003`. النسخة الجديدة تتجرّب في **مجلد جديد** على **نسخة** من القاعدة في **وضع المراجعة** على `localhost:3010`. القاعدة الحقيقية ما تتبدّلش حتى الخطوة 6.

افتح **PowerShell** وبدّل المسارات حسب جهازك:

```powershell
$OLD = "C:\Users\<اسمك>\Desktop\zinor-project-1b794f5"      # المجلد اللي يخدم دُرك (3003)
$NEW = "C:\Users\<اسمك>\Desktop\zinor-project-multishop"    # مجلد جديد
```

## 1. فكّ النسخة الجديدة في مجلد جديد
```powershell
Expand-Archive -Path "$HOME\Downloads\zinor-multishop.zip" -DestinationPath (Split-Path $NEW)
cd $NEW
npm install
```
(ولا: ارجع لـ 1b794f5 في مجلد جديد وطبّق الـpatch: `git apply --binary zinor-multishop-from-1b794f5.patch` — يحتاج Git for Windows.)

## 2. انسخ الإعدادات (بلا القاعدة)
```powershell
Copy-Item "$OLD\.env" "$NEW\.env"
New-Item -ItemType Directory -Force "$NEW\data" | Out-Null
if (Test-Path "$OLD\data\.secret-key") { Copy-Item "$OLD\data\.secret-key" "$NEW\data\.secret-key" -Force }
```
`.secret-key` (ولا `APP_SECRET_KEY` في `.env`) يلزم باش تتقرا مفاتيح الربط المحفوظة.
⚠️ إذا `DB_PATH` في `.env` مسار كامل يشاور لقاعدة `$OLD`، ما تشغّلش `npm start` في `$NEW` بلا الخطوة 4 (اللي تحدّد قاعدة أخرى).

## 3. نسخة احتياطية + تجربة الترقية (القاعدة الحقيقية ما تتبدّلش)
```powershell
cd $NEW
npm run db:backup -- --db "$OLD\data\zinor.db"     # نسخة متناسقة حتى والسيرفر يخدم → $OLD\data\backups\zinor-manual-….db
npm run db:check  -- --db "$OLD\data\zinor.db"     # يرقّي نسخة مؤقتة ويورّي التقرير
```
انسخ ملف `zinor-manual-….db` لبلاصة أخرى (USB / Drive). ابعثلي تقرير `db:check` إذا تحب نراجعوه.

## 4. جرّب النسخة الجديدة على نسخة من القاعدة (وضع المراجعة، 3010)
```powershell
$b = Get-ChildItem "$OLD\data\backups\zinor-manual-*.db" | Sort-Object LastWriteTime | Select-Object -Last 1
Copy-Item $b.FullName "$NEW\data\review.db"
$env:ZINOR_REVIEW_MODE = "1"; $env:PORT = "3010"; $env:DB_PATH = "$NEW\data\review.db"
npm start
```
افتح `http://localhost:3010/admin` — تبان شارة «وضع المراجعة». هنا: زيد General Products، اربط الحسابات، وجرّب. وضع المراجعة يطفي واتساب/n8n/SpyBox/ElevenLabs/Claude ويخدّم كل حسابات المتاجر وشركات التوصيل بالمحاكاة.
لإيقافو: `Ctrl+C`. المتغيّرات `$env:` تبقى غير في هاذ النافذة — سكّرها من بعد.

## 5. تجارب المشروع (اختياري)
```powershell
cd $NEW; npm test     # 38 تجربة، على قواعد مؤقتة
```

## 6. التطبيق على القاعدة الحقيقية (بعد ما توافق)
1. في نافذة `npm start` القديمة (`$OLD`): `Ctrl+C`.
2. نافذة PowerShell **جديدة** (بلا متغيّرات المراجعة):
   ```powershell
   cd $NEW
   npm run db:backup -- --db "$OLD\data\zinor.db"      # آخر نسخة قبل الترقية
   $env:PORT = "3003"; $env:DB_PATH = "$OLD\data\zinor.db"
   npm start
   ```
   السيرفر يدير نسخة `zinor-pre-shops-….db` وحدو ومن بعد يرقّي.
   (تقدر من بعد تنقل القاعدة لـ `$NEW\data` وتصلّح `DB_PATH` في `.env`.)
3. في اللوحة: «المتاجر» ← اربط الحسابات وحط أرقام واتساب والمكالمات لكل متجر.

## 7. الرجوع (Rollback)
```powershell
# طفّي npm start الجديد (Ctrl+C)، ثم:
cd $NEW
$b = Get-ChildItem "$OLD\data\backups\zinor-manual-*.db" | Sort-Object LastWriteTime | Select-Object -Last 1
npm run db:restore -- $b.FullName --db "$OLD\data\zinor.db" --yes
cd $OLD; npm start          # النسخة القديمة 1b794f5 على 3003
```
`db:restore` يحفظ الحالة قبل الرجوع (`zinor-before-restore-….db`) ويمسح ملفات `-wal`/`-shm` القديمة.
