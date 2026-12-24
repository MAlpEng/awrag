import Stripe from 'stripe';

/**
 * Initialize Stripe SDK with secret key from environment
 */
export function getStripeInstance(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY environment variable is not set');
  }

  return new Stripe(secretKey, {
    apiVersion: '2024-12-18.acacia',
    typescript: true,
  });
}

/**
 * Find existing Stripe customer by email or create new customer
 * @param email - Customer email address
 * @param name - Optional customer name (first + last)
 * @returns Stripe customer object
 */
export async function createOrRetrieveCustomer(
  email: string,
  name?: string
): Promise<Stripe.Customer> {
  const stripe = getStripeInstance();

  // Search for existing customer by email
  const existingCustomers = await stripe.customers.list({
    email,
    limit: 1,
  });

  if (existingCustomers.data.length > 0) {
    console.log(`[Stripe] Found existing customer: ${existingCustomers.data[0].id}`);
    return existingCustomers.data[0];
  }

  // Create new customer
  const customer = await stripe.customers.create({
    email,
    name: name || undefined,
    metadata: {
      source: 'ragbox',
    },
  });

  console.log(`[Stripe] Created new customer: ${customer.id}`);
  return customer;
}

/**
 * Create Stripe Checkout Session for subscription
 * @param customerId - Stripe customer ID
 * @param priceId - Stripe price ID from subscription_plans table
 * @param metadata - Additional metadata (planSlug, userId, etc.)
 * @returns Checkout Session object
 */
export async function createCheckoutSession(
  customerId: string,
  priceId: string,
  metadata: Record<string, string>
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripeInstance();

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    success_url: `${process.env.NEXT_PUBLIC_APP_URL}/app/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/app/checkout/confirm?plan=${metadata.planSlug}`,
    allow_promotion_codes: true,
    billing_address_collection: 'required',
    metadata,
  });

  console.log(`[Stripe] Created checkout session: ${session.id}`);
  return session;
}

/**
 * Create Stripe Customer Portal Session for subscription management
 * @param customerId - Stripe customer ID
 * @param returnUrl - URL to redirect after portal session
 * @returns Portal Session object
 */
export async function createPortalSession(
  customerId: string,
  returnUrl: string
): Promise<Stripe.BillingPortal.Session> {
  const stripe = getStripeInstance();

  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });

  console.log(`[Stripe] Created portal session: ${session.id}`);
  return session;
}
