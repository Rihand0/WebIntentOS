export const ROLES = ["viewer", "operator", "admin"] as const;
export type Role = (typeof ROLES)[number];

export type Permission =
  | "overview.read"
  | "products.read"
  | "orders.read"
  | "payments.read"
  | "reports.read";

const grants: Record<Role, readonly Permission[]> = {
  viewer: ["overview.read", "products.read"],
  operator: [
    "overview.read", "products.read", "orders.read", "payments.read",
  ],
  admin: [
    "overview.read", "products.read", "orders.read", "payments.read",
    "reports.read",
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