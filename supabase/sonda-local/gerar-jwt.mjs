import { createHmac } from "node:crypto";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export function jwt(payload, segredo) {
  const cab = b64({ alg: "HS256", typ: "JWT" });
  const cor = b64({ ...payload, exp: Math.floor(Date.now() / 1000) + 3600 });
  const sig = createHmac("sha256", segredo)
    .update(`${cab}.${cor}`)
    .digest("base64url");
  return `${cab}.${cor}.${sig}`;
}
