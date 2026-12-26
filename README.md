# CaterPro Server

Express API for CaterPro. The server connects to MongoDB before it starts listening for requests.

## Health routes

- `GET /api/health` reports whether the server process is running.
- `GET /api/ready` pings MongoDB and returns `200` only while the database is reachable. It returns `503` when MongoDB cannot be reached.

## Authentication setup

BetterAuth is mounted at `/api/auth` and stores users in the `user` MongoDB collection.

- Email/password: `/api/auth/sign-up/email` and `/api/auth/sign-in/email`
- Google sign-in: `/api/auth/sign-in/social`
- Session check: `/api/auth/get-session`
- Sign out: `/api/auth/sign-out`

New users receive the `customer` role. The `role` field is not accepted from signup input, so a new user cannot choose `manager` or `admin` during registration. Managers and admins must be assigned through the later Admin flow.

Set `BETTER_AUTH_SECRET` to a random value with at least 32 characters. For local development, `BETTER_AUTH_URL` can be `http://localhost:5000`. In production, set it to the deployed API's HTTPS origin. Set both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to enable Google sign-in; add this redirect URI to the Google OAuth client:

```text
<BETTER_AUTH_URL>/api/auth/callback/google
```

Copy `.env.example` to a local `.env` and put real values only in `.env`. Do not commit `.env` or paste its contents into chat.

## Protected API requests

After login, request a BetterAuth JWT with `GET /api/auth/token` while sending the BetterAuth session cookie. Send the returned token to protected server routes like this:

```text
Authorization: Bearer <token>
```

JWT tokens are checked by BetterAuth and expire after 15 minutes. The server reads the current role from the `user` collection for every protected request, so a role change takes effect without waiting for a token refresh.

Current role-check routes:

- `GET /api/customer/profile` — customer only
- `GET /api/manager/profile` — manager only
- `GET /api/admin/profile` — admin only
- `GET /api/customer/bookings/:id` — customer can read only their own booking
- `GET /api/manager/bookings/:id` — manager can read only their own booking

Missing or invalid tokens return `401`; a signed-in user with the wrong role gets `403`. Missing or unowned booking IDs return `404` so one user cannot discover another user's records. BetterAuth also manages its internal `session`, `account`, `verification`, and JWT `jwks` collections.

## Catering categories

- `GET /api/categories` returns active categories to visitors.
- Admin-only `GET /api/admin/categories` returns all categories, including inactive ones.
- Admin-only `POST /api/admin/categories` creates a category.
- Admin-only `PUT /api/admin/categories/:id` updates its name, slug, description, image URL, and icon.
- Admin-only `DELETE /api/admin/categories/:id` deactivates it; it does not delete package or booking history.
- Admin-only `PATCH /api/admin/categories/:id/activate` reactivates it.

Category slugs are generated from the name unless a slug is supplied. Duplicate slugs return `409`. Package create/update accepts only active categories.

## Manager packages

All routes below require a valid Manager JWT. A Manager can only access packages whose `managerId` matches their own account.

- `GET /api/manager/packages` lists the Manager's packages.
- `POST /api/manager/packages` creates a package with its menu items embedded in the same document.
- `GET /api/manager/packages/:id` gets one of the Manager's packages.
- `PUT /api/manager/packages/:id` updates one of the Manager's active packages.
- `DELETE /api/manager/packages/:id` sets its status to `archived`; it does not remove the document.

Package create/update validates the name, description, image URL, positive per-person price, minimum guest count, and each menu item. It also checks that the selected category is active. The API calculates no booking totals here; those are calculated when a customer creates a booking.

## MongoDB collections

Use the names below consistently in server modules. BetterAuth uses the `user` collection by default; keep that name unchanged.

| Collection | Purpose |
| --- | --- |
| `user` | BetterAuth accounts, roles, customer profiles, and catering business profile fields |
| `categories` | Catering categories managed by Admin |
| `packages` | Catering packages and their included menu items |
| `bookings` | Customer event requests, event status, and fixed-price snapshots |
| `transactions` | Payment attempts, verified payments, and transaction IDs |
| `reviews` | Customer reviews for completed catering services |

## Document rules

### Package

Keep menu items inside the package document. There is no separate menu collection or menu-management route.

```js
{
  name: 'Example package',
  categoryId: 'category document id',
  pricePerPerson: 500,
  minimumGuests: 30,
  menuItems: [
    { name: 'Example dish', category: 'Main Course' }
  ]
}
```

### Booking price snapshot

When a booking is created, the server reads the package price from MongoDB and calculates the total. Save the package name, price per person, guest count, and total on the booking. Later package edits must not change an existing booking's historical amount.

```js
{
  packageId: 'package document id',
  packageName: 'Example package',
  pricePerPerson: 500,
  guestCount: 100,
  totalAmount: 50000
}
```

Do not accept `pricePerPerson` or `totalAmount` as trusted values from the browser.
