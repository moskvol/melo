# Melo Android — Expressive Edition

Нативный пакет `space.moskvol.melo`, Android 7.0+ (API 24), target/compile SDK 36.
React/Vite-ресурсы, шрифты и Material Symbols входят в APK; удалённый `server.url` не используется.
Аккаунты, сообщения, роли и Storage — существующий Supabase Melo. Веб-версия остаётся отдельной PWA.

## Компьютер и инструменты

Windows 11 x64, Node.js 22+, JDK 21, Android Studio, Android SDK Platform 36,
Build Tools 35.0.0, Platform Tools, Command-line Tools (latest), Android Emulator.
Для эмулятора включите виртуализацию CPU; рекомендуется 16 ГБ RAM и 15 ГБ свободного места.
Устанавливайте Android Studio с https://developer.android.com/studio и JDK 21 с https://adoptium.net/temurin/releases/?version=21.
В Android Studio → Settings → Languages & Frameworks → Android SDK установите перечисленные пакеты;
в Device Manager создайте телефон Google APIs API 36/37. Firebase требует Google Play services.
Gradle Wrapper 8.14.3 и AGP 8.13.0 поставляются с проектом. Версии Capacitor 8.6.3 и плагинов закреплены в package-lock.json.
Не используйте JDK 17 или JBR 25 с этим Gradle. В Android Studio выберите JDK 21 в Gradle JDK.

## Подготовка Windows PowerShell

Короткий путь предотвращает ошибки старых Windows-инструментов при путях длиннее 260 символов:

```powershell
git clone --branch android-edition https://github.com/moskvol/melo.git C:\dev\melo
Set-Location C:\dev\melo
$env:JAVA_HOME = 'C:\path\to\jdk-21'
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
npm ci
sdkmanager 'platforms;android-36' 'build-tools;35.0.0' 'platform-tools'
sdkmanager --licenses
```

Создайте игнорируемый `.env.local` на основе `.env.example`. Укажите существующие
`VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY` из Supabase Dashboard → Settings → API Keys.
Это публичный клиентский ключ; `service_role`, Firebase private key и signing passwords в Vite запрещены.
В `android/local.properties` укажите `sdk.dir=C:/Users/USERNAME/AppData/Local/Android/Sdk`.

```powershell
npm run typecheck
npm test
npm run test:fcm
npm run android:sync
npm run android:open
```

В Android Studio выберите устройство и Run. Без Studio:

```powershell
.\android\gradlew.bat -p android assembleDebug --no-daemon
Copy-Item android\app\build\outputs\apk\debug\app-debug.apk .\Melo-debug.apk
adb install -r .\Melo-debug.apk
adb shell am start -n space.moskvol.melo/.MainActivity
```

После любого изменения React сначала `npm run android:sync`, затем Gradle.
Не запускайте sync и Gradle одновременно: sync пересоздаёт Cordova-модуль.
Для длинного существующего пути можно `subst M: (Get-Location).Path` и запускать Gradle с `-p M:\android`;
после завершения сборки отключите диск командой `subst M: /D`.

## Firebase: обязательная настройка настоящих уведомлений

1. Откройте https://console.firebase.google.com/, создайте проект Melo или используйте свой существующий.
2. Project settings → General → Add app → Android. Package name **space.moskvol.melo**, nickname Melo.
3. Скачайте настоящий `google-services.json` и положите в `android/app/google-services.json`.
   Файл игнорируется Git. При его отсутствии debug собирается, интерфейс объясняет, почему FCM недоступен.
4. Project settings → Cloud Messaging: проверьте, что Firebase Cloud Messaging API (HTTP v1) включён.
5. Project settings → Service accounts → Generate new private key. Храните JSON вне репозитория,
   желательно в защищённом менеджере секретов. Дайте сервисному аккаунту только роль Firebase Cloud Messaging API Admin
   на целевой Firebase-проект. Этот файл никогда не попадает в APK.
6. В Supabase Dashboard → Edge Functions → Secrets добавьте `FCM_SERVICE_ACCOUNT` со всем JSON сервисного аккаунта.
   Альтернатива CLI: `supabase secrets set --env-file C:\secure\melo-fcm.env --project-ref mzqpynvtlcotjfyjzamj`;
   файл содержит одну строку `FCM_SERVICE_ACCOUNT=` и компактный JSON. Не выводите его в консоль/CI.
7. Миграция `20261130160000_melo_android_fcm.sql` добавляет отдельные закрытые устройства и очередь;
   функция `melo-fcm` отправляет HTTP v1. В ходе этой разработки они применены к существующему проекту.
   Для другого staging-проекта сначала примените все предыдущие миграции, замените адрес проекта в `melo_fcm_tick`,
   затем `supabase functions deploy melo-fcm --no-verify-jwt`.
8. Пересоберите APK, войдите, подтвердите MFA при необходимости. Настройки → Уведомления Android → Включить.
   Разрешение Android 13+ запрашивается после нажатия. Звук и вибрация меняются системной кнопкой настроек канала.
9. Отправьте сообщение со второго разрешённого тестового аккаунта, сверните приложение и проверьте доставку и переход.

Автоматический Firebase init отключён до согласия. FCM привязан к пользователю и `auth.sessions`,
регистрация требует серверной MFA/ban-проверки. Выход удаляет привязку и FCM-токен;
удаление сессии каскадно удаляет устройство и задания. Очередь перепроверяет участника, блокировки в обе стороны,
баны, срок и удаление сообщения перед отправкой. Уведомления не содержат текст, username или вложения.
Тап передаёт UUID переписки, а доступ вновь проверяется через существующий маршрут и RLS.
Web Push использует прежние таблицы и `melo-push`, независимо от FCM.

Диспетчер вызывается pg_cron раз в минуту, обрабатывает до 24 заданий за вызов, с повторными попытками.
Это означает задержку до минуты плюс задержки Android/сети; больших нагрузок этот предел не измерялся.
FCM не гарантирует доставку после Force Stop, на устройствах без Google Play services или при ограничениях производителя.
После изменения разрешений проверьте состояние и включите уведомления повторно.

## Авторизация и ссылки

В Supabase Authentication → URL Configuration → Redirect URLs добавьте **melo://auth/callback**,
сохранив `https://moskvol.github.io/melo/`. Native использует PKCE и Android Keystore AES-256-GCM
для всей Supabase session storage, включая verifier. Веб продолжает существующее хранение и redirect.
Ссылка PKCE, начатая на другом устройстве, не имеет локального verifier: используйте OTP.
Если шаблон письма использует фиксированный веб-адрес, замените его на Supabase `ConfirmationURL`,
сохранив корректный `RedirectTo`. Для token_hash-шаблона используйте native callback с типом signup/recovery/email.

```powershell
adb shell am start -W -a android.intent.action.VIEW -d 'melo://open/#/chats' space.moskvol.melo
```

Поддерживается собственная схема `melo://open/#/chat/UUID`, `/channel/username`, `/invite/UUID`,
`/username/name` и остальные существующие hash-маршруты. Внутри приложения валидируются только адреса Melo.
Обычные HTTPS-приглашения копируются с публичным адресом сайта, а не `https://localhost`.
Автоматическое перехватывание HTTPS GitHub Pages не включено: verified App Links требует `/.well-known/assetlinks.json`
на корне **moskvol.github.io**, содержащего SHA-256 сертификата приложения. Custom scheme работает без этого файла.
PKCE защищает обмен кодом, но собственные схемы могут регистрироваться другими приложениями; для production предпочтителен
свой домен с verified App Links. Произвольные сайты открываются системным браузером вне привилегированного WebView.

## Телефон через ADB

На телефоне: Настройки → О телефоне → нажмите «Номер сборки» 7 раз, включите USB debugging
в параметрах разработчика. Подключите USB-кабель для передачи данных и подтвердите RSA-ключ компьютера.
`adb devices` должен показать `device`, затем `adb install -r .\Melo-debug.apk`.
При установке вручную откройте APK на телефоне и разрешите установку этому файловому менеджеру по запросу Android.
Debug-сборка подписана отладочным ключом. CI debug и локальный debug могут иметь разные ключи;
при `INSTALL_FAILED_UPDATE_INCOMPATIBLE` сначала сохраните нужные данные и удалите предыдущую сборку.
Не путайте удаление приложения с удалением аккаунта: серверные данные остаются.

## Подписанный release APK и AAB

Создайте upload key интерактивно, вне репозитория:

```powershell
keytool -genkeypair -v -keystore C:\secure\melo-upload.jks -alias melo -keyalg RSA -keysize 3072 -validity 10000
$env:MELO_KEYSTORE_PATH='C:\secure\melo-upload.jks'
$env:MELO_KEY_ALIAS='melo'
# Задайте MELO_KEYSTORE_PASSWORD и MELO_KEY_PASSWORD через менеджер секретов,
# не сохраняйте пароли в PowerShell history.
$env:MELO_VERSION_NAME='1.0.0'
$env:MELO_VERSION_CODE='1'
npm run android:sync
.\android\gradlew.bat -p android assembleRelease bundleRelease --no-daemon
```

Выходы: `android/app/build/outputs/apk/release/app-release.apk` и
`android/app/build/outputs/bundle/release/app-release.aab`. Release-задача без ключа завершается ошибкой.
Никогда не публикуйте debug APK как production. Для Google Play настройте Play App Signing,
актуальные декларации privacy/data safety и тестовые треки; публикация и проверка политик не выполнены.

В GitHub Settings → Secrets and variables → Actions задайте variables
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` и secrets:

- `MELO_GOOGLE_SERVICES_JSON_BASE64`: base64 клиентского google-services.json.
- `MELO_KEYSTORE_BASE64`: base64 вашего upload keystore.
- `MELO_KEYSTORE_PASSWORD`, `MELO_KEY_ALIAS`, `MELO_KEY_PASSWORD`.

Создайте environment `android-release`, при необходимости с required reviewers.
Workflow **Melo Android debug** срабатывает на `android-edition` и загружает `Melo-debug` в Artifacts на 30 дней.
Workflow **Melo Android signed release** запускается вручную с version_name/version_code и создаёт APK/AAB + SHA256SUMS.
Секрет сервисного аккаунта Firebase остаётся только в Supabase, его нет среди GitHub build secrets.
Существующий Pages workflow не меняется; Android workflows ничего не публикуют на сайте.

## Обновления

Повышайте `versionCode` при каждой публикации; `versionName` — x.y.z. Проверьте тесты, staging и реальные устройства.
После ручного release-workflow создайте GitHub Release с тегом **android-vX.Y.Z**,
названием **Melo Android — Expressive Edition**, описанием изменений и подписанным файлом **Melo-release.apk**.
Не меняйте сертификат подписи между обновлениями. Экран Настройки → О Melo → Melo Android
проверяет стабильные релизы именно `moskvol/melo`, показывает plain-text changelog, позволяет отложить
и открывает доверенную GitHub Release-страницу в браузере. Установка остаётся системной и явной.
Проверка выполняется по нажатию, фонового polling и скрытых установок нет.

## Границы проверки

Фактические результаты и непроверенные сценарии указаны в `ANDROID_TEST_REPORT.md`.
Без настоящего Firebase-конфига и сервисного аккаунта push end-to-end проверить нельзя.
Без разрешённых staging-аккаунтов нельзя утверждать успешное тестирование регистрации, OTP/MFA,
сообщений, маркета, подарков и администрирования. Наличие тех же компонентов не является доказательством этих сценариев.
История сообщений остаётся на сервере; офлайн-отправка и постоянный офлайн-кэш приватных переписок не добавлены.
