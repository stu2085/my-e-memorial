import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: {
    absolute: "Best Memorial Websites to Honor a Loved One | MyEMemorial",
  },
  description:
    "Are you looking for the best memorial website to honor your loved one? Compare features, pricing and ways to preserve their life story with MyEMemorial.",
  keywords: [
    "online memorial pages",
    "best online memorial pages",
    "memorial pages",
    "online memorial page comparison",
    "create online memorial page",
    "best memorial websites",
    "best online memorial websites",
    "best memorial website",
    "online memorial website comparison",
    "memorial website comparison",
    "online memorials",
    "digital memorial websites",
    "memorial websites 2026",
    "CreateMemorial alternative",
    "Ever Loved alternative",
    "ForeverMissed alternative",
    "Keeper Memorials alternative",
  ],
  alternates: {
    canonical: "/best-memorial-websites",
  },
  openGraph: {
    title: "Best Memorial Websites 2026 | Honor Their Life",
    description:
      "Every loved one has a story worth remembering. Compare memorial websites and find a meaningful way to honor their life, preserve memories and share stories.",
    url: "/best-memorial-websites",
    type: "article",
  },
  twitter: {
    card: "summary_large_image",
    title: "Best Memorial Websites 2026 | Honor Their Life",
    description:
      "Every loved one has a story worth remembering. Explore memorial websites that help families honor a life and keep treasured memories close.",
  },
};

type ComparisonRow = {
  feature: string;
  myememorial: string;
  createMemorial: string;
  everLoved: string;
  foreverMissed: string;
  keeper: string;
  muchLoved: string;
  getMemorial: string;
  willowise: string;
};

const comparisonRows: ComparisonRow[] = [
  {
    feature: "Starting option",
    myememorial: "Free; featured photo + up to 5 gallery photos",
    createMemorial: "Free Basic; 5 photos",
    everLoved: "Free standard memorial",
    foreverMissed: "Free Basic; 5 photos",
    keeper: "Free Basic; plan card lists 1 memorial, FAQ lists 2",
    muchLoved: "Free tribute; 200 MB media storage",
    getMemorial: "Free memorial; up to 50 photos",
    willowise: "Free webpage; up to 50 photos; Pay It Forward monetization",
  },
  {
    feature: "Paid pricing",
    myememorial: "$49.95 / $69.95 / $89.95 one-time.\nNO SUBSCRIPTION REQUIRED.",
    createMemorial: "$199 one-time Premium; no subscription",
    everLoved: "$199.99 one-time Premium; no subscription",
    foreverMissed: "Premium requires monthly or annual subscription: $9.95/mo or $89.95/yr.\nLifetime: $159.95 one-time.",
    keeper: "$99 one-time Keeper Plus; no subscription",
    muchLoved: "No subscription charges; extra storage available for a small contribution",
    getMemorial: "Premium requires monthly or annual subscription: $4.99/mo or $39.99/yr.\nLifetime: $89.99 one-time.",
    willowise: "$650 Premium website; optional $35/year custom URL and hosting renewal. $350 to remove free-page monetization.",
  },
  {
    feature: "Photo capacity",
    myememorial: "Featured photo + 5 Free gallery photos;\n50 Basic;\n150 Plus;\nunlimited Premium",
    createMemorial: "5 Free; unlimited photos require $199 Premium",
    everLoved: "5 main photos; unlimited additional photo posts in Memories",
    foreverMissed: "5 Free; unlimited photos require Premium or Lifetime",
    keeper: "Up to 5 photos or videos total Free; unlimited media requires $99 Plus",
    muchLoved: "200 MB shared across photos, audio and video; additional storage costs extra",
    getMemorial: "Up to 50 photos Free; unlimited photos require Premium",
    willowise: "Up to 50 Free; up to 200 with $650 Premium",
  },
  {
    feature: "Direct camera recording",
    myememorial: "Built-in recording from desktop, laptop or phone camera",
    createMemorial: "Built-in direct camera recording: Not listed",
    everLoved: "Built-in direct camera recording: Not listed",
    foreverMissed: "Built-in direct camera recording: Not listed",
    keeper: "Built-in direct camera recording: Not listed",
    muchLoved: "Built-in camera recording: Not listed",
    getMemorial: "Built-in camera recording: Not listed",
    willowise: "Self-service direct camera recording: Not listed",
  },
  {
    feature: "Video",
    myememorial: "Video Memories: 15 / 30 / 60 minutes on paid plans.\nNo set limit on number of videos; total video minutes apply.",
    createMemorial: "Not offered on Free; unlimited videos require $199 Premium",
    everLoved: "Visitors can contribute videos to Memories; dedicated total-minute allowance not listed",
    foreverMissed: "Music and video galleries require Premium or Lifetime",
    keeper: "Free: up to 5 photos or videos combined; unlimited uploads require $99 Plus",
    muchLoved: "Video clips supported within shared 200 MB Free allowance; extra storage costs extra",
    getMemorial: "Not offered on Free; Premium includes unlimited videos (up to 5 minutes each)",
    willowise: "Custom embedded multimedia, including videos, on Premium",
  },
  {
    feature: "Music / audio",
    myememorial: "Favorite music included on paid plans",
    createMemorial: "Not offered on Free; unlimited audio requires $199 Premium",
    everLoved: "Dedicated music feature: Not listed",
    foreverMissed: "Music gallery and background playlist require Premium or Lifetime",
    keeper: "Music in Tribute Videos; standalone favorite-music section not listed",
    muchLoved: "Music supported within shared 200 MB Free allowance",
    getMemorial: "Background music requires Premium; not included in Free",
    willowise: "Custom playlist embeds on Premium",
  },
  {
    feature: "Family & friend contributions",
    myememorial: "Written stories, photos & videos",
    createMemorial: "Tributes on Free; advanced collaboration and roles on Premium",
    everLoved: "Photos, stories, condolences & videos",
    foreverMissed: "Collaborator roles and permissions on paid plans",
    keeper: "Guestbook and invited contributors; unlimited administrators with Plus",
    muchLoved: "Family and friends can contribute memories and media; contributors register",
    getMemorial: "Free guestbook tributes; invited co-managers can add photos and stories",
    willowise: "Live guest book with guest-uploaded photos",
  },
  {
    feature: "Contribution approval / moderation",
    myememorial: "Shared Memories Approval before public display",
    createMemorial: "Role-based posting permissions; pre-publication approval not listed",
    everLoved: "Control who may post requires $199.99 Premium; pre-publication approval not listed",
    foreverMissed: "Role-based permissions on paid plans; pre-publication approval not listed",
    keeper: "Optional pre-publication approval for tributes, photos and videos",
    muchLoved: "Optional review of contributions before publishing",
    getMemorial: "Co-manager and guestbook controls; universal pre-publication approval not listed",
    willowise: "Moderation included in virtual service/reception plans",
  },
  {
    feature: "Create while the person is living",
    myememorial: "Yes — Living MyEMemorial",
    createMemorial: "Not advertised as a pre-need memorial feature",
    everLoved: "Not advertised as a pre-need memorial feature",
    foreverMissed: "Not advertised as a pre-need memorial feature",
    keeper: "Yes — Living Memorial",
    muchLoved: "Pre-need memorial option: Not listed",
    getMemorial: "Pre-need memorial option: Not listed",
    willowise: "Pre-need memorial feature: Not listed",
  },
  {
    feature: "Future management / handoff",
    myememorial: "Designated Person can handle permitted after-death updates after independent death verification",
    createMemorial: "Legacy Contact & Handoff on Premium",
    everLoved: "Additional memorial co-managers",
    foreverMissed: "Customizable collaborator roles",
    keeper: "Multiple Keeper administrators",
    muchLoved: "Co-ownership through additional Tribute Guardians; dedicated after-death handoff not listed",
    getMemorial: "Invited co-managers; dedicated after-death handoff not listed",
    willowise: "Premium website is professionally managed by Willowise",
  },
  {
    feature: "Funeral / Celebration of Life presentation",
    myememorial: "Included with every paid plan\nOR\nPurchase separately for $29.95",
    createMemorial: "Slideshow export uses 300 credits; 3,000 included with $199 Premium",
    everLoved: "Funeral livestream tools; dedicated service presentation not listed",
    foreverMissed: "Music/video galleries; dedicated service presentation not listed",
    keeper: "Collaborative Tribute Video; separate dedicated service presentation not listed",
    muchLoved: "Dedicated funeral presentation: Not listed",
    getMemorial: "Dedicated funeral presentation: Not listed",
    willowise: "Professional slideshow in service plans; standalone production from $150",
  },
  {
    feature: "Schools & awards",
    myememorial: "Dedicated Schools & Awards section",
    createMemorial: "Life timeline available; dedicated Schools & Awards fields not listed",
    everLoved: "Schools can be included in the life timeline; dedicated awards field not listed",
    foreverMissed: "Can be included in the life story; dedicated Schools & Awards fields not listed",
    keeper: "Milestones can be preserved; dedicated Schools & Awards fields not listed",
    muchLoved: "Life stories and timeline; dedicated Schools & Awards fields not listed",
    getMemorial: "Life story and milestones; dedicated Schools & Awards fields not listed",
    willowise: "Can be included in obituary/biography; no dedicated Schools & Awards fields listed",
  },
  {
    feature: "Newspaper articles",
    myememorial: "Dedicated Newspaper Articles section",
    createMemorial: "Dedicated newspaper-articles section: Not listed",
    everLoved: "Dedicated newspaper-articles section: Not listed",
    foreverMissed: "Dedicated newspaper-articles section: Not listed",
    keeper: "Dedicated newspaper-articles section: Not listed",
    muchLoved: "Dedicated newspaper-articles section: Not listed",
    getMemorial: "Dedicated newspaper-articles section: Not listed",
    willowise: "Links can be included in biography content; no dedicated newspaper-articles section listed",
  },
  {
    feature: "Family tree / family history",
    myememorial: "Dedicated Family History section",
    createMemorial: "Family can be described in biography/timeline; no dedicated family tree listed",
    everLoved: "Family of the departed can be listed; no dedicated family-tree builder listed",
    foreverMissed: "Family can be included in the life story; no dedicated family-tree builder listed",
    keeper: "Customizable family tree and Loved Ones relationships",
    muchLoved: "Life stories and timeline; dedicated family history fields not listed",
    getMemorial: "Life story and milestones; dedicated family history fields not listed",
    willowise: "Family can be included in obituary/biography; no dedicated family-tree builder listed",
  },
  {
    feature: "Places lived",
    myememorial: "Dedicated Places Lived section",
    createMemorial: "Locations can be included in the life timeline; no dedicated Places Lived section listed",
    everLoved: "Timeline events can include locations; no dedicated Places Lived section listed",
    foreverMissed: "Can be included in the life story; no dedicated Places Lived section listed",
    keeper: "Life story and milestones can include locations; no dedicated Places Lived section listed",
    muchLoved: "Timeline entries; dedicated Places Lived fields not listed",
    getMemorial: "Life milestones; dedicated Places Lived fields not listed",
    willowise: "Can be included in obituary/biography; no dedicated Places Lived section listed",
  },
  {
    feature: "Places worked",
    myememorial: "Dedicated Places Worked section",
    createMemorial: "Work can be included in the life timeline/biography; no dedicated Places Worked section listed",
    everLoved: "Work milestones can be included in the timeline; no dedicated Places Worked section listed",
    foreverMissed: "Can be included in the life story; no dedicated Places Worked section listed",
    keeper: "Life story and milestones can include work; no dedicated Places Worked section listed",
    muchLoved: "Timeline entries; dedicated Places Worked fields not listed",
    getMemorial: "Life milestones; dedicated Places Worked fields not listed",
    willowise: "Can be included in obituary/biography; no dedicated Places Worked section listed",
  },
  {
    feature: "Social media links",
    myememorial: "Dedicated Social Media Links section",
    createMemorial: "Dedicated social-media-profile section: Not listed",
    everLoved: "Memorial can be shared through social media; dedicated profile-links section not listed",
    foreverMissed: "Social sharing available; dedicated profile-links section not listed",
    keeper: "Dedicated social-media-profile section: Not listed",
    muchLoved: "Social sharing available; dedicated social profile links not listed",
    getMemorial: "Social sharing available; dedicated social profile links not listed",
    willowise: "Obituary/biography can include links to online destinations",
  },
  {
    feature: "Final resting place / gravesite map",
    myememorial: "Dedicated Final Resting Place section with gravesite location map",
    createMemorial: "Dedicated final-resting-place map: Not listed",
    everLoved: "Final resting place can be listed; examples include a named location/address",
    foreverMissed: "Dedicated gravesite map: Not listed",
    keeper: "Resting-place pin, map directions and headstone/scattering-location photo",
    muchLoved: "Funeral details available; dedicated gravesite location map not listed",
    getMemorial: "Dedicated gravesite location map: Not listed",
    willowise: "Service locations can be listed; dedicated final-resting-place map not listed",
  },
  {
    feature: "Privacy / access controls",
    myememorial: "Password-protected owner account. Owner controls published content and approves contributions. Published memorials are public.",
    createMemorial: "Public/private settings; advanced invite controls with Premium",
    everLoved: "Password-protected visitor access and posting restrictions require $199.99 Premium",
    foreverMissed: "Advanced privacy and role permissions on paid plans",
    keeper: "Private, family-only, invitation-only and password options",
    muchLoved: "Password-protected account; visitor access settings and optional review of contributions",
    getMemorial: "Public, password-protected or private memorial viewing; invited co-managers",
    willowise: "Professional management and event-access controls; free-page access controls not listed",
  },
  {
    feature: "QR connection",
    myememorial: "Shareable QR code available",
    createMemorial: "Core QR feature: Not listed",
    everLoved: "Core QR feature: Not listed",
    foreverMissed: "Core QR feature: Not listed",
    keeper: "QR memorial products are available",
    muchLoved: "Shareable QR code included",
    getMemorial: "Free downloadable memorial QR code",
    willowise: "Core QR feature: Not listed",
  },
];


type CompetitorKey =
  | "createMemorial"
  | "everLoved"
  | "foreverMissed"
  | "keeper"
  | "muchLoved"
  | "getMemorial"
  | "willowise";

type MatchStatus = "match" | "partial" | "none";

const competitorKeys: CompetitorKey[] = [
  "createMemorial",
  "everLoved",
  "foreverMissed",
  "keeper",
  "muchLoved",
  "getMemorial",
  "willowise",
];

const comparisonStatuses: Record<
  string,
  Record<CompetitorKey, MatchStatus>
> = {
  "Starting option": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    muchLoved: "match",
    getMemorial: "match",
    willowise: "match",
  },
  "Paid pricing": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    muchLoved: "partial",
    getMemorial: "match",
    willowise: "partial",
  },
  "Photo capacity": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    muchLoved: "partial",
    getMemorial: "match",
    willowise: "match",
  },
  "Direct camera recording": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "none",
    muchLoved: "none",
    getMemorial: "none",
    willowise: "none",
  },
  "Video": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    muchLoved: "partial",
    getMemorial: "match",
    willowise: "partial",
  },
  "Music / audio": {
    createMemorial: "match",
    everLoved: "none",
    foreverMissed: "match",
    keeper: "partial",
    muchLoved: "match",
    getMemorial: "match",
    willowise: "partial",
  },
  "Family & friend contributions": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    muchLoved: "match",
    getMemorial: "match",
    willowise: "partial",
  },
  "Contribution approval / moderation": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "match",
    muchLoved: "match",
    getMemorial: "partial",
    willowise: "partial",
  },
  "Create while the person is living": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "match",
    muchLoved: "none",
    getMemorial: "none",
    willowise: "none",
  },
  "Future management / handoff": {
    createMemorial: "match",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    muchLoved: "partial",
    getMemorial: "partial",
    willowise: "partial",
  },
  "Funeral / Celebration of Life presentation": {
    createMemorial: "match",
    everLoved: "none",
    foreverMissed: "partial",
    keeper: "partial",
    muchLoved: "none",
    getMemorial: "none",
    willowise: "match",
  },
  "Schools & awards": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    muchLoved: "partial",
    getMemorial: "partial",
    willowise: "partial",
  },
  "Newspaper articles": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "none",
    muchLoved: "none",
    getMemorial: "none",
    willowise: "partial",
  },
  "Family tree / family history": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "match",
    muchLoved: "partial",
    getMemorial: "partial",
    willowise: "partial",
  },
  "Places lived": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    muchLoved: "partial",
    getMemorial: "partial",
    willowise: "partial",
  },
  "Places worked": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    muchLoved: "partial",
    getMemorial: "partial",
    willowise: "partial",
  },
  "Social media links": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "none",
    muchLoved: "partial",
    getMemorial: "partial",
    willowise: "partial",
  },
  "Final resting place / gravesite map": {
    createMemorial: "none",
    everLoved: "partial",
    foreverMissed: "none",
    keeper: "match",
    muchLoved: "partial",
    getMemorial: "none",
    willowise: "partial",
  },
  "Privacy / access controls": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    muchLoved: "match",
    getMemorial: "match",
    willowise: "partial",
  },
  "QR connection": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "match",
    muchLoved: "match",
    getMemorial: "match",
    willowise: "none",
  },
};

function comparableCount(row: ComparisonRow) {
  const statuses = comparisonStatuses[row.feature];

  return competitorKeys.filter((key) => statuses[key] === "match").length;
}

const sortedComparisonRows = [...comparisonRows].sort(
  (a, b) => comparableCount(b) - comparableCount(a)
);

const statusCellClasses: Record<MatchStatus, string> = {
  match: "bg-emerald-50 border-emerald-200",
  partial: "bg-amber-50 border-amber-200",
  none: "bg-stone-100 border-stone-200",
};

const statusBadgeClasses: Record<MatchStatus, string> = {
  match: "border-emerald-300 bg-emerald-100 text-emerald-900",
  partial: "border-amber-300 bg-amber-100 text-amber-900",
  none: "border-stone-300 bg-stone-200 text-stone-700",
};

const statusLabels: Record<MatchStatus, string> = {
  match: "Offered",
  partial: "Limited / different",
  none: "Not listed",
};

function MatchBadge({ status }: { status: MatchStatus }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-1 text-xs font-bold leading-none ${statusBadgeClasses[status]}`}
    >
      {statusLabels[status]}
    </span>
  );
}

const services = [
  {
    name: "MyEMemorial",
    bestFor: "Best for preserving the complete story of a life",
    body:
      "MyEMemorial combines a guided life-story structure with photos, Video Memories, favorite music, family history, places lived and worked, schools and awards, newspaper articles, social media links, obituary information, final resting place details and a gravesite map, and family contributions. It also offers Living MyEMemorials so a person can preserve their own story while living, including recording Video Memories directly through the built-in camera system on a desktop, laptop, or phone.",
    pricing:
      "Free to start. Basic is $49.95, Plus is $69.95, and Premium is $89.95. Paid plans are one-time purchases with no recurring subscription fee.",
    standout:
      "Every paid plan includes the Celebration of Life Presentation at no additional charge. Living MyEMemorials can also use a Designated Person process for permitted after-death updates after independent death verification.",
    href: "/memorials",
    internal: true,
  },
  {
    name: "CreateMemorial",
    bestFor: "Strong for privacy controls and funeral slideshow tools",
    body:
      "CreateMemorial offers a free memorial with up to five photos and a $199 Premium upgrade with unlimited photos, videos, audio, advanced privacy controls, and legacy handoff.",
    pricing: "Free Basic plan; $199 one-time Premium.",
    standout:
      "Its Premium plan includes 3,000 tool credits that can be used for obituary exports and 1080p funeral slideshow exports.",
    href: "https://creatememorial.com/pricing",
  },
  {
    name: "Ever Loved",
    bestFor: "Strong for funeral logistics, fundraising and community participation",
    body:
      "Ever Loved combines memorial pages with funeral details, RSVPs, livestream information, fundraising, photos, stories, condolences, and memorial co-managers.",
    pricing:
      "Standard memorial websites are free. Premium is a $199.99 one-time upgrade.",
    standout:
      "The service is especially useful when a family wants memorial content and funeral-related logistics in the same place.",
    href: "https://everloved.com/online-memorials/",
  },
  {
    name: "ForeverMissed",
    bestFor: "Strong for traditional memorials, themes and multimedia",
    body:
      "ForeverMissed offers biographies, stories, photo galleries, music and video galleries, background music, collaborators, privacy controls, and more than 100 themes.",
    pricing:
      "Free Basic; $9.95 monthly; $89.95 yearly; or $159.95 Lifetime.",
    standout:
      "Its Lifetime plan is a one-time payment and its paid plans include unlimited photo storage plus music and video features.",
    href: "https://www.forevermissed.com/ourplans",
  },
  {
    name: "Keeper",
    bestFor: "Strong for living memorials, family relationships and collaborative management",
    body:
      "Keeper supports memorials for people who have passed as well as Living Memorial pages. It offers photos, videos, Stories, family relationships, tributes, privacy controls, multiple administrators, and Tribute Videos.",
    pricing: "Free Basic includes up to five photos or videos combined; Keeper Plus is $99 one-time and includes unlimited media. The provider lists conflicting free memorial-page counts (one in the plan card and two in the FAQ).",
    standout:
      "Keeper is one of the competitors in this comparison that clearly offers a memorial created while a person is living.",
    href: "https://www.mykeeper.com/pricing",
  },
  {
    name: "MuchLoved",
    bestFor: "Free memorials with UK charity fundraising",
    body:
      "MuchLoved is a UK-based social enterprise providing free tribute pages with life stories, photographs, music, videos, virtual candles, shared guardianship, and options to approve contributions before publishing.",
    pricing:
      "Free tribute with 200 MB of shared media space. No subscription is required; additional storage has a small charge.",
    standout:
      "Its charitable giving tools may suit families supporting a UK charity. Families planning to upload extensive video or music should consider the storage allowance.",
    href: "https://www.muchloved.com/gateway/tributes-are-free/",
  },
  {
    name: "GetMemorial",
    bestFor: "Mobile-friendly memorials and generous free photo capacity",
    body:
      "GetMemorial provides web, iPhone, and Android memorials with life stories, photographs, guestbook tributes, privacy settings, and invited family co-managers. Free memorials support up to 50 photographs; video and background music require Premium.",
    pricing:
      "Free plan; Premium requires a monthly or annual subscription ($4.99/month or $39.99/year), or choose the $89.99 one-time Lifetime plan for one memorial.",
    standout:
      "Premium includes unlimited photos and videos up to five minutes each. Its free plan and paid lifetime option differ from MyEMemorial's guided life-history sections and included Celebration of Life Presentation.",
    href: "https://www.getmemorial.com/pricing",
  },
  {
    name: "Willowise",
    bestFor: "Best for professionally managed virtual services",
    body:
      "Willowise combines professionally designed memorial websites with optional hosted virtual memorial services and receptions. Its service packages can include slideshows, registration, recorded events, moderation and professional video editing.",
    pricing:
      "Free webpage; $650 Premium Memorial Website. The custom URL and hosting renewal is optional at $35/year. Removing Pay It Forward monetization from the free page costs $350.",
    standout:
      "Its free self-service webpage offers up to 50 photos; the professionally built Premium website supports up to 200 photos and additional multimedia.",
    href: "https://willowise.com/pricing/",
  },
];

const faqItems = [
  {
    question: "What is an online memorial page?",
    answer:
      "An online memorial page is a dedicated webpage where family and friends can preserve and share a person’s life story, photos, videos, music, obituary information, tributes, and other memories. Depending on the service, one memorial page may also include multiple sections and interactive features, making it function much like a complete memorial website.",
  },
  {
    question: "Are online memorial pages and memorial websites the same thing?",
    answer:
      "The terms are often used interchangeably. An online memorial page may refer to a single tribute page, while a memorial website may contain several sections for a life story, photos, Video Memories, family history, music, obituary information, and contributions from family and friends. This comparison includes services commonly described by either term.",
  },
  {
    question: "What is the best memorial website in 2026?",
    answer:
      "There is no single best memorial website for every family. MyEMemorial is especially strong for families who want a structured, comprehensive life story with photos, Video Memories, favorite music, family history, family contributions, one-time paid pricing, and a Celebration of Life Presentation included with every paid plan. Other services may be better suited to fundraising, a large free photo gallery, charitable donations, or a professionally managed virtual service.",
  },
  {
    question: "Which memorial websites offer a free option?",
    excludeFromSnippet: true,
    answer:
      "All eight providers in this comparison advertise a free starting option. Photo, video, storage, privacy, and other feature limits differ by provider.",
  },
  {
    question: "Which memorial websites have one-time paid plans?",
    excludeFromSnippet: true,
    answer:
      "MyEMemorial, CreateMemorial, Ever Loved, ForeverMissed, Keeper, and GetMemorial offer one-time paid upgrades. ForeverMissed and GetMemorial also offer monthly or annual subscriptions. MuchLoved does not require a subscription, and Willowise offers a one-time Premium website with an optional annual custom-domain renewal.",
  },
  {
    question: "Which memorial websites can be created while someone is still living?",
    answer:
      "MyEMemorial and Keeper both clearly advertise options that can be created while the person is living. MyEMemorial calls this a Living MyEMemorial and includes a Designated Person process for permitted after-death updates after independent death verification.",
  },
  {
    question: "Does MyEMemorial include a Celebration of Life Presentation?",
    answer:
      "Yes. MyEMemorial Basic, Plus, and Premium plans include the Celebration of Life Presentation at no additional charge. It can use approved photos, captions, Video Memories, and favorite music already preserved in the MyEMemorial. The presentation also comes with a temporary viewing link that can be provided to a funeral home or used at a Celebration of Life event.",
  },
  {
    question: "Can I purchase a Celebration of Life Presentation?",
    answer:
      "Yes. If you only need a Celebration of Life Presentation, you can purchase it separately for $29.95. Every paid MyEMemorial plan from $49.95 includes a presentation at no additional charge, along with an online place to preserve your loved one’s life story and memories.",
  },
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqItems.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

const breadcrumbJsonLd = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: "https://www.myememorial.com/",
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Best Online Memorial Pages & Websites",
      item: "https://www.myememorial.com/best-memorial-websites",
    },
  ],
};

const articleJsonLd = {
  "@context": "https://schema.org",
  "@type": "Article",
  headline: "Best Memorial Websites in 2026: Side-by-Side Comparison",
  description:
    "Every loved one has a story worth remembering. A comparison of memorial websites, with pricing, photos, video, family contributions, privacy and living memorial options.",
  keywords: [
    "online memorial pages",
    "best online memorial pages",
    "best memorial websites",
    "online memorial website comparison",
  ],
  datePublished: "2026-09-09",
  dateModified: "2026-12-28",
  author: {
    "@type": "Organization",
    "@id": "https://www.myememorial.com/#organization",
    name: "MyEMemorial",
    url: "https://www.myememorial.com",
  },
  publisher: {
    "@type": "Organization",
    "@id": "https://www.myememorial.com/#organization",
    name: "MyEMemorial",
    url: "https://www.myememorial.com",
    logo: {
      "@type": "ImageObject",
      url: "https://www.myememorial.com/myememorial-logo.png",
    },
  },
  mainEntityOfPage: {
    "@type": "WebPage",
    "@id": "https://www.myememorial.com/best-memorial-websites",
  },
};

const itemListJsonLd = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  name: "Online memorial pages and memorial websites compared in 2026",
  itemListElement: services.map((service, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: service.name,
  })),
};

export default function BestMemorialWebsitesPage() {
  return (
    <main className="min-h-screen bg-[#f7f3ec]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <section className="px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-[2rem] bg-blue-950 px-6 py-7 text-center text-white shadow-sm md:px-10 md:py-9">
            <p className="text-base font-bold uppercase tracking-[0.18em] text-amber-300">
              2026 Online Memorial Page & Website Comparison
            </p>

            <h1 className="mx-auto mt-3 max-w-5xl text-4xl font-bold leading-tight md:text-5xl">
              <span className="block">Best Memorial Websites in 2026</span>
              <span className="block">Side-by-Side Comparison</span>
            </h1>

            <p className="mx-auto mt-5 max-w-4xl text-xl font-semibold leading-8 text-amber-200">
              Are you looking for the best memorial website to honor your loved one?
              Compare free options, pricing, features and ways family and friends
              can contribute. MyEMemorial paid plans start at $49.95 with a
              one-time payment and no subscription required. Every paid plan includes a Celebration of Life Presentation.
            </p>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
              <Link href="/create?mode=memorial&plan=free" className="inline-flex min-h-[52px] w-full max-w-[290px] items-center justify-center rounded-full bg-amber-400 px-5 text-center text-base font-bold text-stone-900 hover:bg-amber-300">
                Start a Free Memorial
              </Link>
              <Link href="/memorials#paid-plans" className="inline-flex min-h-[52px] w-full max-w-[290px] items-center justify-center rounded-full border border-white bg-white px-5 text-center text-base font-bold text-blue-950 hover:bg-stone-100">
                View Paid Plans &amp; Pricing
              </Link>
              <Link href="/memorial/daniel-james-whitmore" className="inline-flex min-h-[52px] w-full max-w-[290px] items-center justify-center rounded-full border border-white bg-white px-5 text-center text-base font-bold text-blue-950 hover:bg-stone-100">
                View a Sample Memorial
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 pb-12 md:px-8 md:pb-16">
        <div className="mx-auto max-w-6xl space-y-4 md:space-y-6">
          <section
            id="full-comparison"
            className="relative left-1/2 w-[calc(100vw-1rem)] max-w-[1690px] -translate-x-1/2 scroll-mt-6 rounded-[2rem] bg-white p-6 shadow-sm md:p-9"
          >
            <div className="max-w-4xl">
              <h2 className="text-3xl font-bold text-stone-900">
                Online Memorial Website Feature Comparison
              </h2>
              <p className="mt-4 text-lg leading-8 text-stone-700">
                Compare MyEMemorial and seven other providers. Scroll sideways on smaller screens.
              </p>
            </div>

            <div className="mt-6 rounded-2xl border border-stone-200 bg-stone-50 p-4">
              <p className="text-base font-bold text-stone-900">
                Comparison Color Key
              </p>
              <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold text-stone-800">
                <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-2">
                  <span className="h-4 w-4 rounded border border-blue-300 bg-blue-100" aria-hidden="true" />
                  Blue — MyEMemorial
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <span className="h-4 w-4 rounded border border-emerald-300 bg-emerald-100" aria-hidden="true" />
                  Green — Offered
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-2">
                  <span className="h-4 w-4 rounded border border-amber-300 bg-amber-100" aria-hidden="true" />
                  Amber — Limited or different
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-stone-100 px-3 py-2">
                  <span className="h-4 w-4 rounded border border-stone-400 bg-stone-200" aria-hidden="true" />
                  Gray — Not listed
                </span>
              </div>
              <p className="mt-3 text-sm leading-6 text-stone-600">
                Cells show plan restrictions and fees. “Not listed” means the feature was not documented on the provider’s public pages; “not offered” means the provider confirms it is unavailable.
              </p>
            </div>

            <div
              className="mt-5 overflow-x-auto rounded-2xl border border-stone-200"
              tabIndex={0}
              aria-label="Scrollable memorial website comparison table"
            >
              <table className="min-w-[1575px] border-collapse text-left text-base leading-6">
                <thead>
                  <tr className="bg-stone-100">
                    <th
                      scope="col"
                      className="sticky left-0 z-20 w-[175px] border-b border-r border-stone-200 bg-stone-100 px-4 py-4 font-bold text-stone-900"
                    >
                      Feature
                    </th>
                    <th
                      scope="col"
                      className="w-[215px] border-b border-r border-blue-200 bg-blue-950 px-4 py-4 font-bold text-white"
                    >
                      MyEMemorial
                    </th>
                    <th scope="col" className="w-[175px] border-b border-r border-stone-200 px-4 py-4 font-bold text-stone-900">
                      CreateMemorial
                    </th>
                    <th scope="col" className="w-[175px] border-b border-r border-stone-200 px-4 py-4 font-bold text-stone-900">
                      Ever Loved
                    </th>
                    <th scope="col" className="w-[175px] border-b border-r border-stone-200 px-4 py-4 font-bold text-stone-900">
                      ForeverMissed
                    </th>
                    <th scope="col" className="w-[175px] border-b border-r border-stone-200 px-4 py-4 font-bold text-stone-900">
                      Keeper
                    </th>
                    <th scope="col" className="w-[175px] border-b border-r border-stone-200 px-4 py-4 font-bold text-stone-900">
                      MuchLoved
                    </th>
                    <th scope="col" className="w-[175px] border-b border-r border-stone-200 px-4 py-4 font-bold text-stone-900">
                      GetMemorial
                    </th>
                    <th scope="col" className="w-[175px] border-b border-stone-200 px-4 py-4 font-bold text-stone-900">
                      Willowise
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {sortedComparisonRows.map((row, index) => {
                    const statuses = comparisonStatuses[row.feature];
                    const count = comparableCount(row);

                    return (
                      <tr
                        key={row.feature}
                        className={index % 2 === 0 ? "bg-white" : "bg-stone-50"}
                      >
                        <th
                          scope="row"
                          className={`sticky left-0 z-10 border-r border-t border-stone-200 px-4 py-4 font-bold text-stone-900 ${
                            index % 2 === 0 ? "bg-white" : "bg-stone-50"
                          }`}
                        >
                          <span>{row.feature}</span>
                          <span className="mt-2 block text-xs font-semibold leading-5 text-blue-900">
                            Similar feature: {count} of 7
                          </span>
                        </th>

                        <td className="whitespace-pre-line border-r border-t border-blue-200 bg-blue-50 px-4 py-4 font-semibold text-stone-900">
                          <span className="mb-2 inline-flex rounded-full border border-blue-300 bg-blue-100 px-2 py-1 text-xs font-bold leading-none text-blue-950">
                            MyEMemorial
                          </span>
                          <div>{row.myememorial}</div>
                        </td>

                        <td className={`border-r border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.createMemorial]}`}>
                          <MatchBadge status={statuses.createMemorial} />
                          <div className="mt-2">{row.createMemorial}</div>
                        </td>

                        <td className={`border-r border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.everLoved]}`}>
                          <MatchBadge status={statuses.everLoved} />
                          <div className="mt-2">{row.everLoved}</div>
                        </td>

                        <td className={`border-r border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.foreverMissed]}`}>
                          <MatchBadge status={statuses.foreverMissed} />
                          <div className="mt-2">{row.foreverMissed}</div>
                        </td>

                        <td className={`border-r border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.keeper]}`}>
                          <MatchBadge status={statuses.keeper} />
                          <div className="mt-2">{row.keeper}</div>
                        </td>

                        <td className={`border-r border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.muchLoved]}`}>
                          <MatchBadge status={statuses.muchLoved} />
                          <div className="mt-2">{row.muchLoved}</div>
                        </td>

                        <td className={`border-r border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.getMemorial]}`}>
                          <MatchBadge status={statuses.getMemorial} />
                          <div className="mt-2">{row.getMemorial}</div>
                        </td>

                        <td className={`border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.willowise]}`}>
                          <MatchBadge status={statuses.willowise} />
                          <div className="mt-2">{row.willowise}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="mt-4 text-base leading-7 text-stone-600">
              Published by MyEMemorial using public provider information. Pricing and major plan details checked December 28, 2026. Confirm current details with each provider before purchasing.
            </p>
          </section>

          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center shadow-sm md:p-7">
            <h2 className="text-2xl font-bold text-stone-900">
              Preserve Their Life Story With MyEMemorial
            </h2>
            <p className="mt-2 text-base leading-7 text-stone-700">
              Start free. Paid plans start at $49.95 one time, with a Celebration of Life Presentation included and no subscription required.
            </p>
            <div className="mt-4 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
              <Link href="/create?mode=memorial&plan=free" className="inline-flex min-h-[52px] w-full max-w-[290px] items-center justify-center rounded-full bg-amber-400 px-5 text-center font-bold text-stone-900 hover:bg-amber-300">
                Start a Free Memorial
              </Link>
              <Link href="/memorials#paid-plans" className="inline-flex min-h-[52px] w-full max-w-[290px] items-center justify-center rounded-full bg-blue-950 px-5 text-center font-bold text-white hover:bg-blue-900">
                View Paid Plans &amp; Pricing
              </Link>
              <Link href="/memorial/daniel-james-whitmore" className="inline-flex min-h-[52px] w-full max-w-[290px] items-center justify-center rounded-full border border-stone-300 bg-white px-5 text-center font-bold text-stone-900 hover:bg-stone-100">
                View Sample Memorial
              </Link>
            </div>
          </section>

          <details className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm md:p-6">
            <summary className="cursor-pointer text-xl font-bold text-stone-900">Provider details and official websites</summary>

            <div className="mt-7 space-y-6">
              {services.map((service) => (
                <article
                  key={service.name}
                  className={`rounded-2xl border p-5 md:p-6 ${
                    service.name === "MyEMemorial"
                      ? "border-blue-300 bg-blue-50"
                      : "border-stone-200 bg-stone-50"
                  }`}
                >
                  <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between md:gap-6">
                    <div>
                      <h3 className="text-2xl font-bold text-stone-900">
                        {service.name}
                      </h3>
                      <p className="mt-1 text-base font-bold text-blue-900">
                        {service.bestFor}
                      </p>
                    </div>

                    {service.internal ? (
                      <Link
                        href={service.href}
                        className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-full bg-stone-900 px-5 text-base font-bold text-white transition hover:bg-stone-700"
                      >
                        View MyEMemorial
                      </Link>
                    ) : (
                      <a
                        href={service.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-full border border-stone-300 bg-white px-5 text-base font-bold text-stone-900 transition hover:bg-stone-100"
                      >
                        View Provider Source
                      </a>
                    )}
                  </div>

                  <p className="mt-4 text-lg leading-8 text-stone-700">
                    {service.body}
                  </p>

                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <div className="rounded-xl bg-white p-4">
                      <p className="text-base font-bold text-stone-900">Pricing</p>
                      <p className="mt-2 text-base leading-7 text-stone-700">
                        {service.pricing}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white p-4">
                      <p className="text-base font-bold text-stone-900">
                        What stands out
                      </p>
                      <p className="mt-2 text-base leading-7 text-stone-700">
                        {service.standout}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </details>

          <details className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm md:p-6">
            <summary className="cursor-pointer text-xl font-bold text-stone-900">Frequently Asked Questions</summary>

            <div className="mt-6 space-y-4">
              {faqItems.map((item) => (
                <details
                  key={item.question}
                  className="rounded-2xl border border-stone-200 bg-white p-5"
                >
                  <summary className="cursor-pointer text-lg font-bold text-stone-900">
                    <span data-nosnippet={item.excludeFromSnippet ? "" : undefined}>
                      {item.question}
                    </span>
                  </summary>
                  <p className="mt-3 text-base leading-7 text-stone-700">
                    <span data-nosnippet={item.excludeFromSnippet ? "" : undefined}>
                      {item.answer}
                    </span>
                  </p>
                </details>
              ))}
            </div>
          </details>

          <details className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm md:p-6">
            <summary className="cursor-pointer text-xl font-bold text-stone-900">Research sources and comparison methodology</summary>

            <p className="mt-4 text-lg leading-8 text-stone-700">
              MyEMemorial publishes this guide and has an interest in explaining its features. We use public provider information rather than hands-on testing every feature. These links let readers verify the information directly.
            </p>

            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {[
                ["CreateMemorial Pricing", "https://creatememorial.com/pricing"],
                ["CreateMemorial Features & Templates", "https://creatememorial.com/templates"],
                ["Ever Loved Memorial Websites", "https://everloved.com/online-memorials/"],
                ["Ever Loved Example Memorial", "https://everloved.com/life-of/memorial-website-example/"],
                ["Ever Loved Feature and Photo Details", "https://support.everloved.com/article/104-what-features-are-available-on-memorial-websites"],
                ["ForeverMissed Plans", "https://www.forevermissed.com/ourplans"],
                ["Keeper Pricing", "https://www.mykeeper.com/pricing"],
                ["Keeper Contribution Approval", "https://faq.mykeeper.com/en/docs/memorial-management/privacy-settings/moderate-memorial-content"],
                ["Keeper Features & Resting Place", "https://www.mykeeper.com/en/how-it-works"],
                ["Keeper Living Memorial", "https://faq.mykeeper.com/en/docs/memorial-management/living-memorial/living-memorial-overview"],
                ["MuchLoved Free Tribute & Storage", "https://www.muchloved.com/gateway/tributes-are-free/"],
                ["MuchLoved Features & Privacy", "https://www.muchloved.com/gateway/common-questions/"],
                ["GetMemorial Pricing", "https://www.getmemorial.com/pricing"],
                ["GetMemorial Features", "https://www.getmemorial.com/blog/what-is-getmemorial?locale=en"],
                ["Willowise Pricing", "https://willowise.com/pricing/"],
                ["Willowise Website Plans", "https://willowise.com/memorial-websites/"],
              ].map(([label, href]) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-base font-bold text-blue-900 transition hover:border-blue-300 hover:bg-blue-50"
                >
                  {label} ↗
                </a>
              ))}
            </div>

            <p className="mt-5 text-base leading-7 text-stone-600">
              Article updated December 28, 2026. Pricing and major plan features checked December 28, 2026; other existing provider feature details originally reviewed September 10, 2026. Prices and features may change. One-time pricing does not guarantee permanent website availability; review each provider’s terms.
            </p>
          </details>

          <details className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm md:p-6">
            <summary className="cursor-pointer text-lg font-bold text-stone-900">Helpful information</summary>
            <p className="mt-3 text-sm leading-6 text-stone-700">
              Whether you found us through Love, Maddily or are exploring how to preserve family memories, you can start free and add stories, photos and more over time.
            </p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-blue-900">
              {[
                ["/free-online-memorial", "What is included in a free memorial?"],
                ["/personal-e-memorials", "Living MyEMemorials"],
                ["/create-an-online-memorial", "How to create an online memorial"],
                ["/memorial-websites", "What to look for in a memorial website"],
                ["/what-is-an-online-memorial", "What is an online memorial?"],
                ["/online-memorial-vs-obituary", "Online memorial vs. obituary"],
                ["/memorial-slideshow-maker", "Memorial slideshow maker"],
                ["/best-memorial-slideshow-makers", "Compare slideshow makers"],
              ].map(([href, label]) => (
                <Link key={href} href={href} className="underline underline-offset-4">{label}</Link>
              ))}
            </div>
          </details>
        </div>
      </section>
    </main>
  );
}
