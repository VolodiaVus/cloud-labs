# Приймання

`POST /measurements` приймає JSON з `sensor_id`, `sensor_type` (`temperature`, `humidity`, `light`), числом `value`, відповідно `unit` (`°C`, `%`, `lux`), `location: {lat, lon}` і `measured_at` в ISO 8601 UTC. Ключ передається у `x-api-key`. Некоректний ключ повертає 403, невалідне тіло — 400, прийняте вимірювання — 202 та `message_id`.

```bash
curl "$INGEST_URL/measurements" -H "x-api-key: $API_KEY" -H 'Content-Type: application/json' -d '{"sensor_id":"temperature-1","sensor_type":"temperature","value":21.5,"unit":"°C","location":{"lat":49.8397,"lon":24.0297},"measured_at":"2026-12-19T19:41:49.000Z"}'
```

Приймач перевіряє формат і передає вимірювання у чергу без аналітичної обробки або звернення до бази: це розділяє приймання і обробку, дозволяє пережити тимчасове сповільнення бази й повторити невдалі операції.
