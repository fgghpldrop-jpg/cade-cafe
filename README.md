# Cade - Caffesta Analog

Облачная SaaS-платформа автоматизации общепита и розницы для рынка Беларуси.

## Стек

- **API:** NestJS + Prisma + PostgreSQL
- **Admin:** Next.js + React
- **POS:** React Native (Expo)
- **Infra:** Docker (PostgreSQL, Redis, MinIO)

## Быстрый старт (кафе сегодня)

Полная инструкция: **[KAFE-TODAY.md](KAFE-TODAY.md)**

Меню кафе лежит в репозитории: **`data/Меню.xlsx`** (~106 позиций с КБЖУ).

| Шаг | Батник |
|-----|--------|
| 1. Первый раз | **`0-Setup.bat`** |
| 2. Запуск | **`START.bat`** → регистрация в Admin |
| 3. Меню | **`3-ImportMenu.bat`** (берёт `data/Меню.xlsx`) |
| 4. Касса | **`Cade POS.bat`** |

Инфра на **D:\CadeStack** (Postgres, Redis, MinIO — без Docker). Либо Docker из папки `docker/`.

| Батник | Что открывает |
|--------|----------------|
| **`START.bat`** | Setup + Admin + POS |
| **`0-Setup.bat`** | БД, миграции, права |
| **`3-ImportMenu.bat`** | Импорт Excel-меню из `data/` |
| **`Cade Admin.bat`** | Админка |
| **`Cade POS.bat`** | Касса |
| `1-Infra.bat` / `2-API.bat` | Инфра / API вручную |
| `STOP.bat` | Остановить всё |

Демо (после `npm run db:seed`): `owner@demo.local` / `demo1234` / `demo-cafe`  
После seed при наличии файла меню каталог заполняется автоматически.


## API

- Swagger: http://localhost:3001/api/docs
- Health: http://localhost:3001/api/v1/health
- Base URL: http://localhost:3001/api/v1

## Структура

```
apps/api      - NestJS backend
apps/admin    - Next.js admin panel
apps/pos-mobile - React Native POS
packages/db   - Prisma schema
packages/shared - Shared types & validation
```

## Модули

- Auth & multi-tenant RBAC
- Точки продаж, склады, залы, столы
- Каталог, техкарты, модификаторы
- Складской учёт
- Заказы, смены, офлайн-синхронизация
- Аналитика и маркетинг
- Доставка + внешний API
- Интеграции BY (фискализация, Оплати, SMS.by, 1С)
