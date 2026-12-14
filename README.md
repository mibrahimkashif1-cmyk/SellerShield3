# SellerShield — Business Protection & Profitability Intelligence Platform

A full-stack Data Science & business management web application built for small online fashion, clothing, hijab, and niqab sellers (Instagram, Facebook, Shopify, and WooCommerce).

## Core Questions Answered
1. **How much money am I actually making?** — Computes true net profit (`Selling Price - Product Cost - Packaging - Courier - Ad Spend - Return Losses`).
2. **Where am I losing money?** — Highlights SKU-level return losses, low-margin items, and excessive ad spend.
3. **What can I do to prevent future losses?** — Uses a decision-tree ensemble classifier to flag high-risk COD orders before dispatch and retrieves actionable playbooks via vector search.

## Six Integrated Modules
1. **Business Overview & Smart Alerts** (`/api/overview`)
2. **True Profit & Loss Calculator** (Interactive unit-economics waterfall)
3. **ML Order Cancellation & Return Risk Predictor** (`/api/predict`)
4. **Order Management & Status Impact Tracker** (`/api/orders`)
5. **Product & Inventory Management** (`/api/products`)
6. **RAG Playbooks, JWT Auth & Execution Traces** (`/api/rag`, `/api/auth`, `/api/traces`)
