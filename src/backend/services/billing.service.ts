import { db } from '../db.js';

export class BillingService {
  static async syncStripeCustomer(orgId: string, email: string) {
    const org = db.prepare('SELECT stripeCustomerId FROM organizations WHERE id = ?').get(orgId) as any;
    if (org?.stripeCustomerId) return org.stripeCustomerId;

    // Simulate Stripe Customer Creation
    const customerId = `cus_${Math.random().toString(36).substring(7)}`;
    db.prepare('UPDATE organizations SET stripeCustomerId = ? WHERE id = ?').run(customerId, orgId);
    return customerId;
  }

  static async handleWebhook(event: any) {
    const { type, data } = event;
    const stripeCustomerId = data.object.customer;

    switch (type) {
      case 'checkout.session.completed':
      case 'customer.subscription.updated':
        const plan = this.getPlanFromPriceId(data.object.plan?.id || data.object.items?.data[0].price.id);
        db.prepare('UPDATE organizations SET plan = ?, subscriptionStatus = "active" WHERE stripeCustomerId = ?')
          .run(plan, stripeCustomerId);
        break;
      case 'customer.subscription.deleted':
        db.prepare('UPDATE organizations SET plan = "free", subscriptionStatus = "canceled" WHERE stripeCustomerId = ?')
          .run(stripeCustomerId);
        break;
    }
  }

  private static getPlanFromPriceId(priceId: string) {
    if (priceId?.includes('pro')) return 'pro';
    if (priceId?.includes('enterprise')) return 'enterprise';
    return 'free';
  }

  static async getBillingSessionUrl(orgId: string) {
    const org = db.prepare('SELECT stripeCustomerId FROM organizations WHERE id = ?').get(orgId) as any;
    // In real app: stripe.billingPortal.sessions.create({ customer: org.stripeCustomerId })
    return `https://billing.example.com/session?customer=${org.stripeCustomerId}`;
  }
}
