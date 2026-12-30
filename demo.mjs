import { severity, verification } from "./model.mjs";
const places = `London|United Kingdom|Europe|51|-0.1|Asterfold
New York|United States|North America|41|-74|Bluehaven Meridian
Singapore|Singapore|Asia|1|104|Ivory Circuit
São Paulo|Brazil|South America|-23|-46|Solara Vale
Frankfurt|Germany|Europe|50|8|Nordspire
Lagos|Nigeria|Africa|6|3|Cobalt Grove
Toronto|Canada|North America|44|-79|Frostlane
Dubai|United Arab Emirates|Asia|25|55|Sandlark
Tokyo|Japan|Asia|36|140|Kirovale
Madrid|Spain|Europe|40|-4|Oriole Peak
Johannesburg|South Africa|Africa|-26|28|Lumenridge
Mumbai|India|Asia|19|73|Jade Ember
Sydney|Australia|Oceania|-34|151|Tidalcrest
Mexico City|Mexico|North America|19|-99|Orofield
Nairobi|Kenya|Africa|-1|37|Azure Canopy
Paris|France|Europe|49|2|Lune Harbor
Cairo|Egypt|Africa|30|31|Amber Dune
Buenos Aires|Argentina|South America|-35|-58|Vela Terrace
Stockholm|Sweden|Europe|59|18|Glacier Fern
Jakarta|Indonesia|Asia|-6|107|Rainstone Bay
Lisbon|Portugal|Europe|39|-9|Opalquay
Istanbul|Türkiye|Asia|41|29|Copper Wing
Vancouver|Canada|North America|49|-123|Everlight Cape
Cape Town|South Africa|Africa|-34|18|Oceanspire
Seoul|South Korea|Asia|37|127|Pearl Fjord
Santiago|Chile|South America|-33|-71|Alto Meadow
Warsaw|Poland|Europe|52|21|Birchwave
Chicago|United States|North America|42|-88|Plum River
Casablanca|Morocco|Africa|34|-7|Cedar Arch
Dakar|Senegal|Africa|15|-17|Indigo Bloom
Dublin|Ireland|Europe|53|-6|Mossgate Vale
Accra|Ghana|Africa|6|0|Goldleaf Delta`.split("\n");
const events = [
  [
    0,
    "Ransomware",
    "Ransomware disrupts payment services",
    "Interbank payments were suspended nationwide for two days.",
  ],
  [
    1,
    "DDoS",
    "Brief online banking outage",
    "A traffic surge interrupted mobile access for eleven minutes.",
  ],
  [
    2,
    "Phishing",
    "Phishing campaign targets customers",
    "An advisory warns of imitation login pages. No compromise confirmed.",
  ],
  [
    0,
    "Data breach",
    "Large-scale customer data breach",
    "The bank confirmed exposure of 120,000 account profiles.",
  ],
  [
    2,
    "Social engineering",
    "Impersonation calls reported",
    "Customers reported fraudulent calls. No successful access confirmed.",
  ],
  [
    1,
    "Malware",
    "Malware contained at one branch",
    "One workstation was isolated without service disruption.",
  ],
  [
    3,
    "Unknown",
    "Security investigation announced",
    "The scope of the reported event is still unknown.",
  ],
  [
    1,
    "Access control",
    "Limited portal exposure",
    "Two records were briefly visible to another customer.",
  ],
];
export function seed(saveBank, save) {
  places.forEach((p) => {
    let [city, country, region, lat, lon, name] = p.split("|");
    saveBank({
      name: name + " Bank",
      city,
      country,
      region,
      lat: +lat,
      lon: +lon,
      type: "Retail bank",
      website: null,
      parent: null,
      aliases: [],
    });
  });
  for (let i = 0; i < 148; i++) {
    const bank = (i % places.length) + 1,
      [s, category, title, summary] =
        events[(i + Math.floor(i / 32) * 3) % events.length],
      reported = new Date(Date.now() - 86400000 * Math.floor(i ** 1.26))
        .toISOString()
        .slice(0, 10);
    save({
      bank,
      record: {
        category,
        title,
        summary,
        severity: severity[s],
        verification: verification[s === 2 ? 3 : s === 3 ? 2 : i % 2],
        status:
          s === 2
            ? "Reported"
            : s === 3
              ? "Under investigation"
              : i % 3
                ? "Resolved"
                : "Contained",
        rationale: [
          "Material impact documented",
          "Impact limited and contained",
          "Warning without confirmed compromise",
          "Insufficient impact information",
        ][s],
        occurred: i % 2 ? null : reported,
        reported,
        operations: [0, 1, 5].includes(events.findIndex((e) => e[2] === title))
          ? summary
          : "Unknown",
        financial: "Not publicly disclosed",
        customers: ["Data breach", "Access control"].includes(category)
          ? summary
          : "Unknown",
      },
      source: {
        url: "https://example.invalid/" + i,
        title,
        publisher: "Atlas simulation",
        published: reported,
        type: i % 2 ? "Demo bulletin" : "Demo release",
        reliability: "Synthetic",
      },
      note: "Simulated report published",
    });
  }
}
