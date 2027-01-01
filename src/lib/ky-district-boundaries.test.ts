import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import bbox from '@turf/bbox';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import {
  districtNameFromCensusFeature,
  findDistrictFeatureAtPoint,
  normalizeKyLegislatorDistrictForDb,
  parseKyDistrictNumber,
} from './ky-district-geo';

/**
 * WS1-15: pins find-my-legislator against the committed boundary files. A bad regeneration
 * (`npm run geo:ky-districts`) or a change to district-name parsing would otherwise send
 * voters to the wrong legislator without any error.
 */
type DistrictFeature = Feature<Polygon | MultiPolygon>;

const CHAMBERS = [
  { chamber: 'house', file: 'ky-sldl.geojson', seats: 100, dbKey: /^HD-\d{3}$/ },
  { chamber: 'senate', file: 'ky-sldu.geojson', seats: 38, dbKey: /^SD-\d{2}$/ },
] as const;

/** First grid point strictly inside the feature's bounding box that lands in the feature. */
function interiorPoint(feature: DistrictFeature): [number, number] | null {
  const [minX, minY, maxX, maxY] = bbox(feature);
  for (const n of [11, 41, 101]) {
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= n; j++) {
        const pt: [number, number] = [
          minX + ((maxX - minX) * i) / (n + 1),
          minY + ((maxY - minY) * j) / (n + 1),
        ];
        if (booleanPointInPolygon(pt, feature)) return pt;
      }
    }
  }
  return null;
}

for (const { chamber, file, seats, dbKey } of CHAMBERS) {
  const fc = JSON.parse(
    readFileSync(join(process.cwd(), 'public/geo', file), 'utf8'),
  ) as FeatureCollection<Polygon | MultiPolygon>;

  describe(`${chamber} district boundaries (${file})`, () => {
    test(`has ${seats} named polygon features`, () => {
      assert.equal(fc.features.length, seats);
      for (const f of fc.features) {
        assert.ok(f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon');
        assert.ok(districtNameFromCensusFeature(f), 'every district needs a NAME');
      }
    });

    test(`district numbers cover 1 to ${seats} exactly once`, () => {
      const numbers = fc.features
        .map((f) => Number(parseKyDistrictNumber(districtNameFromCensusFeature(f))))
        .sort((a, b) => a - b);
      assert.deepEqual(numbers, Array.from({ length: seats }, (_, i) => i + 1));
    });

    test('every boundary maps to its own database district key', () => {
      const keys = fc.features.map(
        (f) => normalizeKyLegislatorDistrictForDb(chamber, districtNameFromCensusFeature(f)) ?? '',
      );
      for (const key of keys) assert.match(key, dbKey);
      assert.equal(new Set(keys).size, seats);
    });

    test('a point inside each district resolves to that district and no other', () => {
      for (const f of fc.features) {
        const name = districtNameFromCensusFeature(f);
        const pt = interiorPoint(f);
        assert.ok(pt, `no interior point found for district ${name}`);
        const containing = fc.features
          .filter((other) => booleanPointInPolygon(pt, other))
          .map(districtNameFromCensusFeature);
        assert.deepEqual(containing, [name], `point for district ${name} is not unique`);
        assert.equal(districtNameFromCensusFeature(findDistrictFeatureAtPoint(fc, pt[0], pt[1])), name);
      }
    });

    test('a point outside Kentucky resolves to no district', () => {
      // Atlantic Ocean.
      assert.equal(findDistrictFeatureAtPoint(fc, -60, 35), null);
    });
  });
}
