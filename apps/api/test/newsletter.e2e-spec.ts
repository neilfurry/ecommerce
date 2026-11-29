import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  apiErrorBodySchema,
  newsletterSubscriberListSchema,
  newsletterSubscriberSchema,
} from '@marketplace/validation';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { signedInClient, TestClient, uniqueEmail } from './auth-helpers';
import { createTestApp } from './test-app';

/** Newsletter sign-ups from the storefront footer, and the Admin Console list. */
describe('Newsletter (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: TestClient;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    admin = (await signedInClient(app, 'admin', ['ADMIN'], 'newsletter-admin')).client;
  });

  afterAll(async () => {
    await app.close();
  });

  const guest = () => new TestClient(app.getHttpServer(), 'storefront').init();
  const find = async (email: string) => {
    const res = await admin
      .get(`/api/v1/newsletter/subscribers?search=${encodeURIComponent(email)}`)
      .expect(200);
    return newsletterSubscriberListSchema.parse(res.body).items;
  };

  it('signs up a visitor once, answering the same way when already listed', async () => {
    const visitor = await guest();
    const email = uniqueEmail('news-guest');
    for (const address of [email, email.toUpperCase()]) {
      const res = await visitor
        .post('/api/v1/storefront/newsletter')
        .send({ email: address, consent: true })
        .expect(200);
      expect(res.body).toEqual({ subscribed: true });
    }
    const rows = await find(email);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      email,
      status: 'SUBSCRIBED',
      source: 'storefront_footer',
      customer: false,
      unsubscribedAt: null,
    });
  });

  it('needs consent and a valid address', async () => {
    const visitor = await guest();
    for (const body of [
      { email: uniqueEmail('news-no-consent') },
      { email: uniqueEmail('news-false'), consent: false },
      { email: 'not-an-email', consent: true },
    ]) {
      const res = await visitor.post('/api/v1/storefront/newsletter').send(body).expect(400);
      expect(apiErrorBodySchema.parse(res.body).error.code).toBe('VALIDATION_FAILED');
    }
  });

  it('links a signed-in customer and lets staff record an unsubscribe, which a new sign-up undoes', async () => {
    const { client: customer, user } = await signedInClient(app, 'storefront', ['CUSTOMER']);
    await customer
      .post('/api/v1/storefront/newsletter')
      .send({ email: user.email, consent: true })
      .expect(200);
    const [row] = await find(user.email);
    expect(row).toMatchObject({ customer: true, status: 'SUBSCRIBED' });

    const off = newsletterSubscriberSchema.parse(
      (
        await admin
          .patch(`/api/v1/newsletter/subscribers/${row!.id}`)
          .send({ status: 'UNSUBSCRIBED' })
          .expect(200)
      ).body,
    );
    expect(off.status).toBe('UNSUBSCRIBED');
    expect(off.unsubscribedAt).not.toBeNull();
    const audit = await prisma.auditLog.findFirstOrThrow({
      where: { entityType: 'newsletter_subscriber', entityId: row!.id },
    });
    expect(audit.action).toBe('newsletter.status_changed');
    expect(JSON.stringify(audit.metadata)).not.toContain(user.email);

    const unsubscribed = newsletterSubscriberListSchema.parse(
      (
        await admin
          .get(
            `/api/v1/newsletter/subscribers?status=UNSUBSCRIBED&search=${encodeURIComponent(user.email)}`,
          )
          .expect(200)
      ).body,
    );
    expect(unsubscribed.items.map((i) => i.id)).toEqual([row!.id]);

    await customer
      .post('/api/v1/storefront/newsletter')
      .send({ email: user.email, consent: true })
      .expect(200);
    expect((await find(user.email))[0]).toMatchObject({
      status: 'SUBSCRIBED',
      unsubscribedAt: null,
    });
  });

  it('keeps the list to staff who manage marketing', async () => {
    const { client: support } = await signedInClient(app, 'admin', ['CUSTOMER_SUPPORT']);
    await support.get('/api/v1/newsletter/subscribers').expect(403);
    const { client: customer } = await signedInClient(app, 'storefront', ['CUSTOMER']);
    await customer.get('/api/v1/newsletter/subscribers').expect(403);
  });
});
