# CaterPro Server: ধাপে ধাপে কাজের পরিকল্পনা

এই document-এ assignment-এর server-side কাজ ছোট ছোট ধাপে সাজানো হয়েছে। একবারে একটি ধাপ করুন, ধাপের শেষে নিচের checklist মিলিয়ে নিন, তারপর নিজের Git account থেকে commit করুন। কোনো ধাপ অসম্পূর্ণ থাকলে পরের ধাপে যাওয়ার দরকার নেই।

## এখন পর্যন্ত করা কাজ

- Express server চালু করা।
- `GET /api/health` দিয়ে server status দেখানো।
- MongoDB connect ও ping সফল হলে server চালু করা।
- `GET /api/ready` দিয়ে MongoDB readiness দেখা।
- `.env` থেকে port ও frontend URL পড়া।
- CORS, 404 এবং shared error middleware যোগ করা।
- Collection names ও package/booking snapshot নিয়ম `README.md`-তে লেখা।
- BetterAuth email/password setup, optional Google provider, এবং default customer role।
- BetterAuth JWT, role middleware, এবং booking owner-check route যোগ করা।
- Public category list এবং Admin category CRUD/deactivation যোগ করা।
- Manager package CRUD, embedded menu items, validation এবং archive behavior যোগ করা।
- Public package search, category/price filter, sort, pagination এবং package detail-এর public business তথ্য যোগ করা।

- Customer booking create/list/detail/cancel route, price snapshot এবং server-side total হিসাব যোগ করা হয়েছে।
- Manager-এর own booking list/detail, accept/reject এবং validated event-status transition যোগ করা হয়েছে।

- SSLCommerz sandbox session, verified callback, transaction history এবং duplicate payment guard যোগ করা হয়েছে।

ধাপ ১ থেকে ১০-এর code যোগ করা হয়েছে। পরের কাজ হবে Profile ও Admin management।

## Server-এর কাজ কী

Server হবে website-এর নিয়ম ও data-এর দায়িত্বে। এটি:

- MongoDB-তে user, category, package, booking এবং payment-এর তথ্য রাখবে।
- BetterAuth দিয়ে signup/login চালাবে এবং request-এর পরিচয় যাচাই করবে।
- Customer, Catering Manager ও Admin-এর অনুমতি আলাদা রাখবে।
- Booking-এর total amount নিজে হিসাব করবে।
- Payment provider-এর response যাচাই করে তারপর payment সফল বলবে।
- Dashboard-এর data এবং AI assistant-এর package suggestion তৈরি করবে।

**Booking price নিয়ম:** package-এর fixed price × guest count। Customer-এর browser থেকে পাঠানো total amount বিশ্বাস করা যাবে না। Service `Completed` হওয়ার আগে payment শুরু হবে না। আলাদা দরকষাকষি, advance বা partial payment লাগবে না।

## সহজ folder structure

বর্তমান project-এ `src/config`, `src/controllers`, `src/middlewares` এবং `src/routes` ব্যবহার করা হয়েছে। নতুন feature-ও একই নিয়মে যোগ করুন:

```text
CaterPro-Server/
├── index.js
├── src/
│   ├── app.js
│   ├── config/
│   │   ├── env.js
│   │   └── database.js
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── category.controller.js
│   │   ├── package.controller.js
│   │   └── booking.controller.js
│   ├── middlewares/
│   │   ├── error-handler.middleware.js
│   │   ├── not-found.middleware.js
│   │   └── auth.middleware.js
│   ├── routes/
│   │   ├── auth.routes.js
│   │   ├── category.routes.js
│   │   ├── package.routes.js
│   │   └── booking.routes.js
│   └── utils/
│       └── validate-id.js
└── .env.example
```

সহজ নিয়ম: **route** URL নেয়, **controller** request-এর কাজ করে, **config** connection/settings রাখে, আর **middleware** request চলার আগে permission বা error দেখে। শুরুতে অপ্রয়োজনীয় service/model layer যোগ করার দরকার নেই। একই file বড় হয়ে গেলে পরে ভাগ করবেন।

## ধাপ ১: MongoDB connection

**কাজ:** `src/config/database.js` তৈরি করুন। `MongoClient` দিয়ে MongoDB-তে connect করুন, database-এ `ping` পাঠান, তারপর database object ফেরত দিন। `index.js`-এ database connection সফল হওয়ার পরেই Express server চালু করুন।

**Environment variables:** `MONGODB_URI`, `MONGODB_DB_NAME`। `.env.example`-এ নামগুলো লিখবেন, আসল credential লিখবেন না।

**শেষ হয়েছে যখন:** ভুল URI/password হলে server পরিষ্কার error দিয়ে বন্ধ হয়; সঠিক credential হলে server চালু হয়। Database connection না থাকলে API যেন ready দেখায় না।

**Commit message:** `feat: connect server to MongoDB`

## ধাপ ২: Database readiness ও collection ঠিক করা

**কাজ:** `/api/health` যেন server চলছে কি না জানায়। আলাদা `/api/ready` route database ping করে database-ও প্রস্তুত কি না জানাবে। Collection-এর নাম একইভাবে ব্যবহার করুন: `user`, `categories`, `packages`, `bookings`, `transactions`, `reviews`। BetterAuth-এর user collection-কে নিজের মতো rename করবেন না।

Package document-এ menu items package-এর ভেতরেই থাকবে। Booking document-এ package name, per-person price, guest count ও server-calculated total-এর snapshot রাখুন; package পরে edit হলেও পুরোনো booking-এর amount/history বদলাবে না।

**শেষ হয়েছে যখন:** health ও readiness route আলাদা status দেয় এবং collection-এর নামগুলো README/notes-এ নির্দিষ্ট আছে।

**Commit message:** `feat: add database readiness endpoint`

## ধাপ ৩: BetterAuth setup

**কাজ:** MongoDB adapter দিয়ে BetterAuth configure করুন। Email/password signup ও login এবং Google login যোগ করুন। BetterAuth route-গুলো `/api/auth`-এ mount করুন। Production-এর `BETTER_AUTH_SECRET` কমপক্ষে ৩২ random character হবে; `BETTER_AUTH_URL` হবে deployed server-এর URL।

নতুন signup-এর role হবে `customer`। Signup request থেকে `manager` বা `admin` role গ্রহণ করবেন না। Google signup-এর ক্ষেত্রেও default customer role নিশ্চিত করুন।

**শেষ হয়েছে যখন:** signup, login, logout কাজ করে; duplicate email ও ভুল password-এ error পাওয়া যায়; page refresh-এর পর session/token আবার পাওয়া যায়।

**Commit message:** `feat: configure BetterAuth with MongoDB`

## ধাপ ৪: JWT verify ও role middleware — Challenge 2

**কাজ:** BetterAuth JWT plugin চালু করুন। Protected API-তে `Authorization: Bearer <token>` নিন। Middleware-এ BetterAuth-এর verification method দিয়ে token verify করুন, token-এর subject দিয়ে user database থেকে আনুন, তারপর role attach করুন।

Role middleware-এ `customer`, `manager`, `admin` আলাদা করুন। Customer শুধু নিজের booking দেখবে; Manager শুধু নিজের package/booking পরিচালনা করবে। Frontend route hide করলেই security হয় না—backend ownership check অবশ্যই লাগবে।

**শেষ হয়েছে যখন:** token ছাড়া protected route 401 দেয়; role ভুল হলে 403 দেয়; অন্য user/manager-এর ID পাঠিয়েও data দেখা বা edit করা যায় না।

**Commit message:** `feat: verify BetterAuth JWT and roles`

## ধাপ ৫: Catering category module

**কাজ:** `GET /api/categories` active category দেখাবে। Admin-এর জন্য list/create/update/deactivate route দিন। Category-তে name, slug, description, image/icon থাকবে। ব্যবহৃত category hard delete না করে inactive করুন, যাতে পুরোনো package/booking নষ্ট না হয়। Duplicate slug আটকান।

**শেষ হয়েছে যখন:** public API active category দেয়, শুধু Admin category বদলাতে পারে, inactive category দিয়ে নতুন package তৈরি করা যায় না।

**Commit message:** `feat: add category management routes`

## ধাপ ৬: Manager package module

**কাজ:** Manager-এর নিজের package list/create/details/update/delete route তৈরি করুন। Package-এ name, description, category, image, price per person, minimum guest, menu items এবং extra information থাকবে। এক package-এর menu items একই package document-এ রাখুন।

Delete করলে document hard delete না করে `archived` status দিন। Price positive number, guest count valid integer, date/URL/text length—সব server-এ validate করুন। Package create/update-এ category active কি না যাচাই করুন।

**শেষ হয়েছে যখন:** Manager নিজের package CRUD করতে পারে, অন্য Manager-এর package পারে না, package archive করলে পুরোনো booking অক্ষত থাকে।

**Commit message:** `feat: add manager package CRUD`

## ধাপ ৭: Public package list ও search — Challenge 1

**কাজ:** `GET /api/packages`-এ backend query parameter নিন: `search`, `category`, `minPrice`, `maxPrice`, `sort`, `page`, `limit`। Search নামের মধ্যে হবে; sort হবে price low-to-high বা high-to-low; pagination-এ total count-ও দিন। `GET /api/packages/:id` package details ও manager/business information দেবে।

Query সরাসরি database-এ প্রয়োগ করবেন। সব package frontend-এ এনে সেখানে filter করলে challenge পূরণ হবে না। `limit`-এর সর্বোচ্চ সীমা রাখুন এবং invalid price/page/sort এ 400 দিন।

**শেষ হয়েছে যখন:** API response-এ শুধু চাওয়া page-এর ফল আসে; filter, sort ও pagination একসঙ্গে ঠিক কাজ করে।

**Commit message:** `feat: add server-side package search and filters`

## ধাপ ৮: Customer booking request

**কাজ:** Customer booking request-এ package ID, event type, event date, location, guest count, special instruction নিন। Backend database থেকে package price ও minimum guest যাচাই করবে এবং total amount হিসাব করবে। Booking-এর status শুরুতে `pending`, payment status `unpaid` হবে। Customer নিজের booking list/details পাবে এবং শুধু pending request cancel করতে পারবে।

Booking response-এ package/price snapshot রাখুন। Customer request body-তে `totalAmount`, `pricePerPerson`, `paymentStatus` পাঠালে সেগুলো ব্যবহার করবেন না।

**শেষ হয়েছে যখন:** invalid event date/guest count reject হয়; total database price থেকে হয়; Customer অন্যের booking access করতে পারে না।

**Commit message:** `feat: add customer booking requests`

## ধাপ ৯: Manager booking ও event progress

**কাজ:** Manager নিজের booking requests দেখতে, accept/reject করতে পারবে। Accepted booking-এ event status হবে `confirmed`; এরপর `preparation`, `in_progress`, `completed` ধাপে যাবে। Status transition validate করুন। Manager booking-এর price বদলাতে, quotation পাঠাতে বা paid mark করতে পারবে না।

**শেষ হয়েছে যখন:** অন্য Manager-এর booking change করা যায় না; invalid status transition reject হয়; Completed status এলেই customer payment option পেতে পারে।

**Commit message:** `feat: add manager booking workflow`

## ধাপ ১০: Payment integration

**কাজ:** Assignment-এর জন্য একটি provider বেছে নিন—Stripe অথবা SSLCommerz। Payment session server তৈরি করবে এবং amount হবে booking database-এ থাকা server-calculated amount। Payment কেবল booking `completed` ও unpaid হলে শুরু হবে।

Provider webhook/callback server-এ verify না করা পর্যন্ত `paid` করবেন না। Unique transaction ID রাখুন এবং একই booking-এর দ্বিতীয় successful payment আটকান। Status হিসেবে `pending`, `paid`, `failed`, `refunded` রাখুন। Customer ও Manager নিজের payment history দেখবে; Admin সব transaction দেখবে।

**শেষ হয়েছে যখন:** test/sandbox payment deployed server থেকে শুরু হয়, provider callback যাচাই হয়, duplicate callback নিরাপদে handle হয় এবং failed payment Paid হয় না।

**Commit message:** `feat: add verified post-service payments`

## ধাপ ১১: Profile ও Admin management

**কাজ:** Customer নিজের basic profile update করবে। Manager business name, description, phone, address, image update করবে। Admin customer/manager list, role approval/change, account active/inactive, all packages/bookings/transactions manage করবে। Admin role change route ছাড়া কেউ নিজের role বদলাতে পারবে না।

**শেষ হয়েছে যখন:** প্রত্যেক update authenticated user-এর অনুমতি ও ownership check করে; Admin route customer/manager access করতে পারে না।

**Commit message:** `feat: add profile and admin management APIs`

## ধাপ ১২: Dashboard aggregation — Challenge 3

**কাজ:** MongoDB aggregation pipeline দিয়ে server-side statistics দিন: Manager total bookings, monthly revenue, booking status counts, popular packages, Admin platform totals এবং completed-but-unpaid bookings। Customer overview-এর প্রয়োজনীয় count-ও backend থেকে দিতে পারেন।

সব booking frontend-এ এনে reduce/map দিয়ে totals বের করবেন না। Query-তে user/manager filter দিতে ভুলবেন না। Revenue calculation-এ কেবল verified paid transactions গণনা করুন।

**শেষ হয়েছে যখন:** sample records দিয়ে প্রতিটি aggregate result হাতে মিলিয়ে দেখা যায়; Manager result নিজের data-র মধ্যে সীমিত থাকে।

**Commit message:** `feat: add dashboard analytics aggregation`

## ধাপ ১৩: CaterPro Assistant API

**কাজ:** Gemini বা নির্বাচিত AI provider-এর key শুধু server environment-এ রাখুন। Customer event type, guest count, budget ও food preference পাঠালে server available package data খুঁজে AI prompt-এ দেবে। Assistant package/price/availability বানিয়ে বলতে পারবে না; বাস্তব package data না থাকলে সেটা পরিষ্কার বলবে।

**শেষ হয়েছে যখন:** API key response বা repository-তে নেই; provider error হলে readable error আসে; recommendation response-এ database package ID/name ও current price থাকে।

**Commit message:** `feat: add package-aware AI assistant`

## ধাপ ১৪: Validation, indexes ও production setup

**কাজ:** Database index দিন—email, category slug, package listing/filter fields, booking user/manager/status/date, transaction ID ও booking ID। Request limit, centralized errors, not-found response, JSON size limit, CORS allowlist এবং safe logs দেখে নিন। Server error response-এ stack বা secret পাঠাবেন না।

Production environment-এ অন্তত এগুলো host-এ set করুন:

- `NODE_ENV=production`, `PORT` (host দিলে সেই value ব্যবহার করুন)
- `FRONTEND_URL` (live client origin)
- `MONGODB_URI`, `MONGODB_DB_NAME`
- `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
- Google OAuth credentials, যদি Google login চালু থাকে
- নির্বাচিত payment provider-এর secret/webhook key
- `GEMINI_API_KEY`, যদি AI feature চালু থাকে

`FRONTEND_URL` ও `BETTER_AUTH_URL` production-এ live URL হবে। `.env` git-এ যোগ করবেন না; `.env.example`-এ শুধু variable name/sample রাখুন।

**শেষ হয়েছে যখন:** server deploy log-এ MongoDB ready হয়; health route 200 দেয়; readiness route DB down হলে ready বলে না; live frontend origin থেকে auth/API চলে।

**Commit message:** `chore: prepare server for production deployment`

## ধাপ ১৫: শেষ deployment checklist ও README

- [ ] `npm start` production start command হিসেবে কাজ করে।
- [ ] `GET /api/health` live URL-এ 200 দেয়।
- [ ] `GET /api/ready` database connection যাচাই করে।
- [ ] Client origin-এর CORS ঠিক আছে; অজানা origin allow হয় না।
- [ ] BetterAuth signup, login, refresh/session এবং logout live-এ চলে।
- [ ] Private API-তে token ও সঠিক role দরকার হয়।
- [ ] Search/filter/sort/pagination backend query-তে চলে।
- [ ] Booking total backend হিসাব করে; UI amount বদলালেও server তা নেয় না।
- [ ] Completed-এর আগে payment শুরু হয় না; callback/webhook verified হয়।
- [ ] Dashboard aggregation server-এ চলে; data ownership filter আছে।
- [ ] API error/404 message user-friendly, secrets/stack trace প্রকাশ করে না।
- [ ] Live URL-এর প্রতিটি API route deploy-এর পর refresh ও direct request-এ কাজ করে।
- [ ] README-তে purpose, API/base URL, environment variables, features এবং ব্যবহৃত npm packages আছে।
- [ ] Server repo-তে অন্তত ১২টি অর্থপূর্ণ commit আছে।

## কাজ ও commit করার নিয়ম

একবারে একটি ধাপ নিন। আগে ছোট code লিখুন, `npm run check` চালান, তারপর ওই ধাপের commit করুন। পরে manual smoke check হিসেবে চালু server-এর `/api/health` ও সংশ্লিষ্ট API দেখুন। Commit-এ একাধিক অসম্পর্কিত feature একসঙ্গে দেবেন না। উপরের commit message-গুলো suggestion; কাজের সঙ্গে মিলিয়ে ব্যবহার করবেন।

