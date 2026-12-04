export type Kind = "public" | "private" | "dm" | "group";

export type Msg = {
  ts: number;
  text: string;
  channelId: string;
  channelName: string;
  kind: Kind;
  thread: boolean;
  parent?: number;
  // the other person in a dm, by user id
  peer?: string;
};

export type Me = { id: string; name: string; avatar: string | null; tz: string };
export type SearchPage = { total: number; pages: number; messages: Msg[] };
export type Reacted = { ts: number; names: string[] };
export type ReactionPage = { items: Reacted[]; next?: string; cutShort?: true };

export type Stratum = { label: string; total: number; messages: Msg[] };

// one of your messages that picked up a given reaction, with how many if we know
export type Candidate = {
  ts: number;
  rawTs: string;
  text: string;
  channelId: string;
  channelName: string;
  kind: Kind;
  permalink: string | null;
  count: number | null;
};
export type ReactedPage = { total: number; pages: number; candidates: Candidate[] };
export type VoteSide = { total: number; best: Candidate | null; checked: number };
// star is optional because results saved before it was counted lack it
export type Votes = { up: VoteSide; down: VoteSide; star?: VoteSide; countsFromSearch: boolean };

export type Dataset = {
  year: number;
  me: Me;
  strata: Stratum[];
  complete: boolean;
  reactions: Reacted[];
  reactionsComplete: boolean;
  votes?: Votes;
  // set between the first look at votes and the full count that runs after the DM
  votesPending?: { up: number; down: number; star?: number };
  extras?: Extras;
  memberOf?: { id: string; name: string }[] | null;
  hackatime?: Hackatime | null;
  // exact message counts from search for the channels the sample ranked highest
  channelTotals?: Record<string, number>;
  // public or private for every channel in channelTotals, wherever it was found
  channelKinds?: Record<string, Kind>;
  channelPeels?: Peel[];
  // exact message counts per dm partner by user id: every dm when all messages were tallied, else the dms the sample ranked highest
  dmTotals?: Record<string, number>;
  // every conversation you posted in, by channel id, when all messages were tallied
  postedIn?: string[];
};

// one round of resampling with the counted channels excluded; leaked counts excluded messages that came back anyway
export type Peel = {
  excluded: number;
  pages: { month: string; page: number; left: number; fetched: number; leaked: number }[];
  found: string[];
};

export type Extras = {
  lastYear: number | null;
  firstEver: number | null;
  reacted: number | null;
  pinned: number | null;
  links: number | null;
};
export type Hackatime = {
  seconds: number;
  languages: { name: string; seconds: number }[];
  projects?: { name: string; seconds: number }[];
  projectCount?: number;
};

export type ChannelInfo = { name: string; members: number; created: number; yours: boolean };
