import { generateAssistantReply } from "../services/ai-service.js";

export async function postAssistantChat(req, res) {
  const data = await generateAssistantReply({
    message: req.body.message,
    role: req.body.role || req.auth?.profile?.default_role || "customer",
    profile: req.auth?.profile || null,
    context: req.body.context || null,
  });

  res.json({ success: true, data });
}
