export async function getAdminSummary(client) {
  const orders = await client.query(
    `
      select
        count(*)::int as total_orders,
        count(*) filter (where status = 'delivered')::int as completed_orders,
        count(*) filter (where status = 'pending')::int as pending_orders,
        coalesce(sum(delivery_fee), 0) as total_delivery_fees_collected,
        coalesce(sum(platform_fee), 0) as total_platform_add_on_fee_collected,
        coalesce(sum(delivery_partner_payout_amount), 0) as total_delivery_payouts_due,
        coalesce(sum(platform_revenue_amount), 0) as total_platform_revenue,
        coalesce(sum(platform_fee_tax), 0) as total_platform_fee_tax,
        coalesce(sum(grand_total), 0) as total_gmv,
        coalesce(sum(store_payout_amount), 0) as total_store_payouts,
        coalesce(sum(tcs_gst_amount), 0) as total_tcs_gst,
        coalesce(sum(tcs_it_amount), 0) as total_tcs_it,
        coalesce(avg(grand_total), 0) as avg_order_value
      from orders
      where deleted_at is null
    `
  );
  const storeFees = await client.query(
    `
      select
        coalesce(sum(total_amount), 0) as total_store_fee_income
      from payments
      where payment_purpose in (
        'store_onboarding_fee',
        'product_listing_fee',
        'store_visibility_fee',
        'product_boost_fee'
      )
        and status = 'paid'
    `
  );
  const wallet = await client.query(
    `
      select
        coalesce(sum(case when payment_purpose = 'wallet_topup' and status = 'paid' then total_amount else 0 end), 0) as total_wallet_topups,
        coalesce(sum(case when payment_purpose = 'wallet_refund' and status = 'paid' then total_amount else 0 end), 0) as total_wallet_refunds
      from payments
    `
  );
  const disputes = await client.query(
    `
      select count(*)::int as total_disputes
      from disputes
      where deleted_at is null
    `
  );

  return {
    ...orders.rows[0],
    ...storeFees.rows[0],
    ...wallet.rows[0],
    ...disputes.rows[0],
  };
}
