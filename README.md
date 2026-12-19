# REST API дописів — хмарні лабораторні

REST API з PostgreSQL, сценарій навантаження у `loadtest/` та емулятор датчиків у `lab3/emulator/`. Інфраструктура AWS описана у `terraform/app/`, а незалежний бюджет — у `terraform/budget/`. GitHub Actions у `.github/workflows/` збирає образ і розгортає його через OIDC.

Публічна адреса під час роботи лабораторної: http://cloud-labs-alb-709387510.eu-north-1.elb.amazonaws.com (після видалення ресурсів перестане працювати).

## Локальний запуск

Потрібні Docker Desktop і Docker Compose. У PowerShell з каталогу проєкту:

```powershell
Copy-Item .env.example .env
# Змініть POSTGRES_PASSWORD у .env: використовуйте лише літери та цифри.
docker compose up -d --build
docker compose ps
```

API доступний на `http://localhost:3000`. Дані зберігаються в Docker volume `postgres_data`; `docker compose down` не видаляє volume. Команда `docker compose down -v` видаляє дані.

## Перевірка API в PowerShell

```powershell
$author = Invoke-RestMethod http://localhost:3000/authors -Method Post -ContentType 'application/json' -Body '{"name":"Олена"}'
$body = @{ title = 'Перший допис'; body = 'Текст допису'; authorId = $author.id } | ConvertTo-Json
$post = Invoke-RestMethod http://localhost:3000/posts -Method Post -ContentType 'application/json' -Body $body
Invoke-RestMethod http://localhost:3000/health
Invoke-RestMethod http://localhost:3000/posts
Invoke-RestMethod "http://localhost:3000/posts/$($post.id)"
Invoke-RestMethod "http://localhost:3000/authors/$($author.id)"
docker compose down
docker compose up -d
Invoke-RestMethod http://localhost:3000/posts
```

| Метод | Маршрут | Призначення |
| --- | --- | --- |
| GET | `/health` | Стан сервісу і підключення до бази |
| POST | `/authors` | Створити автора: `name` |
| GET | `/authors/:id` | Отримати автора |
| POST | `/posts` | Створити допис: `title`, `body`, `authorId` |
| GET | `/posts` | Отримати останні 50 дописів |
| GET | `/posts/:id` | Отримати допис |

`npm test` запускає локальні перевірки API без PostgreSQL, використовуючи тестовий адаптер бази. Застосунок також перевірено локально з PostgreSQL у Docker Compose. Початкове створення таблиць відбувається під блокуванням PostgreSQL; для подальших змін схеми потрібна повноцінна система міграцій. Розгортання та очищення AWS описані в `terraform/app/README.md`.
