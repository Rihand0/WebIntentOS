export * from "./products";
export * from "./orders";
export * from "./payments";

import type { products } from "./products";
import type { orders } from "./orders";
import type { payments } from "./payments";

export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Payment = typeof payments.$inferSelect;

export * from "./auth";
export * from "./intent";