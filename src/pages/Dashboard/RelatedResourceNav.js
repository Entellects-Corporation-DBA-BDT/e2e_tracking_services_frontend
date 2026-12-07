import { NavLink, useLocation } from "react-router-dom";
import { useEffect, useMemo, useRef } from "react";
import { usePermissions } from "../../auth/PermissionContext";
import { groupResources } from "./ResourceGroups";
export default function RelatedResourceNav() {
  const { resources, user, can } = usePermissions(),
    location = useLocation(),
    navigation = useRef(null);
  const group = useMemo(
    () =>
      groupResources(
        resources.filter(
          (item) =>
            !(
              user?.is_teamflow_candidate &&
              can("profile", "view") &&
              item.resource === "teamflow_attendance"
            )
        )
      ).find(
        (item) =>
          item.id !== "overview" &&
          item.items.some(
            (resource) =>
              location.pathname === resource.route ||
              location.pathname.startsWith(`${resource.route}/`)
          )
      ),
    [resources, location.pathname, user?.is_teamflow_candidate, can]
  );
  useEffect(() => {
    const nav = navigation.current,
      active = nav?.querySelector("a.active");
    if (nav && active && nav.clientWidth)
      nav.scrollLeft = Math.max(
        0,
        active.offsetLeft - nav.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2
      );
  }, [location.pathname, group]);
  if (!group || group.items.length < 2) return null;
  return (
    <section className="e2e_related_resources" aria-label={`${group.label} related resources`}>
      <header>
        <strong>{group.label}</strong>
      </header>
      <nav ref={navigation} aria-label={`Navigate ${group.label}`}>
        {group.items.map((item) => (
          <NavLink key={item.id} to={item.route} end={item.route === "/dashboard"}>
            {item.display_name}
          </NavLink>
        ))}
      </nav>
    </section>
  );
}
