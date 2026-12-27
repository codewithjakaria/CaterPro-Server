# ধাপ ১৪ — Database query indexes

Server চালু হলে database connection-এর পরে payment indexes এবং query indexes তৈরি হয়। একই index আগে থেকে থাকলে query index আবার তৈরি করা হয় না।

## কী যোগ হয়েছে

- User email ও category slug lookup
- Package status, category, price, date ও manager list
- Booking customer, manager, status, payment status ও date
- Transaction booking ID lookup

এই query indexes সাধারণ lookup-এর জন্য। Payment-এর unique indexes আলাদা ফাইলে আগের মতো আছে।

## Local ও deployed server

Local-এ `npm start` চালালে MongoDB-তে indexes তৈরি হবে। Deploy করলেও একই start command ব্যবহার করুন। প্রথমবার index তৈরি করতে সময় লাগতে পারে। Database account-এর index তৈরির অনুমতি থাকতে হবে।

## পরীক্ষা

```bash
npm run check
node --test test/query-indexes.test.js
```

Test-এ নকল database ব্যবহার করা হয়। আসল MongoDB-তে index তৈরি ও query চালানোর পরীক্ষা আলাদাভাবে বাকি আছে।
