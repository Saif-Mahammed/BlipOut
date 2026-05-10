export function getTimeOfDayGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function getFirstName(name, fallback = "there") {
  const cleaned = String(name || "").trim();
  if (!cleaned) return fallback;
  return cleaned.split(/\s+/)[0] || fallback;
}

export function getDashboardGreeting(name, fallback = "there") {
  return `${getTimeOfDayGreeting()}, ${getFirstName(name, fallback)}`;
}
