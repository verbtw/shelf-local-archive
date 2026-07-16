# Desktop-сборки и распространение

## macOS

```bash
npm ci
npm test
npm run desktop:mac
```

Результат появляется в `release/`: DMG для обычной установки и ZIP для архива/обновлений. Сборка по умолчанию создаётся под архитектуру машины. CI выпускает отдельные `arm64` (`macos-14`) и `x64` (`macos-15-intel`) артефакты на нативных runners; публичные релизы затем следует подписать Developer ID Application и отправить на notarization Apple.

## Windows

```powershell
npm ci
npm test
npm run desktop:win
```

Создаются два артефакта:

- NSIS installer с выбором каталога установки, ярлыком рабочего стола и пунктом меню Start;
- portable executable без установки.

Имена различаются явно: `*-setup.exe` и `*-portable.exe`, чтобы один target не перезаписал другой при совместной сборке.

Windows-релиз фиксирован на `x64`, поэтому работает на обычных Intel/AMD Windows 10 и 11. Сборка выполняется на Windows runner: macOS runtime нельзя переименовать или использовать вместо `electron.exe`.

Для публичного распространения установщик и исполняемые файлы следует подписать сертификатом code signing. Без подписи SmartScreen может показывать предупреждение.

## Автоматическая матрица

`.github/workflows/desktop-build.yml` собирает macOS и Windows на нативных GitHub runners. Workflow отключает автоматический поиск сертификата, поэтому development-артефакты остаются неподписанными и воспроизводимыми. Секреты подписи следует подключать отдельным release workflow.

После сборки `npm run release:checksums` создаёт `release/SHA256SUMS.txt`, чтобы загрузку можно было проверить независимо.

## Данные пользователя

База не включается в приложение и не стирается при обновлении:

- macOS: `~/Library/Application Support/Shelf/data/`;
- Windows: `%APPDATA%\\Shelf\\data\\`.

Приложение продолжает хранить документы на месте; в пользовательской директории лежит только локальный поисковый индекс, метаданные и пометки.
