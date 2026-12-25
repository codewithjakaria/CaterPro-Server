# CaterPro Server

Express API for CaterPro. The server connects to MongoDB before it starts listening for requests.

## Health routes

- `GET /api/health` reports whether the server process is running.
- `GET /api/ready` pings MongoDB and returns `200` only while the database is reachable. It returns `503` when MongoDB cannot be reached.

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
