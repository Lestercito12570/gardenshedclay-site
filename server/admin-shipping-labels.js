(() => {
  const el = (id) => document.getElementById(id);
  const section = el("shipping-labels");
  const status = el("ship-label-feedback");
  const addressList = el("ship-label-customer");
  const batchRecipients = el("customer-label-recipients");
  const loadButton = el("ship-label-load");
  const labelType = el("ship-label-type");
  const startInput = el("ship-label-start");
  const copiesInput = el("ship-label-copies");
  const saveCustomer = el("ship-label-save-customer");
  const generate = el("ship-label-generate");
  const addToBatch = el("ship-label-add-to-queue");
  const fields = ["name", "line1", "line2", "city", "state", "zip", "country"];
  const shipping = () => labelType.value === "shipping";
  let customers = new Map();
  let existingCustomer = false;

  function setAddress(name, address, customerId = "") {
    const { address1, address2, city, state, postalCode, country } = address;
    const values = [name, address1, address2, city, state, postalCode, country || "US"];
    fields.forEach((field, index) => { el("ship-label-" + field).value = values[index] || ""; });
    existingCustomer = Boolean(customerId);
    saveCustomer.checked = false;
    saveCustomer.disabled = existingCustomer;
  }

  async function loadAddresses() {
    loadButton.disabled = true;
    status.textContent = "Loading address list…";
    try {
      const response = await fetch("/api/admin/customers", { cache: "no-store" });
      if (!response.ok) throw Error("Address list unavailable. You can still enter an address manually.");
      const data = await response.json();
      const records = (data.customers || [])
        .filter((customer) => customer.status !== "inactive" && customer.name && customer.customerId)
        .sort((a, b) => a.name.localeCompare(b.name));
      const current = addressList.value;
      const selected = new Set([...batchRecipients.selectedOptions].map((option) => option.value));
      customers = new Map(records.map((customer) => [String(customer.customerId), customer]));
      addressList.replaceChildren(new Option("Enter an address manually", ""));
      batchRecipients.replaceChildren();
      for (const [id, customer] of customers) {
        const address = customer.shippingAddress || {};
        const label = [customer.name, address.city, address.state].filter(Boolean).join(" · ");
        addressList.add(new Option(label, id));
        batchRecipients.add(new Option(label, id, false, selected.has(id)));
      }
      addressList.value = customers.has(current) ? current : "";
      status.textContent = records.length ? "Address list loaded." : "No saved addresses found.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      loadButton.disabled = false;
    }
  }

  window.gscUseLabelAddress = (name, address = {}, customerId = "") => {
    setAddress(name, address, customerId);
    addressList.value = customers.has(String(customerId)) ? String(customerId) : "";
    status.textContent = "Address loaded. Choose a label type and verify the details.";
    section.dispatchEvent(new CustomEvent("admin:reveal-tool", { bubbles: true }));
  };

  loadButton.addEventListener("click", loadAddresses);
  addressList.addEventListener("change", () => {
    const customer = customers.get(addressList.value);
    setAddress(customer?.name, customer?.shippingAddress || {}, customer?.customerId);
    status.textContent = "";
  });

  function updateLabelType() {
    const max = shipping() ? 8 : 30;
    startInput.max = max;
    if (Number(startInput.value) > max) startInput.value = "1";
    el("ship-label-start-label").textContent = "Starting position (1–" + max + ")";
    el("ship-label-brand").hidden = !shipping();
    addToBatch.hidden = !shipping();
    generate.textContent = shipping() ? "Download Shipping Labels" : "Open Printable Mailing Labels";
  }
  labelType.addEventListener("change", updateLabelType);
  updateLabelType();

  function readAddress() {
    const address = Object.fromEntries(fields.map((field) => [field, el("ship-label-" + field).value.trim()]));
    if (["name", "line1", "city", "state", "zip"].every((field) => address[field])) return address;
    status.textContent = "Enter recipient name, street, city, state or province, and postal code.";
    return null;
  }

  async function saveAddress(address) {
    if (!saveCustomer.checked || existingCustomer) return true;
    if (!window.confirm("Save this recipient as a new customer? Promotional mailing will remain disabled.")) return false;
    const { name, line1, line2, city, state, zip, country } = address;
    const payload = { name, email: "", phone: "", notes: "Saved from Shipping Tools", address1: line1,
      address2: line2, city, state, postalCode: zip, country: country || "US", mailingEligible: false };
    const response = await fetch("/api/admin/customers", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
    });
    if (!response.ok) {
      const error = await response.json();
      throw Error(error.error || "Unable to save customer.");
    }
    saveCustomer.checked = false;
    await loadAddresses();
    return true;
  }

  window.gscDownloadShippingLabels = async (start, entries) => {
    const response = await fetch("/api/admin/avery-5815-queue.pdf", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ start, entries })
    });
    if (!response.ok) {
      const error = await response.json();
      throw Error(error.error || "Unable to generate shipping labels.");
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = "GardenShedClay_Avery5815.pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  function printMailingLabels(popup, address, start, copies) {
    const { name, line1, line2, city, state, zip, country } = address;
    const international = !["US", "USA", "UNITED STATES"].includes(country.toUpperCase());
    const lines = [name, line1, line2, city + ", " + state + " " + zip, international ? country : ""].filter(Boolean);
    const doc = popup.document;
    doc.open();
    doc.write('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Avery 5160 / 8160 Mailing Labels</title></head><body></body></html>');
    doc.close();
    const style = doc.createElement("style");
    style.textContent = '@page{size:letter;margin:0}*{box-sizing:border-box}body{margin:0;color:#000;background:white}.sheet{width:8.5in;height:11in;padding:.5in .1875in;display:grid;grid-template-columns:repeat(3,2.625in);column-gap:.125in;grid-template-rows:repeat(10,1in);break-after:page}.sheet:last-child{break-after:auto}.label{padding:.12in .10in;overflow:hidden;font:9pt/1.25 Arial,sans-serif;overflow-wrap:anywhere;white-space:pre-line}@media screen{body{background:#ddd}.sheet{background:white;margin:15px auto;box-shadow:0 1px 8px #aaa}}';
    doc.head.append(style);
    const pages = Math.ceil((start - 1 + copies) / 30);
    const text = lines.join("\n");
    for (let page = 0; page < pages; page++) {
      const sheet = doc.createElement("section");
      sheet.className = "sheet";
      for (let slot = 1; slot <= 30; slot++) {
        const label = doc.createElement("div");
        label.className = "label";
        const index = page * 30 + slot - start;
        if (index >= 0 && index < copies) label.textContent = text;
        sheet.append(label);
      }
      doc.body.append(sheet);
    }
    popup.focus();
  }

  generate.addEventListener("click", async () => {
    const address = readAddress();
    if (!address) return;
    const isShipping = shipping();
    const max = isShipping ? 8 : 30;
    const start = Number(startInput.value);
    const copies = Number(copiesInput.value);
    if (!Number.isInteger(start) || start < 1 || start > max || !Number.isInteger(copies) || copies < 1 || copies > 100) {
      status.textContent = "Choose a starting position from 1 to " + max + " and 1–100 copies.";
      return;
    }
    const popup = isShipping ? null : window.open("", "_blank");
    if (!isShipping && !popup) {
      status.textContent = "Allow pop-ups to open the printable sheet.";
      return;
    }

    generate.disabled = true;
    try {
      if (!(await saveAddress(address))) {
        popup?.close();
        return;
      }
      if (isShipping) await window.gscDownloadShippingLabels(start, [{ address, copies }]);
      else printMailingLabels(popup, address, start, copies);
      status.textContent = "Print on US Letter at 100% / Actual Size.";
    } catch (error) {
      popup?.close();
      status.textContent = error.message;
    } finally {
      generate.disabled = false;
    }
  });

  addToBatch.addEventListener("click", () => {
    const address = readAddress();
    if (!address) return;
    const copies = Number(copiesInput.value);
    if (!Number.isInteger(copies) || copies < 1 || copies > 100) {
      status.textContent = "Choose 1–100 copies.";
      return;
    }
    window.gscAdd5815ToQueue({ name: address.name, address: {
      address1: address.line1, address2: address.line2, city: address.city, state: address.state,
      postalCode: address.zip, country: address.country
    } }, "Address Labels", copies);
  });
})();
