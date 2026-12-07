import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialShopSaveState } from './catalog';
import { completeEndOfDayShift } from './business';
import {
  computeEffectiveCustomerCap,
  computeWeatherEntranceSpawnInterval,
  computeWeatherPedestrianCount,
  getNextWeather,
  getWeatherProfile,
  isPointUnderStoreCanopyOrRoof,
  normalizeWeather,
  pickDailyWeather,
} from './weather';

test('weather cycling toggles cleanly through clear, overcast, and rainy', () => {
  assert.equal(getNextWeather('clear'), 'overcast');
  assert.equal(getNextWeather('overcast'), 'rainy');
  assert.equal(getNextWeather('rainy'), 'clear');
  assert.equal(normalizeWeather('invalid'), 'clear');
  assert.equal(normalizeWeather('rainy'), 'rainy');
});

test('weather impacts pedestrian count, walk speed, and store entrance foot traffic', () => {
  const clear = getWeatherProfile('clear');
  const overcast = getWeatherProfile('overcast');
  const rainy = getWeatherProfile('rainy');

  assert.ok(clear.pedestrianDensityMultiplier > overcast.pedestrianDensityMultiplier);
  assert.ok(overcast.pedestrianDensityMultiplier > rainy.pedestrianDensityMultiplier);
  assert.ok(rainy.pedestrianWalkSpeedMultiplier > overcast.pedestrianWalkSpeedMultiplier);
  assert.ok(overcast.pedestrianWalkSpeedMultiplier > clear.pedestrianWalkSpeedMultiplier);

  assert.ok(computeWeatherPedestrianCount(15, 'rainy') < computeWeatherPedestrianCount(15, 'clear'));
  assert.ok(computeEffectiveCustomerCap(6, 'rainy') < computeEffectiveCustomerCap(6, 'clear'));

  const clearInterval = computeWeatherEntranceSpawnInterval(4.2, 1.4, 'clear', () => 0.5);
  const overcastInterval = computeWeatherEntranceSpawnInterval(4.2, 1.4, 'overcast', () => 0.5);
  const rainyInterval = computeWeatherEntranceSpawnInterval(4.2, 1.4, 'rainy', () => 0.5);
  assert.ok(rainyInterval > overcastInterval);
  assert.ok(overcastInterval > clearInterval);
});

test('daily shift completion rotates weather when auto-cycle is enabled and keeps manual lock when disabled', () => {
  const base = createInitialShopSaveState('VEXARO');
  const day2 = completeEndOfDayShift({ ...base, weather: 'clear', weatherAutoCycle: true }, 1000);
  assert.notEqual(day2.weather, 'clear');

  const lockedRainy = completeEndOfDayShift({ ...base, weather: 'rainy', weatherAutoCycle: false }, 1000);
  assert.equal(lockedRainy.weather, 'rainy');

  assert.equal(pickDailyWeather(1), 'clear');
  assert.notEqual(pickDailyWeather(2, 'clear'), 'clear');
});

test('roof and front canopy shelter check keeps rain particles outside store and backroom interiors', () => {
  assert.equal(isPointUnderStoreCanopyOrRoof(0, 0, 1, 1), true); // inside hall
  assert.equal(isPointUnderStoreCanopyOrRoof(0, -6.0, 1, 1), true); // inside backroom
  assert.equal(isPointUnderStoreCanopyOrRoof(0, 4.65, 1, 1), true); // under front awning canopy
  assert.equal(isPointUnderStoreCanopyOrRoof(0, 8.2, 1, 1), false); // open sidewalk near curb
  assert.equal(isPointUnderStoreCanopyOrRoof(12, 14, 1, 1), false); // open city road
});
