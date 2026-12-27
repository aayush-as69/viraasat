"""Local, deterministic extraction of proposed facts from a free-text description.

No network and no model. The output is a list of *proposals* that a person
must review and confirm. Nothing here decides a procedure.

Design rules
* Every proposal cites the exact words it came from.
* A statement about one account never spreads to another account.
* Speaking on behalf of the family does not make the speaker a claimant.
* "I'm not sure" stays unknown. A lead (such as "ask the office about PF")
  stays a lead and never becomes a balance.
"""

from __future__ import annotations

import re

from ..engine.modules import MODULES
from . import lexicon as L
from .spans import DEVANAGARI, find_all, span

CLAUSE_BREAK = re.compile(r"[.!?।\n;]+")
CONJUNCTIONS = [" aur ", " and ", " और ", " lekin ", " but ", " par ", " पर ", " लेकिन ", ", "]


def detect_language(text: str) -> str:
    dev = len(DEVANAGARI.findall(text))
    latin = len(re.findall(r"[A-Za-z]", text))
    if dev and dev >= latin:
        return "hi"
    hinglish_markers = find_all(text, ["mein", "ka", "ki", "ke", "tha", "thi", "hain", "hai", "nahi", "pata", "bhi", "saath", "ek"])
    if len(hinglish_markers) >= 2:
        return "hi-Latn"
    return "en"


def split_clauses(text: str) -> list[tuple[int, int]]:
    """Sentences, then sentence parts joined by a conjunction when each part names something."""
    out = []
    pos = 0
    for m in list(CLAUSE_BREAK.finditer(text)) + [None]:
        end = m.start() if m else len(text)
        if end > pos:
            out.extend(_split_conj(text, pos, end))
        pos = m.end() if m else len(text)
    return [(s, e) for s, e in out if text[s:e].strip()]


def _split_conj(text, s, e):
    seg = text[s:e]
    low = seg.lower()
    cuts = []
    for c in CONJUNCTIONS:
        i = 0
        while True:
            j = low.find(c, i)
            if j < 0:
                break
            cuts.append((j, j + len(c)))
            i = j + len(c)
    cuts.sort()
    parts, pos = [], 0
    for a, b in cuts:
        left, right = seg[pos:a], seg[b:]
        if _names_something(left) and _names_something(right.split(",")[0] if "," in right else right):
            parts.append((s + pos, s + a))
            pos = b
    parts.append((s + pos, e))
    return [(a + (len(text[a:b]) - len(text[a:b].lstrip())), b - (len(text[a:b]) - len(text[a:b].rstrip()))) for a, b in parts]


def _all_institution_aliases():
    return [a for v in L.INSTITUTIONS.values() for a in v["aliases"]]


def _all_product_aliases():
    return [a for v in L.PRODUCTS.values() for a in v]


def _post_aliases():
    return [a for v in L.POST_PRODUCTS.values() for a in v]


def _post_product_of(alias: str) -> str:
    a = alias.lower()
    return next(pid for pid, v in L.POST_PRODUCTS.items() if a in [x.lower() for x in v])


def _names_something(t: str) -> bool:
    return bool(
        find_all(t, _all_institution_aliases())
        or find_all(t, _all_product_aliases())
        or find_all(t, L.EMPLOYMENT)
        or find_all(t, L.INSURANCE)
        or find_all(t, _post_aliases())
        or find_all(t, L.FUND)
        or find_all(t, L.DEMAT)
        or find_all(t, L.BENEFIT)
    )


def _institution_of(alias: str) -> str:
    a = alias.lower()
    for iid, v in L.INSTITUTIONS.items():
        if a in [x.lower() for x in v["aliases"]]:
            return iid
    raise KeyError(alias)


def _product_of(alias: str) -> str:
    a = alias.lower()
    for pid, v in L.PRODUCTS.items():
        if a in [x.lower() for x in v]:
            return pid
    raise KeyError(alias)


def _relation_of(alias: str) -> str:
    a = alias.lower()
    for rid, v in L.RELATIONS.items():
        if a in [x.lower() for x in v]:
            return rid
    raise KeyError(alias)


RELATION_TEXT = {
    "father": {"en": "your father", "hi": "आपके पिता", "hi-Latn": "aapke papa"},
    "mother": {"en": "your mother", "hi": "आपकी माँ", "hi-Latn": "aapki mummy"},
    "brother": {"en": "your brother", "hi": "आपका भाई", "hi-Latn": "aapka bhai"},
    "sister": {"en": "your sister", "hi": "आपकी बहन", "hi-Latn": "aapki behen"},
    "spouse": {"en": "your spouse", "hi": "आपके जीवनसाथी", "hi-Latn": "aapke jeevansaathi"},
    "son": {"en": "your son", "hi": "आपका बेटा", "hi-Latn": "aapka beta"},
    "daughter": {"en": "your daughter", "hi": "आपकी बेटी", "hi-Latn": "aapki beti"},
    "grandmother": {"en": "your grandmother", "hi": "आपकी दादी/नानी", "hi-Latn": "aapki dadi/nani"},
}

PRODUCT_TEXT = {
    "savings": {"en": "savings account", "hi": "बचत खाता", "hi-Latn": "savings account"},
    "current": {"en": "current account", "hi": "चालू खाता", "hi-Latn": "current account"},
    "account_unspecified": {"en": "account (type not stated)", "hi": "खाता (प्रकार नहीं बताया)", "hi-Latn": "account (type nahi bataya)"},
    "fixed_deposit": {"en": "fixed deposit", "hi": "सावधि जमा (FD)", "hi-Latn": "FD"},
    "recurring_deposit": {"en": "recurring deposit", "hi": "आवर्ती जमा (RD)", "hi-Latn": "RD"},
}


class _State:
    def __init__(self, text):
        self.text = text
        self.people = {"p_user": {"id": "p_user", "is_app_user": True, "relation_to_user": "self", "evidence": []}}
        self.assets: list[dict] = []
        self.proposals: list[dict] = []
        self.unassigned: list[dict] = []
        self.last_topic: str | None = None
        self.last_asset: dict | None = None
        self.deceased_id: str | None = None
        self._counters: dict[str, int] = {}

    def pid(self, relation: str) -> str:
        return f"p_{relation}"

    def person(self, relation: str, sp: dict) -> str:
        pid = self.pid(relation)
        if pid not in self.people:
            p = {"id": pid, "relation_to_user": relation, "evidence": [sp]}
            if relation in L.ADULT_RELATIONS:
                p["is_minor"] = False
                p["is_minor_basis"] = "adult_relation"
            self.people[pid] = p
        else:
            self.people[pid]["evidence"].append(sp)
        return pid

    def next_id(self, prefix):
        self._counters[prefix] = self._counters.get(prefix, 0) + 1
        return f"{prefix}{self._counters[prefix]}"

    def propose(self, asset, fact_name, proposed, evidence, kind, interpretation):
        # A second, different statement about the same fact on the same asset is a contradiction.
        for p in self.proposals:
            if p["asset_id"] == asset["id"] and p["fact"] == fact_name:
                if p["proposed"] == proposed:
                    p["evidence"].extend(evidence)
                    return p
                if p["kind"] == "contradiction":
                    p["proposed"]["candidates"].append(proposed)
                    p["evidence"].extend(evidence)
                    return p
                p["kind"] = "contradiction"
                p["proposed"] = {"state": "conflicting", "candidates": [p["proposed"], proposed]}
                p["evidence"].extend(evidence)
                p["interpretation"] = {
                    "en": "Two parts of your description say different things about this. Please choose which is right.",
                    "hi": "आपके विवरण के दो हिस्से इस बारे में अलग बातें कहते हैं। कृपया चुनें कि कौन सही है।",
                    "hi-Latn": "Aapke description ke do hisse is baare mein alag baatein kehte hain. Please chunein kaun sahi hai.",
                }
                return p
        p = {
            "id": self.next_id("pr"),
            "asset_id": asset["id"],
            "fact": fact_name,
            "proposed": proposed,
            "evidence": evidence,
            "kind": kind,
            "interpretation": interpretation,
        }
        self.proposals.append(p)
        return p


def _find_asset(st: _State, institution: str | None, product: str | None):
    for a in reversed(st.assets):
        if institution and a["institution"]["id"] != institution:
            continue
        if product and a["product"] != product and not (a["product"] == "account_unspecified" and product in ("savings", "current")):
            continue
        return a
    return None


def _create_asset(st: _State, institution: str | None, product: str, evidence: list[dict], category: str | None = None):
    cat = category or L.PRODUCT_CATEGORY[product]
    inst = L.INSTITUTIONS.get(institution) if institution else None
    a = {
        "id": st.next_id("a"),
        "category": cat,
        "product": product,
        "institution": {"id": institution or "unknown", "name": inst["name"] if inst else ""},
        "lead_status": "known",
        "evidence": list(evidence),
    }
    if inst and inst.get("fictional"):
        a["institution"]["fictional"] = True
    st.assets.append(a)
    return a


def _create_lead(st: _State, category: str, product: str, label: str, evidence: list[dict], institution=None):
    a = {
        "id": st.next_id("a"),
        "category": category,
        "product": product,
        "institution": {"id": institution or "unknown", "name": L.INSTITUTIONS[institution]["name"] if institution else ""},
        "lead_status": "unresolved",
        "label": label,
        "evidence": list(evidence),
    }
    st.assets.append(a)
    return a


def _title(a):
    inst = a["institution"]["name"] or {"en": "unknown institution"}["en"]
    prod = (
        PRODUCT_TEXT.get(a["product"]) or MODULES[a["category"]].products.get(a["product"]) or {"en": a["product"], "hi": a["product"], "hi-Latn": a["product"]}
    )
    return {k: f"{inst} · {v}" for k, v in prod.items()}


def extract(text: str) -> dict:
    text = text or ""
    st = _State(text)
    lang = detect_language(text)
    inst_aliases = _all_institution_aliases()
    prod_aliases = _all_product_aliases()
    rel_aliases = [a for v in L.RELATIONS.values() for a in v]

    for cs, ce in split_clauses(text):
        clause = text[cs:ce]
        insts = find_all(text, inst_aliases, cs, ce)
        prods = find_all(text, prod_aliases, cs, ce)
        rels = find_all(text, rel_aliases, cs, ce)
        nominee = find_all(text, L.NOMINEE, cs, ce)
        negative_nominee = find_all(text, L.NEGATIVE, cs, ce)
        joint = find_all(text, L.JOINT, cs, ce)
        with_ = find_all(text, L.WITH, cs, ce)
        sole = find_all(text, L.SOLE, cs, ce)
        unknown = find_all(text, L.UNKNOWN, cs, ce)
        employment = find_all(text, L.EMPLOYMENT, cs, ce)
        employer = find_all(text, L.EMPLOYER, cs, ce)
        insurance = find_all(text, L.INSURANCE, cs, ce)
        will_neg = find_all(text, L.WILL_NEGATIVE, cs, ce)
        will = [h for h in find_all(text, ["a will", "the will", "left a will", "his will", "her will", "vasiyat", "wasiyat", "वसीयत"], cs, ce)]
        dispute = find_all(text, L.DISPUTE, cs, ce)
        court = find_all(text, L.COURT, cs, ce)
        estimate = find_all(text, L.ESTIMATE, cs, ce)
        clause_span = span(text, cs, ce)

        # The first relation used possessively ("Papa ka", "Dad had") names the person who died.
        if st.deceased_id is None and rels:
            r0 = rels[0]
            rel = _relation_of(r0[2])
            after = text[r0[1] : r0[1] + 8].lower()
            if re.match(r"\s*(ka|ki|ke|had|'s|का|की|के)\b", after) or re.match(r"\s*(का|की|के)", after):
                pid = st.person(rel, span(text, r0[0], r0[1]))
                st.people[pid]["is_deceased"] = True
                st.people[pid].pop("is_minor", None)
                st.people[pid].pop("is_minor_basis", None)
                st.deceased_id = pid

        # Employment benefit lead: never a confirmed holding.
        if employment and not insts and not prods:
            ev = [span(text, h[0], h[1]) for h in employment + employer]
            lead = _create_lead(st, "epf_pension", "employment_lead", clause.strip(), [clause_span])
            st.proposals.append(
                {
                    "id": st.next_id("pr"),
                    "asset_id": lead["id"],
                    "fact": "lead_status",
                    "proposed": {"state": "present", "value": "unresolved"},
                    "evidence": ev,
                    "kind": "lead",
                    "interpretation": {
                        "en": "A question to ask about an employment benefit (PF). This does not show that a balance exists.",
                        "hi": "नौकरी से जुड़े लाभ (PF) के बारे में पूछने का सवाल। इससे यह नहीं पता चलता कि कोई राशि है।",
                        "hi-Latn": "Naukri se jude benefit (PF) ke baare mein poochhne ka sawaal. Isse yeh nahi pata chalta ki koi balance hai.",
                    },
                }
            )
            st.last_topic = None
            continue

        # Life insurance mention without a bank product.
        if insurance and not prods:
            iid = next((_institution_of(h[2]) for h in insts if L.INSTITUTIONS[_institution_of(h[2])]["kind"] == "insurer"), None)
            lead = _create_lead(st, "life_insurance", "policy_unspecified", clause.strip(), [clause_span], institution=iid)
            lead["lead_status"] = "known" if iid else "unresolved"
            st.last_topic = None
            if not (iid and (nominee or negative_nominee)):
                if iid:
                    st.last_asset = lead
                continue
            lead.pop("label", None)
            prods = []

        # Which asset(s) does this clause talk about?
        targets = []
        kinds = {h: L.INSTITUTIONS[_institution_of(h[2])]["kind"] for h in insts}
        post_insts = [h for h in insts if kinds[h] == "post"]
        post_prods = find_all(text, _post_aliases(), cs, ce)
        post_prods = [h for h in post_prods if post_insts or _post_product_of(h[2]) in L.POST_ONLY]
        fund = find_all(text, L.FUND, cs, ce) + [h for h in insts if kinds[h] == "fund"]
        demat = find_all(text, L.DEMAT, cs, ce) + [h for h in insts if kinds[h] == "depository"]
        bank_insts = [h for h in insts if kinds[h] == "bank"]
        other = None
        if post_insts or post_prods:
            iid = _institution_of(post_insts[0][2]) if post_insts else None
            if post_prods:
                product = _post_product_of(post_prods[0][2])
            else:
                product = {"savings": "posb", "fixed_deposit": "td", "recurring_deposit": "rd"}.get(
                    _product_of(prods[0][2]) if prods else "", "scheme_unspecified"
                )
            other = (iid, product, "post_office", [span(text, h[0], h[1]) for h in post_insts + post_prods + prods[:1]])
        elif fund and not bank_insts:
            iid = next((_institution_of(h[2]) for h in insts if kinds[h] == "fund"), None)
            other = (iid, "folio", "mutual_fund", [span(text, h[0], h[1]) for h in fund])
        elif demat and not bank_insts:
            iid = next((_institution_of(h[2]) for h in insts if kinds[h] == "depository"), None)
            other = (iid, "demat_account", "demat", [span(text, h[0], h[1]) for h in demat])
        elif find_all(text, L.BENEFIT, cs, ce) and not insts and not prods:
            hits = find_all(text, L.BENEFIT, cs, ce)
            product = "nfbs" if find_all(text, L.NFBS, cs, ce) else "scheme_unspecified"
            lead = _create_lead(st, "government_benefit", product, clause.strip(), [clause_span])
            st.proposals.append(
                {
                    "id": st.next_id("pr"),
                    "asset_id": lead["id"],
                    "fact": "lead_status",
                    "proposed": {"state": "present", "value": "unresolved"},
                    "evidence": [span(text, h[0], h[1]) for h in hits],
                    "kind": "lead",
                    "interpretation": {
                        "en": "A government scheme to ask about. This does not show that the family qualifies.",
                        "hi": "पूछने लायक एक सरकारी योजना। इससे यह नहीं पता चलता कि परिवार पात्र है।",
                        "hi-Latn": "Poochhne layak ek sarkari yojana. Isse yeh nahi pata chalta ki family eligible hai.",
                    },
                }
            )
            st.last_topic = None
            continue
        if (
            insurance
            and not other
            and st.assets
            and st.assets[-1]["category"] == "life_insurance"
            and st.assets[-1]["lead_status"] == "known"
            and not bank_insts
        ):
            targets.append(st.assets[-1])
        elif other:
            iid, product, cat, ev = other
            existing = next((a for a in st.assets if a["category"] == cat and a["product"] == product and a["institution"]["id"] == (iid or "unknown")), None)
            if existing:
                existing["evidence"].extend(ev)
                targets.append(existing)
            else:
                targets.append(_create_asset(st, iid, product, ev, category=cat))
        elif bank_insts:
            for h in bank_insts:
                iid = _institution_of(h[2])
                pm = [p for p in prods if p[0] >= h[0] - 40]
                product = _product_of(pm[0][2]) if pm else None
                ev = [span(text, h[0], h[1])] + ([span(text, pm[0][0], pm[0][1])] if pm else [])
                existing = _find_asset(st, iid, product)
                if existing:
                    if product and existing["product"] == "account_unspecified" and product in ("savings", "current"):
                        existing["product"] = product
                    existing["evidence"].extend(ev)
                    targets.append(existing)
                elif product:
                    targets.append(_create_asset(st, iid, product, ev))
                elif not (nominee or unknown or joint):
                    st.unassigned.append(clause_span)
                else:
                    targets.append(_create_asset(st, iid, "account_unspecified", ev))
        elif prods:
            product = _product_of(prods[0][2])
            existing = _find_asset(st, None, product) if product != "account_unspecified" else st.last_asset
            ev = [span(text, prods[0][0], prods[0][1])]
            if existing:
                existing["evidence"].extend(ev)
                targets.append(existing)
            else:
                targets.append(_create_asset(st, None, product, ev))
        elif (nominee or unknown or joint) and st.last_asset:
            targets.append(st.last_asset)
        else:
            if clause.strip():
                st.unassigned.append(clause_span)
            continue

        for a in targets:
            title = _title(a)
            # Nomination
            if negative_nominee:
                h = negative_nominee[0]
                st.propose(
                    a,
                    "nomination",
                    {"state": "absent"},
                    [span(text, h[0], h[1])],
                    "explicit",
                    {"en": f"No nominee on {title['en']}.", "hi": f"{title['hi']} पर कोई नॉमिनी नहीं।", "hi-Latn": f"{title['hi-Latn']} par koi nominee nahi."},
                )
                st.last_topic = "nomination"
            elif nominee and unknown:
                st.propose(
                    a,
                    "nomination",
                    {"state": "unknown"},
                    [span(text, nominee[0][0], nominee[0][1]), span(text, unknown[0][0], unknown[0][1])],
                    "unknown",
                    {
                        "en": f"Nomination on {title['en']}: not known yet.",
                        "hi": f"{title['hi']} पर नॉमिनी: अभी पता नहीं।",
                        "hi-Latn": f"{title['hi-Latn']} par nominee: abhi pata nahi.",
                    },
                )
                st.last_topic = "nomination"
            elif nominee:
                nominee_rels = [r for r in rels if st.deceased_id is None or st.pid(_relation_of(r[2])) != st.deceased_id]
                if nominee_rels:
                    ids, ev = [], []
                    for r in nominee_rels:
                        rel = _relation_of(r[2])
                        ids.append(st.person(rel, span(text, r[0], r[1])))
                        ev.append(span(text, r[0], r[1]))
                    ev.append(span(text, nominee[0][0], nominee[0][1]))
                    who = {k: " / ".join(RELATION_TEXT[_relation_of(r[2])][k] for r in nominee_rels) for k in ("en", "hi", "hi-Latn")}
                    st.propose(
                        a,
                        "nomination",
                        {"state": "present", "value": {"nominees": [{"person_id": i} for i in dict.fromkeys(ids)]}},
                        ev,
                        "explicit",
                        {
                            "en": f"{who['en'].capitalize()} is the nominee on {title['en']} only.",
                            "hi": f"{who['hi']} केवल {title['hi']} पर नॉमिनी हैं।",
                            "hi-Latn": f"{who['hi-Latn'].capitalize()} sirf {title['hi-Latn']} par nominee hain.",
                        },
                    )
                else:
                    st.propose(
                        a,
                        "nomination",
                        {"state": "present", "value": {"nominees": []}},
                        [span(text, nominee[0][0], nominee[0][1])],
                        "incomplete",
                        {
                            "en": "A nominee is mentioned but not who it is.",
                            "hi": "नॉमिनी का ज़िक्र है पर यह नहीं कि कौन।",
                            "hi-Latn": "Nominee ka zikr hai par yeh nahi ki kaun.",
                        },
                    )
                st.last_topic = "nomination"
            elif unknown and not joint:
                if st.last_topic == "nomination":
                    ref = [span(text, h[0], h[1]) for h in prods + insts]
                    st.propose(
                        a,
                        st.last_topic,
                        {"state": "unknown"},
                        ref + [span(text, unknown[0][0], unknown[0][1])],
                        "unknown_from_context",
                        {
                            "en": f"Nomination on {title['en']}: not known (read from the sentence before).",
                            "hi": f"{title['hi']} पर नॉमिनी: पता नहीं (पिछले वाक्य के संदर्भ से)।",
                            "hi-Latn": f"{title['hi-Latn']} par nominee: pata nahi (pichhle sentence se samjha).",
                        },
                    )
            # Holding
            if joint:
                ev = [span(text, joint[0][0], joint[0][1])]
                holders = [r for r in rels if st.deceased_id is None or st.pid(_relation_of(r[2])) != st.deceased_id]
                st.propose(
                    a,
                    "holding",
                    {"state": "present", "value": "joint"},
                    ev,
                    "explicit",
                    {"en": f"{title['en']} is joint.", "hi": f"{title['hi']} जॉइंट है।", "hi-Latn": f"{title['hi-Latn']} joint hai."},
                )
                if holders and (with_ or True):
                    ids = [st.person(_relation_of(r[2]), span(text, r[0], r[1])) for r in holders]
                    hev = [span(text, r[0], r[1]) for r in holders] + ([span(text, with_[0][0], with_[0][1])] if with_ else [])
                    who = {k: " / ".join(RELATION_TEXT[_relation_of(r[2])][k] for r in holders) for k in ("en", "hi", "hi-Latn")}
                    st.propose(
                        a,
                        "joint_holders",
                        {"state": "present", "value": list(dict.fromkeys(ids))},
                        hev,
                        "explicit",
                        {
                            "en": f"The other holder on {title['en']} is {who['en']}.",
                            "hi": f"{title['hi']} में दूसरे धारक {who['hi']} हैं।",
                            "hi-Latn": f"{title['hi-Latn']} mein doosre holder {who['hi-Latn']} hain.",
                        },
                    )
                st.last_topic = "holding"
            elif sole:
                st.propose(
                    a,
                    "holding",
                    {"state": "present", "value": "sole"},
                    [span(text, sole[0][0], sole[0][1])],
                    "explicit",
                    {"en": f"{title['en']} was in one name.", "hi": f"{title['hi']} एक ही नाम में था।", "hi-Latn": f"{title['hi-Latn']} ek hi naam mein tha."},
                )
            for mid, aliases in L.MANDATES.items():
                hits = find_all(text, aliases, cs, ce)
                if hits:
                    st.propose(
                        a,
                        "operating_mandate",
                        {"state": "present", "value": mid},
                        [span(text, hits[0][0], hits[0][1])],
                        "explicit",
                        {
                            "en": f"Operating instruction: {mid.replace('_', ' ')}.",
                            "hi": f"संचालन निर्देश: {mid.replace('_', ' ')}।",
                            "hi-Latn": f"Operating instruction: {mid.replace('_', ' ')}.",
                        },
                    )
            if will_neg:
                st.propose(
                    a,
                    "will",
                    {"state": "absent"},
                    [span(text, will_neg[0][0], will_neg[0][1])],
                    "explicit",
                    {"en": "No will.", "hi": "कोई वसीयत नहीं।", "hi-Latn": "Koi will nahi."},
                )
            elif will:
                st.propose(
                    a,
                    "will",
                    {"state": "unknown"} if unknown else {"state": "present", "value": True},
                    [span(text, will[0][0], will[0][1])],
                    "explicit",
                    {"en": "A will is mentioned.", "hi": "वसीयत का ज़िक्र है।", "hi-Latn": "Will ka zikr hai."},
                )
            if dispute:
                st.propose(
                    a,
                    "dispute",
                    {"state": "present", "value": True},
                    [span(text, dispute[0][0], dispute[0][1])],
                    "explicit",
                    {"en": "A disagreement is mentioned.", "hi": "असहमति का ज़िक्र है।", "hi-Latn": "Disagreement ka zikr hai."},
                )
            if court:
                st.propose(
                    a,
                    "court_restriction",
                    {"state": "present", "value": True},
                    [span(text, court[0][0], court[0][1])],
                    "explicit",
                    {
                        "en": "A court or authority hold is mentioned.",
                        "hi": "अदालत या प्राधिकरण की रोक का ज़िक्र है।",
                        "hi-Latn": "Court ya authority ki rok ka zikr hai.",
                    },
                )
            amt = _amount_in(text, cs, ce)
            if amt:
                value, sp = amt
                st.propose(
                    a,
                    "amount",
                    {"state": "present", "value": value, **({"estimate": True} if estimate else {})},
                    [sp],
                    "estimate" if estimate or value["kind"] == "range" else "explicit",
                    {"en": "An amount you mentioned.", "hi": "आपकी बताई राशि।", "hi-Latn": "Aapki batayi rakam."},
                )
            st.last_asset = a

    people = list(st.people.values())
    return {
        "schema": "viraasat.proposals/1",
        "extractor": "local-lexicon/1",
        "language": lang,
        "text_length": len(text),
        "people": people,
        "deceased_id": st.deceased_id,
        "assets": st.assets,
        "proposals": st.proposals,
        "unassigned": st.unassigned,
    }


_AMOUNT_HINT = re.compile(
    r"(₹|rs\.?\s*|inr\s*|रु\.?\s*)?[0-9०-९][0-9०-९,]*(\.[0-9०-९]+)?\s*(lakhs?|lacs?|लाख|crores?|करोड़|करोड|thousand|hazaa?r|हज़ार|हजार|k)?", re.IGNORECASE
)


def _amount_in(text, cs, ce):
    from ..engine import money

    for m in _AMOUNT_HINT.finditer(text, cs, ce):
        token = m.group(0).strip()
        if not (m.group(1) or m.group(3)):
            continue  # a bare number (like an account fragment) is never read as money
        s = m.start() + (len(m.group(0)) - len(m.group(0).lstrip()))
        e = s + len(token)
        # include a range like "3-4 lakh"
        window = text[max(cs, s - 12) : e]
        value = money.parse_amount(window)
        if value["kind"] == "unknown":
            continue
        return value, span(text, s, e)
    return None
