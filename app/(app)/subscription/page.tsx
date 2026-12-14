'use client';

import { useQuery } from '@tanstack/react-query';
import { SUBSCRIPTION_PLANS } from '@shared/schema';
import { api } from '@/lib/api';
import { inr } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { toast } from 'sonner';

export default function SubscriptionPage() {
  const sub = useQuery({ queryKey: ['subscription'], queryFn: api.subscription.get });
  const me = useQuery({ queryKey: ['auth-me'], queryFn: api.auth.me });

  const activateLocal = async (plan: 'monthly' | 'yearly') => {
    const user = (await api.auth.me()) || { id: 'local', name: '', email: 'local@offline', role: 'owner' };
    const next = { ...user, subscriptionActive: true, plan };
    localStorage.setItem('gst_session_user', JSON.stringify(next));
    toast.success(`${SUBSCRIPTION_PLANS[plan].label} marked active (local / offline mode)`);
    await me.refetch();
    await sub.refetch();
  };

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Subscription"
        description="This fork stays usable offline. Razorpay activates when NEXT_PUBLIC_RAZORPAY_KEY_ID is set."
        actions={
          <Badge variant={sub.data?.status === 'active' ? 'success' : 'warning'}>
            {sub.data?.status || '…'}
          </Badge>
        }
      />

      {(sub.data?.plan || sub.data?.expiresAt || sub.data?.createdAt) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Current access</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            <div>Plan: <span className="font-medium text-foreground">{String(sub.data?.plan || '—')}</span></div>
            <div>
              Created:{' '}
              <span className="font-medium text-foreground">
                {sub.data?.createdAt
                  ? new Date(String(sub.data.createdAt)).toLocaleString('en-IN')
                  : '—'}
              </span>
            </div>
            <div>
              Expires:{' '}
              <span className="font-medium text-foreground">
                {sub.data?.expiresAt
                  ? new Date(String(sub.data.expiresAt)).toLocaleString('en-IN')
                  : 'Lifetime / not set'}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(SUBSCRIPTION_PLANS) as Array<keyof typeof SUBSCRIPTION_PLANS>).map((key) => {
          const plan = SUBSCRIPTION_PLANS[key];
          return (
            <Card key={key}>
              <CardHeader>
                <CardTitle className="text-base">{plan.label}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-3xl font-semibold">{inr(plan.priceInr)}</div>
                <div className="text-sm text-muted-foreground">{plan.months} month(s)</div>
                <Button
                  className="w-full"
                  onClick={() => {
                    if (sub.data?.onlinePayments) {
                      toast.message('Razorpay Checkout would open here with order/verify APIs.');
                    } else {
                      activateLocal(key);
                    }
                  }}
                >
                  {sub.data?.onlinePayments ? 'Pay with Razorpay' : 'Activate locally'}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payment history</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {(sub.data?.history || []).length
            ? sub.data!.history.map((h) => (
                <div key={h.id}>
                  {h.plan} · {inr(h.amount)} · {h.at}
                </div>
              ))
            : 'No online payments yet.'}
        </CardContent>
      </Card>
    </div>
  );
}
