export const ROLES = ["viewer", "operator", "admin"] as const;
export type Role = (typeof ROLES)[number];

export type Permission =
  | "overview.read"
  | "products.read"
  | "orders.read"
  | "payments.read"
  | "reports.read"
  | "intent.use"
  | "history.read"
  | "payments.retry"
  | "payments.refund";

const grants: Record<Role, readonly Permission[]> = {
  viewer: ["overview.read", "products.read",
    "intent.use", "history.read"],
  operator: [
    "overview.read", "products.read", "orders.read", "payments.read",
    "intent.use", "history.read", "payments.retry",
  ],
  admin: [
    "overview.read", "products.read", "orders.read", "payments.read",
    "intent.use", "history.read", "payments.retry",
    "reports.read", "payments.refund",
  ],
};

export type Actor = {
  id: string;
  name: string;
  role: Role;
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string"
    && ROLES.some((role) => role === value);
}

export function can(role: unknown, permission: Permission): boolean {
  return isRole(role) && grants[role].includes(permission);
}