import { generateAssistantReply } from "../services/ai-service.js";
import { loadAssistantContext, saveAssistantContext } from "../services/ai-context-service.js";

export async function postAssistantChat(req, res) {
  const role = req.body.role || req.auth?.profile?.default_role || "customer";
  const history = await loadAssistantContext({
    profileId: req.auth?.profile?.id,
    role,
  });
  const data = await generateAssistantReply({
    message: req.body.message,
    role,
    language: req.body.language || "en",
    profile: req.auth?.profile || null,
    context: {
      ...(req.body.context || {}),
      recentConversation: history,
    },
  });
  await saveAssistantContext({
    profileId: req.auth?.profile?.id,
    role,
    message: req.body.message,
    reply: data?.text,
  });

  res.json({ success: true, data });
}
