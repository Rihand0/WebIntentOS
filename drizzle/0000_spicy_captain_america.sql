CREATE TYPE "public"."stock_status" AS ENUM('in_stock', 'limited', 'waitlist');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('paid', 'pending', 'failed', 'refunded', 'processing');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('succeeded', 'failed', 'refunded', 'pending');--> statement-breakpoint
CREATE TABLE "products" (
	"id" text PRIMARY KEY NOT NULL,
	"sku" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"price_cents" integer NOT NULL,
	"fee_rate_bps" integer NOT NULL,
	"settlement_hours" integer NOT NULL,
	"uptime_sla" text NOT NULL,
	"supported_currencies" text NOT NULL,
	"fraud_protection_tier" text NOT NULL,
	"stock_status" "stock_status" NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "products_sku_unique" UNIQUE("sku"),
	CONSTRAINT "product_price_nonnegative" CHECK ("products"."price_cents" >= 0),
	CONSTRAINT "product_fee_nonnegative" CHECK ("products"."fee_rate_bps" >= 0),
	CONSTRAINT "product_settlement_nonnegative" CHECK ("products"."settlement_hours" >= 0)
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" text PRIMARY KEY NOT NULL,
	"customer_name" text NOT NULL,
	"customer_email" text NOT NULL,
	"product_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"status" "order_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_quantity_positive" CHECK ("orders"."quantity" > 0),
	CONSTRAINT "order_total_nonnegative" CHECK ("orders"."total_cents" >= 0),
	CONSTRAINT "order_currency_usd" CHECK ("orders"."currency" = 'USD')
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"customer_name" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"method" text NOT NULL,
	"card_last4" text,
	"status" "payment_status" NOT NULL,
	"failure_code" text,
	"failure_reason" text,
	"failure_diagnosis" text,
	"gateway_txn_id" text NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"refunded_at" timestamp with time zone,
	"refund_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payments_gateway_txn_id_unique" UNIQUE("gateway_txn_id"),
	CONSTRAINT "payment_amount_nonnegative" CHECK ("payments"."amount_cents" >= 0),
	CONSTRAINT "payment_retry_nonnegative" CHECK ("payments"."retry_count" >= 0),
	CONSTRAINT "payment_currency_usd" CHECK ("payments"."currency" = 'USD'),
	CONSTRAINT "payment_last4_format" CHECK ("payments"."card_last4" IS NULL OR "payments"."card_last4" ~ '^[0-9]{4}$')
);
--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_product_idx" ON "orders" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "orders_status_created_idx" ON "orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "orders_created_idx" ON "orders" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "payments_order_idx" ON "payments" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "payments_status_created_idx" ON "payments" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "payments_created_idx" ON "payments" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "payments_failure_idx" ON "payments" USING btree ("failure_code");