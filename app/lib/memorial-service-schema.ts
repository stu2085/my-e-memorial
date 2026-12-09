const BASE_URL = "https://www.myememorial.com";

export function memorialServiceSchema(
  name: string,
  description: string,
  path: string,
  includeFreePlan: boolean
) {
  const url = `${BASE_URL}${path}`;

  const paidPlans = [
    { name: "Basic", price: 49.95 },
    { name: "Plus", price: 69.95 },
    { name: "Premium", price: 89.95 },
  ];

  const plans = includeFreePlan
    ? [{ name: "Free", price: 0 }, ...paidPlans]
    : paidPlans;

  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${url}#service`,
    name,
    serviceType: name,
    description,
    url,
    provider: {
      "@type": "Organization",
      "@id": `${BASE_URL}/#organization`,
      name: "MyEMemorial",
    },
    offers: plans.map((plan) => ({
      "@type": "Offer",
      name: `${name} - ${plan.name}`,
      price: plan.price,
      priceCurrency: "USD",
      description:
        plan.price === 0
          ? "Free plan"
          : "One-time payment. No recurring subscription fees.",
      url,
    })),
  };
}
