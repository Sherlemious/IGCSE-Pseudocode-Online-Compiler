/**
 * Checkout is switched off while billing moves to a new provider (Dec 2026:
 * the Paddle seller account was closed and every checkout failed with
 * "Seller is not active"). While true, buy buttons stay visible but open
 * `PaymentsPausedDialog`, which saves the buyer's email as a contact message
 * so they can be told when payments are back. Paddle is not called at all:
 * no price preview, no checkout, no customer portal.
 *
 * Existing plans and passes are untouched: entitlements live in our database.
 */
export const PAYMENTS_PAUSED = true;

/** Subject prefix on the saved contact message, so the admin inbox can filter them. */
export const PAYMENTS_PAUSED_SUBJECT = 'Payments paused';
