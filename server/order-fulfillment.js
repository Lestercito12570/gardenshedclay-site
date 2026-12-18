// Fulfillment is independent of the immutable payment and ordered quantities.
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export function fulfillmentLines(order) {
  if (!Array.isArray(order?.items) || !order.items.length) throw fail("Order has no item details.", 409);
  return order.items.map((item, index) => {
    const quantity = item.quantity;
    const shipped = item.shippedQuantity ?? (order.status === "shipped" ? quantity : 0);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(shipped) ||
        shipped < 0 || shipped > quantity || (order.status === "shipped" && shipped !== quantity)) {
      throw fail("Order contains invalid fulfillment quantities. Review the order before shipping.", 409);
    }
    return { index, quantity, shipped, remaining: quantity - shipped };
  });
}

export function applyShipment(order, selection, { id, shippedAt }) {
  if (!["pending-shipment", "partially-shipped"].includes(order.status)) {
    throw fail("This order is not open for shipment. Reload orders.", 409);
  }
  const lines = fulfillmentLines(order);
  if (!Array.isArray(selection) || !selection.length || selection.length > lines.length) {
    throw fail("Select at least one order item to ship.");
  }
  const seen = new Set();
  const items = order.items.map(item => ({ ...item }));
  const shippedItems = [];
  for (const selected of selection) {
    const { index, quantity, expectedQuantity, expectedShippedQuantity } = selected || {};
    if (!Number.isSafeInteger(index) || index < 0 || index >= lines.length ||
        seen.has(index) || !Number.isSafeInteger(quantity) || quantity < 1 ||
        !Number.isSafeInteger(expectedQuantity) || !Number.isSafeInteger(expectedShippedQuantity)) {
      throw fail("Invalid shipment selection. Reload and select the items again.");
    }
    seen.add(index);
    const line = lines[index];
    if (expectedQuantity !== line.quantity || expectedShippedQuantity !== line.shipped ||
        quantity > line.remaining) {
      throw fail("An item changed or was already shipped. Reload orders before trying again.", 409);
    }
    items[index].shippedQuantity = line.shipped + quantity;
    shippedItems.push({ index, quantity });
  }
  const completed = items.every(item => (item.shippedQuantity ?? 0) === item.quantity);
  const history = Array.isArray(order.fulfillmentShipments) ? order.fulfillmentShipments : [];
  return {
    ...order,
    items,
    status: completed ? "shipped" : "partially-shipped",
    ...(completed ? { shippedAt } : {}),
    fulfillmentShipments: [...history, { id, shippedAt, items: shippedItems }],
  };
}
