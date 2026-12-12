/**
 * Glossary buckets used by `/glossary` and the per-tooltip "Learn more"
 * affordance. The order here is the order categories render on the glossary
 * page, so put broader/foundational concepts first.
 */
export type TooltipCategory =
  | 'bill_types'
  | 'bill_status_and_stages'
  | 'legislative_bodies_and_people'
  | 'procedures_and_voting'
  | 'districts_and_geography'
  | 'external_references'
  | 'subject_topics';

export const TOOLTIP_CATEGORY_ORDER: TooltipCategory[] = [
  'bill_types',
  'bill_status_and_stages',
  'legislative_bodies_and_people',
  'procedures_and_voting',
  'districts_and_geography',
  'external_references',
  'subject_topics',
];

export const TOOLTIP_CATEGORY_LABELS: Record<TooltipCategory, string> = {
  bill_types: 'Bill Types',
  bill_status_and_stages: 'Bill Status & Stages',
  legislative_bodies_and_people: 'Legislative Bodies & People',
  procedures_and_voting: 'Procedures & Voting',
  districts_and_geography: 'Districts & Geography',
  external_references: 'External References',
  subject_topics: 'Subject Topics',
};

export interface TooltipContent {
  title: string;
  content: string;
  category: TooltipCategory;
}

export interface BillTooltipContent extends Omit<TooltipContent, 'category'> {
  billNumber: string;
  fullTitle: string;
  sponsor: string;
  chamber: 'house' | 'senate';
  category?: TooltipCategory;
}

// ─────────────────────────────────────────────────────────────────────────────
// All definitions below are specific to the KENTUCKY GENERAL ASSEMBLY,
// not the U.S. Congress. Kentucky has 100 House members and 38 Senators;
// a veto is overridden by a majority of the members elected to each chamber
// (51 House, 20 Senate) per Ky. Const. § 88; there is no filibuster or cloture.
// ─────────────────────────────────────────────────────────────────────────────

export const governmentTooltips: Record<string, TooltipContent> = {

  // ── Bill Types ──────────────────────────────────────────────────────────────

  hb: {
    category: 'bill_types',
    title: "House Bill (HB)",
    content: "A proposed law introduced in the Kentucky House of Representatives. To become law, it has to pass the House, pass the Senate, and then go to the Governor, who can sign it, veto it, or let it become law without a signature. The General Assembly can override a veto with a majority of all members in each chamber (51 in the House, 20 in the Senate)."
  },

  sb: {
    category: 'bill_types',
    title: "Senate Bill (SB)",
    content: "A proposed law introduced in the Kentucky Senate. To become law, it has to pass the Senate, pass the House, and then go to the Governor, who can sign it, veto it, or let it become law without a signature. The General Assembly can override a veto with a majority of all members in each chamber (51 in the House, 20 in the Senate)."
  },

  hjr: {
    category: 'bill_types',
    title: "House Joint Resolution (HJR)",
    content: "A resolution that both the House and Senate must approve. Commonly used for interim study requests or official directives. Like a bill, it goes to the Governor, unless it only concerns adjournment (Ky. Const. § 89)."
  },

  sjr: {
    category: 'bill_types',
    title: "Senate Joint Resolution (SJR)",
    content: "A resolution that both the Senate and House must approve. Commonly used for interim study requests or official directives. Like a bill, it goes to the Governor, unless it only concerns adjournment (Ky. Const. § 89)."
  },

  hcr: {
    category: 'bill_types',
    title: "House Concurrent Resolution (HCR)",
    content: "A statement that expresses the position of both chambers, but doesn't become law. Often used for official acknowledgments or to direct state agencies."
  },

  scr: {
    category: 'bill_types',
    title: "Senate Concurrent Resolution (SCR)",
    content: "A statement that expresses the position of both chambers, but doesn't become law. Often used for official acknowledgments or to direct state agencies."
  },

  hr: {
    category: 'bill_types',
    title: "House Resolution (HR)",
    content: "A resolution that only affects the Kentucky House itself, such as internal rules or ceremonial recognitions. The Senate doesn't have to approve it."
  },

  sr: {
    category: 'bill_types',
    title: "Senate Resolution (SR)",
    content: "A resolution that only affects the Senate itself. The House doesn't have to approve it."
  },

  // ── Bill Status / Actions ───────────────────────────────────────────────────

  introduced: {
    category: 'bill_status_and_stages',
    title: "Introduced",
    content: "A legislator has formally filed this bill. It has received a number but has not yet been voted on by any committee or the full chamber."
  },

  prefiled: {
    category: 'bill_status_and_stages',
    title: "Prefiled",
    content: "The bill was filed with the Legislative Research Commission (LRC) before the session began. It is formally introduced once the session starts."
  },

  referred: {
    category: 'bill_status_and_stages',
    title: "Referred to Committee",
    content: "The bill has been assigned to a committee, which decides whether to send it to the full chamber."
  },

  first_reading: {
    category: 'bill_status_and_stages',
    title: "First Reading",
    content: "The Kentucky Constitution requires every bill to be read on three different days in each chamber (§ 46). In Kentucky, the first reading happens when a committee reports the bill to the full chamber."
  },

  second_reading: {
    category: 'bill_status_and_stages',
    title: "Second Reading",
    content: "The second of three required readings, usually the day after the committee report. The bill then goes to the Rules Committee, which decides when it is posted for a floor vote."
  },

  third_reading: {
    category: 'bill_status_and_stages',
    title: "Third Reading",
    content: "The last required reading, followed by the floor vote. A bill that passes the first chamber goes to the other. A bill that passes the second chamber goes to the Governor, unless the first chamber must agree to changes."
  },

  in_committee: {
    category: 'bill_status_and_stages',
    title: "In Committee",
    content: "A committee is reviewing the bill. It may hold hearings, amend the bill, and vote on whether to send it to the full chamber."
  },

  reported: {
    category: 'bill_status_and_stages',
    title: "Reported Favorably",
    content: "The committee voted to send the bill to the full chamber, where members can debate, amend, and vote on it."
  },

  reported_favorably_with_committee_substitute: {
    category: 'bill_status_and_stages',
    title: "Reported with Committee Substitute",
    content: "The committee sent the bill to the full chamber with its text replaced by a revised version. The bill number stays the same."
  },

  committee_substitute: {
    category: 'bill_status_and_stages',
    title: "Committee Substitute",
    content: "A revised version of the bill written by the committee. It replaces the original text but keeps the bill number. Often called a 'CS.'"
  },

  posted_for_passage: {
    category: 'bill_status_and_stages',
    title: "Posted for Passage",
    content: "The bill is scheduled for a vote by the full chamber."
  },

  floor_amendment: {
    category: 'bill_status_and_stages',
    title: "Floor Amendment",
    content: "A change proposed to the bill while it is being debated by the full chamber rather than in committee. Any member of that chamber can offer a floor amendment."
  },

  passed: {
    category: 'bill_status_and_stages',
    title: "Passed",
    content: "The full House or Senate voted to approve the bill. After the first chamber, it goes to the other. After the second, it goes to the Governor, unless the first chamber must agree to changes."
  },

  passed_chamber: {
    category: 'bill_status_and_stages',
    title: "Passed Chamber",
    content: "The bill passed one chamber and was sent to the other."
  },

  engrossed: {
    category: 'bill_status_and_stages',
    title: "Engrossed",
    content: "The bill has been reprinted with all adopted amendments after passing one chamber. This is the copy sent to the other chamber."
  },

  enrolled: {
    category: 'bill_status_and_stages',
    title: "Enrolled",
    content: "Both the House and Senate have passed the bill. It has been reviewed for accuracy, signed by the leadership of each chamber, and sent to the Governor for action."
  },

  enacted: {
    category: 'bill_status_and_stages',
    title: "Enacted / Became Law",
    content: "The bill became law, either by the Governor's signature, by the General Assembly overriding the Governor's veto, or by the Governor taking no action within the required timeframe. Most enacted laws don't take effect immediately. They become effective 90 days after the General Assembly adjourns, unless the bill included an emergency clause or specified a different date (Ky. Constitution § 55)."
  },

  signed_by_governor: {
    category: 'bill_status_and_stages',
    title: "Signed by Governor",
    content: "The Governor signed the bill. It is filed with the Secretary of State and assigned a chapter number in the Acts of the Kentucky General Assembly."
  },

  chaptered: {
    category: 'bill_status_and_stages',
    title: "Chaptered",
    content: "The bill has a chapter number in the Acts of the Kentucky General Assembly (session law) and is filed with the Secretary of State. The LRC then adds the changes to the Kentucky Revised Statutes (KRS)."
  },

  vetoed: {
    category: 'bill_status_and_stages',
    title: "Vetoed",
    content: "The Governor rejected the bill. The General Assembly can override the veto with a majority of the members elected to each chamber: 51 in the House, 20 in the Senate (Ky. Const. § 88)."
  },

  veto_override: {
    category: 'bill_status_and_stages',
    title: "Veto Override",
    content: "The General Assembly passed the bill again after the Governor's veto, so it becomes law. An override needs a majority of the members elected to each chamber: 51 in the House, 20 in the Senate (Ky. Const. § 88). The U.S. Congress needs two-thirds."
  },

  tabled: {
    category: 'bill_status_and_stages',
    title: "Tabled",
    content: "The bill was set aside without a vote on its merits. A tabled bill rarely moves again that session."
  },

  /** Minor / routine docket line — LegiScan flags these with importance 0. */
  clerical: {
    category: 'bill_status_and_stages',
    title: "Routine procedural step",
    content:
      "A paperwork step that doesn't change the bill."
  },

  recommitted: {
    category: 'bill_status_and_stages',
    title: "Recommitted",
    content: "The bill was sent back to committee after reaching the floor, often for more changes."
  },

  failed: {
    category: 'bill_status_and_stages',
    title: "Failed",
    content: "The bill did not get enough votes to pass."
  },

  adjourned_sine_die: {
    category: 'bill_status_and_stages',
    title: "Adjourned Sine Die",
    content: "'Sine die' is Latin for 'without a day': no return date is set, and the session is over. Bills that did not pass do not carry over to the next session."
  },

  // ── Legislative Bodies & People ─────────────────────────────────────────────

  general_assembly: {
    category: 'legislative_bodies_and_people',
    title: "Kentucky General Assembly",
    content: "Kentucky's state legislature. It has two chambers: the House of Representatives (100 members) and the Senate (38 members). It convenes in Frankfort each January for up to 60 legislative days in even-numbered years and 30 in odd-numbered years."
  },

  house: {
    category: 'legislative_bodies_and_people',
    title: "Kentucky House of Representatives",
    content: "One of the two chambers of the Kentucky General Assembly. It has 100 members, one per district. Members serve 2-year terms."
  },

  senate: {
    category: 'legislative_bodies_and_people',
    title: "Kentucky Senate",
    content: "One of the two chambers of the Kentucky General Assembly. It has 38 members, one per district. Senators serve 4-year terms, staggered: odd-numbered districts elect in presidential-election years, even-numbered districts in midterm years."
  },

  committee: {
    category: 'legislative_bodies_and_people',
    title: "Committee",
    content: "A smaller group of legislators that focuses on a specific policy area, such as Education or Judiciary. Committees hold hearings, review bills in detail, and vote on whether to report them to the full chamber. Bills a committee does not report typically do not advance."
  },

  subcommittee: {
    category: 'legislative_bodies_and_people',
    title: "Subcommittee",
    content: "A smaller working group inside a committee that focuses on a narrower topic. Subcommittees often do the first detailed review of a bill before the full committee votes."
  },

  lrc: {
    category: 'legislative_bodies_and_people',
    title: "Legislative Research Commission (LRC)",
    content: "A bipartisan body of House and Senate leaders (KRS 7.090), supported by a nonpartisan staff agency. The LRC drafts bills, conducts policy research, and handles the Kentucky General Assembly's day-to-day operations."
  },

  sponsor: {
    category: 'legislative_bodies_and_people',
    title: "Sponsor",
    content: "The legislator who introduced the bill. They're its main advocate as it moves through the process, though the actual drafting is often done by Legislative Research Commission staff."
  },

  cosponsor: {
    category: 'legislative_bodies_and_people',
    title: "Co-sponsor",
    content: "A legislator who formally signs on to support a bill someone else introduced. Co-sponsors show that a bill has broader support, but they didn't introduce it."
  },

  speaker: {
    category: 'legislative_bodies_and_people',
    title: "Speaker of the House",
    content: "The leader of the Kentucky House of Representatives, chosen by House members from among themselves. The Speaker decides which bills get floor time, assigns members to committees, and keeps order during debate."
  },

  senate_president: {
    category: 'legislative_bodies_and_people',
    title: "President of the Senate",
    content: "The leader of the Kentucky Senate, chosen by Senate members from among themselves. The President sets the Senate's agenda and assigns members to committees."
  },

  majority_leader: {
    category: 'legislative_bodies_and_people',
    title: "Majority Leader",
    content: "The floor leader for the party that holds the most seats in the chamber. Coordinates party members during debate and works to advance the majority's legislative priorities on the floor."
  },

  minority_leader: {
    category: 'legislative_bodies_and_people',
    title: "Minority Leader",
    content: "The leader of the party that doesn't hold the most seats in the chamber. Coordinates the minority party's response to legislation and represents its members."
  },

  whip: {
    category: 'legislative_bodies_and_people',
    title: "Party Whip",
    content: "A party leader who keeps track of how members plan to vote and works to line up support for the party's position on key votes."
  },

  // ── Voting ──────────────────────────────────────────────────────────────────

  rollCall: {
    category: 'procedures_and_voting',
    title: "Roll Call Vote",
    content: "A vote where each legislator's position is recorded by name, creating a public record of how your legislators voted."
  },

  voiceVote: {
    category: 'procedures_and_voting',
    title: "Voice Vote",
    content: "Members answer 'aye' or 'nay' aloud, and the presiding officer decides which side prevailed. Individual votes are not recorded."
  },

  amendment: {
    category: 'procedures_and_voting',
    title: "Amendment",
    content: "A proposed change to a bill's text, offered in committee or on the floor."
  },

  yeas_nays: {
    category: 'procedures_and_voting',
    title: "Yeas / Nays",
    content: "The official count of yes votes (yeas) and no votes (nays)."
  },

  // ── Procedure ───────────────────────────────────────────────────────────────

  quorum: {
    category: 'procedures_and_voting',
    title: "Quorum",
    content: "The minimum number of members that have to be present for the chamber to do official business. In Kentucky, that's a majority of each chamber: at least 51 of 100 House members, or 20 of 38 Senators."
  },

  unanimous_consent: {
    category: 'procedures_and_voting',
    title: "Unanimous Consent",
    content: "When every member agrees to something without holding a formal vote, for example skipping a procedural reading or waiving a rule. Any single member can object and block it."
  },

  discharge_petition: {
    category: 'procedures_and_voting',
    title: "Discharge Petition",
    content: "A motion to pull a bill out of committee without the committee's approval. In Kentucky, it has to be filed a day ahead of time, and it's rarely used."
  },

  calendar: {
    category: 'procedures_and_voting',
    title: "Calendar",
    content: "The official schedule of bills waiting for a floor vote. Being 'placed on the calendar' means a bill is next in line for the full chamber to vote on."
  },

  hearing: {
    category: 'procedures_and_voting',
    title: "Committee Hearing",
    content: "A formal committee meeting to consider a bill. The committee may hear testimony from experts, advocates, state agencies, or the public, though Kentucky committees can also vote on bills without scheduling formal testimony sessions."
  },

  floorVote: {
    category: 'procedures_and_voting',
    title: "Floor Vote",
    content: "A vote by the full House or Senate, as opposed to a committee vote. This is the chamber's official decision on the bill."
  },

  conference_committee: {
    category: 'procedures_and_voting',
    title: "Conference Committee",
    content: "A temporary joint group of House and Senate members that's set up to work out the differences when the two chambers pass different versions of the same bill. Both chambers have to approve the final compromise."
  },

  conference_report: {
    category: 'procedures_and_voting',
    title: "Conference Report",
    content: "The compromise version of a bill produced by a conference committee. Both chambers have to vote yes or no on it as written. No more amendments are allowed."
  },

  motion_to_reconsider: {
    category: 'procedures_and_voting',
    title: "Motion to Reconsider",
    content: "A request to hold another vote on something that was just decided. Under chamber rules, typically only a member who voted on the prevailing side may make this motion."
  },

  concurrence: {
    category: 'procedures_and_voting',
    title: "Concurrence",
    content: "A vote in which a chamber decides whether to accept the other chamber's amendments to a bill it already passed. If it concurs, the bill advances to the Governor. If it refuses to concur, the two chambers typically form a conference committee to negotiate a compromise. Less often the second chamber recedes from its own amendments, or the bill dies. Concurrence votes cluster near the end of session."
  },

  veto_recess: {
    category: 'procedures_and_voting',
    title: "Veto Recess",
    content: "A multi-day pause near the end of a Kentucky regular session. After both chambers finish passing bills, they recess so the Governor has 10 days, Sundays not counted, to sign, veto, or let bills become law without a signature (Ky. Constitution § 88). The General Assembly then reconvenes for its final days to consider veto overrides, each requiring a majority of the members elected to each chamber, before adjourning sine die."
  },

  interim_period: {
    category: 'procedures_and_voting',
    title: "Interim Period",
    content: "The months between regular sessions when the General Assembly isn't formally in session. Interim joint committees, made up of House and Senate members, meet monthly in Frankfort to study issues and take testimony, and legislators may pre-file bills for the next session. Much of the groundwork for upcoming legislation is laid here."
  },

  // ── Special Provisions ──────────────────────────────────────────────────────

  emergency_clause: {
    category: 'procedures_and_voting',
    title: "Emergency Clause",
    content: "A provision that makes a law take effect as soon as it becomes law, instead of waiting until its normal effective date later that year. Adding one requires the concurrence of a majority of the members elected to each chamber, with the reasons for the emergency entered in each chamber's journal (Ky. Constitution § 55)."
  },

  fiscal_note: {
    category: 'procedures_and_voting',
    title: "Fiscal Note",
    content: "An official estimate of how much a bill would cost (or save) state or local government if it becomes law, prepared under KRS 6.955–6.960. A bill's sponsor, a committee or its chair, or the chamber can request one. When prepared, it is attached to the measure before the chamber takes final action."
  },

  // ── Timeline Stage Labels ───────────────────────────────────────────────────

  timeline_introduced: {
    category: 'bill_status_and_stages',
    title: "Introduced",
    content: "A legislator filed the bill. It has a bill number and is usually referred to a committee."
  },

  timeline_committee: {
    category: 'bill_status_and_stages',
    title: "Committee Review",
    content: "A committee is reviewing the bill. It may hold hearings, amend the bill, and vote on whether to send it to the full chamber."
  },

  timeline_committee_amendments: {
    category: 'bill_status_and_stages',
    title: "Committee Amendments",
    content: "The committee is considering changes to the bill's text, as committee amendments or a committee substitute, before deciding whether to send it to the full chamber."
  },

  timeline_vote: {
    category: 'bill_status_and_stages',
    title: "Floor Vote",
    content: "The full House or Senate is voting on whether to pass the bill."
  },

  timeline_passed: {
    category: 'bill_status_and_stages',
    title: "Passed a Chamber",
    content: "The bill passed one chamber and was sent to the other."
  },

  timeline_signed: {
    category: 'bill_status_and_stages',
    title: "Governor's Action",
    content: "The bill has passed both chambers and is waiting on the Governor's decision: sign it into law, veto it, or let it become law without a signature."
  },

  // ── Ballot / Member Page Terms ──────────────────────────────────────────────

  representative: {
    category: 'legislative_bodies_and_people',
    title: "State Representative",
    content: "A member of the Kentucky House of Representatives. Kentucky has 100 representatives, each elected from a geographic district to a 2-year term."
  },

  senator: {
    category: 'legislative_bodies_and_people',
    title: "State Senator",
    content: "A member of the Kentucky Senate. Kentucky has 38 senators, each elected from a geographic district to a 4-year term."
  },

  house_district: {
    category: 'districts_and_geography',
    title: "House District",
    content: "The area a Kentucky House member represents. There are 100 House districts."
  },

  senate_district: {
    category: 'districts_and_geography',
    title: "Senate District",
    content: "The area a Kentucky Senator represents. There are 38 Senate districts, each larger than a House district. Every Kentuckian has one House member and one Senator."
  },

  ballotpedia: {
    category: 'external_references',
    title: "Ballotpedia",
    content: "An online encyclopedia of American politics. Ballotpedia profiles include a legislator's background and campaign history."
  },
};

// Helper function to create bill-specific tooltip content
export const createBillTooltip = (
  billNumber: string,
  fullTitle: string,
  sponsor: string,
  chamber: 'house' | 'senate'
): BillTooltipContent => {
  const normalizedNumber = normalizeBillNumber(billNumber);
  const chamberName = chamber === 'house' ? 'House' : 'Senate';
  
  return {
    title: `${chamberName} Bill ${normalizedNumber}`,
    content: `${fullTitle}`,
    billNumber: normalizedNumber,
    fullTitle,
    sponsor,
    chamber
  };
};

// Helper function to normalize Kentucky bill numbers
export const normalizeBillNumber = (billNumber: string): string => {
  const normalized = billNumber
    .replace(/^(hb|house bill)\s*/i, 'HB ')
    .replace(/^(sb|senate bill)\s*/i, 'SB ')
    .replace(/^(hjr|house joint resolution)\s*/i, 'HJR ')
    .replace(/^(sjr|senate joint resolution)\s*/i, 'SJR ')
    .replace(/^(hcr|house concurrent resolution)\s*/i, 'HCR ')
    .replace(/^(scr|senate concurrent resolution)\s*/i, 'SCR ')
    .replace(/^(hr|house resolution)\s*/i, 'HR ')
    .replace(/^(sr|senate resolution)\s*/i, 'SR ');
  return normalized;
};

// Helper function to get tooltip content by key
export const getTooltipContent = (key: string): TooltipContent | null => {
  return governmentTooltips[key] || null;
};

// Helper function to check if a term has tooltip content
export const hasTooltipContent = (key: string): boolean => {
  return key in governmentTooltips;
};

/** Tooltip content for roll-call vote-count chips (Yea / Nay / NV). */
export const voteCountTooltips: Record<string, TooltipContent> = {
  yea: {
    category: 'procedures_and_voting',
    title: "Yea (Yes) Votes",
    content: "Members who voted for the bill or amendment. On final passage, most bills need a majority of those voting and at least two-fifths of the members elected: 40 in the House, 16 in the Senate. Bills that appropriate money or create debt need a majority of the members elected: 51 in the House, 20 in the Senate (Ky. Const. § 46). In odd-numbered years, bills that raise revenue or appropriate funds need three-fifths: 60 in the House, 23 in the Senate (§ 36)."
  },
  nay: {
    category: 'procedures_and_voting',
    title: "Nay (No) Votes",
    content: "Members who voted against the bill or amendment."
  },
  nv: {
    category: 'procedures_and_voting',
    title: "Not Voting (NV)",
    content: "Members recorded as not voting. They are not counted as No votes or as members voting. Absent or excused members are counted separately."
  },
  absent: {
    category: 'procedures_and_voting',
    title: "Absent",
    content: "Members recorded as absent or excused. They do not count toward the members voting."
  },

  // ── Subject Topics (KY_TOPICS taxonomy) ─────────────────────────────────────

  topic_education: {
    category: 'subject_topics',
    title: "Education",
    content: "K–12 public schools, charters, teachers and school staff, curriculum, school funding (SEEK), and student programs. Covers items like JCPS, FCPS, charter schools, and superintendent matters."
  },
  topic_healthcare: {
    category: 'subject_topics',
    title: "Healthcare",
    content: "Hospitals, clinics, Medicaid, Medicare, insurance, mental health, the opioid response, pharmacies, and the healthcare workforce."
  },
  topic_infrastructure: {
    category: 'subject_topics',
    title: "Infrastructure",
    content: "Water and sewer systems, wastewater and stormwater, dams, and broadband and internet access funded by the state. (Roads, transit, and motor-vehicle matters are under Transportation.)"
  },
  topic_transportation: {
    category: 'subject_topics',
    title: "Transportation",
    content: "Roads, highways, and bridges, public transit, motor vehicles, driver licensing and registration, railroads, and traffic safety, including the Transportation Cabinet."
  },
  topic_taxation: {
    category: 'subject_topics',
    title: "Taxation",
    content: "State and local taxes, including income, sales, property, and excise, plus assessments, tax credits, and revenue policy."
  },
  topic_public_safety: {
    category: 'subject_topics',
    title: "Public Safety",
    content: "Police, fire, EMS, 911 systems, sheriffs, emergency management, and disaster response."
  },
  topic_environment: {
    category: 'subject_topics',
    title: "Environment",
    content: "Air, water, and land protection, mining and reclamation, wildlife, parks, and pollution rules."
  },
  topic_labor: {
    category: 'subject_topics',
    title: "Labor",
    content: "Wages, workplace safety, unemployment insurance, workers' compensation, and employment standards."
  },
  topic_housing: {
    category: 'subject_topics',
    title: "Housing",
    content: "Affordable housing, landlord–tenant law, eviction, housing assistance, zoning, and homelessness response."
  },
  topic_agriculture: {
    category: 'subject_topics',
    title: "Agriculture",
    content: "Farming, livestock, crops (including hemp and tobacco), food safety, rural development, and the Kentucky Department of Agriculture's programs."
  },
  topic_energy: {
    category: 'subject_topics',
    title: "Energy",
    content: "Electricity, natural gas, coal, oil, renewables, utility regulation, and the Public Service Commission."
  },
  topic_criminal_justice: {
    category: 'subject_topics',
    title: "Criminal Justice",
    content: "Criminal laws and penalties, courts, prosecutors and defenders, sentencing, juvenile justice, and re-entry."
  },
  topic_judiciary: {
    category: 'subject_topics',
    title: "Judiciary",
    content: "Kentucky's courts, including the Supreme Court, Court of Appeals, and circuit and district courts, plus judges, judicial elections and appointments, and Court of Justice administration."
  },
  topic_voting_rights: {
    category: 'subject_topics',
    title: "Voting Rights",
    content: "Eligibility to vote, ballot access, voter ID, registration, restoration of voting rights, and redistricting."
  },
  topic_local_government: {
    category: 'subject_topics',
    title: "Local Government",
    content: "Cities, counties, special districts, mayors and judge-executives, and rules that govern how local governments raise money and provide services."
  },
  topic_budget: {
    category: 'subject_topics',
    title: "Budget",
    content: "The state's two-year spending plan (biennial budget), appropriations bills, the Rainy Day Fund, and how state dollars are allocated across agencies."
  },
  topic_corrections: {
    category: 'subject_topics',
    title: "Corrections",
    content: "Jails, prisons, probation and parole, and Department of Corrections operations."
  },
  topic_elections: {
    category: 'subject_topics',
    title: "Elections",
    content: "How elections are run: primaries, general elections, vote-by-mail, polling places, election security, and campaign finance reporting."
  },
  topic_higher_education: {
    category: 'subject_topics',
    title: "Higher Education",
    content: "Public universities, community and technical colleges (KCTCS), tuition, financial aid (KEES), and research programs."
  },
  topic_veterans_affairs: {
    category: 'subject_topics',
    title: "Veterans Affairs",
    content: "Veterans' benefits, the Kentucky Department of Veterans Affairs, veterans' homes, and military-related programs."
  },
  topic_alcohol_cannabis: {
    category: 'subject_topics',
    title: "Alcohol & Cannabis",
    content: "Alcoholic beverage control (ABC), liquor licensing, hemp regulation, and Kentucky's medical-cannabis program."
  },
  topic_gambling: {
    category: 'subject_topics',
    title: "Gambling",
    content: "Horse racing, charitable gaming, lottery, sports betting, and historical horse racing (HHR) machines."
  },
  topic_constitutional_amendments: {
    category: 'subject_topics',
    title: "Constitutional Amendments",
    content: "Bills proposing to amend the Kentucky Constitution. A proposal needs three-fifths of the members elected to each chamber (60 in the House, 23 in the Senate), then approval by voters at the next general election for House members (Ky. Const. § 256)."
  },
};

/**
 * Concise one-liner bill status strings, derived from `governmentTooltips`.
 * Kept as a `Record<string, string>` for backwards compatibility with any
 * caller that imports it (currently none outside this file, but exporting
 * it preserves the API in case external scripts depend on it).
 */
const STATUS_ONE_LINER_KEYS = [
  'introduced', 'prefiled', 'referred', 'in_committee', 'reported',
  'committee_substitute', 'posted_for_passage', 'passed', 'engrossed',
  'enrolled', 'enacted', 'signed_by_governor', 'chaptered', 'vetoed',
  'veto_override', 'tabled', 'recommitted', 'failed', 'adjourned_sine_die',
] as const;

export const billStatusExplanations: Record<string, string> = Object.fromEntries(
  STATUS_ONE_LINER_KEYS
    .filter((k) => governmentTooltips[k])
    .map((k) => [k, governmentTooltips[k].content]),
);
