import Stripe from "stripe";

function getClient() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!);
}

export async function createCheckoutSession(options: {
  priceId: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string;
}): Promise<string> {
  const stripe = getClient();
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: [{ price: options.priceId, quantity: 1 }],
    success_url: options.successUrl,
    cancel_url: options.cancelUrl,
    ...(options.customerEmail && {
      customer_email: options.customerEmail,
    }),
  });
  return session.url!;
}

export async function createSubscriptionCheckout(options: {
  priceId: string;
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string;
}): Promise<string> {
  const stripe = getClient();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: options.priceId, quantity: 1 }],
    success_url: options.successUrl,
    cancel_url: options.cancelUrl,
    ...(options.customerEmail && {
      customer_email: options.customerEmail,
    }),
  });
  return session.url!;
}

export async function constructWebhookEvent(
  body: string,
  signature: string
): Promise<Stripe.Event> {
  const stripe = getClient();
  return stripe.webhooks.constructEvent(
    body,
    signature,
    process.env.STRIPE_WEBHOOK_SECRET!
  );
}
