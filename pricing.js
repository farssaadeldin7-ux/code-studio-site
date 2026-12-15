/* Pricing page → billing service. The service lives at BILLING_URL and must
 * list this site's origin in its BILLING_ALLOWED_ORIGINS. Prices shown in the
 * HTML are a static fallback; the live catalog overwrites them on load so the
 * page can never disagree with what checkout actually charges. Each .pricing
 * section sells one plugin, named by its data-plugin attribute. */

const BILLING_URL = "https://billing.codestudioplugin.com";

const api = async (method, path, body) => {
  const response = await fetch(`${BILLING_URL}${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "The billing service returned an error.");
  return data;
};

const dollars = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;

for (const section of document.querySelectorAll(".pricing")) {
  const pluginId = section.dataset.plugin;
  const note = section.querySelector(".checkout-note");

  // Every plugin is also a free install from Open VSX — the licence is
  // what this page sells; the extension itself costs nothing to try.
  const install = document.createElement("p");
  install.className = "openvsx-link";
  const installLink = document.createElement("a");
  installLink.href = `https://open-vsx.org/extension/code-studio/${pluginId}`;
  installLink.target = "_blank";
  installLink.rel = "noreferrer";
  installLink.textContent = "Install free from Open VSX \u2192";
  install.appendChild(installLink);
  section.appendChild(install);

  const say = (message, isError) => {
    note.textContent = message;
    note.classList.toggle("error", Boolean(isError));
  };

  // Live prices from the catalog; buttons stay disabled if the service is down.
  (async () => {
    try {
      const catalog = await api("GET", `/v1/catalog/${pluginId}`);
      // A buy button for a plan the live service doesn't know yet (e.g. a
      // yearly tier shipped to the site before the billing deploy) must not
      // offer a checkout that would 404.
      const known = new Set(catalog.plans.map((p) => p.id));
      for (const btn of section.querySelectorAll(".buy")) {
        if (!known.has(btn.dataset.plan)) {
          btn.disabled = true;
          btn.textContent = "Coming soon";
        }
      }
      for (const plan of catalog.plans) {
        const el = section.querySelector(`[data-price="${plan.id}"]`);
        if (el && plan.price) el.textContent = dollars(plan.price);
        // The catalog reports available:false when a plan's Stripe price is
        // not configured — checkout would refuse it, so don't offer the click.
        if (plan.available === false) {
          const btn = section.querySelector(`.buy[data-plan="${plan.id}"]`);
          if (btn) {
            btn.disabled = true;
            btn.textContent = "Coming soon";
          }
        }
      }
    } catch {
      for (const btn of section.querySelectorAll(".buy")) btn.disabled = true;
      say("Checkout is briefly unavailable — refresh in a minute or email us.", true);
    }
  })();

  for (const button of section.querySelectorAll(".buy")) {
    button.addEventListener("click", async () => {
      button.disabled = true;
      say("Opening secure checkout…");
      try {
        const { checkout_url } = await api("POST", "/v1/checkout", {
          plugin_id: pluginId,
          plan: button.dataset.plan,
        });
        window.location.href = checkout_url;
      } catch (err) {
        say(err.message, true);
        button.disabled = false;
      }
    });
  }
}
