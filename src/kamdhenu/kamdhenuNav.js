import {
  HomeIcon,
  TaskIcon,
  BuildingIcon,
  ActivityIcon,
  GroupsIcon,
  ReceiptIcon,
  DatabaseIcon,
  ReportsIcon,
  SettingsIcon,
  CameraIcon,
  CheckIcon,
} from '../components/icons.jsx';

/**
 * The portal's navigation, shared by the desktop sidebar (KamdhenuLayout) and
 * the mobile More page (KamdhenuMorePage).
 *
 * It lives here rather than in the layout so the two can't drift: a route
 * added or re-gated once shows up in both places automatically. Nothing in
 * here renders — it's data.
 */
const ALL = ['ADMIN', 'SUPERVISOR', 'MEMBER'];

/** Nav definition — `roles` gates each entry; groups drop hidden children
 *  and disappear entirely when none remain. */
export const NAV = [
  { type: 'link', to: '/kamdhenu/dashboard', label: 'Dashboard', Icon: HomeIcon, roles: ALL },
  { type: 'link', to: '/kamdhenu/job-works', label: 'Job Work', Icon: TaskIcon, roles: ALL },
  {
    type: 'link',
    to: '/kamdhenu/equipment-progress',
    label: 'Equipment Progress',
    Icon: ActivityIcon,
    roles: ALL,
  },
  {
    // The same rows as Equipment Progress with Status = Done pinned — one
    // component serves both (see KamdhenuEquipmentProgressPage's `doneOnly`).
    // `countKey` asks the shell for a live badge; a nav entry with no key
    // simply renders without one.
    type: 'link',
    to: '/kamdhenu/equipment-done',
    label: 'Equipment Done',
    countKey: 'equipmentDone',
    Icon: CheckIcon,
    roles: ALL,
  },
  { type: 'section', label: 'Admin', roles: ['ADMIN'] },
  { type: 'link', to: '/kamdhenu/sites', label: 'Sites', Icon: BuildingIcon, roles: ['ADMIN'] },
  { type: 'link', to: '/kamdhenu/equipment', label: 'Equipment', Icon: ActivityIcon, roles: ['ADMIN'] },
  { type: 'link', to: '/kamdhenu/members', label: 'Members', Icon: GroupsIcon, roles: ['ADMIN'] },
  // Creating a work order is an action ON the list, not a second destination —
  // the list page owns the "Create Work Order" button.
  {
    type: 'link',
    to: '/kamdhenu/purchase-orders',
    label: 'Work Order List',
    Icon: ReceiptIcon,
    roles: ['ADMIN'],
    end: true,
  },
  {
    type: 'group',
    key: 'material',
    label: 'Material Management',
    // The More page shows this group as its own section; `moreLabel` lets that
    // heading differ from the desktop sidebar's without splitting the nav into
    // two definitions.
    moreLabel: 'Material Master',
    Icon: DatabaseIcon,
    roles: ALL,
    children: [
      { to: '/kamdhenu/materials', label: 'Material Master', roles: ['ADMIN'] },
      { to: '/kamdhenu/material-in', label: 'Material IN', roles: ALL },
      { to: '/kamdhenu/material-out', label: 'Material OUT', roles: ALL },
      { to: '/kamdhenu/stock', label: 'Material Stock', roles: ALL },
    ],
  },
  {
    type: 'group',
    key: 'attendance',
    label: 'Attendance',
    Icon: CameraIcon,
    // Every tier: a worker marks their own attendance, so gating the group to
    // ADMIN/SUPERVISOR would hide the one screen the module exists for. The
    // pages themselves adapt to the role, and the API enforces it.
    roles: ALL,
    children: [
      { to: '/kamdhenu/attendance/mark', label: 'Mark Attendance', roles: ALL },
      { to: '/kamdhenu/attendance/daily', label: 'Daily Attendance', roles: ALL },
      { to: '/kamdhenu/attendance/monthly', label: 'Monthly Attendance', roles: ALL },
      { to: '/kamdhenu/attendance/faces', label: 'Register Face', roles: ALL },
    ],
  },
  { type: 'link', to: '/kamdhenu/reports', label: 'Reports', Icon: ReportsIcon, roles: ['ADMIN'] },
  { type: 'link', to: '/kamdhenu/settings', label: 'Settings', Icon: SettingsIcon, roles: ['ADMIN'] },
];

/** Filters NAV for a role: gates leaves, prunes group children, drops empty
 *  groups, and drops a section label with nothing visible under it. */
export const navForRole = (role) => {
  const items = [];
  NAV.forEach((item) => {
    if (item.type === 'link') {
      if (item.roles.includes(role)) items.push(item);
    } else if (item.type === 'group') {
      const children = item.children.filter((c) => c.roles.includes(role));
      if (children.length) items.push({ ...item, children });
    } else {
      items.push(item); // section label — pruned below if empty
    }
  });
  return items.filter((item, i) => {
    if (item.type !== 'section') return true;
    const rest = items.slice(i + 1);
    const next = rest.findIndex((x) => x.type === 'section');
    const span = next === -1 ? rest : rest.slice(0, next);
    return span.length > 0;
  });
};

