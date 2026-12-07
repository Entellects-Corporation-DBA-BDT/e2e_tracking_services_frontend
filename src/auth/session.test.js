import { safeDashboardDestination, sessionCookieOptions, withSelfProfile } from "./session";
test("notification destinations stay inside the dashboard", () => {
  for (const url of [
    "https://evil.example/dashboard",
    "//evil.example/dashboard",
    "javascript:alert(1)",
    "/register",
    "https://user:pass@localhost/dashboard",
  ])
    expect(safeDashboardDestination(url)).toBe("/dashboard/my-profile");
  expect(safeDashboardDestination("/dashboard/teamflow/issues/7?from=alert#details")).toBe(
    "/dashboard/teamflow/issues/7?from=alert#details"
  );
});
test("default profile access grants view on OWN scope, not other actions or records", () => {
  const original = {
      user: { id: 7 },
      resources: [
        { resource: "employees", permissions: { view: false } },
        {
          resource: "profile",
          permissions: { view: false, edit: true, manage: true },
          scope: "ALL",
        },
      ],
    },
    result = withSelfProfile(original);
  expect(result.resources.find((r) => r.resource === "profile")).toMatchObject({
    route: "/dashboard/my-profile",
    scope: "OWN",
    permissions: { view: true },
  });
  expect(result.resources.find((r) => r.resource === "profile").permissions.edit).toBeUndefined();
  expect(result.resources[0]).toEqual(original.resources[0]);
  expect(original.resources[1].permissions.view).toBe(false);
});
test("cookie persistence follows server token expiry with SameSite and host-wide path", () => {
  const exp = Math.floor(Date.now() / 1000) + 3600,
    token = `header.${btoa(JSON.stringify({ exp }))}.signature`;
  expect(sessionCookieOptions(token)).toMatchObject({
    expires: new Date(exp * 1000),
    sameSite: "Lax",
    path: "/",
  });
});
