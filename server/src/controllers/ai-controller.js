import { generateAssistantReply } from "../services/ai-service.js";
import { loadAssistantContext, saveAssistantContext } from "../services/ai-context-service.js";
import { withTransaction } from "../db/transaction.js";
import { updateOrderStatus } from "../services/order-service.js";
import { ORDER_STATUS } from "../config/constants.js";
import { getConfigBoolean } from "../services/platform-config-service.js";
import { AppError } from "../utils/app-error.js";

export async function postAssistantChat(req, res) {
  const role = req.auth.profile.default_role;
  const history = await loadAssistantContext({
    profileId: req.auth.profile.id,
    role,
  });
  const data = await generateAssistantReply({
    message: req.body.message,
    role,
    language: req.body.language || "en",
    profile: req.auth.profile,
    context: { recentConversation: history },
  });
  await saveAssistantContext({
    profileId: req.auth.profile.id,
    role,
    message: req.body.message,
    reply: data?.text,
  });

  res.json({ success: true, data });
}

export async function postAssistantCancelOrder(req, res) {
  if (!(await getConfigBoolean("ai_order_cancellation_enabled", true))) {
    throw new AppError("Assistant cancellation is temporarily unavailable. Contact support for help.", 503, "AI_ORDER_CANCELLATION_DISABLED");
  }
  const data = await withTransaction((client) => updateOrderStatus(client, {
    actor: req.auth,
    orderId: req.params.orderId,
    status: ORDER_STATUS.CANCELLED,
    note: "Customer confirmed cancellation through the assistant.",
  }));
  res.json({ success: true, data });
}
