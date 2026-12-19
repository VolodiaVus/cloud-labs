const units = { temperature: '°C', humidity: '%', light: 'lux' };
export function validate(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return 'body must be an object';
  if (typeof m.sensor_id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(m.sensor_id)) return 'invalid sensor_id';
  if (!Object.hasOwn(units, m.sensor_type) || m.unit !== units[m.sensor_type]) return 'invalid sensor_type or unit';
  if (typeof m.value !== 'number' || !Number.isFinite(m.value)) return 'invalid value';
  if (!m.location || typeof m.location.lat !== 'number' || typeof m.location.lon !== 'number' || !Number.isFinite(m.location.lat) || !Number.isFinite(m.location.lon) || Math.abs(m.location.lat) > 90 || Math.abs(m.location.lon) > 180) return 'invalid location';
  if (typeof m.measured_at !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(m.measured_at) || !Number.isFinite(Date.parse(m.measured_at))) return 'measured_at must be ISO 8601 UTC';
  return null;
}
