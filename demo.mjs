import { severity, verification } from "./model.mjs";
const places = `London|United Kingdom|Europe|51.507|-0.128|Asterfold
New York|United States|North America|40.713|-74.006|Bluehaven Meridian
Singapore|Singapore|Asia|1.352|103.82|Ivory Circuit
São Paulo|Brazil|South America|-23.55|-46.633|Solara Vale
Frankfurt|Germany|Europe|50.11|8.682|Nordspire
Lagos|Nigeria|Africa|6.455|3.384|Cobalt Grove
Toronto|Canada|North America|43.653|-79.383|Frostlane
Dubai|United Arab Emirates|Asia|25.205|55.271|Sandlark
Tokyo|Japan|Asia|35.676|139.65|Kirovale
Madrid|Spain|Europe|40.417|-3.704|Oriole Peak
Johannesburg|South Africa|Africa|-26.204|28.047|Lumenridge
Mumbai|India|Asia|19.076|72.878|Jade Ember
Sydney|Australia|Oceania|-33.869|151.209|Tidalcrest
Mexico City|Mexico|North America|19.433|-99.133|Orofield
Nairobi|Kenya|Africa|-1.286|36.817|Azure Canopy
Paris|France|Europe|48.857|2.352|Lune Harbor
Cairo|Egypt|Africa|30.044|31.236|Amber Dune
Buenos Aires|Argentina|South America|-34.604|-58.382|Vela Terrace
Stockholm|Sweden|Europe|59.329|18.069|Glacier Fern
Jakarta|Indonesia|Asia|-6.208|106.846|Rainstone Bay
Lisbon|Portugal|Europe|38.722|-9.139|Opalquay
Istanbul|Türkiye|Asia|41.009|28.978|Copper Wing
Vancouver|Canada|North America|49.283|-123.121|Everlight Cape
Cape Town|South Africa|Africa|-33.925|18.424|Oceanspire
Seoul|South Korea|Asia|37.566|126.978|Pearl Fjord
Santiago|Chile|South America|-33.449|-70.669|Alto Meadow
Warsaw|Poland|Europe|52.23|21.012|Birchwave
Chicago|United States|North America|41.878|-87.63|Plum River
Casablanca|Morocco|Africa|33.573|-7.59|Cedar Arch
Dakar|Senegal|Africa|14.717|-17.467|Indigo Bloom
Dublin|Ireland|Europe|53.35|-6.26|Mossgate Vale
Accra|Ghana|Africa|5.604|-0.187|Goldleaf Delta`.split("\n");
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
export const demoBanks = places.map((p) => {
  let [city, country, region, lat, lon, name] = p.split("|");
  return {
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
  };
});
export function seed(saveBank, save) {
  demoBanks.forEach(saveBank);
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
