/** Top-level navigation, per docs/INFORMATION_ARCHITECTURE.md §1. */
export interface NavItem {
  readonly href: string;
  readonly label: string;
  /** Shown in the mobile bottom bar (max 5). Accounts lives under More on mobile. */
  readonly mobile: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { href: '/', label: 'Home', mobile: true },
  { href: '/money', label: 'Money', mobile: true },
  { href: '/accounts', label: 'Accounts', mobile: false },
  { href: '/goals', label: 'Goals', mobile: true },
  { href: '/debt', label: 'Debt', mobile: true },
  { href: '/settings', label: 'More', mobile: true },
];
