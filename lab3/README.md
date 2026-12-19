# Лабораторна 3 — вимірювання IoT

Емулятор надсилає показники до API Gateway, функція кладе їх у SQS, інша функція обробляє та записує їх у спільну базу PostgreSQL; запит історії виконує окрема функція. Детальніше: [архітектура](docs/ARCHITECTURE.md), [приймання](docs/INGEST.md), [обробка](docs/PROCESSING.md), [дані](docs/DATA.md).

Код функцій: `functions/`; емулятор і Dockerfile: `emulator/`; Terraform інтегрований з уже розгорнутою інфраструктурою в `../terraform/app/lab3.tf`. Перед Terraform у каталозі `functions/` виконайте `npm ci --omit=dev`. Не публікуйте Terraform state, ключ API чи значення змінних оточення.

Публічний шлюз під час роботи: `https://znqoepz4ad.execute-api.eu-north-1.amazonaws.com`. Адреса приймача — `/measurements`, історії — `/sensors/{sensor_id}/history`. Після знищення інфраструктури адреса не працюватиме.

Приклад запуску емулятора у PowerShell з кореня репозиторію (потрібні налаштований AWS-профіль `cloud-labs` і наявний локальний Terraform state):

```powershell
$env:AWS_PROFILE = 'cloud-labs'
$env:INGEST_URL = (terraform -chdir=terraform/app output -raw lab3_url) + '/measurements'
$env:API_KEY = terraform -chdir=terraform/app output -raw lab3_api_key
$env:DURATION_SECONDS = '300'
$env:TEMPERATURE_INTERVAL_MS = '100'
$env:HUMIDITY_INTERVAL_MS = '99'
$env:LIGHT_INTERVAL_MS = '98'
node lab3/emulator/emulator.js
Remove-Item Env:API_KEY, Env:INGEST_URL, Env:DURATION_SECONDS, Env:TEMPERATURE_INTERVAL_MS, Env:HUMIDITY_INTERVAL_MS, Env:LIGHT_INTERVAL_MS
```

Ключ не треба вставляти у звіт або коміти. Детальні параметри Docker наведено в [інструкції емулятора](emulator/README.md). API Gateway налаштований на обмеження 30 запитів за секунду в середньому, тому за малих інтервалів датчиків можливі відповіді 429; емулятор враховує їх як помилки.

Перевірка 19 грудня 2026: за 300 с емулятор надіслав 8641 повідомлення без помилок; запит історії повернув по 500 останніх записів для кожного датчика. Після обробки в черзі було нуль доступних і нуль оброблюваних повідомлень. Перевірено відповідь 202 для валідного вимірювання, 400 для невалідного тіла та 403 без ключа. Повторна доставка того самого UUID відобразилася двома записами в журналі Lambda та одним записом у базі. Це перевірка повтору SQS, а не окремих повторних HTTP-запитів.

Інфраструктура всіх трьох робіт має спільний Terraform state. `terraform destroy` з `terraform/app` видалить і базу та застосунок попередніх лабораторних; перед очищенням слід зберегти потрібні дані та перевірити план. Зберігання бази й балансувальника продовжує споживати ресурси навіть тоді, коли емулятор зупинений.
