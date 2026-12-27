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
  products ||--o{ order_items : "referenced by"
  products ||--o{ reviews : "receives"
  products ||--o{ wishlist_items : "saved in"
  products ||--o{ restock_notifications : "triggers"
```

## Tables by Domain

### Catalog & Content
| Table | Purpose |
| --- | --- |
| `categories` | Product categories used for navigation and filtering |
| `brands` | Brand metadata and slugs |
| `products` | Core catalog items (price, `sale_price`, `stock_quantity`, images, FAQs, slug) |
| `blog_posts` | Skincare guides and blog articles (optional author link to `profiles`) |
| `site_settings` | Store-wide configuration (including hero desktop & mobile image URLs) |

### Users & Shopping
| Table | Purpose |
| --- | --- |
| `profiles` | User profile linked to `auth.users` (includes `role` used for admin access) |
| `addresses` | Saved customer shipping addresses |
| `carts` | Persistent JSONB cart items for signed-in users |
| `wishlist_items` | Saved user-to-product wishlist entries |
| `cart_sessions` | Guest/session cart tracking (introduced in `015_premium_features.sql`) |
| `abandoned_cart_leads` | Leads captured for abandoned carts (`015_premium_features.sql`) |

### Orders, Promotions & Engagement
| Table | Purpose |
| --- | --- |
| `orders` | Order header (status enum, total, shipping address JSON, Razorpay IDs, `failed_at`) |
| `order_items` | Line items snapshot per order (`product_id`, `quantity`, `unit_price`) |
| `discount_codes` | Coupon codes, percentages, active window, and usage counts |
| `reviews` | Product ratings, text, and optional photo URL |
| `restock_notifications` | Pending/sent email alerts for out-of-stock products |
| `contact_messages` | Messages submitted via `/contact` (reviewed in `/admin/messages`) |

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

Migrations live in `supabase/migrations/` (`001` through `019`):
- **Historical payment migrations:** `004_remove_razorpay.sql` removed Razorpay fields, and `005_restore_razorpay.sql` restored them. The active app uses **Razorpay**.
- **Duplicate numbering:** There are two `016_` files (`016_fix_critical_rls.sql` and `016_hero_mobile_image.sql`). Both are independent and safe to apply in alphabetical order when setting up a fresh database.
