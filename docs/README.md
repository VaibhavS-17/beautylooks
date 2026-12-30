# Project Documentation

Concise onboarding documentation explaining how **Beauty Looks Mumbai** is structured, how it works, and how data flows through the app.

## Documents

| File | What It Covers |
| --- | --- |
| [architecture.md](./architecture.md) | High-level system architecture, folder layout, Supabase client strategy, state management, and route protection |
| [flows.md](./flows.md) | Simple sequence/flow diagrams for checkout & Razorpay, auth, cart/wishlist sync, admin management, and restock emails |
| [database.md](./database.md) | Simplified ER diagram, table overview, key RPC functions, RLS summary, and migration notes |
| [whatsapp-integration-plan.md](./whatsapp-integration-plan.md) | Design spec, Meta Cloud API template registry, schema changes, security rules, and phased plan for WhatsApp integration |
| [shiprocket-integration.md](./shiprocket-integration.md) | Shiprocket shipping & logistics API integration spec, endpoints, database schema, security rules, testing plan, and phased rollout |
| [test-cases.md](./test-cases.md) | Priority-tiered (P0/P1/P2) QA test cases covering core e-commerce, payments, webhooks, WhatsApp, alerts, admin, and security/RLS |
| [delivery-cases.md](./delivery-cases.md) | End-to-end delivery cases covering shipping rules, fulfillment lifecycle, tracking & invoices, WhatsApp delivery webhooks, and returns/refunds |
| [seo/README.md](./seo/README.md) | Plain-English SEO guide, 4-phase Amazon/Nykaa-level roadmap, technical setup reference, content playbook, and free Google tools checklist |

Start at the root [README.md](../README.md) for local setup, environment variables, and npm scripts.

> **Note on `docs/superpowers/`:** The files inside `docs/superpowers/` are historical design specs and implementation plans created during development. They do not always reflect the current codebase—use the docs listed above and the source code as the source of truth.
