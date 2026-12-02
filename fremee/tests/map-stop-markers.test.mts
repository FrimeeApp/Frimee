// npm run test:marcadores
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupStopsByPlace, stopPillIcon } from "../src/lib/map-stop-markers.ts";

test("paradas en el mismo punto se agrupan, el resto no", () => {
  const a = { lat: 38.6916, lng: -9.2160 };
  const g = groupStopsByPlace([a, { lat: 38.7, lng: -9.1 }, null, { ...a }]);
  assert.deepEqual(g.map((x) => x.indexes), [[0, 3], [1]]);
});

test("el icono tiene un tramo por parada y resume las que sobran", () => {
  const two = stopPillIcon([{ text: "4", color: "#00C9A7" }, { text: "1", color: "#A855F7" }]);
  assert.equal(two.width, 26 * 2 + 4);
  const six = stopPillIcon(Array.from({ length: 6 }, (_, i) => ({ text: String(i + 1), color: "#000" })));
  assert.equal(six.width, 26 * 4 + 4);
  assert.ok(decodeURIComponent(six.url).includes("+3"));
});
