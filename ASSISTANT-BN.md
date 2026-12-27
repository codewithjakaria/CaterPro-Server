# ধাপ ১৩ — CaterPro Assistant

## Environment

Backend-এর `.env` এবং deployment-এর environment variables-এ দিন

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

আসল key GitHub-এ দেবেন না। `.env.example`-এ শুধু variable-এর নাম রাখা আছে।

## Thunder Client

Customer account দিয়ে আগে login করুন। তারপর

```text
POST http://localhost:5000/api/customer/assistant/recommendations
```

JSON body

```json
{
  "eventType": "Wedding",
  "guestCount": 100,
  "budget": 50000,
  "foodPreference": "Chicken, rice"
}
```

Budget পুরো অনুষ্ঠানের জন্য BDT-তে দিন। Response-এ `recommendations` তালিকায় `packageId`, `name`, `pricePerPerson`, `estimatedTotal` ও `currency` থাকবে।

## কীভাবে কাজ করে

- Published package, active category, minimum guest এবং budget মিলিয়ে সর্বোচ্চ ৪০টি candidate নেওয়া হয়।
- Gemini সেখান থেকে সর্বোচ্চ ৩টি ID বেছে নেয়।
- Response দেওয়ার আগে database থেকে package আবার পড়ে বর্তমান দাম ও status মিলিয়ে নেওয়া হয়।
- উপযুক্ত package না থাকলে খালি তালিকা ও কারণ আসে।
- Published status দিয়ে package পাওয়া যাচ্ছে কি না বোঝানো হয়। নির্দিষ্ট event date-এর availability calendar এখনো নেই।

## পরীক্ষা

`npm run check` এবং `node --test test/assistant.test.js` চালান। Unit test-এ Gemini-কে call করা হয় না। আসল recommendation দেখতে নিজের Gemini key দিয়ে API চালাতে হবে।
