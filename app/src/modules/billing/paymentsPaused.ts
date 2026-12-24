/**
 * Emergency switch for checkout. While true, buy buttons stay visible but open
 * `PaymentsPausedDialog`, which saves the buyer's email as a contact message so
 * they can be told when payments are back, and the checkout route answers 503.
 *
 * Existing plans and passes are untouched: entitlements live in our database.
 */
export const PAYMENTS_PAUSED: boolean = false;

/** Subject prefix on the saved contact message, so the admin inbox can filter them. */
export const PAYMENTS_PAUSED_SUBJECT = 'Payments paused';
