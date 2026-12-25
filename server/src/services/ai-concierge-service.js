import { env } from "../config/env.js";
import { query } from "../db/pool.js";
import { withTransaction } from "../db/transaction.js";
import { generateAssistantReply } from "./ai-service.js";
import { createOrderTicket } from "./order-ticket-service.js";
import { sendOperationsAlert } from "./alert-service.js";
import { sendNotification } from "./notification-service.js";
import { AppError } from "../utils/app-error.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const humanRequest = /\b(human|person|agent|representative|admin|talk to someone)\b/i;
const supportRequest = /\b(dispute|support ticket|open a ticket|issue|complaint|problem with (?:my )?order)\b/i;
const statusRequest = /\b(where is|track|status|eta|when will|order)\b/i;
const nudgeRequest = /\b(nudge|remind|ask the store|ask seller|contact the store)\b/i;
const cartRequest = /\b(cart|bag|checkout|pay now|buy now)\b|కార్ట్|कार्ट|کارٹ|கார்ட்|ಕಾರ್ಟ್|കാർട്ട്/i;
const ordersPageRequest = /\b(my orders|order history|past orders|open orders|show orders)\b|ఆర్డర్|ऑर्डर|آرڈر|ஆர்டர்|ಆರ್ಡರ್|ഓർഡർ/i;
const walletRequest = /\b(wallet|balance|top ?up|add money|recharge)\b|వాలెట్|बैलेंस|वॉलेट|والٹ|ವಾಲೆಟ್|വാലറ്റ്|வாலட்/i;
const locationRequest = /\b(location|address|change area|set area|pincode|pin code|near me)\b|లొకేషన్|लोकेशन|پتہ|ಲೊಕೇಶನ್|ലൊക്കേഷൻ|இடம்/i;
const accountRequest = /\b(account|profile|settings|language)\b/i;
const shopHomeRequest = /\b(home|browse|all stores|all shops|show shops|street carts|thelas)\b/i;
const searchRequest = /\b(?:find|search|show me|looking for|need|want|buy|get me)\s+([a-z0-9\s]{2,36})/i;
const LANG_SWITCH_RULES = [
  ["te", /\b(telugu|తెలుగు)\b/i, "తెలుగు"],
  ["hi", /\b(hindi|हिंदी|हिन्दी)\b/i, "हिंदी"],
  ["ur", /\b(urdu|اردو)\b/i, "اردو"],
  ["ta", /\b(tamil|தமிழ்)\b/i, "தமிழ்"],
  ["kn", /\b(kannada|ಕನ್ನಡ)\b/i, "ಕನ್ನಡ"],
  ["ml", /\b(malayalam|മലയാളം)\b/i, "മലയാളം"],
  ["en", /\b(english)\b/i, "English"],
];

async function getConversation(userId, role, requestedId) {
  if (requestedId && UUID.test(requestedId)) {
    const existing = await query("select id,status from ai_conversations where id=$1 and user_id=$2 and role=$3", [requestedId, userId, role]);
    if (existing.rowCount) return existing.rows[0];
  }
  const { rows } = await query("insert into ai_conversations(user_id,role) values($1,$2) returning id,status", [userId, role]);
  return rows[0];
}

async function loadLiveContext({ userId, role, message }) {
  if (role === "store_owner") {
    const stores = await query(`select id,business_name,store_hours,latitude,longitude,kyc_status,onboarding_status
      from stores where owner_user_id=$1 and deleted_at is null order by created_at asc limit 1`, [userId]);
    const store = stores.rows[0];
    if (!store) return { store: null, orders: [], products: [], inquiries: [] };
    const [orders, products, inquiries] = await Promise.all([
      query(`select id,order_number,status,grand_total,created_at from orders where store_id=$1 and deleted_at is null
        and status=any($2::text[]) order by created_at desc limit 10`, [store.id, ["pending", "confirmed", "preparing", "ready_for_pickup", "out_for_delivery"]]),
      query(`select name,description,price,stock_qty,unit from products where store_id=$1 and deleted_at is null
        and is_active=true and name ilike $2 order by updated_at desc limit 5`, [store.id, `%${message.slice(0, 60)}%`]),
      query(`select id,question,status,created_at from store_inquiries where store_id=$1 and status='NEEDS_SELLER'
        order by created_at desc limit 5`, [store.id]),
    ]);
    return { store, orders: orders.rows, products: products.rows, inquiries: inquiries.rows };
  }

  const address = await query(`select latitude,longitude from user_addresses where user_id=$1 and deleted_at is null
    order by is_default desc,updated_at desc limit 1`, [userId]);
  const latitude = address.rows[0]?.latitude ?? null;
  const longitude = address.rows[0]?.longitude ?? null;
  const [orders, products, stores] = await Promise.all([
    query(`select o.id,o.order_number,o.status,o.protection_state,o.grand_total,o.created_at,o.dispatched_at,
        o.delivered_at,s.business_name as store_name
      from orders o join stores s on s.id=o.store_id where o.user_id=$1 and o.deleted_at is null
      order by o.created_at desc limit 8`, [userId]),
    query(`select p.id,p.store_id,p.name,p.price,p.stock_qty,p.unit,s.business_name as store_name,s.store_hours
      from products p join stores s on s.id=p.store_id where p.deleted_at is null and p.is_active=true
        and p.visibility_status='active' and s.visibility_active=true and p.stock_qty>0 and p.name ilike $1
        and ($2::float8 is null or 6371 * 2 * asin(sqrt(power(sin(radians(s.latitude::float8-$2::float8)/2),2)
          + cos(radians(s.latitude::float8))*cos(radians($2::float8))*power(sin(radians(s.longitude::float8-$3::float8)/2),2)))<=10)
      order by p.updated_at desc limit 8`, [`%${message.slice(0, 60)}%`, latitude, longitude]),
    query(`select id,business_name,store_hours,latitude,longitude,visibility_active,
        case when $1::float8 is null then null else 6371 * 2 * asin(sqrt(power(sin(radians(latitude::float8-$1::float8)/2),2)
          + cos(radians(latitude::float8))*cos(radians($1::float8))*power(sin(radians(longitude::float8-$2::float8)/2),2))) end as distance_km
      from stores where deleted_at is null and is_active=true and visibility_active=true
        and ($1::float8 is null or 6371 * 2 * asin(sqrt(power(sin(radians(latitude::float8-$1::float8)/2),2)
          + cos(radians(latitude::float8))*cos(radians($1::float8))*power(sin(radians(longitude::float8-$2::float8)/2),2)))<=10)
      order by distance_km nulls last,updated_at desc limit 8`, [latitude, longitude]),
  ]);
  return { orders: orders.rows, products: products.rows, stores: stores.rows };
}

function matchOrder(orders, message) {
  const match = message.match(/(?:#|order\s*)([a-z0-9-]{4,24})/i);
  if (match) return orders.find((order) => String(order.order_number).toLowerCase().includes(match[1].toLowerCase())) || null;
  return orders[0] || null;
}

export async function runAiConcierge({ actor, message, requestedSessionId, language = "en" }) {
  const userId = actor.profile.id;
  const role = actor.profile.default_role;
  const conversation = await getConversation(userId, role, requestedSessionId);
  const historyResult = await query(`select content,author_type from ai_conversation_messages
    where conversation_id=$1 order by created_at desc limit 12`, [conversation.id]);
  const history = historyResult.rows.reverse();
  const live = await loadLiveContext({ userId, role, message });
  const actions = [];
  let actionNotice = "";

  if (humanRequest.test(message)) {
    await query("update ai_conversations set status='needs_human_admin',updated_at=now() where id=$1", [conversation.id]);
    await sendOperationsAlert(`AI concierge escalation requested by ${role}; conversation ${conversation.id}.`, { eventKey: `ai-human:${conversation.id}` }).catch(() => null);
    actions.push({ type: "navigate", label: "View support", link: "/account/support" });
    actionNotice = "A human support request has been sent to the BlipOut team.";
  } else if (role === "customer" && supportRequest.test(message)) {
    const order = matchOrder(live.orders || [], message);
    if (order) {
      const priorTicket = await query(`select id from support_tickets where order_id=$1 and buyer_id=$2
        and resolved_at is null and status not in ('resolved','closed','resolved_refunded','resolved_released')
        order by created_at desc limit 1`, [order.id, userId]);
      const ticket = await withTransaction((client) => createOrderTicket(client, {
        actor,
        orderId: order.id,
        input: { category: "order_issue", description: message },
      }));
      if (priorTicket.rowCount) {
        await query(`insert into support_ticket_messages(ticket_id,author_type,author_name,message,is_internal)
          values($1,'user',$2,$3,false)`, [ticket.id, actor.profile.full_name || "Customer", message.slice(0, 4000)]);
        await query("update support_tickets set last_activity_at=now(),updated_at=now() where id=$1 and buyer_id=$2", [ticket.id, userId]);
      }
      actions.push({ type: "navigate", label: "View support ticket", link: "/account/support" });
      actionNotice = `Support ticket ${ticket.ticket_number} is open for order ${order.order_number}.`;
    }
  } else if (role === "customer" && statusRequest.test(message)) {
    const order = matchOrder(live.orders || [], message);
    if (order) {
      actionNotice = `Live order ${order.order_number}: ${order.status}; store: ${order.store_name}; total ₹${Number(order.grand_total).toFixed(2)}.`;
      actions.push({ type: "navigate", label: "View orders", link: "/orders" });
    }
  }

  // Helpful 1-tap actions so Aria can directly navigate, search, open cart/wallet/location, or switch language
  const pushAction = (action) => {
    const key = `${action.type}|${action.link || ""}|${action.query || ""}|${action.lang || ""}`;
    if (!actions.some((a) => `${a.type}|${a.link || ""}|${a.query || ""}|${a.lang || ""}` === key) && actions.length < 4) {
      actions.push(action);
    }
  };
  if (role === "customer") {
    if (cartRequest.test(message)) {
      pushAction({ type: "open_cart", label: "Open cart" });
      pushAction({ type: "guide", targetId: "cart-btn", label: "Point to cart", message: "Tap here to check out with Razorpay or Wallet." });
    }
    if (ordersPageRequest.test(message)) {
      pushAction({ type: "navigate", label: "My orders", link: "/orders" });
      pushAction({ type: "guide", targetId: "orders-tab", label: "Point to orders", message: "Tap here to track your orders." });
    }
    if (walletRequest.test(message)) pushAction({ type: "open_wallet", label: "Open wallet" });
    if (locationRequest.test(message)) {
      pushAction({ type: "open_location", label: "Set location" });
      pushAction({ type: "guide", targetId: "location-picker", label: "Show me where", route: "/shop", message: "Tap here to use GPS or search your area." });
    }
    if (shopHomeRequest.test(message)) {
      pushAction({ type: "navigate", label: "Browse shops", link: "/shop" });
      pushAction({ type: "guide", targetId: "store-list", label: "Show nearby shops", route: "/shop", message: "Tap any shop row to see its full card." });
    }
    if (/\b(popular|items|products|in stock|available|deals)\b/i.test(message)) {
      pushAction({ type: "guide", targetId: "popular-nearby", label: "Show items", route: "/shop", message: "Only in-stock items appear here. Tap + Add to buy." });
    }
    if (/\b(notification|alert|bell|update)\b/i.test(message)) {
      pushAction({ type: "guide", targetId: "notif-bell", label: "Point to alerts", message: "Tap the bell to view order alerts and messages." });
    }
    const searchMatch = message.match(searchRequest);
    if (searchMatch?.[1]) {
      const cleanedQuery = searchMatch[1].replace(/\b(in|near|from|please|on blipout|nearby|me|a|an|the|some)\b/gi, "").replace(/\s+/g, " ").trim();
      if (cleanedQuery.length >= 2) {
        pushAction({ type: "search", label: `Search ${cleanedQuery}`, query: cleanedQuery });
      }
    }
    const matchedProduct = live.products?.[0];
    if (matchedProduct?.store_id) {
      pushAction({ type: "navigate", label: `Open ${matchedProduct.store_name}`, link: `/s/${matchedProduct.store_id}` });
    } else if (live.stores?.length) {
      const lowerMsg = message.toLowerCase();
      const matchedStore = live.stores.find((s) => s.business_name && lowerMsg.includes(s.business_name.toLowerCase().slice(0, 5)));
      if (matchedStore?.id) {
        pushAction({ type: "navigate", label: `Open ${matchedStore.business_name}`, link: `/s/${matchedStore.id}` });
      }
    }
  } else if (role === "store_owner") {
    if (ordersPageRequest.test(message) || statusRequest.test(message)) {
      pushAction({ type: "navigate", label: "Store orders", link: "/store" });
      pushAction({ type: "guide", targetId: "store-orders-tab", label: "Show orders", route: "/store?tab=orders", message: "Accept pending orders or mark them ready here." });
    }
    if (/\b(add product|catalog|inventory|stock|price|barcode|scan)\b/i.test(message)) {
      pushAction({ type: "navigate", label: "Open Products", link: "/store?tab=catalog" });
      pushAction({ type: "guide", targetId: "store-catalog-tab", label: "Show products", route: "/store?tab=catalog", message: "Add items, scan barcodes, or toggle stock here." });
    }
    if (/\b(open|close|hide|visible|visibility)\b/i.test(message)) {
      pushAction({ type: "guide", targetId: "store-open-switch", label: "Show Open switch", route: "/store?tab=storefront", message: "Flip this switch to open or hide your shop." });
    }
    if (/\b(delivery|rider|driver)\b/i.test(message)) {
      pushAction({ type: "guide", targetId: "store-delivery-switch", label: "Show delivery toggle", route: "/store?tab=storefront", message: "Enable store-arranged delivery here." });
    }
    if (/\b(message|chat|inquiry|call|customer)\b/i.test(message)) {
      pushAction({ type: "guide", targetId: "store-messages-tab", label: "Show messages", route: "/store?tab=messages", message: "Reply to customer messages and calls here." });
    }
    if (walletRequest.test(message)) pushAction({ type: "navigate", label: "Store wallet", link: "/store?tab=settlements" });
  } else if (role === "thela_vendor") {
    if (/\b(pin|location|map|park|where|move)\b/i.test(message)) {
      pushAction({ type: "guide", targetId: "thela-pin-btn", label: "Show Pin Map", route: "/thela?tab=map", message: "Pin today's live cart spot here." });
    }
    if (/\b(add|voice|item|stock|price|list)\b/i.test(message)) {
      pushAction({ type: "guide", targetId: "thela-voice-add", label: "Show Voice Add", route: "/thela?tab=stock", message: "Tap the mic to add stock by speaking." });
    }
  } else if (role === "local_mobility_provider") {
    if (/\b(online|offline|available|start|shift|delivery|order)\b/i.test(message)) {
      pushAction({ type: "guide", targetId: "delivery-online-btn", label: "Show Online switch", route: "/delivery", message: "Toggle Online here to receive deliveries." });
    }
  }
  if (accountRequest.test(message)) pushAction({ type: "navigate", label: "Account", link: "/account" });
  if (/\b(switch|change|speak|reply|talk)\b/i.test(message) || /తెలుగు|हिंदी|اردو|தமிழ்|ಕನ್ನಡ|മലയാളം/.test(message)) {
    const langHit = LANG_SWITCH_RULES.find(([, re]) => re.test(message));
    if (langHit) pushAction({ type: "set_language", lang: langHit[0], label: `Use ${langHit[2]}` });
  }

  if (role === "customer" && nudgeRequest.test(message)) {
    const order = matchOrder(live.orders || [], message);
    if (order) {
      const owner = await query("select s.owner_user_id,s.id as store_id from orders o join stores s on s.id=o.store_id where o.id=$1", [order.id]);
      if (owner.rows[0]?.owner_user_id) {
        await sendNotification("VENDOR", owner.rows[0].owner_user_id, {
          title: "Buyer asked for an order update", body: `A buyer requested an update on order ${order.order_number}.`,
          type: "buyer_order_nudge", storeId: owner.rows[0].store_id,
          data: { event: "buyer_order_nudge", orderId: order.id, storeId: owner.rows[0].store_id },
        });
        actionNotice = `The store has been asked to share an update on order ${order.order_number}. BlipOut does not manage or track store-arranged deliveries.`;
      }
    }
  }

  const trustedContext = role === "store_owner"
    ? { storeName: live.store?.business_name, pendingOrderCount: live.orders?.length || 0, pendingOrders: live.orders,
      products: live.products, buyerInquiries: live.inquiries, storeHours: live.store?.store_hours }
    : { recentOrders: live.orders, matchingProducts: live.products, nearbyStores: live.stores,
      deliveryPolicy: "Independent stores arrange delivery themselves. BlipOut does not manage or verify deliveries.",
      refundPolicy: "Refund eligibility depends on verified payment, order state, and support review." };
  const recentConversation = history.filter((row) => row.author_type !== "system").slice(-8).map((row) => ({
    message: row.author_type === "user" ? row.content : undefined,
    reply: row.author_type === "assistant" ? row.content : undefined,
  })).reduce((turns, row) => {
    if (row.message) turns.push({ message: row.message, reply: "" });
    else if (row.reply && turns.length) turns[turns.length - 1].reply = row.reply;
    return turns;
  }, []);
  const reply = await generateAssistantReply({
    message,
    role,
    language,
    profile: actor.profile,
    context: { ...trustedContext, recentConversation },
  });
  if (!reply?.text) throw new AppError("The assistant is unavailable right now. Please try again.", 503, "AI_UNAVAILABLE");
  const text = [actionNotice, reply.text].filter(Boolean).join("\n\n");
  await query(`insert into ai_conversation_messages(conversation_id,author_type,content)
      values($1,'user',$2),($1,'assistant',$3)`, [conversation.id, message.slice(0, 4000), text.slice(0, 4000)]);
  await query("update ai_conversations set updated_at=now() where id=$1", [conversation.id]);
  return { ...reply, text, actions, session_id: conversation.id, status: conversation.status };
}

export function shouldEscalateForHuman(message) {
  return humanRequest.test(String(message || ""));
}

export const aiConciergeConfig = { autoResolveTickets: env.aiAutoResolveTickets, autoKycApproval: env.aiAutoKycApproval };
