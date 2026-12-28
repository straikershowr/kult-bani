# Культ Бани — система онлайн-бронирования

**Ветка fullstack-v1** — первая серверная версия. Текущий фирменный интерфейс сохранён, вместо локальной демонстрационной модели используется API и PostgreSQL. Ветка main и GitHub Pages по-прежнему содержат публичный демонстрационный прототип.

## Запуск и разработка

[Инструкция по запуску, настройкам, API и ограничениям](backend/README.md).

В каталоге backend: Node.js 22, Express, PostgreSQL 16, схема БД, миграция, адаптер текущего интерфейса, Docker Compose и тесты. Запуск после настройки .env: docker compose up --build -d. Главная страница — http://localhost:3000.

[Интеграционные тесты GitHub Actions](https://github.com/straikershowr/kult-bani/actions/workflows/fullstack.yml).

## Интерфейс

- index.html — неизменённый автономный опубликованный интерфейс (демо).
- backend/frontend.mjs и backend/client.js — подключение того же интерфейса к реальной системе.
- kult-bani-source.zip — исходный архив прототипа с React/TypeScript, Tailwind и Framer Motion. Его дальнейшая модульная переработка запланирована отдельно.
- [Демонстрационная версия](https://straikershowr.github.io/kult-bani/) и [описание исходного прототипа](https://github.com/straikershowr/kult-bani/blob/main/README.md).

До завершения настройки хостинга, утверждённых тарифов, правил, документа согласия, почтового канала и полного E2E не используйте систему для реальных клиентов. Бронирование в новой БД по умолчанию выключено.
