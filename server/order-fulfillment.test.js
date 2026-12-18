import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { applyShipment, fulfillmentLines } from "./order-fulfillment.js";
const order = () => ({ orderId: "test", status: "pending-shipment", total: 8600, shipping: 2100,
  stripeCheckoutSessionId: "synthetic", shippingAddress: { city: "Test" },
  items: [{ name: "Mug", quantity: 2, unitAmount: 2500 }, { name: "Container", quantity: 1, unitAmount: 1500 }] });
const shipment = (id = "shipment-1") => ({ id, shippedAt: "2026-12-18T20:00:00.000Z" });
const select = (index, quantity, expectedQuantity, expectedShippedQuantity = 0) => ({ index, quantity, expectedQuantity, expectedShippedQuantity });

test("partial shipment leaves payment, ordered quantities and other items unchanged", () => {
  const original = order();
  const next = applyShipment(original, [select(0, 1, 2)], shipment());
  assert.equal(next.status, "partially-shipped");
  assert.deepEqual(fulfillmentLines(next).map(line => line.remaining), [1, 1]);
  assert.equal(next.total, original.total);
  assert.equal(next.shipping, original.shipping);
  assert.deepEqual(next.shippingAddress, original.shippingAddress);
  assert.equal(next.stripeCheckoutSessionId, original.stripeCheckoutSessionId);
  assert.equal(next.items[0].quantity, 2);
  assert.deepEqual(next.items[1], original.items[1]);
  assert.equal(original.items[0].shippedQuantity, undefined);
  assert.deepEqual(next.fulfillmentShipments[0].items, [{ index: 0, quantity: 1 }]);
});
test("multiple selected lines complete an order only when all pieces ship", () => {
  const partial = applyShipment(order(), [select(0, 1, 2)], shipment());
  const final = applyShipment(partial, [select(0, 1, 2, 1), select(1, 1, 1)], shipment("shipment-2"));
  assert.equal(final.status, "shipped");
  assert.deepEqual(fulfillmentLines(final).map(line => line.remaining), [0, 0]);
  assert.equal(final.fulfillmentShipments.length, 2);
  assert.throws(() => applyShipment(final, [select(1, 1, 1)], shipment()), { status: 409 });
});
test("stale, duplicate, excessive and invalid selections fail without mutation", () => {
  const partial = applyShipment(order(), [select(0, 1, 2)], shipment());
  assert.throws(() => applyShipment(partial, [select(0, 1, 2)], shipment()), { status: 409 });
  assert.throws(() => applyShipment(partial, [select(0, 2, 2, 1)], shipment()), { status: 409 });
  assert.throws(() => applyShipment(order(), [select(1, 1, 1), select(1, 1, 1)], shipment()), { status: 400 });
  for (const bad of [[], [select(0, -1, 2)], [select(0, 0.5, 2)], [select(3, 1, 1)], [{index: 0, quantity: 1}]]) {
    assert.throws(() => applyShipment(order(), bad, shipment()), { status: 400 });
  }
  assert.equal(partial.items[0].shippedQuantity, 1);
});
test("historical completed orders display as fully shipped without migration", () => {
  assert.deepEqual(fulfillmentLines({ ...order(), status: "shipped" }).map(line => line.remaining), [0, 0]);
});
test("admin inline scripts parse and require selected quantities for shipment", () => {
  const html = readFileSync(new URL("./admin.html", import.meta.url), "utf8");
  for (const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    if (match[1].trim()) new vm.Script(match[1]);
  }
  assert.match(html, /Mark Selected Shipped/);
  assert.match(html, /body: JSON\.stringify\(\{ status: "shipped", items \}\)/);
  assert.match(html, /documentsFor\(selected\(\), customerCopy/);
  const server = readFileSync(new URL("./server.js", import.meta.url), "utf8");
  assert.match(server, /"\/api\/admin\/orders\/:orderId\/status",\s*requireAdmin/);
  assert.match(server, /sha: file.sha/);
});
