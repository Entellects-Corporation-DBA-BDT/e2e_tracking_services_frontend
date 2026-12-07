import Cookies from "js-cookie";
export const SELF_PROFILE_PATH = "/dashboard/my-profile";
export function notifySessionChanged() {
  try {
    localStorage.setItem("e2e-auth-session", `${Date.now()}-${Math.random()}`);
  } catch (_error) {}
  window.dispatchEvent(new CustomEvent("e2e-auth-changed"));
}
export function clearAuthSession(expectedToken) {
  const current = Cookies.get("jwtToken");
  if (expectedToken && current && current !== expectedToken) return false;
  Cookies.remove("jwtToken", { path: "/" });
  try {
    localStorage.removeItem("userData");
  } catch (_error) {}
  notifySessionChanged();
  return true;
}
export function sessionCookieOptions(token) {
  let expiry = new Date(Date.now() + 86400000);
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    if (Number.isFinite(payload.exp) && payload.exp * 1000 > Date.now())
      expiry = new Date(payload.exp * 1000);
  } catch (_error) {}
  return {
    path: "/",
    sameSite: "Lax",
    secure: window.location.protocol === "https:",
    expires: expiry,
  };
}
export function withSelfProfile(profile) {
  const resources = [...(profile.resources || [])],
    index = resources.findIndex((r) => r.resource === "profile"),
    existing = resources[index];
  const resource = {
    ...existing,
    id: existing?.id ?? "self-profile",
    resource: "profile",
    display_name: "My Profile",
    route: SELF_PROFILE_PATH,
    component_key: "profile",
    resource_type: "PAGE",
    sort_order: existing?.sort_order ?? 0,
    permissions: existing?.permissions?.view ? existing.permissions : { view: true },
    scope: existing?.permissions?.view ? existing.scope : "OWN",
  };
  if (index >= 0) resources[index] = resource;
  else resources.unshift(resource);
  return { ...profile, resources };
}
export function safeDashboardDestination(value, fallback = SELF_PROFILE_PATH) {
  if (typeof value !== "string" || !value.trim()) return fallback;
  try {
    const url = new URL(value, window.location.origin);
    if (
      url.origin !== window.location.origin ||
      url.username ||
      url.password ||
      !(url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/"))
    )
      return fallback;
    return url.pathname + url.search + url.hash;
  } catch (_error) {
    return fallback;
  }
}
