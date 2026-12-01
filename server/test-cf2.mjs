import "dotenv/config";

const res = await fetch("https://api.cloudflare.com/client/v4/accounts", {
  headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` },
});
const data = await res.json();
console.log("status:", res.status);
console.log("accounts this token can see:", data.result?.map((a) => `${a.id}  (${a.name})`) ?? data.errors);
console.log("ID in your .env:          ", process.env.CLOUDFLARE_ACCOUNT_ID);