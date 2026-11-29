import { toDisplayError, useEngagement, useEngagementAction } from '@marketplace/api-client';
import {
  Badge,
  Button,
  DataTable,
  type DataTableColumn,
  Input,
  PageHeader,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@marketplace/ui';
import {
  NEWSLETTER_STATUSES,
  type NewsletterStatus,
  type NewsletterSubscriberDto,
} from '@marketplace/validation';
import { MailIcon } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { showError } from '../../lib/errors';
import { formatDateTime } from '../../lib/format';

const PAGE_SIZE = 25;
const STATUS_LABELS: Record<NewsletterStatus, string> = {
  SUBSCRIBED: 'Subscribed',
  UNSUBSCRIBED: 'Unsubscribed',
};

/** People who signed up in the storefront footer; staff record unsubscribe requests here. */
export function NewsletterPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<NewsletterStatus | 'ALL'>('SUBSCRIBED');
  const deferred = useDeferredValue(search.trim());
  const query = {
    page,
    pageSize: PAGE_SIZE,
    search: deferred || undefined,
    status: status === 'ALL' ? undefined : status,
  };
  const list = useEngagement(['admin', 'newsletter', query], (e, s) =>
    e.admin.newsletterSubscribers(query, s),
  );
  const action = useEngagementAction();
  const change = (row: NewsletterSubscriberDto, next: NewsletterStatus) =>
    action.mutate((e) => e.admin.setNewsletterStatus(row.id, next), {
      onSuccess: () =>
        toast.success(
          next === 'UNSUBSCRIBED' ? `${row.email} unsubscribed` : `${row.email} subscribed again`,
        ),
      onError: (error) => showError('Could not update the subscriber', error),
    });

  const columns: DataTableColumn<NewsletterSubscriberDto>[] = [
    {
      id: 'email',
      header: 'Email',
      cell: (r) => (
        <div>
          <p className="font-medium break-all">{r.email}</p>
          {r.customer ? <p className="text-xs text-muted-foreground">Customer account</p> : null}
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (r) => (
        <Badge variant={r.status === 'SUBSCRIBED' ? 'success' : 'secondary'}>
          {STATUS_LABELS[r.status]}
        </Badge>
      ),
    },
    {
      id: 'since',
      header: 'Agreed on',
      hideOnMobile: true,
      cell: (r) => formatDateTime(r.consentedAt),
    },
    {
      id: 'unsubscribed',
      header: 'Unsubscribed on',
      hideOnMobile: true,
      cell: (r) => (r.unsubscribedAt ? formatDateTime(r.unsubscribedAt) : '—'),
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (r) =>
        r.status === 'SUBSCRIBED' ? (
          <Button
            size="sm"
            variant="outline"
            disabled={action.isPending}
            onClick={() => change(r, 'UNSUBSCRIBED')}
          >
            Unsubscribe
          </Button>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            disabled={action.isPending}
            onClick={() => change(r, 'SUBSCRIBED')}
          >
            Subscribe again
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Newsletter"
        description="Shoppers who agreed to receive offers and wellness tips from the storefront footer. Record unsubscribe requests here; sending emails happens in your mailing tool."
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          type="search"
          aria-label="Search subscribers"
          placeholder="Search by email"
          className="sm:w-80"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <div className="sm:w-56">
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v as NewsletterStatus | 'ALL');
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All statuses</SelectItem>
              {NEWSLETTER_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <DataTable
        label="Newsletter subscribers"
        columns={columns}
        rows={list.data?.items}
        getRowId={(r) => r.id}
        isLoading={list.isPending}
        error={toDisplayError(list.error)}
        onRetry={() => void list.refetch()}
        empty={{
          icon: MailIcon,
          title: deferred ? 'No matching subscribers' : 'No subscribers yet',
          description: 'Shoppers sign up in the storefront footer.',
        }}
        pagination={
          list.data
            ? {
                page,
                pageSize: PAGE_SIZE,
                totalItems: list.data.totalItems,
                onPageChange: setPage,
                isFetching: list.isFetching,
              }
            : undefined
        }
      />
    </div>
  );
}
