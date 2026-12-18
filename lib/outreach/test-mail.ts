// Personal test addresses are production-only, non-public configuration.
// The API accepts only a provider key, never an arbitrary destination or body.
export function testRecipients(env = process.env) {
  const values = [
    { key: "gmail", address: env.OUTREACH_TEST_GMAIL_ADDRESS?.trim().toLowerCase(), domain: "gmail.com" },
    { key: "hotmail", address: env.OUTREACH_TEST_HOTMAIL_ADDRESS?.trim().toLowerCase(), domain: "hotmail.com" },
  ];
  if (env.VERCEL_ENV !== "production" || !values.every(
    ({ address, domain }) => address && /^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(address)
      && address.split("@")[1] === domain && address.length <= 254
  )) return [];
  return values.map(({ key, address }) => ({ key, address: address! }));
}

export const TEST_SUBJECT = "MyEMemorial delivery test — A memorial resource for families";
export const TEST_BODY = "Hi Mike,\n\nMyEMemorial gives families a place to preserve stories, photos, and memories of someone they love. You can learn more at https://www.myememorial.com.\n\nThis is an internal delivery test. No action is required.\n\nWarm regards,\nMike Stum\nMyEMemorial";
