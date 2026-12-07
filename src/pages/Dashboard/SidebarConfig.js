import {
  FaHome,
  FaUsers,
  FaBriefcase,
  FaClipboardList,
  FaUserTie,
  FaFire,
  FaHandshake,
  FaBuilding,
  FaGraduationCap,
  FaComments,
  FaLaptopCode,
  FaIdBadge,
  FaBell,
  FaCalendarCheck,
  FaFileInvoiceDollar,
} from "react-icons/fa";

export const sidebarConfig = {
  candidate_portal_admin: {
    icon: <FaUsers className="menuIcon blueIcon" />,
    route: "/dashboard/candidate-access",
  },
  teamflow_candidates: {
    icon: <FaUsers className="menuIcon blueIcon" />,
    route: "/dashboard/teamflow/candidates",
  },
  teamflow_projects: {
    icon: <FaBriefcase className="menuIcon blueIcon" />,
    route: "/dashboard/teamflow/projects",
  },
  teamflow_issues: {
    icon: <FaClipboardList className="menuIcon orangeIcon" />,
    route: "/dashboard/teamflow/issues",
  },
  teamflow_timesheets: {
    icon: <FaCalendarCheck className="menuIcon purpleIcon" />,
    route: "/dashboard/teamflow/timesheets",
  },
  teamflow_reports: {
    icon: <FaFileInvoiceDollar className="menuIcon blueIcon" />,
    route: "/dashboard/teamflow/reports",
  },
  teamflow_attendance: {
    icon: <FaCalendarCheck className="menuIcon blueIcon" />,
    route: "/dashboard/teamflow/attendance",
  },
  workshop: { icon: <FaUsers className="menuIcon blueIcon" />, route: "/dashboard/workshop" },
  dashboard: {
    icon: <FaHome className="menuIcon" />,
    route: "/dashboard",
  },
  recruiting: {
    icon: <FaUsers className="menuIcon purpleIcon" />,
    route: "/dashboard/recruiting",
  },
  bench_sales: {
    icon: <FaClipboardList className="menuIcon blueIcon" />,
    route: "/dashboard/bench-sales",
  },
  hot_list: {
    icon: <FaFire className="menuIcon redIcon" />,
    route: "/dashboard/hotlist",
  },
  jobs: {
    icon: <FaBriefcase className="menuIcon orangeIcon" />,
    route: "/dashboard/jobs",
  },
  prime_vendors: {
    icon: <FaHandshake className="menuIcon pinkIcon" />,
    route: "/dashboard/vendors",
  },
  clients: {
    icon: <FaBuilding className="menuIcon greenIcon" />,
    route: "/dashboard/clients",
  },
  candidates: {
    icon: <FaUserTie className="menuIcon violetIcon" />,
    route: "/dashboard/candidates",
  },
  chat: {
    icon: <FaComments className="menuIcon tealIcon" />,
    route: "/dashboard/chat",
  },
  chat_admin: {
    icon: <FaComments className="menuIcon redIcon" />,
    route: "/dashboard/admin/chat",
  },
  chat_notifications: {
    icon: <FaBell className="menuIcon orangeIcon" />,
    route: "/dashboard/notifications",
  },
  document_reminders: {
    icon: <FaBell className="menuIcon orangeIcon" />,
    route: "/dashboard/document-reminders",
  },
  training: {
    icon: <FaGraduationCap className="menuIcon yellowIcon" />,
    route: "/dashboard/training",
  },
  candidate_onboarding: {
    icon: <FaLaptopCode className="menuIcon cyanIcon" />,
    route: "/dashboard/candidate-onboarding",
  },
  vendor_onboarding: {
    icon: <FaComments className="menuIcon tealIcon" />,
    route: "/dashboard/vendor-onboarding",
  },
  emp_status_report: {
    icon: <FaIdBadge className="menuIcon indigoIcon" />,
    route: "/dashboard/employee-status",
  },
  users: {
    icon: <FaUsers className="menuIcon purpleIcon" />,
    route: "/dashboard/users",
  },
  employees: {
    icon: <FaIdBadge className="menuIcon indigoIcon" />,
    route: "/dashboard/employee-status",
  },
  profile: {
    icon: <FaUserTie className="menuIcon violetIcon" />,
    route: "/dashboard/my-profile",
  },
  attendance: {
    icon: <FaCalendarCheck className="menuIcon blueIcon" />,
    route: "/dashboard/attendance",
  },
  permissions: {
    icon: <FaIdBadge className="menuIcon indigoIcon" />,
    route: "/dashboard/permissions",
  },
  w2_forms: {
    icon: <FaFileInvoiceDollar className="menuIcon greenIcon" />,
    route: "/dashboard/w2-forms",
  },
};
