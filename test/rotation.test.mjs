// Checks the website's rotation code against the app's shared test vectors.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { roundRobin, datesEvery, encodeState, decodeState, isValidIsoDate, addDays } from "../static/tools/js/rotation-core.js";

const testDirectory = dirname(fileURLToPath(import.meta.url));
// The website repository carries a copy of the app's shared vectors. When the product
// folder sits next to it (local checkout), the copy must match the original.
const vectorCopyFile = join(testDirectory, "vectors", "rotation.json");
const productVectorFile = join(testDirectory, "..", "..", "product", "algorithms", "vectors", "rotation.json");
const rotationVectors = JSON.parse(readFileSync(vectorCopyFile, "utf8"));
if (existsSync(productVectorFile)) {
  assert.deepEqual(rotationVectors, JSON.parse(readFileSync(productVectorFile, "utf8")),
    "test/vectors/rotation.json is out of date: copy it again from product/algorithms/vectors/rotation.json");
}

let passedCount = 0;
for (const vector of rotationVectors.round_robin) {
  assert.deepEqual(roundRobin(vector.order, vector.dates, vector.absences), vector.expected, vector.name);
  passedCount += 1;
}

// Evenness: with nobody away, turn counts never differ by more than one.
for (let memberCount = 1; memberCount <= 7; memberCount += 1) {
  const order = Array.from({ length: memberCount }, (_, index) => `m${index}`);
  for (let dateCount = 0; dateCount <= 30; dateCount += 1) {
    const counts = new Map(order.map((member) => [member, 0]));
    for (const assignment of roundRobin(order, datesEvery("2027-01-01", 7, dateCount), [])) counts.set(assignment.member, counts.get(assignment.member) + 1);
    const values = [...counts.values()];
    assert.ok(Math.max(...values) - Math.min(...values) <= 1, `evenness ${memberCount}/${dateCount}`);
  }
}
passedCount += 1;

assert.equal(addDays("2027-12-31", 1), "2028-01-01");
assert.equal(addDays("2028-02-28", 1), "2028-02-29");
assert.equal(addDays("2027-03-27", 2), "2027-03-29", "daylight saving change must not shift dates");
assert.ok(isValidIsoDate("2028-02-29") && !isValidIsoDate("2027-02-29") && !isValidIsoDate("hello"));
const sampleState = { people: ["Ana", "Jürgen", "Zoë 🏠"], chore: "Bad putzen" };
assert.deepEqual(decodeState(encodeState(sampleState)), sampleState);
assert.equal(decodeState("%%%"), null);
passedCount += 1;

console.log(`rotation tests passed: ${passedCount} groups, ${rotationVectors.round_robin.length} shared vectors`);
