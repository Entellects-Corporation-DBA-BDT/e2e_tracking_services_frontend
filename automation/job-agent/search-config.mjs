// Public search controls observed on each portal. Submission settings stay separate.
export const searchConfig = {
  "computer-futures": { searchSelector: 'input[placeholder*="keyword" i],input[name="keywords"]' },
  ledelsea: {},
  akkodis: {
    listingCardSelector: 'section[class*="JobSearch_leftCards"] [role="button"]',
    listingDetailLink: 'a:has-text("View Job Details")',
    searchSelector: 'input[placeholder*="keyword" i],input[placeholder*="job title" i]',
  },
  mindteck: {
    searchSelector: 'input[placeholder="Job Title, Keyword"]',
    searchButtonText: "Find Job",
  },
  intraedge: {
    searchSelector: "#jobTitle",
    searchButtonText: "Search",
    descriptionSelector: "main, #content, .content, body",
  },
  "insight-global": { searchSelector: 'input[aria-label="Search by Job Title or Keyword"]' },
  hexaware: {
    searchSelector: "#keyword",
    descriptionSelector: ".job-details__description, .job-details, main",
  },
  gunnison: {},
  galen: {},
  rightstone: {
    searchSelector: "#keywords",
    descriptionSelector: '[itemprop="description"],.job-description,.jb-description,main',
  },
  vaco: { searchSelector: "#keywords" },
  teksystems: { searchSelector: "#keywordSearch" },
  rose: {
    searchSelector: "#txtSearchByKeywordInDiv",
    searchButtonSelector: "#btnSearchInDiv",
    descriptionSelector: '[itemprop="description"], #jobDescription, main, body',
  },
  sthree: {},
  randstad: { searchSelector: 'input[placeholder*="job title" i],input[name="job-title"]' },
  otterbase: {},
  "open-systems": {
    searchSelector: "#keywords",
    descriptionSelector: '[itemprop="description"],.job-description,main',
  },
  manpower: { searchSelector: "#jobsearchtext" },
  experis: { searchSelector: "#jobsearchtext" },
  eliassen: { searchSelector: "#term" },
  bcforward: { searchSelector: "#job-search-query", searchButtonText: "Search" },
  apex: {},
  computerjobs: {
    queryUrl: (role) =>
      "https://computerjobs.com/us/en/JobListing.aspx?q=" + encodeURIComponent(role),
    searchSelector: 'input[placeholder*="keyword" i],input[name="q"]',
  },
  icrunchdata: { searchSelector: 'input[name="keywords"]' },
  "robert-half": {
    queryUrl: (role) =>
      "https://www.roberthalf.com/us/en/jobs/all/" +
      encodeURIComponent(role.toLowerCase().replace(/[^a-z0-9]+/g, "-")),
  },
  cai: { searchSelector: '#keywordSearch,input[placeholder*="job title" i]' },
};

export function roleTerms(role) {
  return String(role)
    .toLowerCase()
    .replace(/full[ -]?stack/g, "fullstack")
    .split(/[^a-z0-9+#.]+/)
    .filter((x) => x.length > 2 && !["senior", "junior", "lead", "the", "and"].includes(x));
}
export function relevantTitle(title, role) {
  const terms = roleTerms(role),
    value = String(title)
      .toLowerCase()
      .replace(/full[ -]?stack/g, "fullstack");
  if (
    !terms.length ||
    /^\d+\s+(?:results|jobs|positions|opportunities)|results?\s+for/i.test(value)
  )
    return false;
  // A career-services or business-development title is not a software vacancy.
  if (
    /developer|software engineer|fullstack/.test(
      String(role)
        .toLowerCase()
        .replace(/full[ -]?stack/g, "fullstack")
    )
  ) {
    if (
      /business develop|career services|placement|fundrais|real estate|sales develop|economic develop|market develop|curriculum develop|community develop|workforce develop/.test(
        value
      )
    )
      return false;
    if (terms.includes("fullstack"))
      return (
        /fullstack/.test(value) ||
        (/developer|engineer/.test(value) &&
          /front.?end|back.?end|software|web|application|java|python|react|node|\.net|php|angular/.test(
            value
          ))
      );
  }
  return terms.every((term) => value.includes(term));
}
export function detailUrl(value) {
  try {
    const u = new URL(value);
    return (
      /\/jobs?\/.+|jobdetails?|job-details|\/extjob\/|jobid=|requisition|\/Jobs\/.*\d|jb_details|\/job\/|\/job-\d|\/vacanc(?:y|ies)\/.+/i.test(
        u.pathname + u.search
      ) &&
      !/\/search(?:[-/]|$)|\/job-search|\/search-results|\/jobs\/(?:all|search|filter|listing|results|categories|locations)(?:\/|$)|\/JobSearch\.aspx|\/JobListing\.aspx/i.test(
        u.pathname
      )
    );
  } catch {
    return false;
  }
}
