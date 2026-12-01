import "dotenv/config";

const id = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
console.log("Account ID length:", id?.length, "(should be 32)");
console.log("Token length:", token?.length);

for (const [label, url] of [
  ["user-token check", "https://api.cloudflare.com/client/v4/user/tokens/verify"],
  ["account-token check", `https://api.cloudflare.com/client/v4/accounts/${id}/tokens/verify`],
]) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  console.log(label, res.status, (await res.text()).slice(0, 200));
}

const run = await fetch(
  `https://api.cloudflare.com/client/v4/accounts/${id}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
  {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "a red apple on a white table" }),
  }
);
console.log("image run", run.status, (await run.text()).slice(0, 300));