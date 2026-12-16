# Copper — E-Commerce Backend API & Live Demo

Full-featured RESTful E-Commerce Backend API (Assignment 2) built with **Node.js**, **Express**, **bcryptjs**, and **JWT**, bundled with an interactive **Copper Storefront, Admin Console, and API Explorer** live demo.

- **Live Demo:** https://copper-ecommerce-api.vercel.app
- **GitHub Repository:** https://github.com/Shivamkr2307/copper-ecommerce-api

## Features

- **Authentication & Role-Based Access Control (RBAC)**
  - Secure user registration & login (`bcryptjs` password hashing + `jsonwebtoken` Bearer tokens)
  - `customer` and `admin` roles enforced via `authenticate` and `authorize` middleware
- **Product Management**
  - Stores `name`, `description`, `price`, `category`, `stock`, `sku`, and `imageUrl`
  - Admin CRUD (`POST`, `PUT`, `PATCH`, `DELETE /api/products`)
  - Customer browsing with keyword search (`?search=`), category filter (`?category=`), price range (`?minPrice=&maxPrice=`), and sorting (`?sort=`)
- **Shopping Cart**
  - Add items, update quantities, remove items, and clear cart
  - Prevents adding quantities beyond available stock
  - **Server-side total calculation** (`price * quantity` computed dynamically from live product catalog)
- **Order Management & Inventory Control**
  - Checkout from cart (`POST /api/orders`) verifies stock availability for every item before confirming
  - Saves order items, quantities, server-computed `totalAmount`, `customerId`, and `status`
  - Atomically reduces product stock and clears the customer's cart
  - Customers view their own orders (`GET /api/orders/my-orders`)
  - Admins manage all orders and update fulfillment status (`Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`)
- **Storage & Deployment Ready**
  - Zero-config atomic JSON persistence locally (`./data/db.json`) and in serverless environments
  - Optional **PostgreSQL** support (`DATABASE_URL`) with SQL row locking (`FOR UPDATE`) and transactions

---

## Demo Credentials

| Role | Email | Password |
| --- | --- | --- |
| **Admin (Shashwat)** | `admin@copper.store` | `Admin@123` |
| **Customer (Priya)** | `customer@copper.store` | `Customer@123` |

---

## API Endpoints

### Authentication
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a customer account |
| `POST` | `/api/auth/login` | Public | Log in and receive a JWT |
| `GET` | `/api/auth/me` | Authenticated | Get current user profile |

### Products
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/products` | Public | List, search, and filter products (`?search=`, `?category=`, `?minPrice=`, `?maxPrice=`, `?sort=`) |
| `GET` | `/api/products/:id` | Public | Get single product details |
| `POST` | `/api/products` | Admin | Create a new product |
| `PUT` / `PATCH` | `/api/products/:id` | Admin | Update product details or stock |
| `DELETE` | `/api/products/:id` | Admin | Delete a product |

### Shopping Cart
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/cart` | Authenticated | View cart with server-calculated totals |
| `POST` | `/api/cart` | Authenticated | Add product to cart (`{ productId, quantity }`) |
| `PATCH` / `PUT` | `/api/cart/:productId` | Authenticated | Update item quantity (`{ quantity }`) |
| `DELETE` | `/api/cart/:productId` | Authenticated | Remove a specific item from cart |
| `DELETE` | `/api/cart` | Authenticated | Clear all items in cart |

### Orders & Admin
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/orders` | Authenticated | Place order from cart, verify & reduce stock |
| `GET` | `/api/orders/my-orders` | Authenticated | View authenticated customer's orders |
| `GET` | `/api/orders/:id` | Owner or Admin | View single order details |
| `GET` | `/api/orders` | Admin | List all orders (optional `?status=`) |
| `PATCH` | `/api/orders/:id/status` | Admin | Update status (`Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`) |
| `GET` | `/api/admin/dashboard` | Admin | Summary KPIs, recent orders, low-stock alerts |

---

## Local Setup & Testing

```bash
# Install dependencies
npm install

# Run in development mode (auto-reloads)
npm run dev

# Or start production server
npm start

# Run automated integration test suite (17 tests)
npm test
```

Open `http://localhost:3000` in your browser for the interactive Copper Storefront, Admin Console, and REST API Explorer.
