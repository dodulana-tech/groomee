/**
 * Occasion pages (/abuja/for/<slug>): people search by the event, not the
 * service ("makeup artist for wedding guest Abuja", "hotel hair stylist
 * Abuja"). Each page says what to book for that occasion and how a home
 * visit works for it. Only what Groomee does or general, well-known facts.
 */
export interface Occasion {
  slug: string;
  name: string;
  title: string;
  description: string;
  lead: string;
  /** Services to book for this occasion, most important first. */
  services: string[];
  plan: { when: string; what: string }[];
  tips: string[];
  faqs: { q: string; a: string }[];
}

export const OCCASIONS: Occasion[] = [
  {
    slug: "wedding-guests-and-owambe",
    name: "Wedding guests and owambe",
    title: "Makeup, gele and hair at home for owambe and weddings in Abuja",
    description: "Get ready at home for an owambe or wedding in Abuja: makeup with gele, braids or a wig install and nails, booked on WhatsApp.",
    lead: "Owambe mornings are tight: makeup, gele, hair and nails before the drive to the venue. Book a makeup artist and a stylist to come to you, so you leave the house ready.",
    services: ["full-glam-makeup", "natural-makeup", "weave-installation", "knotless-braids", "gel-nails"],
    plan: [
      { when: "A week before", what: "Book your braids or wig install so they've settled, and book makeup for the morning." },
      { when: "Two or three days before", what: "Gel nails, so they're fresh but not rushed on the day." },
      { when: "On the day", what: "Makeup and gele at home, usually 1 to 1.5 hours before you leave." },
    ],
    tips: [
      "Send your artist a photo of your outfit and gele colour.",
      "If friends are getting ready with you, book them in the same visit; it often costs less per person.",
      "Saturdays fill first, especially in December. Book early in the week.",
    ],
    faqs: [
      { q: "Can the makeup artist also tie my gele?", a: "Many can. Say so when you book and your artist confirms the total including gele." },
      { q: "Can several of us get ready together?", a: "Yes. Tell us how many people and the time you need to leave; we'll send enough artists." },
    ],
  },
  {
    slug: "bridal-party",
    name: "Brides and bridal parties",
    title: "Bridal makeup and hair at home in Abuja, for the bride and her party",
    description: "Bridal makeup, trials, hair and nails at home or in your hotel in Abuja, for the bride, bridesmaids and family.",
    lead: "On your wedding morning, your artists come to you, whether that's the family home or a hotel suite. We can bring a team so the bride, bridesmaids and mothers are ready on time.",
    services: ["bridal-makeup", "full-glam-makeup", "knotless-braids", "weave-installation", "gel-nails", "classic-lash-set"],
    plan: [
      { when: "4 to 8 weeks before", what: "Book your bridal artist and a makeup trial; dates fill quickly, especially in December." },
      { when: "1 to 2 weeks before", what: "Hair (braids or wig install), and a facial no later than a few days out." },
      { when: "2 to 3 days before", what: "Nails and lashes." },
      { when: "On the day", what: "Bridal makeup first, then the bridal party. Allow 2 to 3 hours for the bride." },
    ],
    tips: [
      "Share your timeline (photographer arrival, ceremony time) so we plan the start time backwards.",
      "Book one artist for the bride and one or two for the party.",
      "Ask for touch-up products to keep in your bag.",
    ],
    faqs: [
      { q: "Do you do bridal trials at home?", a: "Yes. A trial is booked separately, ideally a few weeks before the wedding." },
      { q: "Can the artist stay for touch-ups or an outfit change?", a: "Yes, for an extra fee agreed in advance. Tell us your schedule when you book." },
    ],
  },
  {
    slug: "hotel-guests-and-visitors",
    name: "Hotel guests and visitors",
    title: "Hair, makeup, nails and barbing in your Abuja hotel room",
    description: "In Abuja for work or an event? Book a vetted pro to come to your hotel for makeup, braids, nails or a haircut.",
    lead: "Visiting Abuja for a conference, wedding or meetings? Skip hunting for a salon in a city you don't know. A vetted pro comes to your hotel room or serviced apartment.",
    services: ["full-glam-makeup", "fade-shape-up", "gel-nails", "classic-haircut", "knotless-braids", "facial-treatment"],
    plan: [
      { when: "When you land", what: "Message us your hotel, room and the time you want; we confirm a pro and the price." },
      { when: "Before your event", what: "Makeup or a haircut in your room, timed around your schedule." },
    ],
    tips: [
      "Tell us the hotel name and whether your pro needs to be signed in at reception.",
      "Early-morning slots before meetings are popular; book the day before.",
      "We serve all central hotels, including in Maitama, Wuse and the Central Area.",
    ],
    faqs: [
      { q: "Can a pro come to my hotel in Abuja?", a: "Yes. Send the hotel and room number; your pro checks in with reception and comes up to you." },
      { q: "How do I pay if I'm visiting?", a: "Through a secure Groomee payment link, by card or bank transfer, before the visit." },
    ],
  },
  {
    slug: "office-and-corporate",
    name: "Office and corporate",
    title: "Office grooming, nails and makeup in Abuja: at your desk or for your team",
    description: "Barbing, nails and makeup at your Abuja office, for a busy day, a shoot, an event or a team treat.",
    lead: "No time to leave work? A pro can come to your office for a quick cut, a gel manicure or makeup before a presentation, shoot or evening event. We can also bring a team for staff days.",
    services: ["fade-shape-up", "gel-nails", "natural-makeup", "beard-grooming", "full-glam-makeup"],
    plan: [
      { when: "For one person", what: "Book a lunchtime slot; a cut or gel manicure takes about an hour." },
      { when: "For a team", what: "Tell us the head count and the day; we'll send enough pros to fit a schedule." },
    ],
    tips: [
      "Ask reception to expect your pro, or tell us who signs visitors in.",
      "A small private room or meeting room works best.",
      "For a shoot or event, book makeup 1 to 2 hours before it starts.",
    ],
    faqs: [
      { q: "Can you send several pros for a staff day?", a: "Yes. Tell us the number of people, the services and the time window, and we'll quote one total." },
      { q: "Can the company pay?", a: "Yes. We send one payment link or an invoice for the booking." },
    ],
  },
  {
    slug: "christmas-and-december",
    name: "Christmas and December",
    title: "December beauty in Abuja: book braids, makeup and nails at home early",
    description: "Weddings, parties and Christmas in Abuja: book braids, makeup, nails and barbing at home before December fills up.",
    lead: "December is the busiest month for beauty in Abuja: weddings, end-of-year parties, Christmas and visitors home for the holidays. Pros get booked up fast, so lock in your dates early.",
    services: ["knotless-braids", "full-glam-makeup", "gel-nails", "fade-shape-up", "bridal-makeup", "facial-treatment"],
    plan: [
      { when: "Early December", what: "Braids or a wig install that will last through the holidays." },
      { when: "The week before an event", what: "Nails, lashes and a facial." },
      { when: "Event days", what: "Makeup and barbing at home on the day." },
    ],
    tips: [
      "Book your event dates as soon as you know them; weekends in December go first.",
      "Get the whole family's barbing and braids done in one visit before Christmas.",
      "Same-day bookings are harder in December, so give us as much notice as you can.",
    ],
    faqs: [
      { q: "Do prices go up in December?", a: "Base prices stay the same, but same-day or very early slots can carry an urgency fee. Booking early avoids it." },
      { q: "Can I book for family visiting from abroad?", a: "Yes. Send us their dates and where they're staying, and we'll arrange it." },
    ],
  },
  {
    slug: "birthdays-and-photoshoots",
    name: "Birthdays and photoshoots",
    title: "Birthday and photoshoot glam at home in Abuja",
    description: "Camera-ready makeup, hair and nails at home or on set for birthdays and photoshoots in Abuja.",
    lead: "Birthday shoot, graduation photos or a brand shoot? Your makeup artist and stylist come to your home or the studio, so you arrive on set ready.",
    services: ["full-glam-makeup", "knotless-braids", "weave-installation", "gel-nails", "volume-lashes"],
    plan: [
      { when: "A few days before", what: "Hair, nails and lashes so they photograph fresh." },
      { when: "Shoot day", what: "Makeup at home or on set, about 1 to 1.5 hours before the first shot." },
    ],
    tips: [
      "Share your outfit and mood board with your artist.",
      "Ask your artist to stay for touch-ups between looks (agreed in advance).",
      "Book lashes 1 to 2 days before so they settle.",
    ],
    faqs: [
      { q: "Can the makeup artist come to the studio?", a: "Yes. Send the studio address and call time." },
      { q: "Can the artist stay for the whole shoot?", a: "Yes, for an hourly fee agreed when you book." },
    ],
  },
];

export const occasionBySlug = (slug: string) => OCCASIONS.find((o) => o.slug === slug);
