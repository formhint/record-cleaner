// The country a cell names: as a code of two or three letters, or by its name in the languages below.

// ISO 3166-1: the code of two letters, then that of three.
const CODES =
  "ADAND AEARE AFAFG AGATG AIAIA ALALB AMARM AOAGO AQATA ARARG ASASM ATAUT AUAUS AWABW AXALA AZAZE BABIH BBBRB BDBGD " +
  "BEBEL BFBFA BGBGR BHBHR BIBDI BJBEN BLBLM BMBMU BNBRN BOBOL BQBES BRBRA BSBHS BTBTN BVBVT BWBWA BYBLR BZBLZ CACAN " +
  "CCCCK CDCOD CFCAF CGCOG CHCHE CICIV CKCOK CLCHL CMCMR CNCHN COCOL CRCRI CUCUB CVCPV CWCUW CXCXR CYCYP CZCZE DEDEU " +
  "DJDJI DKDNK DMDMA DODOM DZDZA ECECU EEEST EGEGY EHESH ERERI ESESP ETETH FIFIN FJFJI FKFLK FMFSM FOFRO FRFRA GAGAB " +
  "GBGBR GDGRD GEGEO GFGUF GGGGY GHGHA GIGIB GLGRL GMGMB GNGIN GPGLP GQGNQ GRGRC GSSGS GTGTM GUGUM GWGNB GYGUY HKHKG " +
  "HMHMD HNHND HRHRV HTHTI HUHUN IDIDN IEIRL ILISR IMIMN ININD IOIOT IQIRQ IRIRN ISISL ITITA JEJEY JMJAM JOJOR JPJPN " +
  "KEKEN KGKGZ KHKHM KIKIR KMCOM KNKNA KPPRK KRKOR KWKWT KYCYM KZKAZ LALAO LBLBN LCLCA LILIE LKLKA LRLBR LSLSO LTLTU " +
  "LULUX LVLVA LYLBY MAMAR MCMCO MDMDA MEMNE MFMAF MGMDG MHMHL MKMKD MLMLI MMMMR MNMNG MOMAC MPMNP MQMTQ MRMRT MSMSR " +
  "MTMLT MUMUS MVMDV MWMWI MXMEX MYMYS MZMOZ NANAM NCNCL NENER NFNFK NGNGA NINIC NLNLD NONOR NPNPL NRNRU NUNIU NZNZL " +
  "OMOMN PAPAN PEPER PFPYF PGPNG PHPHL PKPAK PLPOL PMSPM PNPCN PRPRI PSPSE PTPRT PWPLW PYPRY QAQAT REREU ROROU RSSRB " +
  "RURUS RWRWA SASAU SBSLB SCSYC SDSDN SESWE SGSGP SHSHN SISVN SJSJM SKSVK SLSLE SMSMR SNSEN SOSOM SRSUR SSSSD STSTP " +
  "SVSLV SXSXM SYSYR SZSWZ TCTCA TDTCD TFATF TGTGO THTHA TJTJK TKTKL TLTLS TMTKM TNTUN TOTON TRTUR TTTTO TVTUV TWTWN " +
  "TZTZA UAUKR UGUGA UMUMI USUSA UYURY UZUZB VAVAT VCVCT VEVEN VGVGB VIVIR VNVNM VUVUT WFWLF WSWSM YEYEM YTMYT ZAZAF " +
  "ZMZMB ZWZWE";
const NAMED_IN = "en sk cs pl de hu fr es it nl pt ro sl hr sv da nb fi et lv lt bg el uk ru tr".split(" ");
// What people write and no list of names has.
const ALIASES = {
  "slovenska republika": "SK", "slovak republic": "SK", "ceska republika": "CZ", "czech republic": "CZ", cesko: "CZ",
  tschechien: "CZ", uk: "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB", "velka britania": "GB",
  "velka britanie": "GB", usa: "US", "u s a": "US", "united states of america": "US", holland: "NL", holandsko: "NL",
  el: "GR", kosovo: "XK",
}; // prettier-ignore

/** @type {Map<string, string>} */
const ALPHA2 = new Map(CODES.split(" ").map((pair) => [pair.slice(2), pair.slice(0, 2)]));
ALPHA2.set("XKX", "XK");
const KNOWN = new Set(ALPHA2.values());

/** Lower case, without accents, every run of other signs one space. @param {string} text */
export function fold(text) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("ł", "l")
    .replaceAll("ß", "ss")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** @type {Map<string, string> | undefined} */
let names;

function countryNames() {
  if (names) return names;
  names = new Map(Object.entries(ALIASES));
  for (const language of NAMED_IN) {
    const display = new Intl.DisplayNames([language], { type: "region", fallback: "none" });
    for (const code of KNOWN) {
      const name = fold(display.of(code) ?? "");
      // The first language wins where two use one word for two countries.
      if (name && !names.has(name)) names.set(name, code);
    }
  }
  return names;
}

/** @type {Map<string, string>} */
const read = new Map();

/** The country's code in lower case, or "" where the text names none. @param {string} text */
export function readCountry(text) {
  const typed = text.trim();
  if (!typed) return "";
  const before = read.get(typed);
  if (before !== undefined) return before;
  const code = typed.toUpperCase();
  let found = KNOWN.has(code) ? code : (ALPHA2.get(code) ?? countryNames().get(fold(typed)) ?? "");
  // Folded, it would be CR, Costa Rica.
  if (code === "ČR") found = "CZ";
  read.set(typed, found.toLowerCase());
  return found.toLowerCase();
}

/** Every country by its name in the page's language. @param {string} language */
export function countryList(language) {
  const display = new Intl.DisplayNames([language], { type: "region" });
  const collator = new Intl.Collator(language);
  return [...KNOWN]
    .map((code) => ({ code: code.toLowerCase(), name: display.of(code) ?? code }))
    .sort((a, b) => collator.compare(a.name, b.name));
}
