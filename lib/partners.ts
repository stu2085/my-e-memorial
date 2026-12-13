export const groups = {
  funeral_home: "Funeral homes",
  hospice: "Hospice care",
  grief_support: "Grief support",
  senior_living: "Senior living",
  genealogy: "Genealogy",
  memorial_resource: "Memorial resources",
};
export type Listing = {
  name: string;
  city: string;
  state: string;
  category: keyof typeof groups;
  website: string;
  description: string;
};
export type Partner = Listing & {
  id: string;
  published: boolean;
  version: string;
};
export function partnerWebsite(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname) &&
      u.href.length <= 2048
      ? u.href
      : "";
  } catch {
    return "";
  }
}
