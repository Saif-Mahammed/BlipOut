update platform_config as pc
set description = v.description
from (
  values
    ('platform_enabled','Master switch for the whole BlipOut marketplace. Turn this off only for emergency maintenance.'),
    ('customer_app_enabled','Allows customers to browse stores, manage carts, place orders, and track deliveries.'),
    ('vendor_app_enabled','Allows stores and small vendors to use their dashboards for products, orders, photos, and earnings.'),
    ('thela_module_enabled','Controls whether small street vendors can access Thela workflows and Thela dashboard features.'),
    ('kirana_module_enabled','Controls whether kirana stores can register, operate, and receive orders.'),
    ('big_store_module_enabled','Controls whether big stores can register, operate, subscribe, and receive orders.'),
    ('android_pwa_mode_enabled','Enables Android wrapper/PWA-specific behavior when the app build needs it.'),
    ('admin_approval_required','Requires admin approval before new vendors can go live and appear to customers.'),
    ('vendor_photo_required','Requires vendors to upload proof photos before approval and visibility.'),
    ('convenience_fee_enabled','Controls the flat customer convenience fee. If disabled, the convenience fee becomes zero.'),
    ('convenience_fee_amount','Flat convenience fee amount charged when the convenience fee is enabled. Launch value is ₹8.'),
    ('delivery_fee_enabled','Controls whether delivery fees are calculated and charged on orders.'),
    ('delivery_unit_meters','Distance step used for delivery pricing. Locked launch value is 150 meters per unit.'),
    ('delivery_unit_price','Price per delivery distance step. Locked launch value is ₹0.50 per 150 meters.'),
    ('delivery_fee_cap_enabled','Keeps delivery fees capped so customers do not pay above the configured maximum.'),
    ('delivery_fee_cap_amount','Maximum delivery fee charged per order. Locked launch cap is ₹15.'),
    ('coverage_radius_km','Displayed launch coverage radius. Backend still hard-rejects delivery beyond 10 km.'),
    ('self_delivery_enabled','Vendor self-delivery control. This must stay off so BlipOut controls delivery assignment.'),
    ('thela_commission_rate','Commission percentage charged to small street vendors. Locked launch value is 0%.'),
    ('thela_subscription_price','Monthly subscription price for small street vendors after free working-month rules.'),
    ('thela_subscription_enabled','Controls whether Thela vendors are subject to subscription billing after free periods.'),
    ('thela_first_working_month_free_enabled','Gives small street vendors their first working month free before subscription billing.'),
    ('thela_separate_dashboard_enabled','Keeps small vendors on the dedicated Thela dashboard experience.'),
    ('kirana_commission_rate','Commission percentage charged to kirana stores. Locked launch value is 2%.'),
    ('kirana_subscription_enabled','Controls whether kirana subscription billing is enabled. Usually off during launch-free mode.'),
    ('kirana_launch_free_enabled','Allows kirana stores to operate without subscription billing during launch.'),
    ('big_store_commission_rate','Commission percentage charged to big stores. Locked launch value is 3%.'),
    ('big_store_subscription_price','Monthly subscription price for big stores after launch-free/free working-month rules.'),
    ('big_store_subscription_enabled','Controls whether big-store subscription billing is enabled.'),
    ('big_store_launch_free_enabled','Allows big stores to operate without the ₹499 subscription during launch.'),
    ('store_first_working_month_free_enabled','Gives stores their first working month free before subscription billing starts.'),
    ('blocklisted_user_access_disabled','Blocks protected customer actions for blocklisted customer accounts.'),
    ('blocklisted_vendor_visibility_disabled','Hides blocklisted vendors from customer discovery and maps.'),
    ('blocklisted_vendor_ordering_disabled','Prevents blocklisted vendors from receiving or accepting orders.'),
    ('blocklisted_delivery_assignment_disabled','Prevents blocklisted delivery partners from receiving assignments.'),
    ('vendor_photos_mandatory','Makes required vendor verification photos mandatory before go-live.'),
    ('photo_admin_approval_required','Requires admin review and approval for vendor verification photos.'),
    ('prevent_go_live_without_photos','Blocks vendor go-live until all required photos are uploaded and approved.'),
    ('commission_tracking_enabled','Keeps platform commission calculations and ledger records active.'),
    ('vendor_earnings_dashboard_enabled','Shows backend-calculated vendor earnings in vendor dashboards.'),
    ('settlement_tracking_enabled','Tracks pending and paid vendor settlements in finance controls.'),
    ('delivery_subsidy_tracking_enabled','Tracks delivery subsidy or adjustment amounts separately from commission.'),
    ('ai_scan_enabled','Controls whether vendors can use AI product scanning from their dashboards.'),
    ('ai_scan_free_scans_per_vendor_per_month','Number of free AI scans each vendor receives per month.'),
    ('ai_scan_paid_enabled','Allows paid AI scans after monthly free scans are used.'),
    ('ai_scan_price_per_scan','Amount charged or logged for each paid AI scan. Launch value is ₹1.00.'),
    ('ai_scan_provider','Primary AI provider used for product image scanning.'),
    ('ai_scan_fallback_provider','Fallback AI provider used if the primary scan provider fails.'),
    ('ai_scan_max_scans_per_vendor_per_month','Maximum AI scans a vendor can use in one month.'),
    ('location_access_control_enabled','Restricts transactional access to approved launch locations.'),
    ('default_approved_city','Default launch city label used in location-controlled experiences.'),
    ('require_location_approval','Blocks transactions outside approved locations unless an override exists.'),
    ('push_notifications_enabled','Enables web push notifications for supported users and devices.'),
    ('in_app_notifications_enabled','Stores dashboard notifications in the database for notification bells and history.'),
    ('vendor_status_notifications_enabled','Sends vendor notifications for approval, rejection, visibility, and blocklist changes.'),
    ('order_status_notifications_enabled','Sends notifications when order status changes for customers, vendors, and partners.'),
    ('blocklist_notification_enabled','Sends clear notices when a blocklist restriction affects an account.'),
    ('photo_review_notification_enabled','Sends vendor notifications when photos are approved or rejected.'),
    ('default_platform_language','Default dashboard language before a user chooses another language. Launch default is Telugu.'),
    ('enabled_languages','List of languages available in dashboard language selectors.'),
    ('admin_theme_accent_color','Main admin interface color for primary actions, active navigation, and highlights.'),
    ('admin_theme_success_color','Success/approved state color used in badges, positive controls, and status indicators.'),
    ('admin_theme_warning_color','Warning/pending state color used for review, caution, and critical business settings.'),
    ('admin_theme_danger_color','Danger color used for reject, block, delete, and irreversible actions.')
) as v(key, description)
where pc.key = v.key;

update platform_config
set value = case key
  when 'admin_theme_accent_color' then '#38d9a9'
  when 'admin_theme_success_color' then '#2dd4bf'
  when 'admin_theme_warning_color' then '#facc15'
  when 'admin_theme_danger_color' then '#ff6b7f'
  else value
end,
updated_by = 'Saif',
updated_at = now()
where key in (
  'admin_theme_accent_color',
  'admin_theme_success_color',
  'admin_theme_warning_color',
  'admin_theme_danger_color'
);
