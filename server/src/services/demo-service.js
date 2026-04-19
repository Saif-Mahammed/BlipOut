import { query } from "../db/pool.js";
import { createWalletTopup, getWalletSummary } from "./wallet-service.js";

const DEMO_LOCALITY = {
  name: "Tirupati Central",
  city: "Tirupati",
  state: "Andhra Pradesh",
  pincode: "517501",
};

const DEMO_CUSTOMER = {
  kindeUserId: "local-customer",
  email: "customer@blipout.local",
  fullName: "Saif Mohammed",
  defaultRole: "customer",
  phone: "+91 9876500001",
};

const DEMO_STORE_OWNER = {
  kindeUserId: "local-store_owner",
  email: "owner@blipout.local",
  fullName: "Fresh Basket Owner",
  defaultRole: "store_owner",
  phone: "+91 9876500002",
};

const DEMO_DELIVERY_PARTNER = {
  kindeUserId: "local-delivery_partner",
  email: "partner@blipout.local",
  fullName: "BlipOut Rider",
  defaultRole: "local_mobility_provider",
  phone: "+91 9876500003",
};

const DEMO_STORE = {
  businessName: "Fresh Basket Market",
  legalName: "Fresh Basket Market LLP",
  description: "Daily groceries, staples, fruits, and local convenience essentials.",
  phone: "+91 9876543210",
  email: "freshbasket@blipout.com",
  addressLine1: "42 Lotus Lane",
  localityName: "Tirupati",
  city: "Tirupati",
  state: "Andhra Pradesh",
  pincode: "517501",
  latitude: 13.6288,
  longitude: 79.4192,
  billingAddress: "42 Lotus Lane, Tirupati, Andhra Pradesh 517501",
};

const DEMO_ADDRESS = {
  label: "Home",
  addressLine1: "18 Sunrise Residency",
  addressLine2: "Near Alipiri Gate",
  locality: "Tirupati",
  city: "Tirupati",
  state: "Andhra Pradesh",
  pincode: "517501",
  latitude: 13.6288,
  longitude: 79.4192,
};

const DEMO_PRODUCTS = [
  {
    name: "Premium Basmati Rice",
    slug: "premium-basmati-rice",
    description: "Long-grain premium basmati rice for daily use and family meals.",
    price: 110,
    comparePrice: 125,
    stockQty: 120,
    unit: "kg",
    imageUrl:
      "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=80",
    gstRate: 0,
    gstMode: "no_gst",
    categoryName: "Groceries",
  },
  {
    name: "Organic Toor Dal",
    slug: "organic-toor-dal",
    description: "Clean, unpolished toor dal packed for regular household use.",
    price: 150,
    comparePrice: 165,
    stockQty: 80,
    unit: "kg",
    imageUrl:
      "https://images.unsplash.com/photo-1615485500551-a968b29b07fa?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=900",
    gstRate: 0,
    gstMode: "no_gst",
    categoryName: "Groceries",
  },
  {
    name: "Farm Fresh Eggs",
    slug: "farm-fresh-eggs",
    description: "Egg tray packed fresh for quick breakfast and daily cooking.",
    price: 95,
    comparePrice: 110,
    stockQty: 150,
    unit: "tray",
    imageUrl:
      "https://images.unsplash.com/photo-1685552285979-ec5e04a4efa1?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080",
    gstRate: 0,
    gstMode: "no_gst",
    categoryName: "Dairy",
  },
];

async function ensureRole(key, label) {
  await query(
    `
      insert into roles (key, label)
      values ($1, $2)
      on conflict (key) do update set label = excluded.label
    `,
    [key, label]
  );
}

async function ensureProfile(data) {
  const result = await query(
    `
      insert into profiles (
        kinde_user_id,
        email,
        full_name,
        default_role,
        phone
      )
      values ($1, $2, $3, $4, $5)
      on conflict (kinde_user_id)
      do update set
        email = excluded.email,
        full_name = excluded.full_name,
        default_role = excluded.default_role,
        phone = excluded.phone,
        updated_at = now()
      returning *
    `,
    [
      data.kindeUserId,
      data.email,
      data.fullName,
      data.defaultRole,
      data.phone,
    ]
  );

  await query(
    `
      insert into user_roles (user_id, role_id)
      select $1, roles.id
      from roles
      where roles.key = $2
      on conflict (user_id, role_id) do nothing
    `,
    [result.rows[0].id, data.defaultRole]
  );

  return result.rows[0];
}

async function ensureLocality() {
  const existing = await query(
    `
      select *
      from localities
      where name = $1 and city = $2 and state = $3 and pincode = $4
      limit 1
    `,
    [
      DEMO_LOCALITY.name,
      DEMO_LOCALITY.city,
      DEMO_LOCALITY.state,
      DEMO_LOCALITY.pincode,
    ]
  );

  if (existing.rowCount) {
    return existing.rows[0];
  }

  const created = await query(
    `
      insert into localities (name, city, state, pincode, is_active)
      values ($1, $2, $3, $4, true)
      returning *
    `,
    [
      DEMO_LOCALITY.name,
      DEMO_LOCALITY.city,
      DEMO_LOCALITY.state,
      DEMO_LOCALITY.pincode,
    ]
  );

  return created.rows[0];
}

async function ensureAddress(userId) {
  const existing = await query(
    `
      select *
      from user_addresses
      where user_id = $1
        and label = $2
        and deleted_at is null
      limit 1
    `,
    [userId, DEMO_ADDRESS.label]
  );

  if (existing.rowCount) {
    return existing.rows[0];
  }

  const created = await query(
    `
      insert into user_addresses (
        user_id,
        label,
        address_line_1,
        address_line_2,
        locality,
        city,
        state,
        pincode,
        latitude,
        longitude,
        is_default
      )
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)
      returning *
    `,
    [
      userId,
      DEMO_ADDRESS.label,
      DEMO_ADDRESS.addressLine1,
      DEMO_ADDRESS.addressLine2,
      DEMO_ADDRESS.locality,
      DEMO_ADDRESS.city,
      DEMO_ADDRESS.state,
      DEMO_ADDRESS.pincode,
      DEMO_ADDRESS.latitude,
      DEMO_ADDRESS.longitude,
    ]
  );

  return created.rows[0];
}

async function ensureDeliveryPartner(userId, phone) {
  const existing = await query(
    `
      select *
      from delivery_partners
      where user_id = $1
      limit 1
    `,
    [userId]
  );

  if (existing.rowCount) {
    return existing.rows[0];
  }

  const created = await query(
    `
      insert into delivery_partners (
        user_id,
        phone,
        vehicle_type,
        status,
        payout_mode,
        payout_rate,
        is_available
      )
      values ($1, $2, 'Scooter', 'approved', 'fixed', 35, true)
      returning *
    `,
    [userId, phone]
  );

  return created.rows[0];
}

async function ensureWallet(userId, seedAmount = 1000) {
  const summary = await getWalletSummary({ query }, userId);
  if (!summary.transactions.length && Number(summary.wallet.current_balance) < seedAmount) {
    await createWalletTopup({ query }, {
      userId,
      amount: seedAmount,
      gatewayProvider: "demo_seed",
      note: "Investor demo starting wallet balance",
    });
  }

  return getWalletSummary({ query }, userId);
}

async function ensureStore(ownerId, localityId) {
  const existing = await query(
    `
      select *
      from stores
      where owner_user_id = $1
        and business_name = $2
        and deleted_at is null
      limit 1
    `,
    [ownerId, DEMO_STORE.businessName]
  );

  let store = existing.rows[0];

  if (!store) {
    const created = await query(
      `
        insert into stores (
          owner_user_id,
          business_name,
          legal_name,
          description,
          phone,
          email,
          locality_id,
          address_line_1,
          locality_name,
          city,
          state,
          pincode,
          latitude,
          longitude,
          billing_address,
          is_active,
          visibility_active,
          visibility_start_at,
          visibility_end_at,
          onboarding_status
        )
        values (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15, true, true, now(),
          now() + interval '30 day', 'approved'
        )
        returning *
      `,
      [
        ownerId,
        DEMO_STORE.businessName,
        DEMO_STORE.legalName,
        DEMO_STORE.description,
        DEMO_STORE.phone,
        DEMO_STORE.email,
        localityId,
        DEMO_STORE.addressLine1,
        DEMO_STORE.localityName,
        DEMO_STORE.city,
        DEMO_STORE.state,
        DEMO_STORE.pincode,
        DEMO_STORE.latitude,
        DEMO_STORE.longitude,
        DEMO_STORE.billingAddress,
      ]
    );

    store = created.rows[0];
  } else {
    const updated = await query(
      `
        update stores
        set
          is_active = true,
          visibility_active = true,
          onboarding_status = 'approved',
          visibility_start_at = coalesce(visibility_start_at, now()),
          visibility_end_at = coalesce(visibility_end_at, now() + interval '30 day'),
          updated_at = now()
        where id = $1
        returning *
      `,
      [store.id]
    );
    store = updated.rows[0];
  }

  await query(
    `
      insert into store_memberships (store_id, user_id, membership_role)
      values ($1, $2, 'owner')
      on conflict (store_id, user_id) do nothing
    `,
    [store.id, ownerId]
  );

  return store;
}

async function ensureCategory(name, slug) {
  const existing = await query("select * from categories where slug = $1 limit 1", [slug]);
  if (existing.rowCount) {
    return existing.rows[0];
  }
  const created = await query(
    `
      insert into categories (name, slug)
      values ($1, $2)
      returning *
    `,
    [name, slug]
  );
  return created.rows[0];
}

async function ensureProducts(storeId) {
  const categories = {
    Groceries: await ensureCategory("Groceries", "groceries"),
    Dairy: await ensureCategory("Dairy", "dairy"),
  };

  for (const product of DEMO_PRODUCTS) {
    await query(
      `
        insert into products (
          store_id,
          category_id,
          name,
          slug,
          description,
          price,
          compare_price,
          stock_qty,
          unit,
          image_url,
          is_active,
          is_featured,
          gst_rate,
          gst_mode,
          listing_fee_paid,
          visibility_status
        )
        values (
          $1, $2, $3, $4, $5, $6, $7, $8,
          $9, $10, true, false, $11, $12, true, 'active'
        )
        on conflict (store_id, slug)
        do update set
          description = excluded.description,
          price = excluded.price,
          compare_price = excluded.compare_price,
          stock_qty = excluded.stock_qty,
          unit = excluded.unit,
          image_url = excluded.image_url,
          is_active = true,
          listing_fee_paid = true,
          visibility_status = 'active',
          updated_at = now()
      `,
      [
        storeId,
        categories[product.categoryName].id,
        product.name,
        product.slug,
        product.description,
        product.price,
        product.comparePrice,
        product.stockQty,
        product.unit,
        product.imageUrl,
        product.gstRate,
        product.gstMode,
      ]
    );
  }
}

export async function ensureDemoSeedData() {
  await ensureRole("customer", "Customer");
  await ensureRole("store_owner", "Store Owner");
  await ensureRole("local_mobility_provider", "Delivery Partner");
  await ensureRole("admin", "Admin");

  const locality = await ensureLocality();
  const customer = await ensureProfile(DEMO_CUSTOMER);
  const owner = await ensureProfile(DEMO_STORE_OWNER);
  const deliveryPartner = await ensureProfile(DEMO_DELIVERY_PARTNER);
  const address = await ensureAddress(customer.id);
  const wallet = await ensureWallet(customer.id, 1000);
  // Seed owner with prior earnings so their balance is clearly distinct from the customer
  await ensureWallet(owner.id, 2500);
  const store = await ensureStore(owner.id, locality.id);
  await ensureDeliveryPartner(deliveryPartner.id, DEMO_DELIVERY_PARTNER.phone);
  await ensureProducts(store.id);

  return {
    locality,
    customer,
    owner,
    deliveryPartner,
    address,
    wallet,
    store,
  };
}

export async function getDemoBootstrap(profile) {
  const addresses = await query(
    `
      select *
      from user_addresses
      where user_id = $1
        and deleted_at is null
      order by is_default desc, created_at asc
    `,
    [profile.id]
  );

  const wallet = await getWalletSummary({ query }, profile.id);
  const stores = await query(
    `
      select s.*
      from stores s
      join store_memberships sm on sm.store_id = s.id
      where sm.user_id = $1
        and s.deleted_at is null
      order by s.created_at asc
    `,
    [profile.id]
  );

  return {
    profile,
    addresses: addresses.rows,
    wallet,
    stores: stores.rows,
  };
}
