# ধাপ ১২ — Dashboard analytics

Dashboard-এর হিসাব MongoDB aggregation দিয়ে করা হয়। Frontend-এ সব booking এনে যোগ করতে হয় না।

## API

- `GET /api/manager/dashboard` — নিজের booking count, status count, জনপ্রিয় ৫টি package, paid revenue এবং completed কিন্তু unpaid booking count।
- `GET /api/admin/dashboard` — সব user, customer, manager, package ও booking-এর মোট সংখ্যা, status count, revenue এবং completed কিন্তু unpaid booking count ও সর্বশেষ ২০টির সংক্ষিপ্ত তালিকা।
- `GET /api/customer/dashboard` — নিজের booking, booking status ও payment status-এর count।

সবগুলো response-এ `dashboard` object থাকে। কোনো record না থাকলে count ও revenue শূন্য এবং তালিকা খালি থাকবে।

## হিসাবের নিয়ম

- Revenue শুধু `status: paid` ও `currency: BDT` transaction থেকে আসে। বর্তমান payment flow provider verification শেষে transaction-কে paid করে।
- Monthly revenue-এর মাস `paidAt` থেকে Asia/Dhaka সময় অনুযায়ী ধরা হয়। সর্বশেষ ১২টি আয় থাকা মাস পুরোনো থেকে নতুন ক্রমে দেখানো হয়।
- Popular package সব booking request গুনে বের করা হয়। একই সংখ্যায় package ID দিয়ে ক্রম ঠিক করা হয়।
- Completed unpaid count-এ payment pending থাকলে ধরা হয় না।
- Admin-এর package count-এ archived package-ও থাকে।

## পরীক্ষা

`npm run check` দিয়ে JavaScript syntax পরীক্ষা করুন।

`node --test test/dashboard.test.js` দিয়ে query scope ও খালি ফলের test চালান।

আসল MongoDB aggregation sample দিয়ে মিলাতে একটি আলাদা test MongoDB ব্যবহার করুন। তার URI `TEST_MONGODB_URI` environment variable-এ দিয়ে একই test চালান। Test একটি নতুন random নামের database তৈরি করে এবং শেষে সেটি মুছে দেয়। Production database-এর URI ব্যবহার করবেন না।

Sample test-এ manager A-এর ৩টি booking, ১টি completed unpaid এবং ১০০ BDT revenue প্রত্যাশিত। সব manager মিলে revenue ৩৫০ BDT। Pending ও refunded transaction যোগ হয় না।
