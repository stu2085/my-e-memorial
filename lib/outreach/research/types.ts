export type OrganizationType =
  | 'funeral_home'
  | 'hospice'
  | 'grief_support'
  | 'senior_living'
  | 'genealogy'
  | 'memorial_resource';

export interface DiscoveredOrganization {
  sourceId: string;
  organizationName: string;
  organizationType: OrganizationType;
  street: string | null;
  city: string | null;
  state: string;
  zip: string | null;
  phone: string | null;
  country: string;
  discoverySourceUrl: string;
  discoveryMethod: string;
}

export interface DiscoveryBatch {
  organizations: DiscoveredOrganization[];
  recordsExamined: number;
  recordsRejected: number;
  nextOffset: number | null;
}
