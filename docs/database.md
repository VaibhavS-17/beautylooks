# Database Overview

Beauty Looks Mumbai uses **Supabase PostgreSQL** with schema evolution managed in `supabase/migrations/`. Every application table has **Row Level Security (RLS)** enabled.

## Simplified ER Diagram

```mermaid
erDiagram
  categories ||--o{ products : "categorizes"
  brands ||--o{ products : "owns"

  profiles ||--o{ addresses : "saves"
  profiles ||--o{ orders : "places (optional for guest)"
  profiles ||--o{ reviews : "writes"
  profiles ||--o{ wishlist_items : "saves"
  profiles ||--o| carts : "persists"
  profiles ||--o{ blog_posts : "authors"

  orders ||--o{ order_items : "contains"
  orders ||--o{ whatsapp_logs : "logs notifications"
  products ||--o{ order_items : "referenced by"
  products ||--o{ reviews : "receives"
  products ||--o{ wishlist_items : "saved in"
  products ||--o{ restock_notifications : "triggers"
  abandoned_cart_leads ||--o{ whatsapp_logs : "logs reminders"
```

## Tables by Domain

### Catalog & Content
| Table | Purpose |
| --- | --- |
| `categories` | Product categories used for navigation and filtering |
| `brands` | Brand metadata and slugs |
| `products` | Core catalog items (price, `sale_price`, `stock_quantity`, images, FAQs, slug) |
| `blog_posts` | Skincare guides and blog articles (optional author link to `profiles`) |
| `site_settings` | Store-wide public configuration (hero desktop & mobile image URLs, public `whatsapp_support_number`) |
| `whatsapp_settings` | Admin-only WhatsApp Cloud API operational config (toggles, dry-run mode, alert numbers, template overrides) |

### Users & Shopping
| Table | Purpose |
| --- | --- |
| `profiles` | User profile linked to `auth.users` (includes `role` used for admin access) |
| `addresses` | Saved customer shipping addresses |
| `carts` | Persistent JSONB cart items for signed-in users |
| `wishlist_items` | Saved user-to-product wishlist entries |
| `cart_sessions` | Guest/session cart tracking (introduced in `015_premium_features.sql`) |
| `abandoned_cart_leads` | Opted-in abandoned cart leads with WhatsApp reminder tracking and conversion link |

### Orders, Promotions & Engagement
| Table | Purpose |
| --- | --- |
| `orders` | Order header (status enum, total, shipping address JSON, Razorpay IDs, `failed_at`, courier & tracking metadata) |
| `order_items` | Line items snapshot per order (`product_id`, `quantity`, `unit_price`) |
| `discount_codes` | Coupon codes, percentages, active window, and usage counts |
| `reviews` | Product ratings, text, and optional photo URL |
| `restock_notifications` | Pending/sent email alerts and optional WhatsApp opt-in alerts for out-of-stock products |
| `contact_messages` | Messages submitted via `/contact` (reviewed in `/admin/messages`) |
| `whatsapp_logs` | WhatsApp outbound audit trail, delivery statuses (`sent`, `delivered`, `read`, `failed`, `dry_run`), and unique idempotency keys |

### Infrastructure
| Table | Purpose |
| --- | --- |
| `rate_limits` | Backing store for atomic server-side rate limiting |

## Key RPC Functions & Triggers

| Function | Role |
| --- | --- |
| `atomic_reserve_stock(items)` | Atomically checks and decrements stock during order creation to prevent overselling |
| `atomic_restore_stock(items)` | Restores reserved stock when a payment fails or a Razorpay order creation fails |
| `check_rate_limit(p_key, p_limit, p_window_ms)` | Atomic sliding/fixed-window rate limiter used by `src/lib/rate-limit.ts` |
| `get_admin_dashboard_stats()` | Aggregates dashboard metrics for the admin overview |
| `refresh_admin_daily_metrics()` | Refreshes pre-aggregated daily metrics (`015_premium_features.sql`) |
| `search_products(search_term)` | Server-side product search helper (`015_premium_features.sql`) |
| `merge_cart(p_user_id, p_items)` | DB-side cart merge helper (updated in `019_clear_all_security_and_performance_warnings.sql`) |
| `prevent_role_escalation()` | Trigger function preventing normal users from elevating their own `profiles.role` |

*(Note: `decrement_stock` also exists from migration `008`, superseded in checkout by `atomic_reserve_stock`.)*

## Security (RLS) Summary

- **RLS is enabled on all tables.**
- **Users** can only read/write their own `addresses`, `carts`, `wishlist_items`, and orders.
- **Role protection:** `prevent_role_escalation()` prevents self-promotion to `admin`.
- **Hardened in later migrations:** `016_fix_critical_rls.sql` closed anonymous bypasses on `orders`/`order_items`, restricted scanning of `cart_sessions`, and tightened `discount_codes` enumeration. `019_clear_all_security_and_performance_warnings.sql` resolved remaining Supabase security and performance linter warnings.
- **Privileged writes** (stock reservation/restoration, webhook updates, rate limiting, restock notifications) run only on the server through `createAdminClient()` (`SUPABASE_SERVICE_ROLE_KEY`).

## Migration Notes

Migrations live in `supabase/migrations/` (`001` through `020`):
- **Historical payment migrations:** `004_remove_razorpay.sql` removed Razorpay fields, and `005_restore_razorpay.sql` restored them. The active app uses **Razorpay**.
- **Duplicate numbering:** There are two `016_` files (`016_fix_critical_rls.sql` and `016_hero_mobile_image.sql`). Both are independent and safe to apply in alphabetical order when setting up a fresh database.
- **WhatsApp integration:** `020_whatsapp_integration.sql` adds `whatsapp_settings`, `whatsapp_logs`, public `site_settings.whatsapp_support_number`, order tracking columns, and WhatsApp opt-in fields on `restock_notifications` and `abandoned_cart_leads`; `021_whatsapp_fk_indexes.sql` adds covering partial indexes for the new foreign keys.
- **SEO optimization fields:** `025_seo_fields.sql` adds optional SEO override columns (`meta_title`, `meta_description`, `seo_intro`, `sku`, `gtin`, `image_alts`, `ingredients`, `how_to_use`, `benefits`, `primary_keyword`, `related_category_slug`, brand/category `faqs`, and `site_settings` social/business contact fields), plus partial indexes on `products.sku` and `products.gtin`.
- **GST Invoicing & Shiprocket Documents (`027_gst_invoicing_and_shiprocket_docs.sql`, applied):**
  - `shipments.invoice_url` (stores Shiprocket invoice PDF URL alongside existing `label_url` and `manifest_url`).
  - `site_settings` GST fields: `trade_name` (`BEAUTY LOOKS`), `gstin` (`27AFXPT1740C1Z6`), `seller_state` (`Maharashtra`), `seller_state_code` (`27`), `default_hsn_code` (`3304`), `default_gst_rate` (`18`). *(No legal name or bank account columns — Trade Name only; bank details omitted per CGST Rule 46 for prepaid B2C.)*
  - `products.hsn_code` and `products.gst_rate` (optional per-product overrides of the global defaults).
  - `orders.invoice_number` (unique sequential FY format, e.g. `BL/26-27/0001`) and `orders.invoice_date`.
  - `invoice_sequences` table (RLS enabled, service-role only) and atomic `assign_invoice_number(p_order_id UUID)` `SECURITY DEFINER` RPC (`service_role` execute only).
