import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@marketplace/shared-types';
import type {
  NewsletterStatus,
  NewsletterSubscriberDto,
  NewsletterSubscriberList,
} from '@marketplace/validation';
import type { Prisma } from '@marketplace/database';
import type { RequestContext } from '../../common/auth/auth.decorators';
import { ApiException } from '../../common/errors/api.exception';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

type Row = Prisma.NewsletterSubscriberGetPayload<object>;

const dto = (r: Row): NewsletterSubscriberDto => ({
  id: r.id,
  email: r.email,
  status: r.status,
  source: r.source,
  customer: r.userId !== null,
  consentedAt: r.consentedAt.toISOString(),
  unsubscribedAt: r.unsubscribedAt?.toISOString() ?? null,
});

/**
 * Newsletter sign-ups from the storefront. The public sign-up answers the same way whether or
 * not the address is already listed, so it cannot be used to discover who subscribed.
 */
@Injectable()
export class NewsletterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async signUp(
    input: { email: string },
    user: AuthenticatedUser | undefined,
    source = 'storefront_footer',
  ): Promise<{ subscribed: true }> {
    const now = new Date();
    const userId = user?.app === 'storefront' ? user.id : null;
    const upsert = () =>
      this.prisma.newsletterSubscriber.upsert({
        where: { email: input.email },
        create: { email: input.email, source, userId, consentedAt: now },
        update: {
          status: 'SUBSCRIBED',
          consentedAt: now,
          unsubscribedAt: null,
          ...(userId ? { userId } : {}),
        },
      });
    try {
      await upsert();
    } catch (error) {
      // Two sign-ups for one address at the same moment: the second retries as an update.
      if ((error as { code?: string }).code !== 'P2002') throw error;
      await upsert();
    }
    return { subscribed: true };
  }

  async list(query: {
    page: number;
    pageSize: number;
    status?: NewsletterStatus;
    search?: string;
  }): Promise<NewsletterSubscriberList> {
    const where: Prisma.NewsletterSubscriberWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { email: { contains: query.search.toLowerCase() } } : {}),
    };
    const [rows, totalItems] = await this.prisma.$transaction([
      this.prisma.newsletterSubscriber.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.newsletterSubscriber.count({ where }),
    ]);
    return {
      items: rows.map(dto),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    };
  }

  /** Staff record an unsubscribe request (or undo one made by mistake). */
  async setStatus(
    id: string,
    status: NewsletterStatus,
    staff: AuthenticatedUser,
    context: RequestContext,
  ): Promise<NewsletterSubscriberDto> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.newsletterSubscriber.findUnique({ where: { id } });
      if (!row) throw new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Subscriber not found.');
      if (row.status === status) return dto(row);
      const updated = await tx.newsletterSubscriber.update({
        where: { id },
        data: { status, unsubscribedAt: status === 'UNSUBSCRIBED' ? new Date() : null },
      });
      // The address itself stays out of the audit trail.
      await this.audit.record(
        {
          action: 'newsletter.status_changed',
          actorId: staff.id,
          entityType: 'newsletter_subscriber',
          entityId: id,
          metadata: { from: row.status, to: status },
        },
        context,
        tx,
      );
      return dto(updated);
    });
  }
}
