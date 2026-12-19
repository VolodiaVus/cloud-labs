import test from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../validation.js';

const valid = () => ({sensor_id:'temp-1',sensor_type:'temperature',value:21.2,unit:'°C',location:{lat:49.8,lon:24},measured_at:'2026-12-19T19:41:49.000Z'});
test('accepts all three types with their units', () => {
  for (const [type,unit] of [['temperature','°C'],['humidity','%'],['light','lux']]) assert.equal(validate({...valid(),sensor_type:type,unit}),null);
});
test('rejects malformed values, coordinates, time, and mismatched units', () => {
  for (const input of [{...valid(),value:'42'},{...valid(),location:{lat:91,lon:0}},{...valid(),measured_at:'2026-12-19'},{...valid(),unit:'lux'},{...valid(),sensor_id:''}]) assert.ok(validate(input));
});
