(() => {
  "use strict";

  const CART_STORAGE_KEY =
    "gardenShedClayCart";

  const CATALOG_URL =
    "/products.json";

  let catalogProducts = [];

  const elements = {
    cartItems:
      document.getElementById("cart-items"),

    cartSubtotal:
      document.getElementById("cart-subtotal"),

    cartCount:
      document.getElementById("cart-count"),

 freeShippingMessage:
  document.getElementById(
    "free-shipping-message"
  ),

freeShippingEmail:
  document.getElementById(
    "free-shipping-email"
  ),

freeShippingCode:
  document.getElementById(
    "free-shipping-code"
  ),

applyFreeShippingButton:
  document.getElementById(
    "apply-free-shipping-button"
  ),

freeShippingCodeStatus:
  document.getElementById(
    "free-shipping-code-status"
  ),

checkoutButton:
  document.getElementById(
    "checkout-button"
  )
};

let appliedFreeShippingEmail =
  "";

let appliedFreeShippingCode =
  "";
  
  function loadCart() {
    try {
      const savedCart =
        localStorage.getItem(
          CART_STORAGE_KEY
        );

      if (!savedCart) {
        return [];
      }

      const parsedCart =
        JSON.parse(savedCart);

      return Array.isArray(parsedCart)
        ? parsedCart
        : [];
    } catch (error) {
      console.error(
        "Unable to load cart:",
        error
      );

      return [];
    }
  }

  function saveCart(cart) {
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify(cart)
    );
  }

  function normalizeCatalog(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (
      payload &&
      Array.isArray(payload.products)
    ) {
      return payload.products;
    }

    return [];
  }

  async function loadCatalog() {
    try {
      const response =
        await fetch(
          CATALOG_URL,
          {
            cache: "no-store"
          }
        );

      if (!response.ok) {
        throw new Error(
          `Catalog request failed with status ${response.status}.`
        );
      }

      const payload =
        await response.json();

      catalogProducts =
        normalizeCatalog(payload);
    } catch (error) {
      console.error(
        "Unable to load current product inventory:",
        error
      );

      catalogProducts = [];
    }
  }

  function commissionIsPrepaid(product) {
    return product.commissionPrepaid === true ||
      (Array.isArray(product.inventoryAppliedCheckoutSessions) &&
        product.inventoryAppliedCheckoutSessions.length > 0);
  }

  function findCatalogProduct(item) {
    return catalogProducts.find(
      (product) => {
        if (!product) {
          return false;
        }

        return (
          product.id === item.id ||
          product.slug === item.id ||
          product.id === item.slug ||
          product.slug === item.slug ||
          (
            item.stripePriceId &&
            product.stripePriceId ===
              item.stripePriceId
          )
        );
      }
    );
  }

  function formatPrice(
    price,
    currency = "USD"
  ) {
    const amount =
      Number(price);

    if (!Number.isFinite(amount)) {
      return "$0.00";
    }

    return new Intl.NumberFormat(
      "en-US",
      {
        style: "currency",
        currency
      }
    ).format(amount);
  }

  function getCartQuantity(cart) {
    return cart.reduce(
      (total, item) => {
        return (
          total +
          Number(item.quantity || 0)
        );
      },
      0
    );
  }

  function getCartSubtotal(cart) {
    return cart.reduce(
      (total, item) => {
        const price =
          Number(item.price || 0);

        const quantity =
          Number(item.quantity || 0);

        return (
          total +
          price * quantity
        );
      },
      0
    );
  }

  function updateFreeShippingMessage(
    subtotal
  ) {
    if (
      !elements.freeShippingMessage
    ) {
      return;
    }

    const FREE_SHIPPING_THRESHOLD =
      150;

    const amountRemaining =
      FREE_SHIPPING_THRESHOLD -
      subtotal;

    if (amountRemaining <= 0) {
      elements
        .freeShippingMessage
        .textContent =
        "You qualify for free shipping!";

      return;
    }

    elements
      .freeShippingMessage
      .textContent =
      `You’re ${formatPrice(
        amountRemaining
      )} away from free shipping.`;
  }

async function applyFreeShippingCode() {
  if (
    !elements.freeShippingEmail ||
    !elements.freeShippingCode ||
    !elements.freeShippingCodeStatus ||
    !elements.applyFreeShippingButton
  ) {
    return;
  }

  const email =
    elements.freeShippingEmail.value
      .trim()
      .toLowerCase();

  const code =
    elements.freeShippingCode.value
      .trim()
      .toUpperCase();

  if (!email || !code) {
    elements.freeShippingCodeStatus.textContent =
      "Enter the email address you subscribed with and your free shipping code.";

    return;
  }

  elements.applyFreeShippingButton.disabled =
    true;

  elements.applyFreeShippingButton.textContent =
    "Checking Code...";

  elements.freeShippingCodeStatus.textContent =
    "Checking your free shipping code...";

  try {
    const response =
      await fetch(
        "https://gsc-checkout.onrender.com/api/validate-free-shipping-code",
        {
          method:
            "POST",

          headers: {
            "Content-Type":
              "application/json"
          },

          body:
            JSON.stringify({
              email,
              code
            })
        }
      );

    const data =
      await response.json();

    if (!response.ok) {
      throw new Error(
        data.error ||
        "Unable to validate free shipping code."
      );
    }

    appliedFreeShippingEmail =
      email;

    appliedFreeShippingCode =
      code;

    elements.freeShippingCodeStatus.textContent =
      "Free shipping code applied! Your shipping will be $0 at checkout.";

    elements.applyFreeShippingButton.textContent =
      "Free Shipping Applied";
  } catch (error) {
    appliedFreeShippingEmail =
      "";

    appliedFreeShippingCode =
      "";

    console.error(
      "Free shipping code validation error:",
      error
    );

    elements.freeShippingCodeStatus.textContent =
      error.message ||
      "That free shipping code could not be applied.";

    elements.applyFreeShippingButton.textContent =
      "Apply Free Shipping";
  } finally {
    elements.applyFreeShippingButton.disabled =
      false;
  }
}  
  function updateCartCount(cart) {
    if (!elements.cartCount) {
      return;
    }

    elements.cartCount.textContent =
      `(${getCartQuantity(cart)})`;
  }

  function createQuantityControls(
    item,
    cart
  ) {
    const controls =
      document.createElement("div");

    controls.className =
      "cart-quantity-controls";

    const decreaseButton =
      document.createElement("button");

    decreaseButton.type =
      "button";

    decreaseButton.textContent =
      "−";

    decreaseButton.setAttribute(
      "aria-label",
      `Decrease quantity of ${item.name}`
    );

    const quantity =
      document.createElement("span");

    quantity.className =
      "cart-item-quantity";

    quantity.textContent =
      String(item.quantity);

    const increaseButton =
      document.createElement("button");

    increaseButton.type =
      "button";

    increaseButton.textContent =
      "+";
    const catalogProduct = findCatalogProduct(item);
    if (catalogProduct?.fulfillmentStatus === "pending") {
      increaseButton.disabled = true;
    }

    increaseButton.setAttribute(
      "aria-label",
      `Increase quantity of ${item.name}`
    );

    decreaseButton.addEventListener(
      "click",
      () => {
        changeQuantity(
          item.id,
          -1,
          cart
        );
      }
    );

    increaseButton.addEventListener(
      "click",
      () => {
        changeQuantity(
          item.id,
          1,
          cart
        );
      }
    );

    controls.append(
      decreaseButton,
      quantity,
      increaseButton
    );

    return controls;
  }

  function createMadeToOrderNotice(
    item
  ) {
    const product =
      findCatalogProduct(item);

    if (!product) {
      return null;
    }

    if (product.fulfillmentStatus === "pending") {
      const notice = document.createElement("div");
      notice.className = "cart-made-to-order";
      const message = document.createElement("p");
      message.className = "cart-made-to-order-status";
      message.textContent = commissionIsPrepaid(product)
        ? "This commission has already been prepaid and cannot be purchased again."
        : "Special commission — full prepayment before production. One payment per listing.";
      notice.appendChild(message);
      return notice;
    }

    const inventory =
      Math.max(
        0,
        Number(
          product.inventory ?? 0
        )
      );

    const quantity =
      Math.max(
        0,
        Number(
          item.quantity || 0
        )
      );

    if (quantity <= inventory) {
      return null;
    }

    const readyQuantity =
      Math.min(
        quantity,
        inventory
      );

    const madeToOrderQuantity =
      quantity - readyQuantity;

    const wrapper =
      document.createElement("div");

    wrapper.className =
      "cart-made-to-order";

    const status =
      document.createElement("p");

    status.className =
      "cart-made-to-order-status";

    if (readyQuantity > 0) {
      status.textContent =
        `${readyQuantity} ready to ship · ${madeToOrderQuantity} Made to Order`;
    } else {
      status.textContent =
        `${madeToOrderQuantity} Made to Order`;
    }

    const note =
      document.createElement("p");

    note.className =
      "cart-made-to-order-note";

    note.textContent =
      "Only ready-to-ship pieces can be purchased now. Additional pieces require studio review, a written estimate, your acceptance, and full payment before production. No additional pieces are charged at checkout.";

    const actions = document.createElement("div");
    actions.className = "cart-made-to-order-actions";

    const requestButton = document.createElement("button");
    requestButton.type = "button";
    requestButton.className = "button";
    requestButton.textContent = "Request additional pieces";
    requestButton.addEventListener("click", () => {
      const existing = wrapper.querySelector(".mto-request-form");
      if (existing) { existing.remove(); return; }
      const form = document.createElement("form");
      form.className = "mto-request-form";
      form.innerHTML = [
        '<h3>Request a Made to Order estimate</h3>',
        '<p>This is an inquiry only. No payment is collected and no work begins until the studio approves the commission, you accept the final specifications and estimate, and payment is received in full.</p>',
        '<label>Your name <input name="name" required maxlength="120" autocomplete="name"></label>',
        '<label>Email address <input name="email" type="email" required maxlength="254" autocomplete="email"></label>',
        '<label>Additional pieces requested <input name="quantity" type="number" min="1" max="100" required></label>',
        '<label>Desired timing (optional) <input name="desiredTiming" maxlength="250"></label>',
        '<label>Details (optional) <textarea name="details" maxlength="2000" rows="3"></textarea></label>',
        '<label class="mto-honeypot" aria-hidden="true">Website <input name="website" tabindex="-1" autocomplete="off"></label>',
        '<button class="button button-primary" type="submit">Submit request for review</button>',
        '<p class="mto-request-feedback" role="status" aria-live="polite"></p>'
      ].join("");
      form.elements.quantity.value = String(madeToOrderQuantity);
      form.addEventListener("submit", async event => {
        event.preventDefault();
        const submit = form.querySelector('[type="submit"]');
        const feedback = form.querySelector(".mto-request-feedback");
        submit.disabled = true;
        feedback.textContent = "Submitting your request...";
        try {
          const payload = Object.fromEntries(new FormData(form));
          payload.productId = String(product.id || product.slug || item.id);
          payload.quantity = Number(payload.quantity);
          const response = await fetch("https://gsc-checkout.onrender.com/api/made-to-order-requests", {
            method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)
          });
          const data = await response.json();
          if (!response.ok || !data.success) throw new Error(data.error || "Unable to submit request.");
          form.replaceChildren();
          const success = document.createElement("p");
          success.setAttribute("role", "status");
          success.textContent = "Your request has been received for studio review. Reference: " + data.requestId + ". This is not an order. We'll contact you by email.";
          form.appendChild(success);
        } catch (error) {
          feedback.textContent = error.message + " You can also contact lester@gardenshedclay.com.";
          submit.disabled = false;
        }
      });
      wrapper.appendChild(form);
      form.elements.name.focus();
    });

    if (readyQuantity > 0) {
      const availableButton = document.createElement("button");
      availableButton.type = "button";
      availableButton.className = "button";
      availableButton.textContent = "Buy " + readyQuantity + " available now";
      availableButton.addEventListener("click", () => {
        const updated = loadCart();
        const target = updated.find(entry => entry.id === item.id);
        if (!target) return;
        target.quantity = readyQuantity;
        saveCart(updated);
        renderCart(updated);
      });
      actions.appendChild(availableButton);
    }
    actions.appendChild(requestButton);

    wrapper.append(status, note, actions);

    return wrapper;
  }

  function createCartItem(
    item,
    cart
  ) {
    const article =
      document.createElement(
        "article"
      );

    article.className =
      "cart-item";

    const image =
      document.createElement("img");

    image.className =
      "cart-item-image";

    image.src =
      item.image ||
      "/logo.png";

    image.alt =
      item.name ||
      "Garden Shed Clay pottery";

    image.addEventListener(
      "error",
      () => {
        image.src =
          "/logo.png";
      },
      {
        once: true
      }
    );

    const details =
      document.createElement("div");

    details.className =
      "cart-item-details";

    const name =
      document.createElement("h2");

    name.className =
      "cart-item-name";

    name.textContent =
      item.name ||
      "Untitled piece";

    const price =
      document.createElement("p");

    price.className =
      "cart-item-price";

    price.textContent =
      formatPrice(
        item.price,
        item.currency ||
          "USD"
      );

    const controls =
      createQuantityControls(
        item,
        cart
      );

    const madeToOrderNotice =
      createMadeToOrderNotice(
        item
      );

    const removeButton =
      document.createElement(
        "button"
      );

    removeButton.type =
      "button";

    removeButton.className =
      "cart-remove-button";

    removeButton.textContent =
      "Remove";

    removeButton.addEventListener(
      "click",
      () => {
        removeItem(
          item.id,
          cart
        );
      }
    );

    details.append(
      name,
      price,
      controls
    );

    if (madeToOrderNotice) {
      details.appendChild(
        madeToOrderNotice
      );
    }

    details.appendChild(
      removeButton
    );

    article.append(
      image,
      details
    );

    return article;
  }

  function changeQuantity(
    itemId,
    change,
    cart
  ) {
    const item =
      cart.find(
        (cartItem) =>
          cartItem.id === itemId
      );

    if (!item) {
      return;
    }

    const product = findCatalogProduct(item);
    if (change > 0 && product?.fulfillmentStatus === "pending") return;

    item.quantity =
      Number(
        item.quantity || 0
      ) + change;

    if (item.quantity <= 0) {
      removeItem(
        itemId,
        cart
      );

      return;
    }

    saveCart(cart);
    renderCart(cart);
  }

  function removeItem(
    itemId,
    cart
  ) {
    const updatedCart =
      cart.filter(
        (item) =>
          item.id !== itemId
      );

    saveCart(updatedCart);
    renderCart(updatedCart);
  }

  function renderEmptyCart() {
    elements.cartItems.innerHTML =
      "";

    const message =
      document.createElement("p");

    message.textContent =
      "Your cart is currently empty.";

    const shopLink =
      document.createElement("a");

    shopLink.href =
      "/shop.html";

    shopLink.className =
      "button";

    shopLink.textContent =
      "Browse the Collection";

    elements.cartItems.append(
      message,
      shopLink
    );

    elements.cartSubtotal.textContent =
      "$0.00";

    updateFreeShippingMessage(0);

    elements.checkoutButton.disabled =
      true;
  }

  function renderCart(cart) {
    updateCartCount(cart);

    if (!cart.length) {
      renderEmptyCart();
      return;
    }

    elements.cartItems.innerHTML =
      "";

    cart.forEach((item) => {
      elements.cartItems.appendChild(
        createCartItem(
          item,
          cart
        )
      );
    });

    const subtotal =
      getCartSubtotal(cart);

    elements.cartSubtotal.textContent =
      formatPrice(subtotal);

    updateFreeShippingMessage(
      subtotal
    );

    elements.checkoutButton.disabled =
      false;

    elements.checkoutButton.textContent =
      "Proceed to Checkout";
  }

  async function beginCheckout() {
    const cart =
      loadCart();

    if (!cart.length) {
      return;
    }

    const invalidItem =
      cart.find((item) => {
        return (
          !item.stripePriceId ||
          !Number.isFinite(
            Number(item.quantity)
          ) ||
          Number(item.quantity) < 1
        );
      });

    if (invalidItem) {
      console.error(
        "Cart item is missing valid Stripe checkout information:",
        invalidItem
      );

      alert(
        "One of the items in your cart cannot be checked out yet."
      );

      return;
    }

    elements.checkoutButton.disabled =
      true;

    elements.checkoutButton.textContent =
      "Preparing checkout...";

    try {
      const response =
        await fetch(
          "https://gsc-checkout.onrender.com/api/create-checkout-session",
          {
            method:
              "POST",

            headers: {
              "Content-Type":
                "application/json"
            },

            body:
              JSON.stringify({
                items:
                  cart.map(
                    (item) => {
                      return {
                        id:
                          item.id,

                        name:
                          item.name,

                        stripePriceId:
                          item.stripePriceId,

                        quantity:
                          Number(
                            item.quantity
                          )
                      };
                    }
                  ),
                freeShippingEmail:
  appliedFreeShippingEmail,

freeShippingCode:
  appliedFreeShippingCode
              })
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        if (response.status === 409 && data.code === "INSUFFICIENT_STOCK") {
          const available = Number(data.availableQuantity);
          const affected = cart.find(item =>
            item.stripePriceId === data.stripePriceId
          );
          if (!affected || !Number.isSafeInteger(available) || available < 0) {
            throw new Error("Unable to reconcile checkout inventory.");
          }
          const requested = Number(affected.quantity);
          const message = available > 0
            ? `Only ${available} of "${data.productName}" ${available === 1 ? "is" : "are"} ready to ship (you requested ${requested}).\\n\\nWould you like to update your cart to ${available} and continue to checkout? The remaining ${requested - available} will not be ordered.`
            : `"${data.productName}" is sold out.\\n\\nWould you like to remove it from your cart and continue with your other items?`;
          if (window.confirm(message)) {
            const revised = loadCart();
            const index = revised.findIndex(item =>
              item.stripePriceId === data.stripePriceId
            );
            if (index < 0) throw new Error("Cart changed; please review it again.");
            if (available === 0) revised.splice(index, 1);
            else revised[index].quantity = available;
            saveCart(revised);
            renderCart(revised);
            if (revised.length) {
              // Retry against fresh server stock; a further change triggers
              // another explicit confirmation rather than silently trimming.
              return await beginCheckout();
            }
            return;
          }
          // The customer declined the adjustment. Keep their cart intact and
          // allow them to review quantities or try checkout again.
          renderCart(loadCart());
          return;
        }
        throw new Error(data.error || "Unable to start checkout.");
      }

      if (!data.url) {
        throw new Error(
          "Stripe did not return a checkout URL."
        );
      }

      window.location.href =
        data.url;
    } catch (error) {
      console.error("Checkout error:", error);
      alert(error.message || "Checkout could not be started. Please try again.");

      elements.checkoutButton.disabled =
        false;

      elements.checkoutButton.textContent =
        "Proceed to Checkout";
    }
  }

  function initializeInternationalInquiry() {
    const toggle = document.getElementById("international-toggle");
    const form = document.getElementById("international-form");
    const feedback = document.getElementById("international-feedback");
    if (!toggle || !form || !feedback) return;
    toggle.addEventListener("click", () => { form.hidden = !form.hidden; if (!form.hidden) form.elements.name.focus(); });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const cart = loadCart();
      if (!cart.length) { feedback.textContent = "Add pottery to your cart first."; return; }
      const submit = form.querySelector('button[type="submit"]');
      submit.disabled = true;
      feedback.textContent = "Sending your inquiry...";
      try {
        const values = new FormData(form);
        const response = await fetch("https://gsc-checkout.onrender.com/api/international-shipping-inquiries", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            name:values.get("name"), email:values.get("email"),
            country:values.get("country"), postalCode:values.get("postalCode"),
            notes:values.get("notes"), website:values.get("website"),
            items:cart.map(item => ({id:item.id,quantity:Number(item.quantity)}))
          })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to submit inquiry.");
        feedback.textContent = "Thank you! Inquiry " + data.requestId + " received. We will confirm shipping before payment.";
        form.querySelectorAll("input,textarea,button").forEach(el => el.disabled = true);
      } catch (error) {
        feedback.textContent = error.message || "Please try again.";
        submit.disabled = false;
      }
    });
  }

  async function initializeCart() {
    const cart =
      loadCart();

    await loadCatalog();

    renderCart(cart);
    initializeInternationalInquiry();

    if (
      elements.checkoutButton
    ) {
      elements
        .checkoutButton
        .addEventListener(
          "click",
          beginCheckout
        );
    }
if (
  elements.applyFreeShippingButton
) {
  elements
    .applyFreeShippingButton
    .addEventListener(
      "click",
      applyFreeShippingCode
    );    
  }

  }  

  document.addEventListener(
    "DOMContentLoaded",
    initializeCart
  );
})();
