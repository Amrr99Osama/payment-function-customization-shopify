import type {
  CartPaymentMethodsTransformRunInput,
  CartPaymentMethodsTransformRunResult,
  PaymentMethod,
} from "../generated/api";

// Configuration constants
const ELIGIBLE_EMAILS = ["liezl.marcos@gmail.com", "liezl.marcos@unilever.com"];
const VALID_EMIRATE = "AZ";
const TEST_GATEWAY_KEYWORD = "Unidukan Test Order";
const CUSTOM_PAYMENT_KEYWORD = "Custom";

type Configuration = {}; // Can be enhanced if needed

export function cartPaymentMethodsTransformRun(
  input: CartPaymentMethodsTransformRunInput,
): CartPaymentMethodsTransformRunResult {
  console.log("Payment customization triggered", {
    timestamp: new Date().toISOString(),
  });

  try {
    // Safe data extraction with type guards
    const customer = input.cart?.buyerIdentity?.customer;
    const deliveryGroups = input.cart?.deliveryGroups ?? [];
    const shippingAddress = deliveryGroups[0]?.deliveryAddress;

    const customerEmail = customer?.email ?? "";
    const provinceCode = shippingAddress?.provinceCode ?? "";

    // Eligibility checks
    const eligibleCustomer = Boolean(customer);
    const testEnvAccess =
      eligibleCustomer && ELIGIBLE_EMAILS.includes(customerEmail);
    const validEmirate = provinceCode === VALID_EMIRATE;

    console.log("Customer analysis:", {
      eligibleCustomer,
      testEnvAccess,
      validEmirate,
      customerEmail: customerEmail ? "[REDACTED]" : "none",
      emirate: provinceCode || "none",
    });

    // Process payment methods
    const paymentMethodsToHide: { id: string }[] = [];
    const paymentMethods: PaymentMethod[] = input.paymentMethods ?? [];

    paymentMethods.forEach((paymentMethod) => {
      const paymentName = paymentMethod.name ?? "";
      const paymentId = paymentMethod.id;

      // Type-safe identification
      const isTestGateway = paymentName.includes(TEST_GATEWAY_KEYWORD);
      const isCustomPayment = paymentName.includes(CUSTOM_PAYMENT_KEYWORD);

      // Apply business rules
      let shouldHide = false;
      let hideReason = "";

      if (isTestGateway && !testEnvAccess) {
        shouldHide = true;
        hideReason = "Test gateway - customer not in eligible list";
      } else if (isCustomPayment && !eligibleCustomer) {
        shouldHide = true;
        hideReason = "Custom payment - customer not logged in";
      } else if (isCustomPayment && eligibleCustomer && !validEmirate) {
        shouldHide = true;
        hideReason = "Custom payment - invalid emirate";
      } else if (
        !isCustomPayment &&
        !isTestGateway &&
        eligibleCustomer &&
        validEmirate
      ) {
        shouldHide = true;
        hideReason =
          "Regular payment - customer eligible for custom payment in valid emirate";
      }

      // Collect results
      if (shouldHide) {
        paymentMethodsToHide.push({ id: paymentId });
        console.log(
          `Hiding payment method: ${paymentName} (ID: ${paymentId}) - Reason: ${hideReason}`,
        );
      } else {
        console.log(
          `Showing payment method: ${paymentName} (ID: ${paymentId})`,
        );
      }
    });

    console.log(
      `Total payment methods to hide: ${paymentMethodsToHide.length}`,
    );

    return {
      operations: paymentMethodsToHide.map((method) => ({
        hide: {
          paymentMethodId: method.id,
        },
      })),
    };
  } catch (error) {
    console.error("Error in payment customization:", error);
    return { operations: [] };
  }
}
