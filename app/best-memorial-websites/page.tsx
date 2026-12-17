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
  scan2Remember: string;
  kudoboard: string;
  willowise: string;
};

const comparisonRows: ComparisonRow[] = [
  {
    feature: "Starting option",
    myememorial: "Free",
    createMemorial: "Free",
    everLoved: "Free",
    foreverMissed: "Free",
    keeper: "1 memorial free",
    scan2Remember: "Free digital memorial",
    kudoboard: "Free Mini Memorial, up to 10 posts",
    willowise: "Premium website is paid",
  },
  {
    feature: "Paid pricing",
    myememorial: "$49.95 / $69.95 / $89.95 — one-time",
    createMemorial: "$199 — one-time Premium",
    everLoved: "$199.99 — one-time Premium",
    foreverMissed: "$9.95/mo, $79.95/yr, or $159.95 lifetime",
    keeper: "$99 — one-time Keeper Plus",
    scan2Remember: "$9.90/mo Plus; $19.90/mo Pro",
    kudoboard: "$99 — one-time Full Memorial",
    willowise: "$650 + $35/yr for Premium Memorial Website",
  },
  {
    feature: "Photo capacity",
    myememorial: "5 Free;\n50 Basic;\n150 Plus;\nunlimited Premium",
    createMemorial: "5 Free; unlimited Premium",
    everLoved: "Primary + 4 additional; contributed photos can also be added",
    foreverMissed: "5 Free; unlimited Premium/Lifetime",
    keeper: "Photos supported; Keeper Plus includes unlimited image storage",
    scan2Remember: "10 Free; unlimited Plus/Pro",
    kudoboard: "Photos in posts; Full Memorial has unlimited posts",
    willowise: "Up to 50 Free; up to 200 Premium",
  },
  {
    feature: "Direct camera recording",
    myememorial: "Built-in recording from desktop, laptop or phone camera",
    createMemorial: "No built-in direct camera recording clearly listed",
    everLoved: "No built-in direct camera recording clearly listed",
    foreverMissed: "No built-in direct camera recording clearly listed",
    keeper: "No built-in direct camera recording clearly listed",
    scan2Remember: "No built-in direct camera recording clearly listed",
    kudoboard: "Can record video posts",
    willowise: "No self-service direct camera recording clearly listed",
  },
  {
    feature: "Video",
    myememorial: "Video Memories: 15 / 30 / 60 minutes on paid plans.\nNo set limit on number of videos; the plan limit is total video minutes.",
    createMemorial: "Unlimited video on Premium",
    everLoved: "Visitors can contribute videos",
    foreverMissed: "Music & Video Galleries on paid plans",
    keeper: "Video supported; Keeper Plus includes unlimited video storage",
    scan2Remember: "3 videos Free; unlimited Plus/Pro",
    kudoboard: "Full Memorial supports added or recorded video posts",
    willowise: "Custom embedded multimedia, including videos",
  },
  {
    feature: "Music / audio",
    myememorial: "Favorite music included on paid plans",
    createMemorial: "Unlimited audio on Premium",
    everLoved: "No dedicated music feature clearly listed",
    foreverMissed: "Music gallery + background music playlist on paid plans",
    keeper: "Music can be used in Tribute Videos",
    scan2Remember: "Background music on Plus/Pro",
    kudoboard: "No dedicated memorial music feature clearly listed",
    willowise: "Custom embeds can include playlists",
  },
  {
    feature: "Family & friend contributions",
    myememorial: "Written stories, photos & videos",
    createMemorial: "Tributes and visitor participation",
    everLoved: "Photos, stories, condolences & videos",
    foreverMissed: "Unlimited collaborators on paid plans",
    keeper: "Unlimited tributes with messages, images & videos",
    scan2Remember: "Unlimited tributes; collaborators on Plus/Pro",
    kudoboard: "Collaborative memorial posts",
    willowise: "Live guest book with guest-uploaded photos",
  },
  {
    feature: "Contribution approval / moderation",
    myememorial: "Shared Memories Approval before public display",
    createMemorial: "No equivalent pre-publication approval clearly listed",
    everLoved: "Premium can control who may post",
    foreverMissed: "Role-based permissions on paid plans",
    keeper: "Keeper administrators + privacy/moderation controls",
    scan2Remember: "Tribute moderation on Pro",
    kudoboard: "Proactive moderation before posts go live",
    willowise: "Moderation included in virtual service/reception plans",
  },
  {
    feature: "Create while the person is living",
    myememorial: "Yes — Living MyEMemorial",
    createMemorial: "Not advertised as a pre-need memorial feature",
    everLoved: "Not advertised as a pre-need memorial feature",
    foreverMissed: "Not advertised as a pre-need memorial feature",
    keeper: "Yes — Living Memorial",
    scan2Remember: "No pre-need memorial feature clearly advertised",
    kudoboard: "No pre-need memorial feature clearly advertised",
    willowise: "No pre-need memorial feature clearly advertised",
  },
  {
    feature: "Future management / handoff",
    myememorial:
      "Designated Person can handle permitted after-death updates after independent death verification",
    createMemorial: "Legacy Contact & Handoff on Premium",
    everLoved: "Additional memorial co-managers",
    foreverMissed: "Customizable collaborator roles",
    keeper: "Multiple Keeper administrators",
    scan2Remember: "Up to 5 family admins on Plus; 15 on Pro",
    kudoboard: "Multiple memorial administrators",
    willowise: "Premium website is professionally managed by Willowise",
  },
  {
    feature: "Funeral / Celebration of Life presentation",
    myememorial:
      "Celebration of Life Presentation — FREE with every paid plan",
    createMemorial:
      "Memorial slideshow plus 1080p funeral slideshow export; export uses credits",
    everLoved: "Funeral livestream tools; no dedicated presentation clearly listed",
    foreverMissed: "Music/video galleries; no dedicated service presentation clearly listed",
    keeper: "Collaborative Tribute Video",
    scan2Remember: "Photo slideshow on Plus/Pro",
    kudoboard: "Embeddable memorial slideshow",
    willowise: "Professionally designed slideshow in service/event plans",
  },
  {
    feature: "Schools & awards",
    myememorial: "Dedicated Schools & Awards section",
    createMemorial:
      "Life timeline available; dedicated Schools & Awards fields not clearly listed",
    everLoved:
      "Schools can be included in the life timeline; dedicated awards field not clearly listed",
    foreverMissed:
      "Can be included in the life story; dedicated Schools & Awards fields not clearly listed",
    keeper:
      "Milestones can be preserved; dedicated Schools & Awards fields not clearly listed",
    scan2Remember:
      "Life-story timeline available; dedicated Schools & Awards fields not clearly listed",
    kudoboard:
      "Can be included in posts; no dedicated Schools & Awards fields",
    willowise:
      "Can be included in obituary/biography; no dedicated Schools & Awards fields clearly listed",
  },
  {
    feature: "Newspaper articles",
    myememorial: "Dedicated Newspaper Articles section",
    createMemorial:
      "No dedicated newspaper-articles section clearly listed",
    everLoved:
      "No dedicated newspaper-articles section clearly listed",
    foreverMissed:
      "No dedicated newspaper-articles section clearly listed",
    keeper:
      "No dedicated newspaper-articles section clearly listed",
    scan2Remember:
      "No dedicated newspaper-articles section clearly listed",
    kudoboard:
      "Links can be included in posts; no dedicated newspaper-articles section",
    willowise:
      "Links can be included in biography content; no dedicated newspaper-articles section clearly listed",
  },
  {
    feature: "Family tree / family history",
    myememorial: "Dedicated Family History section",
    createMemorial:
      "Family can be described in biography/timeline; no dedicated family tree clearly listed",
    everLoved:
      "Family of the departed can be listed; no dedicated family-tree builder clearly listed",
    foreverMissed:
      "Family can be included in the life story; no dedicated family-tree builder clearly listed",
    keeper: "Customizable family tree and Loved Ones relationships",
    scan2Remember: "Family tree builder",
    kudoboard:
      "Family stories can be included in posts; no dedicated family-tree builder",
    willowise:
      "Family can be included in obituary/biography; no dedicated family-tree builder clearly listed",
  },
  {
    feature: "Places lived",
    myememorial: "Dedicated Places Lived section",
    createMemorial:
      "Locations can be included in the life timeline; no dedicated Places Lived section clearly listed",
    everLoved:
      "Timeline events can include locations; no dedicated Places Lived section clearly listed",
    foreverMissed:
      "Can be included in the life story; no dedicated Places Lived section clearly listed",
    keeper:
      "Life story and milestones can include locations; no dedicated Places Lived section clearly listed",
    scan2Remember:
      "Life-story timeline available; no dedicated Places Lived section clearly listed",
    kudoboard:
      "Can be included in posts; no dedicated Places Lived section",
    willowise:
      "Can be included in obituary/biography; no dedicated Places Lived section clearly listed",
  },
  {
    feature: "Places worked",
    myememorial: "Dedicated Places Worked section",
    createMemorial:
      "Work can be included in the life timeline/biography; no dedicated Places Worked section clearly listed",
    everLoved:
      "Work milestones can be included in the timeline; no dedicated Places Worked section clearly listed",
    foreverMissed:
      "Can be included in the life story; no dedicated Places Worked section clearly listed",
    keeper:
      "Life story and milestones can include work; no dedicated Places Worked section clearly listed",
    scan2Remember:
      "Life-story timeline available; no dedicated Places Worked section clearly listed",
    kudoboard:
      "Work memories can be included in posts; no dedicated Places Worked section",
    willowise:
      "Can be included in obituary/biography; no dedicated Places Worked section clearly listed",
  },
  {
    feature: "Social media links",
    myememorial: "Dedicated Social Media Links section",
    createMemorial:
      "No dedicated social-media-profile section clearly listed",
    everLoved:
      "Memorial can be shared through social media; dedicated profile-links section not clearly listed",
    foreverMissed:
      "Social sharing available; dedicated profile-links section not clearly listed",
    keeper:
      "No dedicated social-media-profile section clearly listed",
    scan2Remember:
      "Shareable memorial; dedicated social-media-profile section not clearly listed",
    kudoboard:
      "Links can be added to memorial posts",
    willowise:
      "Obituary/biography can include links to online destinations",
  },
  {
    feature: "Final resting place / gravesite map",
    myememorial:
      "Dedicated Final Resting Place section with gravesite location map",
    createMemorial:
      "No dedicated final-resting-place map clearly listed",
    everLoved:
      "Final resting place can be listed; examples include a named location/address",
    foreverMissed:
      "No dedicated gravesite map clearly listed",
    keeper:
      "Resting-place pin, map directions and headstone/scattering-location photo",
    scan2Remember:
      "Grave GPS navigation; optional QR plaque can connect visitors to the memorial",
    kudoboard:
      "No dedicated final-resting-place map clearly listed",
    willowise:
      "Service locations can be listed; dedicated final-resting-place map not clearly listed",
  },
  {
    feature: "Privacy / access controls",
    myememorial: "Member controls published content and approved contributions",
    createMemorial: "Public, invite-only & password-protected options",
    everLoved: "Password access and posting controls on Premium",
    foreverMissed: "Advanced privacy + role permissions on paid plans",
    keeper: "Private, family-only, invitation-only & password options",
    scan2Remember: "Privacy controls on Plus/Pro",
    kudoboard: "Admin controls + proactive moderation",
    willowise: "Professionally managed memorial and event access",
  },
  {
    feature: "QR connection",
    myememorial: "Shareable QR code available",
    createMemorial: "No core QR feature clearly listed",
    everLoved: "No core QR feature clearly listed",
    foreverMissed: "No core QR feature clearly listed",
    keeper: "QR memorial products are available",
    scan2Remember: "Core specialty: optional weatherproof QR plaque",
    kudoboard: "QR is not a primary Memorial Board feature",
    willowise: "No core QR feature clearly listed",
  },
];


type CompetitorKey =
  | "createMemorial"
  | "everLoved"
  | "foreverMissed"
  | "keeper"
  | "scan2Remember"
  | "kudoboard"
  | "willowise";

type MatchStatus = "match" | "partial" | "none";

const competitorKeys: CompetitorKey[] = [
  "createMemorial",
  "everLoved",
  "foreverMissed",
  "keeper",
  "scan2Remember",
  "kudoboard",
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
    scan2Remember: "match",
    kudoboard: "match",
    willowise: "none",
  },
  "Paid pricing": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    scan2Remember: "partial",
    kudoboard: "match",
    willowise: "partial",
  },
  "Photo capacity": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    scan2Remember: "match",
    kudoboard: "match",
    willowise: "match",
  },
  "Direct camera recording": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "none",
    scan2Remember: "none",
    kudoboard: "match",
    willowise: "none",
  },
  Video: {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    scan2Remember: "match",
    kudoboard: "match",
    willowise: "partial",
  },
  "Music / audio": {
    createMemorial: "match",
    everLoved: "none",
    foreverMissed: "match",
    keeper: "partial",
    scan2Remember: "match",
    kudoboard: "none",
    willowise: "partial",
  },
  "Family & friend contributions": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    scan2Remember: "match",
    kudoboard: "match",
    willowise: "partial",
  },
  "Contribution approval / moderation": {
    createMemorial: "none",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    scan2Remember: "match",
    kudoboard: "match",
    willowise: "partial",
  },
  "Create while the person is living": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "match",
    scan2Remember: "none",
    kudoboard: "none",
    willowise: "none",
  },
  "Future management / handoff": {
    createMemorial: "match",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    scan2Remember: "partial",
    kudoboard: "partial",
    willowise: "partial",
  },
  "Funeral / Celebration of Life presentation": {
    createMemorial: "match",
    everLoved: "none",
    foreverMissed: "partial",
    keeper: "partial",
    scan2Remember: "match",
    kudoboard: "partial",
    willowise: "match",
  },
  "Schools & awards": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    scan2Remember: "partial",
    kudoboard: "partial",
    willowise: "partial",
  },
  "Newspaper articles": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "none",
    scan2Remember: "none",
    kudoboard: "partial",
    willowise: "partial",
  },
  "Family tree / family history": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "match",
    scan2Remember: "match",
    kudoboard: "partial",
    willowise: "partial",
  },
  "Places lived": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    scan2Remember: "partial",
    kudoboard: "partial",
    willowise: "partial",
  },
  "Places worked": {
    createMemorial: "partial",
    everLoved: "partial",
    foreverMissed: "partial",
    keeper: "partial",
    scan2Remember: "partial",
    kudoboard: "partial",
    willowise: "partial",
  },
  "Social media links": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "none",
    scan2Remember: "none",
    kudoboard: "partial",
    willowise: "partial",
  },
  "Final resting place / gravesite map": {
    createMemorial: "none",
    everLoved: "partial",
    foreverMissed: "none",
    keeper: "match",
    scan2Remember: "match",
    kudoboard: "none",
    willowise: "partial",
  },
  "Privacy / access controls": {
    createMemorial: "match",
    everLoved: "match",
    foreverMissed: "match",
    keeper: "match",
    scan2Remember: "match",
    kudoboard: "match",
    willowise: "partial",
  },
  "QR connection": {
    createMemorial: "none",
    everLoved: "none",
    foreverMissed: "none",
    keeper: "match",
    scan2Remember: "match",
    kudoboard: "none",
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
  match: "Comparable",
  partial: "Related / partial",
  none: "Not clearly offered",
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
      "Free Basic; $9.95 monthly; $79.95 yearly; or $159.95 Lifetime.",
    standout:
      "Its Lifetime plan is a one-time payment and its paid plans include unlimited photo storage plus music and video features.",
    href: "https://www.forevermissed.com/ourplans",
  },
  {
    name: "Keeper",
    bestFor: "Strong for living memorials, family relationships and collaborative management",
    body:
      "Keeper supports memorials for people who have passed as well as Living Memorial pages. It offers photos, videos, Stories, family relationships, tributes, privacy controls, multiple administrators, and Tribute Videos.",
    pricing: "One memorial is free; Keeper Plus is $99 one-time.",
    standout:
      "Keeper is one of the competitors in this comparison that clearly offers a memorial created while a person is living.",
    href: "https://www.mykeeper.com/",
  },
  {
    name: "Scan2Remember",
    bestFor: "Best fit when a physical QR plaque is a priority",
    body:
      "Scan2Remember centers its service around digital memorial pages that can connect to weatherproof QR plaques for graves, urns, benches, or keepsakes. Paid tiers add unlimited media, background music, family admins, privacy controls, and slideshows.",
    pricing:
      "Digital memorials are free to start. Plus is $9.90/month and Pro is $19.90/month. A single QR memorial plaque is listed at $49.90 one-time.",
    standout:
      "Its clearest differentiator is the direct physical-to-digital connection through a weatherproof QR memorial plaque.",
    href: "https://scan2remember.com/pages/digital-memorial",
  },
  {
    name: "Kudoboard",
    bestFor: "Best for collaborative tribute boards",
    body:
      "Kudoboard Memorial Boards are designed around contributions from groups. They support multiple admins, proactive moderation, personalized URLs, reactions, content export, video posts, and an embeddable slideshow.",
    pricing:
      "Mini Memorial is free for up to 10 posts; Full Memorial is $99 one-time with unlimited posts.",
    standout:
      "Kudoboard is particularly well suited to gathering many short messages, photographs and video posts from a group.",
    href: "https://www.kudoboard.com/online-memorial/",
  },
  {
    name: "Willowise",
    bestFor: "Best for professionally managed virtual services",
    body:
      "Willowise combines professionally designed memorial websites with optional hosted virtual memorial services and receptions. Its service packages can include slideshows, registration, recorded events, moderation and professional video editing.",
    pricing:
      "Premium Memorial Website is listed at $650 plus $35 per year for URL and hosting renewal. Larger virtual-service packages cost more.",
    standout:
      "Willowise is less of a self-service memorial builder and more of a professionally managed memorial and virtual-event service.",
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
      "There is no single best memorial website for every family. MyEMemorial is especially strong for families who want a structured, comprehensive life story with photos, Video Memories, favorite music, family history, family contributions, one-time paid pricing, and a Celebration of Life Presentation included with every paid plan. Other services may be a better fit when fundraising, a physical QR plaque, a collaborative tribute board, or a professionally managed virtual service is the main priority.",
  },
  {
    question: "Which memorial websites offer a free option?",
    excludeFromSnippet: true,
    answer:
      "MyEMemorial, CreateMemorial, Ever Loved, ForeverMissed, Keeper, Scan2Remember, and Kudoboard currently advertise a free starting option. Limits and included features differ by service.",
  },
  {
    question: "Which memorial websites have one-time paid plans?",
    excludeFromSnippet: true,
    answer:
      "MyEMemorial, CreateMemorial, Ever Loved, ForeverMissed, Keeper, and Kudoboard currently list at least one one-time paid option. Scan2Remember offers monthly digital plans plus a separately priced one-time QR plaque, while Willowise lists annual hosting renewal for its Premium Memorial Website.",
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
      "Yes. You do not need to purchase the presentation separately. It is included free with every paid MyEMemorial plan. The Basic plan is $49.95 and includes both the Basic MyEMemorial and the Celebration of Life Presentation, giving you an online place to remember your loved one and a presentation you can use at a funeral or Celebration of Life event. Plus and Premium also include the presentation at no additional charge.",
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
  dateModified: "2026-12-08",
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

      <section className="px-4 py-10 md:px-8 md:py-14">
        <div className="mx-auto max-w-6xl">
          <div className="rounded-[2rem] bg-blue-950 px-6 py-10 text-center text-white shadow-sm md:px-10 md:py-14">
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
              one-time payment and include a Celebration of Life Presentation.
            </p>

          </div>
        </div>
      </section>

      <section className="px-4 pb-12 md:px-8 md:pb-16">
        <div className="mx-auto max-w-6xl space-y-8">
          <section
            aria-labelledby="memorial-websites-at-a-glance"
            className="rounded-[2rem] bg-white p-6 shadow-sm md:p-9"
          >
            <h2
              id="memorial-websites-at-a-glance"
              className="text-3xl font-bold text-stone-900"
            >
              Memorial Websites at a Glance
            </h2>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {[
                {
                  name: "MyEMemorial",
                  pros: [
                    "Free, public, shareable memorial with a featured photo, up to five gallery photos, a life story, and basic personal information.",
                    "Add an obituary, service information, and final resting place details for free.",
                    "Review shared memories before they’re published and upgrade anytime.",
                    "One-time paid plans start at $49.95 and include a Celebration of Life Presentation. Premium includes unlimited photos for $89.95 one time.",
                  ],
                  cons: [
                    "Uploading more gallery photos or adding videos, music, and other paid features requires a paid plan.",
                  ],
                },
                {
                  name: "ForeverMissed",
                  pros: [
                    "The free plan includes a biography, tributes, family collaboration, and up to five photos.",
                    "Paid plans include unlimited photos.",
                  ],
                  cons: [
                    "Premium requires a monthly or annual subscription. The one-time Lifetime plan costs $159.95.",
                  ],
                },
                {
                  name: "Ever Loved",
                  pros: [
                    "The free site includes obituary and funeral information, RSVPs, and donation collection.",
                    "Family and friends can contribute photos, videos, and messages.",
                  ],
                  cons: [
                    "Premium costs $199.99 one time.",
                  ],
                },
              ].map(({ name, pros, cons }) => (
                <div key={name} className="rounded-xl border border-stone-200 p-4">
                  <h3 className="text-lg font-semibold text-stone-900">{name}</h3>
                  <div className="mt-3 space-y-3 text-sm leading-6 text-stone-700">
                    <div>
                      <h4 className="font-semibold text-stone-900">Pros</h4>
                      <ul className="list-disc space-y-1 pl-5">
                        {pros.map((pro) => <li key={pro}>{pro}</li>)}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold text-stone-900">Cons</h4>
                      <ul className="list-disc space-y-1 pl-5">
                        {cons.map((con) => <li key={con}>{con}</li>)}
                      </ul>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/create?mode=memorial&plan=free"
                className="inline-flex min-h-[56px] w-full max-w-[300px] items-center justify-center rounded-full bg-amber-400 px-6 text-center text-base font-bold text-stone-900 transition hover:bg-amber-300"
              >
                Start a Free Memorial
              </Link>

              <Link
                href="/memorial/daniel-james-whitmore"
                className="inline-flex min-h-[56px] w-full max-w-[310px] items-center justify-center rounded-full border-2 border-stone-300 bg-white px-6 text-center text-base font-bold text-stone-900 transition hover:bg-stone-100"
              >
                View a Sample Memorial
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2 text-center">
              <Link href="/memorials" className="font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950">
                Create a Memorial Website — Plans &amp; Pricing
              </Link>
              <a href="#full-comparison" className="font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950">
                See the full comparison
              </a>
            </div>
          </section>
          <section className="rounded-[2rem] bg-white p-6 shadow-sm md:p-9">
            <h2 className="text-3xl font-bold text-stone-900">
              How This Comparison Was Prepared
            </h2>

            <p className="mt-4 text-lg leading-8 text-stone-700">
              This guide is published by MyEMemorial. We therefore have an
              obvious interest in explaining what makes MyEMemorial different.
              To keep the comparison useful, competitor prices and features
              below are based on information publicly listed on each
              company&apos;s own website rather than assumptions about what a
              service may or may not provide.
            </p>

            <p className="mt-4 text-lg leading-8 text-stone-700">
              Information was reviewed on <strong>September 10, 2026</strong>.
              Products, prices and features can change, so families should
              confirm current details with a provider before purchasing.
            </p>
          </section>

          <section className="rounded-[2rem] bg-white p-6 shadow-sm md:p-9">
            <p className="text-base font-bold uppercase tracking-[0.16em] text-blue-900">
              Online Memorial Pages Explained
            </p>
            <h2 className="mt-2 text-3xl font-bold text-stone-900">
              Online Memorial Pages vs. Memorial Websites: What&apos;s the Difference?
            </h2>

            <p className="mt-4 text-lg leading-8 text-stone-700">
              People often use <strong>online memorial page</strong> and
              <strong> memorial website</strong> to mean the same thing: a
              dedicated online place for preserving and sharing the story and
              memories of a person&apos;s life. Some services center everything on
              one tribute page, while others organize the memorial into multiple
              sections for stories, photos, video, music, family history,
              obituary information, and contributions from family and friends.
            </p>

            <p className="mt-4 text-lg leading-8 text-stone-700">
              This comparison includes both types. If you are searching for the
              best online memorial pages, the important differences are not the
              label a provider uses, but what the memorial can preserve, how
              family and friends can participate, what it costs, and how the
              memorial can be managed over time.
            </p>
          </section>

          <section
            id="full-comparison"
            className="relative left-1/2 w-[calc(100vw-1rem)] max-w-[1690px] -translate-x-1/2 scroll-mt-6 rounded-[2rem] bg-white p-6 shadow-sm md:p-9"
          >
            <div className="max-w-4xl">
              <h2 className="text-3xl font-bold text-stone-900">
                Online Memorial Website Feature Comparison
              </h2>
              <p className="mt-4 text-lg leading-8 text-stone-700">
                Compare eight providers below. On smaller screens, scroll the
                table sideways to see every provider.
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
                  Green — Comparable feature
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-2">
                  <span className="h-4 w-4 rounded border border-amber-300 bg-amber-100" aria-hidden="true" />
                  Amber — Related or partial feature
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-stone-100 px-3 py-2">
                  <span className="h-4 w-4 rounded border border-stone-400 bg-stone-200" aria-hidden="true" />
                  Gray — Not clearly offered
                </span>
              </div>
              <p className="mt-3 text-sm leading-6 text-stone-600">
                “Comparable” means the provider clearly offers a similar core
                capability. “Related / partial” means it offers something
                adjacent but not the same dedicated feature. The labels remain
                visible inside every cell, so the comparison does not rely on
                color alone.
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
                      Scan2Remember
                    </th>
                    <th scope="col" className="w-[175px] border-b border-r border-stone-200 px-4 py-4 font-bold text-stone-900">
                      Kudoboard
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
                            Comparable: {count} of 7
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

                        <td className={`border-r border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.scan2Remember]}`}>
                          <MatchBadge status={statuses.scan2Remember} />
                          <div className="mt-2">{row.scan2Remember}</div>
                        </td>

                        <td className={`border-r border-t px-4 py-4 text-stone-700 ${statusCellClasses[statuses.kudoboard]}`}>
                          <MatchBadge status={statuses.kudoboard} />
                          <div className="mt-2">{row.kudoboard}</div>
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
              “Not clearly listed” means we did not find that feature clearly
              described on the provider&apos;s current public pages reviewed
              for this comparison. It does not necessarily mean the provider
              can never offer it.
            </p>
          </section>

          <section className="rounded-[2rem] bg-blue-950 p-6 text-white shadow-sm md:p-9">
            <p className="text-base font-bold uppercase tracking-[0.16em] text-amber-300">
              MyEMemorial
            </p>
            <h2 className="mt-2 text-3xl font-bold">
              Best for Preserving the Complete Story of a Life
            </h2>

            <p className="mt-4 text-lg leading-8 text-stone-200">
              MyEMemorial is designed around a simple idea:{" "}
              <strong className="text-white">Where Life&apos;s Stories Are Told.</strong>{" "}
              Instead of focusing only on an obituary, guest book, slideshow or
              photo board, it gives families a structured place to preserve the
              many parts of a person&apos;s story together.
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                "Life story",
                "Family history",
                "Places lived & worked",
                "Schools & awards",
                "Newspaper articles",
                "Favorite music",
                "Photo gallery",
                "Video Memories",
                "Built-in desktop, laptop & phone camera recording",
                "Obituary information",
                "Final resting place details",
                "Family & friend submissions",
                "Shared Memories Approval",
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-start gap-3 rounded-xl bg-white/10 px-4 py-3 text-base font-semibold leading-7"
                >
                  <span className="font-bold text-amber-200">✓</span>
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="mt-7 rounded-2xl border border-amber-300/40 bg-white/10 p-5">
              <h3 className="text-2xl font-bold text-amber-200">
                Celebration of Life Presentation — Free With Every Paid Plan
              </h3>
              <p className="mt-3 text-lg leading-8 text-stone-100">
                Basic, Plus and Premium MyEMemorial plans include the optional
                Celebration of Life Presentation at no additional charge. It
                uses approved photos, captions, Video Memories and favorite
                music already preserved in the MyEMemorial and can be shown
                full-screen on a television or projector at a funeral,
                memorial service or Celebration of Life. A temporary viewing
                link can also be provided to a funeral home or used at the
                Celebration of Life event.
              </p>
              <p className="mt-4 text-base leading-7 text-stone-100">
                Looking for a dedicated funeral or memorial slideshow tool?{" "}
                <Link
                  href="/memorial-slideshow-maker"
                  className="font-bold text-amber-200 underline underline-offset-4 hover:text-amber-100"
                >
                  Learn about our Memorial Slideshow Maker
                </Link>
                .
              </p>
            </div>

            <div className="mt-6 rounded-2xl bg-white p-5 text-stone-900">
              <h3 className="text-2xl font-bold">
                Living MyEMemorial + Designated Person
              </h3>
              <p className="mt-3 text-lg leading-8 text-stone-700">
                A Living MyEMemorial lets someone preserve their own story while
                they are living. After independent death verification, an
                authorized Designated Person can handle permitted after-death
                updates without changing the life story the member preserved. A
                member can also record Video Memories directly into the Living
                MyEMemorial using the built-in camera system on a desktop, laptop,
                or phone, making it possible to preserve stories in their own voice.
              </p>
              <Link
                href="/personal-e-memorials"
                className="mt-5 inline-flex min-h-[52px] items-center justify-center rounded-full bg-blue-950 px-6 text-base font-bold text-white transition hover:bg-blue-900"
              >
                Explore Living MyEMemorials
              </Link>
            </div>
          </section>

          <section className="rounded-[2rem] bg-white p-6 shadow-sm md:p-9">
            <h2 className="text-3xl font-bold text-stone-900">
              The Memorial Websites Compared
            </h2>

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
          </section>

          <section className="rounded-[2rem] bg-[#eee7dc] p-6 shadow-sm md:p-9">
            <h2 className="text-3xl font-bold text-stone-900">
              Which Memorial Website May Be Best for Your Family?
            </h2>

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {[
                [
                  "Choose MyEMemorial if...",
                  "You want a comprehensive, guided life story with photos, Video Memories, favorite music, family history and other life details; you want to record stories directly using your desktop, laptop or phone camera; you value one-time paid pricing; or you want a Living MyEMemorial and a Celebration of Life Presentation included with every paid plan.",
                ],
                [
                  "Choose Ever Loved if...",
                  "Fundraising, funeral RSVPs, event information, livestream details and community participation are central to what your family needs.",
                ],
                [
                  "Choose Scan2Remember if...",
                  "A weatherproof physical QR plaque connecting a grave, urn, bench or keepsake to the digital memorial is your main priority.",
                ],
                [
                  "Choose Kudoboard if...",
                  "Your primary goal is gathering a large number of short messages, photographs and video posts from a group in a collaborative tribute-board format.",
                ],
                [
                  "Choose Keeper if...",
                  "You want a living memorial option, family relationships, multiple administrators and a broad collection of photos, videos, Stories and tributes.",
                ],
                [
                  "Choose Willowise if...",
                  "You want professionals to help build the memorial website and coordinate a hosted virtual memorial service or reception.",
                ],
              ].map(([title, copy]) => (
                <div
                  key={title}
                  className="rounded-2xl border border-stone-200 bg-white p-5"
                >
                  <h3 className="text-xl font-bold text-stone-900">{title}</h3>
                  <p className="mt-2 text-base leading-7 text-stone-700">{copy}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-[2rem] bg-white p-6 shadow-sm md:p-9">
            <h2 className="text-3xl font-bold text-stone-900">
              A Note About Long-Term Availability
            </h2>

            <p className="mt-4 text-lg leading-8 text-stone-700">
              Long-term availability matters when choosing any memorial
              service. Some companies specifically advertise lifetime or
              indefinite hosting, while others use subscriptions or annual
              hosting charges. MyEMemorial&apos;s paid plans use one-time
              purchase pricing rather than monthly or annual subscription
              fees. <strong>Our goal is to preserve every MyEMemorial and keep
              it available indefinitely</strong> so the stories, memories,
              photos, videos, and voices entrusted to us can remain accessible
              to future generations. Like most online services, however, our
              Terms of Service cannot provide an absolute guarantee of
              permanent or indefinite availability.
            </p>

            <p className="mt-4 text-lg leading-8 text-stone-700">
              Families should review the current terms of any memorial service
              they choose, especially when a provider uses words such as
              “forever,” “permanent,” or “lifetime.”
            </p>
          </section>

          <section className="rounded-[2rem] bg-white p-6 shadow-sm md:p-9">
            <h2 className="text-3xl font-bold text-stone-900">
              Sources Used for Competitor Information
            </h2>

            <p className="mt-4 text-lg leading-8 text-stone-700">
              The comparison above was checked against current public pages
              published by the providers themselves. These links are provided
              so readers can verify details directly.
            </p>

            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {[
                ["CreateMemorial Pricing", "https://creatememorial.com/pricing"],
                ["CreateMemorial Features & Templates", "https://creatememorial.com/templates"],
                ["Ever Loved Memorial Websites", "https://everloved.com/online-memorials/"],
                ["Ever Loved Example Memorial", "https://everloved.com/life-of/memorial-website-example/"],
                ["ForeverMissed Plans", "https://www.forevermissed.com/ourplans"],
                ["Keeper Memorials", "https://www.mykeeper.com/"],
                ["Keeper Features & Resting Place", "https://www.mykeeper.com/en/how-it-works"],
                ["Keeper Living Memorial", "https://faq.mykeeper.com/en/docs/memorial-management/living-memorial/living-memorial-overview"],
                ["Scan2Remember Digital Memorial", "https://scan2remember.com/pages/digital-memorial"],
                ["Kudoboard Online Memorial", "https://www.kudoboard.com/online-memorial/"],
                ["Willowise Pricing", "https://willowise.com/pricing/"],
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
              Article updated December 8, 2026. Provider information last reviewed September 10, 2026. Prices and features may change.
            </p>
          </section>

          <section className="rounded-[2rem] bg-[#eee7dc] p-6 shadow-sm md:p-9">
            <h2 className="text-3xl font-bold text-stone-900">
              Frequently Asked Questions
            </h2>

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
          </section>

          <section className="rounded-[2rem] border border-amber-200 bg-amber-50 p-6 text-center shadow-sm md:p-9">
            <p className="text-base font-bold uppercase tracking-[0.16em] text-blue-900">
              Where Life&apos;s Stories Are Told.
            </p>
            <h2 className="mt-2 text-3xl font-bold text-stone-900">
              See What a MyEMemorial Can Preserve
            </h2>

            <p className="mx-auto mt-4 max-w-3xl text-lg leading-8 text-stone-700">
              Start free, compare paid plans, or experience a sample
              MyEMemorial before deciding what is right for your family.
            </p>

            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/memorials"
                className="inline-flex min-h-[56px] w-full max-w-[290px] items-center justify-center rounded-full bg-blue-950 px-6 text-center text-base font-bold text-white transition hover:bg-blue-900"
              >
                View MyEMemorial Plans & Pricing
              </Link>

              <Link
                href="/personal-e-memorials"
                className="inline-flex min-h-[56px] w-full max-w-[290px] items-center justify-center rounded-full bg-stone-900 px-6 text-center text-base font-bold text-white transition hover:bg-stone-700"
              >
                Explore Living MyEMemorials
              </Link>

              <Link
                href="/memorial/daniel-james-whitmore"
                className="inline-flex min-h-[56px] w-full max-w-[290px] items-center justify-center rounded-full bg-amber-400 px-6 text-center text-base font-bold text-stone-900 transition hover:bg-amber-300"
              >
                Experience a Sample
              </Link>
            </div>
          </section>

          <section className="rounded-[2rem] bg-white p-6 shadow-sm md:p-9">
            <h2 className="text-3xl font-bold text-stone-900">
              Continue Comparing Memorial Options
            </h2>

            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Link
                href="/memorial-websites"
                className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <h3 className="text-xl font-bold text-stone-900">
                  Memorial Websites: What to Look For
                </h3>
                <p className="mt-2 text-base leading-7 text-stone-600">
                  Learn what memorial websites can preserve and which features
                  may matter most to your family.
                </p>
              </Link>
              <Link
                href="/what-is-an-online-memorial"
                className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <h3 className="text-xl font-bold text-stone-900">
                  What Is an Online Memorial?
                </h3>
                <p className="mt-2 text-base leading-7 text-stone-700">
                  Learn how an online memorial helps families preserve a life story.
                </p>
              </Link>

              <Link
                href="/create-an-online-memorial"
                className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <h3 className="text-xl font-bold text-stone-900">
                  How to Create an Online Memorial
                </h3>
                <p className="mt-2 text-base leading-7 text-stone-600">
                  Follow a practical guide to gathering memories and building
                  a memorial website.
                </p>
              </Link>
              <Link
                href="/free-online-memorial"
                className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <h3 className="text-xl font-bold text-stone-900">
                  Free Online Memorials
                </h3>
                <p className="mt-2 text-base leading-7 text-stone-700">
                  Discover what you can include in a free MyEMemorial.
                </p>
              </Link>

              <Link
                href="/online-memorial-vs-obituary"
                className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <h3 className="text-xl font-bold text-stone-900">
                  Online Memorial vs. Obituary
                </h3>
                <p className="mt-2 text-base leading-7 text-stone-600">
                  Compare the role of an obituary with the broader story a
                  memorial website can preserve.
                </p>
              </Link>

              <Link
                href="/memorial-slideshow-maker"
                className="rounded-2xl border border-stone-200 bg-stone-50 p-5 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <h3 className="text-xl font-bold text-stone-900">
                  Memorial Slideshow Maker
                </h3>
                <p className="mt-2 text-base leading-7 text-stone-600">
                  Create a funeral or memorial slideshow with photos, videos,
                  captions, and meaningful music, then share it online or
                  download an MP4.
                </p>
              </Link>
            </div>
          </section>
          <section className="rounded-[2rem] bg-white p-6 shadow-sm md:p-9">
            <h2 className="text-2xl font-bold text-stone-900">
              From family memories to an online memorial
            </h2>
            <p className="mt-4 text-lg leading-8 text-stone-700">
              If you found Love, Maddily while looking for ways to preserve family
              photos and stories, an online memorial gives you a place to bring
              those memories together and share them with family and friends.
              With MyEMemorial, you can start free with your loved one’s life
              story and a small photo gallery, then choose a paid plan if you
              want more room for photos or want to add videos and music.
            </p>
            <Link
              href="/memorials"
              className="mt-4 inline-block font-semibold text-teal-800 underline underline-offset-4 hover:text-teal-950"
            >
              Start a free online memorial
            </Link>
          </section>
        </div>
      </section>

      {/* RELATED MEMORIAL SLIDESHOW COMPARISON */}
      <section className="mx-auto max-w-5xl px-4 pb-12 sm:pb-16">
        <div className="rounded-3xl border border-stone-200 bg-white px-6 py-8 text-center shadow-sm sm:px-10">
          <h2 className="text-2xl font-bold text-stone-900">
            Comparing Memorial Slideshow Makers Too?
          </h2>
          <p className="mx-auto mt-3 max-w-3xl text-base leading-7 text-stone-700">
            Our separate slideshow comparison looks at major memorial brands and Canva, including online sharing, offline playback, memorial connections, and pricing.
          </p>
          <Link
            href="/best-memorial-slideshow-makers"
            className="mt-5 inline-flex min-h-[52px] items-center justify-center rounded-full bg-blue-950 px-6 text-center text-base font-bold text-white transition hover:bg-blue-900"
          >
            See the Memorial Slideshow Maker Comparison
          </Link>
        </div>
      </section>
</main>
  );
}
