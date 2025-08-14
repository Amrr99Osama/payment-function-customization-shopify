// @ts-check
/**
 * @typedef {import("../generated/api").CartPaymentMethodsTransformRunInput} CartPaymentMethodsTransformRunInput
 * @typedef {import("../generated/api").CartPaymentMethodsTransformRunResult} CartPaymentMethodsTransformRunResult
 */

const NO_CHANGES = { operations: [] };

/**
 * Helper: case-insensitive contains
 * @param {string} hay
 * @param {string} needle
 */
function includesCI(hay, needle) {
  return (hay ?? "").toLowerCase().includes((needle ?? "").toLowerCase());
}

/**
 * Entrypoint for 'cart.payment-methods.transform.run'
 * Mirrors your Ruby rules:
 * - allow-list certain emails to see the Test gateway
 * - check emirate/province code == "AZ"
 * - hide/rename rules; rename any "Custom" to "Amazon Payment Services"
 *
 * Config is read from a metafield on the PaymentCustomization object:
 * { allowed_emails, rename_match_substring, rename_to, valid_emirate_code, test_gateway_substring }
 *
 * @param {CartPaymentMethodsTransformRunInput} input
 * @returns {CartPaymentMethodsTransformRunResult}
 */
export function cartPaymentMethodsTransformRun(input) {
  const pm = input.paymentMethods ?? [];

  // Read config (with defaults)
  /** @type {{
   *  allowed_emails?: string[],
   *  rename_match_substring?: string,
   *  rename_to?: string,
   *  valid_emirate_code?: string,
   *  test_gateway_substring?: string
   * }} */
  const cfg = (input.paymentCustomization?.metafield?.jsonValue ?? {}) || {};

  const allowedEmails = cfg.allowed_emails ?? [
    "liezl.marcos@gmail.com",
    "liezl.marcos@unilever.com",
  ];
  const renameMatch = (cfg.rename_match_substring ?? "custom").toLowerCase();
  const renameTo = cfg.rename_to ?? "Amazon Payment Services";
  const validEmirate = (cfg.valid_emirate_code ?? "AZ").toUpperCase();
  const testMarker = cfg.test_gateway_substring ?? "Unidukan Test Order";

  // Email: prefer logged-in customer email; fallback to buyer email
  const buyerEmail =
    input.cart?.buyerIdentity?.customer?.email ??
    input.cart?.buyerIdentity?.email ??
    null;

  const eligibleCustomer = !!buyerEmail;
  const testEnvAccess = eligibleCustomer
    ? allowedEmails.some((e) => e.toLowerCase() === buyerEmail.toLowerCase())
    : false;

  // Province / Emirate check (use first delivery group)
  const provinceCode =
    input.cart?.deliveryGroups?.[0]?.deliveryAddress?.provinceCode ?? null;
  const emirateOk = (provinceCode ?? "").toUpperCase() === validEmirate;

  /** @type {CartPaymentMethodsTransformRunResult} */
  const result = { operations: [] };

  for (const method of pm) {
    const id = method.id;
    const name = method.name ?? "";
    const nameLC = name.toLowerCase();

    const isTestGateway = name.includes(testMarker);
    const isCustom = nameLC.includes(renameMatch);

    // Ruby delete_if result:
    // (test_gateway && !testEnvAccess) ||
    // (is_custom && !eligible_customer) ||
    // (eligible_customer && is_custom && !emirate_ok) ||
    // (eligible_customer && !is_custom && !test_gateway && emirate_ok)
    const shouldHide =
      (isTestGateway && !testEnvAccess) ||
      (isCustom && !eligibleCustomer) ||
      (eligibleCustomer && isCustom && !emirateOk) ||
      (eligibleCustomer && !isCustom && !isTestGateway && emirateOk);

    if (shouldHide) {
      result.operations.push({
        paymentMethodHide: { paymentMethodId: id, placements: null },
      });
      continue; // if hidden, don't rename
    }

    // Rename any "Custom" match → "Amazon Payment Services"
    if (isCustom && renameTo) {
      result.operations.push({
        paymentMethodRename: { paymentMethodId: id, name: renameTo },
      });
    }
  }

  return result.operations.length ? result : NO_CHANGES;
}
