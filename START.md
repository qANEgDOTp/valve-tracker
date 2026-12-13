# Запуск Dota Tracker

## Просмотр интерфейса

Для демонстрации не нужны аккаунт Steam, пароль, API-ключ или интернет. Статистика профиля вымышлена. Приложение не подключается к Dota 2.

## Разработка на Windows 11 x64

При первоначальной проверке нашлись Git и Microsoft Edge WebView2 Runtime. Стандартные Node.js с npm, Rust с Cargo, Microsoft C++ Build Tools и Windows SDK не обнаружены. Если вы хотите самостоятельно собирать проект стандартным способом, выполните следующие шаги.

1. Установите [Node.js LTS](https://nodejs.org/en/download) для Windows x64, оставьте npm и добавление в PATH. Для интерфейса достаточно этого шага. Проверена версия Node.js 22.24.0.
2. Для сборки приложения откройте [Microsoft C++ Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/). Выберите «Разработка классических приложений на C++» (Desktop development with C++), убедитесь, что выбраны MSVC x64/x86 и Windows 11 SDK.
3. Установите [Rust через rustup](https://rust-lang.org/tools/install/) для Windows x64. Выберите стандартную установку со stable MSVC. Cargo входит в комплект.
4. Откройте новый PowerShell в папке с package.json. Проверьте `node -v`, `npm.cmd -v`, `rustc -V`, `cargo -V` и `git --version`.
5. Выполните `npm.cmd ci` для загрузки зависимостей из lock-файла. Затем запустите один из вариантов ниже. При первой сборке потребуется интернет для загрузки библиотек.

| Команда | Назначение |
| --- | --- |
| `npm.cmd run dev` | Предпросмотр в браузере по адресу http://127.0.0.1:1420 |
| `npm.cmd run tauri dev` | Окно Tauri с обновлением при редактировании |
| `npm.cmd run check` | Проверка TypeScript |
| `npm.cmd run build` | Проверка типов и сборка интерфейса в dist |
| `npm.cmd run tauri build -- --no-bundle` | Сборка программы без установщика |

Сервер разработки можно остановить клавишами Ctrl+C в этом же терминале. Запуск через npm.cmd не требует изменения политики PowerShell. На другом ПК проверьте также [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) и [Git](https://git-scm.com/download/win). Подробности в [инструкции Tauri для Windows](https://v2.tauri.app/start/prerequisites/#windows).
