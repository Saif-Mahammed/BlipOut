export async function recordCookieConsent(client, { userIdOrSession, preferences }) {
  const normalizedPreferences = {
    necessary: true,
    analytics: Boolean(preferences?.analytics),
    marketing: Boolean(preferences?.marketing),
  };

  const result = await client.query(
    `
      insert into cookie_consents (user_id_or_session, preferences)
      values ($1, $2::jsonb)
      returning *
    `,
    [userIdOrSession, JSON.stringify(normalizedPreferences)],
  );

  return result.rows[0];
}
