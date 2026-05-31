import bcrypt from "bcryptjs";
import { query } from "../db/pool.js";
import { env } from "../config/env.js";
import { createWalletTopup, getWalletSummary } from "./wallet-service.js";

const LOCAL_SEED_LOCALITY = {
  name: "Tirupati Central",
  city: "Tirupati",
  state: "Andhra Pradesh",
  pincode: "517501",
};

const LOCAL_SEED_CUSTOMER = {
  authSubject: "local-customer",
  email: "customer@blipout.local",
  fullName: "BlipOut Customer",
  defaultRole: "customer",
  phone: "+91 9876500001",
};

const LOCAL_SEED_STORE_OWNER = {
  authSubject: "local-store_owner",
  email: "owner@blipout.local",
  fullName: "BlipOut Store Owner",
  defaultRole: "store_owner",
  phone: "+91 9876500002",
};

const LOCAL_SEED_DELIVERY_PARTNER = {
  authSubject: "local-delivery_partner",
  email: "partner@blipout.local",
  fullName: "BlipOut Rider",
  defaultRole: "local_mobility_provider",
  phone: "+91 9876500003",
};

const LOCAL_SEED_THELA_VENDOR = {
  authSubject: "local-thela_vendor",
  email: "thela@blipout.local",
  fullName: "Small Vendor",
  defaultRole: "thela_vendor",
  phone: "+91 9876500004",
};

const LOCAL_SEED_STORE = {
  businessName: "BlipOut Local Market",
  legalName: "BlipOut Local Market LLP",
  description: "Daily essentials, staples, and local convenience products.",
  phone: "+91 9876543210",
  email: "localmarket@blipout.com",
  addressLine1: "42 Market Street",
  localityName: "Tirupati",
  city: "Tirupati",
  state: "Andhra Pradesh",
  pincode: "517501",
  latitude: 13.6288,
  longitude: 79.4192,
  billingAddress: "42 Market Street, Tirupati, Andhra Pradesh 517501",
};

const LOCAL_SEED_ADDRESS = {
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

const LOCAL_SEED_PRODUCTS = [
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

async function ensureProfile(data, passwordHash) {
  const result = await query(
    `
      insert into profiles (
        auth_subject,
        auth_provider,
        email,
        full_name,
        default_role,
        phone,
        password_hash,
        email_verified,
        phone_verified
      )
      values ($1, 'local', $2, $3, $4, $5, $6, true, true)
      on conflict (auth_subject)
      do update set
        auth_provider = 'local',
        email = excluded.email,
        full_name = excluded.full_name,
        default_role = excluded.default_role,
        phone = excluded.phone,
        password_hash = coalesce(profiles.password_hash, excluded.password_hash),
        email_verified = true,
        phone_verified = true,
        updated_at = now()
      returning *
    `,
    [
      data.authSubject,
      data.email,
      data.fullName,
      data.defaultRole,
      data.phone,
      passwordHash,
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
      LOCAL_SEED_LOCALITY.name,
      LOCAL_SEED_LOCALITY.city,
      LOCAL_SEED_LOCALITY.state,
      LOCAL_SEED_LOCALITY.pincode,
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
      LOCAL_SEED_LOCALITY.name,
      LOCAL_SEED_LOCALITY.city,
      LOCAL_SEED_LOCALITY.state,
      LOCAL_SEED_LOCALITY.pincode,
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
    [userId, LOCAL_SEED_ADDRESS.label]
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
      LOCAL_SEED_ADDRESS.label,
      LOCAL_SEED_ADDRESS.addressLine1,
      LOCAL_SEED_ADDRESS.addressLine2,
      LOCAL_SEED_ADDRESS.locality,
      LOCAL_SEED_ADDRESS.city,
      LOCAL_SEED_ADDRESS.state,
      LOCAL_SEED_ADDRESS.pincode,
      LOCAL_SEED_ADDRESS.latitude,
      LOCAL_SEED_ADDRESS.longitude,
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
      gatewayProvider: "local_seed",
      note: "Local development starting wallet balance",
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
    [ownerId, LOCAL_SEED_STORE.businessName]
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
        LOCAL_SEED_STORE.businessName,
        LOCAL_SEED_STORE.legalName,
        LOCAL_SEED_STORE.description,
        LOCAL_SEED_STORE.phone,
        LOCAL_SEED_STORE.email,
        localityId,
        LOCAL_SEED_STORE.addressLine1,
        LOCAL_SEED_STORE.localityName,
        LOCAL_SEED_STORE.city,
        LOCAL_SEED_STORE.state,
        LOCAL_SEED_STORE.pincode,
        LOCAL_SEED_STORE.latitude,
        LOCAL_SEED_STORE.longitude,
        LOCAL_SEED_STORE.billingAddress,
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

  for (const product of LOCAL_SEED_PRODUCTS) {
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

export async function ensureLocalSeedData() {
  const localDevPasswordHash = await bcrypt.hash(env.localDevSeedPassword, 12);

  await ensureRole("customer", "Customer");
  await ensureRole("store_owner", "Store Owner");
  await ensureRole("local_mobility_provider", "Delivery Partner");
  await ensureRole("thela_vendor", "Street Vendor");
  await ensureRole("admin", "Admin");

  const locality = await ensureLocality();
  const customer = await ensureProfile(LOCAL_SEED_CUSTOMER, localDevPasswordHash);
  const owner = await ensureProfile(LOCAL_SEED_STORE_OWNER, localDevPasswordHash);
  const deliveryPartner = await ensureProfile(
    LOCAL_SEED_DELIVERY_PARTNER,
    localDevPasswordHash,
  );
  const thelaVendor = await ensureProfile(LOCAL_SEED_THELA_VENDOR, localDevPasswordHash);
  const address = await ensureAddress(customer.id);
  const wallet = await ensureWallet(customer.id, 1000);
  // Seed owner with prior earnings so their balance is clearly distinct from the customer
  await ensureWallet(owner.id, 2500);
  await ensureWallet(thelaVendor.id, 500);
  const store = await ensureStore(owner.id, locality.id);
  await ensureDeliveryPartner(deliveryPartner.id, LOCAL_SEED_DELIVERY_PARTNER.phone);
  await ensureProducts(store.id);

  return {
    locality,
    customer,
    owner,
    deliveryPartner,
    thelaVendor,
    address,
    wallet,
    store,
  };
}

export async function getLocalBootstrap(profile) {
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
