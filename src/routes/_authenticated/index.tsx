import { BrandLogo } from "@/components/brand-logo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Search,
  FileText,
  BookOpen,
  Sparkles,
  Wand2,
  Loader2,
  X,
  ShieldCheck,
  LogIn,
  LogOut,
  ChevronDown,
  Printer,
  Star,
  LayoutDashboard,
  Mic,
  Activity,
  FlaskConical,
  ShieldAlert,
  Pill,
  ClipboardList,
  Link2,
  Microscope,
  Info,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { loadEmbeddings } from "@/lib/search";
import { matchProducts, loadComplaintEmbeddings, type ProductMatch } from "@/lib/complaint-match";
import { embedQuery } from "@/lib/embed.functions";
import { summarizeProductReport } from "@/lib/product-report.functions";
import { searchIngredients } from "@/data/product-ingredients";
import { searchLiterature, type LiteratureItem } from "@/lib/literature.functions";
import { papersForProduct } from "@/lib/literature-relevance";
import { complaintPhrases, complaintTokens, coreTokens } from "@/lib/complaint-phrases";
import { logSearch } from "@/lib/analytics.functions";
import {
  touchProfile,
  saveSearchHistory,
  attachReportToHistory,
  toggleFavorite,
  listFavorites,
} from "@/lib/profile.functions";
import { track, startNewSession } from "@/lib/activity";
import { normalizeComplaint } from "@/lib/activity-privacy";
import { clinicalText, UNRECOGNISED_SEARCH } from "@/lib/clinical-text";
import { searchUploadedDocuments } from "@/lib/uploaded-docs.functions";
import type { UploadedPassage } from "@/lib/uploaded-docs.server";
import { UploadedPassages } from "@/components/UploadedPassages";
import { isAdmin as isAdminFn } from "@/lib/admin.functions";
import { useSessionTracker } from "@/lib/session";
import { AuthGate, useAuthGate } from "@/components/auth-gate";
import { useAuth } from "@/lib/auth-context";
import { ProductPhoto } from "@/components/product-photo";

const COMPLAINTS: string[] = [
  "Low AMH",
  "Poor ovarian reserve",
  "PCOS",
  "Insulin resistance",
  "Irregular menstrual cycle",
  "Heavy menstrual bleeding",
  "Endometriosis",
  "Dysmenorrhea",
  "Uterine fibroid",
  "Pelvic pain",
  "Recurrent miscarriage",
  "Advanced maternal age",
  "Egg freezing",
  "Preterm labor",
  "Breast pain",
  "Fibrocystic breast changes",
  "Male infertility",
  "Low sperm count",
  "Poor sperm motility",
  "High DNA fragmentation",
  "Erectile dysfunction",
  "Recurrent UTI",
];

const SHORTCUTS: { label: string; hint: string }[] = [
  { label: "Male Infertility", hint: "Andrology workup" },
  { label: "Low sperm count", hint: "Oligozoospermia" },
  { label: "OAT", hint: "Oligo-astheno-teratozoospermia" },
  { label: "Poor sperm motility", hint: "Asthenozoospermia" },
  { label: "PCOS", hint: "Ovulatory dysfunction" },
  { label: "Low AMH", hint: "Diminished reserve" },
  { label: "Heavy menstrual bleeding", hint: "Menorrhagia" },
  { label: "Menopause", hint: "Climacteric support" },
];

export const Route = createFileRoute("/_authenticated/")({
  validateSearch: (s: Record<string, unknown>): { q?: string } =>
    typeof s.q === "string" && s.q ? { q: s.q } : {},
  head: () => ({
    meta: [
      { title: "AMS Product Advisor — Complaint-Based Clinical Decision Support" },
      {
        name: "description",
        content:
          "Enter a patient complaint and get matched America Medic & Science products with official indications, indexed guideline evidence and recent peer-reviewed literature.",
      },
      { property: "og:title", content: "AMS Product Advisor — Clinical Decision Support" },
      {
        property: "og:description",
        content:
          "Complaint-driven product recommendations for clinicians, backed by indexed monographs and recent peer-reviewed evidence.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

/** Sign-ins already recorded; module-level so returning to this page never counts one twice. */
let recordedSignIns = 0;

function Index() {
  const { q: initialQuery } = Route.useSearch();
  const [query, setQuery] = useState(initialQuery ?? "");
  // The vector is stored with the query it was made from: scoring one complaint
  // with another complaint's vector recommends the wrong products.
  const [embedded, setEmbedded] = useState<{ q: string; vec: Float32Array | null } | null>(null);
  const [ready, setReady] = useState(false);
  const [embedding, setEmbedding] = useState(false);
  const embedFn = useServerFn(embedQuery);
  const reportFn = useServerFn(summarizeProductReport);
  const literatureFn = useServerFn(searchLiterature);
  const logFn = useServerFn(logSearch);
  const uploadsFn = useServerFn(searchUploadedDocuments);
  const [uploads, setUploads] = useState<{ q: string; items: UploadedPassage[]; failed: boolean }>({
    q: "",
    items: [],
    failed: false,
  });
  const isAdminServer = useServerFn(isAdminFn);
  const touchProfileFn = useServerFn(touchProfile);
  const saveHistoryFn = useServerFn(saveSearchHistory);
  const attachReportFn = useServerFn(attachReportToHistory);
  const toggleFavoriteFn = useServerFn(toggleFavorite);
  const listFavoritesFn = useServerFn(listFavorites);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  /** Saved history row per query, so a report is always attached to its own search. */
  const historyIdsRef = useRef(new Map<string, string>());
  const queryRef = useRef(query);
  queryRef.current = query;
  const litQueryRef = useRef("");
  const [report, setReport] = useState<string | null>(null);
  /** The query whose report is being generated, if any. */
  const [reportingFor, setReportingFor] = useState<string | null>(null);
  const reporting = reportingFor !== null && reportingFor === query.trim();
  const [reportError, setReportError] = useState<string | null>(null);
  const [literature, setLiterature] = useState<LiteratureItem[]>([]);
  const [litLoading, setLitLoading] = useState(false);
  const [litError, setLitError] = useState<string | null>(null);
  const litSettledRef = useRef(false);
  const [useLiterature, setUseLiterature] = useState(true);
  const { status, user, signInCount, signingOut, signOut } = useAuth();
  const authLoading = status === "loading";
  const session = useMemo(
    () => (user ? { email: user.email ?? undefined, name: user.name } : null),
    [user],
  );
  const [isAdmin, setIsAdmin] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const seqRef = useRef(0);
  const lastLoggedRef = useRef<string>("");
  const { openGate, closeGate, resumePending, pending } = useAuthGate();

  const runComplaint = (q: string) => {
    setQuery(q);
    track({ event_type: "complaint_shortcut_selected", complaint_raw: clinicalText(q) });
  };

  /** Reusable guard: run a complaint immediately, or open sign-in and resume it. */
  function guardComplaint(q: string) {
    if (authLoading) return;
    if (session) runComplaint(q);
    else openGate({ label: q, next: authNext(q), run: () => runComplaint(q) });
  }

  /** Guard for running a search (Enter key / gate panel). */
  function guardSearch(q: string) {
    if (authLoading) return;
    if (!q.trim()) return;
    if (session) return;
    openGate({ label: q.trim(), next: authNext(q), run: () => setQuery(q) });
  }

  // Per-user side effects: admin check, profile upsert, favorites. Runs once
  // per signed-in user; resets when signed out. The auth provider owns the
  // actual session state.
  useEffect(() => {
    if (status === "authenticated" && user) {
      if (userIdRef.current === user.id) return;
      userIdRef.current = user.id;
      isAdminServer().then((r) => setIsAdmin(r.isAdmin || r.isCoAdmin)).catch(() => setIsAdmin(false));
      touchProfileFn().catch(() => {});
      listFavoritesFn()
        .then(({ favorites: f }) =>
          setFavorites(new Set(f.map((x: any) => `${x.item_type}:${x.item_key}`))),
        )
        .catch(() => {});
    } else {
      userIdRef.current = null;
      setIsAdmin(false);
      setFavorites(new Set());
    }
  }, [status, user, isAdminServer, touchProfileFn, listFavoritesFn]);

  // Analytics fire only on real sign-in events, never on restores or page
  // refreshes. Sign-outs are recorded by the shared sign-out operation, which
  // still holds a valid token at that point.
  useEffect(() => {
    if (signInCount > recordedSignIns && user) {
      recordedSignIns = signInCount;
      startNewSession();
      track({ event_type: "user_signed_in" });
    }
  }, [signInCount, user]);

  useSessionTracker(!!session && !signingOut);

  // Preload embedding matrices in the background. Never blocks first paint or
  // keyword matching: product results render instantly; semantic scoring
  // upgrades once the matrices are available and quietly degrades on failure.
  useEffect(() => {
    let live = true;
    loadComplaintEmbeddings()
      .then(() => live && setReady(true))
      .catch(() => live && setReady(false));
    // The full passage matrix is large; fetch it once the browser is idle so it
    // never competes with first paint or the complaint matrices.
    const idle =
      typeof window !== "undefined" && "requestIdleCallback" in window
        ? window.requestIdleCallback(() => loadEmbeddings().catch(() => null), { timeout: 4000 })
        : (setTimeout(() => loadEmbeddings().catch(() => null), 1200) as unknown as number);
    return () => {
      live = false;
      if (typeof window !== "undefined" && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idle);
      } else {
        clearTimeout(idle);
      }
    };
  }, []);


  // Debounced query embedding
  useEffect(() => {
    const q = query.trim();
    const mySeq = ++seqRef.current;
    if (!q) {
      setEmbedded(null);
      setEmbedding(false);
      return;
    }
    setEmbedding(true);
    const handle = setTimeout(async () => {
      try {
        const { vec } = await embedFn({ data: { query: q } });
        if (mySeq === seqRef.current) {
          setEmbedded({ q, vec: vec ? new Float32Array(vec) : null });
        }
      } catch {
        if (mySeq === seqRef.current) setEmbedded({ q, vec: null });
      } finally {
        if (mySeq === seqRef.current) setEmbedding(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [query, embedFn]);

  // Matching scans the whole passage index, so it runs against a deferred copy
  // of the query: keystrokes stay smooth and results settle a frame later.
  // Ranking itself is unchanged.
  const deferredQuery = useDeferredValue(query);
  const matches: ProductMatch[] = useMemo(() => {
    const q = deferredQuery.trim();
    if (!q) return [];
    return matchProducts(deferredQuery, ready && embedded?.q === q ? embedded.vec : null);
  }, [deferredQuery, embedded, ready]);
  /** Vector for the text currently in the box, or null while it is pending. */
  const qVec = embedded?.q === query.trim() ? embedded.vec : null;
  /**
   * The clinical part of the search: the only form that is stored or sent to
   * literature sites. A search matched by meaning alone uses its top indication.
   */
  const topIndication = matches[0]?.matchedIndications?.[0] ?? "";
  const safeQuery = useMemo(() => clinicalText(query) || topIndication, [query, topIndication]);

  // PDFs uploaded in Admin. Shown separately; never influences product ranking.
  useEffect(() => {
    const q = query.trim();
    if (!session || !safeQuery || embedding || embedded?.q !== q) return;
    let live = true;
    uploadsFn({ data: { query: safeQuery, vec: embedded.vec ? Array.from(embedded.vec) : null } })
      .then(({ passages }) => live && setUploads({ q, items: passages, failed: false }))
      .catch(() => live && setUploads({ q, items: [], failed: true }));
    return () => {
      live = false;
    };
  }, [query, safeQuery, embedding, embedded, session, uploadsFn]);
  // Passages found for another complaint are never shown under this one.
  const currentUploads = uploads.q === query.trim() ? uploads : null;


  // A single, ordered view of the page's current background work. Products
  // render immediately; this line (at most one message) explains what is still
  // running so search control, results and literature never contradict each other.
  const activeTask = useMemo(() => {
    if (litLoading && litError === null && query.trim()) {
      return { label: "Searching recent medical literature…" };
    }
    if (embedding && query.trim()) {
      return { label: "Improving results with semantic search…" };
    }
    return null;
  }, [litLoading, litError, embedding, query]);

  // Reset report on new complaint
  useEffect(() => {
    setReport(null);
    setReportError(null);
  }, [query]);

  // Active ingredients of the matched products: literature must link the
  // complaint to these components, not just mention the complaint.
  const litIngredients = useMemo(
    () => searchIngredients(matches.slice(0, 4).map((m) => m.product)),
    [matches],
  );

  // Fetch recent literature for the complaint (cached server-side). Runs in the
  // background and can never hold the page in a loading state: the server call
  // is timeout-bounded and a client watchdog clears the "Searching…" indicator
  // even in the worst case.
  useEffect(() => {
    const q = query.trim();
    if (!q || !safeQuery || !useLiterature || !session || matches.length === 0) {
      setLiterature([]);
      setLitError(null);
      setLitLoading(false);
      return;
    }
    // Papers found for the previous complaint must not appear under this one.
    if (litQueryRef.current !== q) {
      litQueryRef.current = q;
      setLiterature([]);
    }
    let cancelled = false;
    litSettledRef.current = false;
    setLitLoading(true);
    setLitError(null);
    const handle = setTimeout(() => {
      literatureFn({
        data: { query: safeQuery, yearsBack: 5, limit: 25, ingredients: litIngredients },
      })
        .then(({ items, error }) => {
          if (cancelled) return;
          litSettledRef.current = true;
          setLiterature(items);
          setLitError(error ?? null);
        })
        .catch(() => {
          if (cancelled) return;
          litSettledRef.current = true;
          setLiterature([]);
          setLitError(
            "Medical literature search is temporarily unavailable. Please try again later.",
          );
        })
        .finally(() => {
          if (!cancelled) setLitLoading(false);
        });
    }, 600);
    // Transport-level watchdog: the server call self-aborts after ~15s, so the
    // spinner is always cleared shortly after by this 60s client cap (search + background validation).
    const watchdog = setTimeout(() => {
      if (cancelled) return;
      setLitLoading(false);
      if (!litSettledRef.current) {
        setLitError("Medical literature search timed out. Showing product results only.");
      }
    }, 20000);
    return () => {
      cancelled = true;
      clearTimeout(handle);
      clearTimeout(watchdog);
    };
  }, [query, safeQuery, useLiterature, matches.length, session, literatureFn, litIngredients]);

  // Analytics (registered users only) + persistent search history
  useEffect(() => {
    const q = query.trim();
    if (!q || q.length < 2) return;
    // Wait for the final (semantic) result: one search is recorded exactly once.
    if (embedding || !session) return;
    const handle = setTimeout(() => {
      if (lastLoggedRef.current === q) return;
      lastLoggedRef.current = q;
      logFn({
        data: {
          query: safeQuery || UNRECOGNISED_SEARCH,
          result_count: matches.length,
          mode: qVec ? "hybrid" : "keyword",
        },
      }).catch(() => {});
      // Governance/analytics only — never influences ranking or recommendations.
      const complaint = normalizeComplaint(safeQuery, topIndication);
      track({ event_type: "search_performed", complaint_id: complaint, result_count: matches.length });
      if (matches.length === 0) {
        track({ event_type: "search_no_result", complaint_id: complaint, result_count: 0 });
      }
      if (!safeQuery) return;
      saveHistoryFn({
        data: {
          query: safeQuery,
          products: matches.map((m) => m.product),
          result_count: matches.length,
        },
      })
        .then(({ id }) => {
          if (id) historyIdsRef.current.set(q, id);
        })
        .catch(() => {});
    }, 1200);
    return () => clearTimeout(handle);
  }, [query, safeQuery, topIndication, matches, qVec, embedding, logFn, session, saveHistoryFn]);

  async function onToggleFavorite(
    item_type: "product" | "complaint",
    item_key: string,
    label?: string,
  ) {
    if (!session) return;
    const k = `${item_type}:${item_key}`;
    const mark = (on: boolean) =>
      setFavorites((prev) => {
        const next = new Set(prev);
        if (on) next.add(k);
        else next.delete(k);
        return next;
      });
    const before = favorites.has(k);
    mark(!before);
    try {
      const { favorited: adding } = await toggleFavoriteFn({
        data: { item_type, item_key, label: label ?? item_key },
      });
      mark(adding);
      if (item_type === "product") {
        track({ event_type: adding ? "product_favorited" : "product_unfavorited", product_id: item_key });
        if (adding) track({ event_type: "product_saved", product_id: item_key });
      } else if (adding) {
        track({ event_type: "search_saved", complaint_id: normalizeComplaint(item_key) });
      }
    } catch {
      mark(before); // not saved, so do not show it as saved
    }
  }

  async function handleReport() {
    // Everything below belongs to this complaint, even if the doctor searches for
    // another one while the report is being written.
    const q = query.trim();
    const isCurrent = () => queryRef.current.trim() === q;
    if (reporting || !matches.length) return;
    setReportingFor(q);
    setReportError(null);
    try {
      let lit = literature;
      let litFailed = litError !== null;
      if (useLiterature && lit.length === 0) {
        try {
          const { items, error } = await literatureFn({
            data: { query: safeQuery, yearsBack: 5, limit: 25, ingredients: litIngredients },
          });
          lit = items;
          litFailed = !!error;
          if (isCurrent()) setLiterature(items);
        } catch {
          lit = [];
          litFailed = true;
        }
      }
      const { markdown } = await reportFn({
        data: {
          complaint: safeQuery || "Unspecified complaint",
          products: matches.slice(0, 6).map((m) => ({
            name: m.product,
            matchedIndications: m.matchedIndications,
            otherIndications: m.otherIndications,
            passages: [
              ...m.passages.slice(0, 6).map((p) => ({
                section: p.section,
                page: p.page,
                sourceName: p.sourceName ?? null,
                text: p.text.slice(0, 800),
              })),
              // Uploaded passages support a product only when they name it.
              ...(currentUploads?.items ?? [])
                .filter((p) => p.products.includes(m.product))
                .slice(0, 2)
                .map((p) => ({
                  section: null,
                  page: p.page,
                  sourceName: p.title,
                  text: p.text.slice(0, 800),
                })),
            ],
          })),
          literatureStatus: !useLiterature ? "off" : litFailed && !lit.length ? "failed" : "ok",
          literature: (useLiterature ? lit : []).slice(0, 12).map((l) => ({
            title: l.title,
            authors: l.authors,
            journal: l.journal,
            year: l.year,
            doi: l.doi,
            pmid: l.pmid,
            pmcid: l.pmcid ?? null,
            pubType: l.pubType,
            scope: l.scope,
          })),
        },
      });
      if (isCurrent()) setReport(markdown);
      const historyId = historyIdsRef.current.get(q) ?? null;
      track({
        event_type: "report_generated",
        complaint_raw: safeQuery,
        report_id: historyId,
        result_count: matches.length,
      });
      if (session && historyId) {
        attachReportFn({
          data: { id: historyId, report_markdown: markdown.slice(0, 60000) },
        }).catch(() => {});
        track({ event_type: "report_saved", report_id: historyId });
      }
    } catch (e) {
      if (isCurrent()) {
        setReportError(e instanceof Error ? e.message : "Failed to generate report");
      }
    } finally {
      setReportingFor((cur) => (cur === q ? null : cur));
    }
  }

  const hasQuery = !!query.trim();

  const searchBox = (
    <SearchBox
      query={query}
      setQuery={setQuery}
      ready={ready}
      qVec={qVec}
      embedding={embedding}
      large={!hasQuery}
      onSubmit={() => guardSearch(query)}
    />
  );

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="sr-only">Restoring your session…</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="brand-header sticky top-0 z-30 print:hidden">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 sm:px-6">
          <button
            type="button"
            onClick={() => setQuery("")}
            className="flex min-w-0 items-center gap-3 text-left"
          >
            <BrandLogo className="sm:h-20" />
            <span className="hidden h-10 w-px shrink-0 bg-border lg:block" />
            <span className="hidden min-w-0 lg:block">
              <span className="block truncate text-base font-semibold tracking-tight text-brand-blue">
                AMS Product Advisor
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                Clinical decision support
              </span>
            </span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {isAdmin && (
              <Link to="/admin">
                <Button variant="outline" size="sm" className="rounded-full">
                  <ShieldCheck className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Admin</span>
                </Button>
              </Link>
            )}
            {session ? (
              <>
                <Link to="/products">
                  <Button variant="outline" size="sm" className="rounded-full">
                    <Pill className="h-4 w-4 sm:mr-1" />
                    <span className="hidden sm:inline">Products</span>
                  </Button>
                </Link>
                <Link to="/activity">
                  <Button variant="outline" size="sm" className="rounded-full">
                    <LayoutDashboard className="h-4 w-4 sm:mr-1" />
                    <span className="hidden sm:inline">My activity</span>
                  </Button>
                </Link>
                <Link to="/dashboard">
                  <Button variant="ghost" size="sm" className="hidden rounded-full sm:inline-flex">
                    Dashboard
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full"
                  disabled={signingOut}
                  onClick={() => {
                    if (window.confirm("Sign out from this device?")) void signOut();
                  }}
                  title={session.email}
                >
                  {signingOut ? (
                    <Loader2 className="h-4 w-4 animate-spin sm:mr-1" />
                  ) : (
                    <LogOut className="h-4 w-4 sm:mr-1" />
                  )}
                  <span className="hidden sm:inline">
                    {signingOut ? "Signing out…" : "Sign out"}
                  </span>
                </Button>
              </>
            ) : (
              <Link to="/auth" search={{ next: "/" }}>
                <Button variant="ghost" size="sm" className="rounded-full">
                  <LogIn className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Sign in</span>
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      {!hasQuery ? (
        <div className="brand-backdrop">
        <main className="mx-auto max-w-5xl px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
          <section className="animate-fade-in text-center">
            <h1 className="text-3xl font-bold tracking-tight text-brand-blue sm:text-[2.6rem] sm:leading-tight">
              AMS Product Advisor
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
              Complaint-driven clinical decision support — matched AMS products with official
              indications, indexed monograph evidence and recent peer-reviewed literature.
            </p>

            <div className="mx-auto mt-9 max-w-3xl">{searchBox}</div>
            <p className="mx-auto mt-3 max-w-2xl text-xs text-muted-foreground">
              Please don't enter patient names or numbers. Only recognised clinical terms are saved
              or used to search the literature.
            </p>

            <label className="mx-auto mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm shadow-sm transition-colors hover:bg-accent">
              <input
                type="checkbox"
                checked={useLiterature}
                onChange={(e) => {
                  setUseLiterature(e.target.checked);
                  if (session) track({ event_type: "recent_literature_enabled_or_disabled" });
                }}
                className="h-4 w-4 accent-primary"
              />
              <span className="font-medium text-foreground">Include recent literature</span>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                PubMed · PMC · Europe PMC · last 5y
              </span>
            </label>
          </section>

          <section className="mt-12">
            <h2 className="mb-4 text-center text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Quick complaint shortcuts
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {SHORTCUTS.map((s, i) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => guardComplaint(s.label)}
                  style={{ animationDelay: `${i * 35}ms` }}
                  className="surface-card hover-lift animate-fade-in group p-4 text-left hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Activity className="h-4 w-4" />
                  </span>
                  <p className="mt-3 text-sm font-semibold leading-snug text-foreground">
                    {s.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{s.hint}</p>
                </button>
              ))}
            </div>
          </section>

          <section className="mt-10">
            <h2 className="mb-3 text-center text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              All common patient complaints
            </h2>
            <div className="flex flex-wrap justify-center gap-2">
              {COMPLAINTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => guardComplaint(c)}
                  className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:text-primary"
                >
                  {c}
                </button>
              ))}
            </div>
          </section>
        </main>
        </div>
      ) : (
        <>
          <div className="border-b border-border/70 bg-card/60 print:hidden">
            <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
              {searchBox}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs shadow-sm transition-colors hover:bg-accent">
                  <input
                    type="checkbox"
                    checked={useLiterature}
                    onChange={(e) => {
                      setUseLiterature(e.target.checked);
                      if (session) track({ event_type: "recent_literature_enabled_or_disabled" });
                    }}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  <span className="font-medium text-foreground">Include recent literature</span>
                </label>
                {COMPLAINTS.slice(0, 8).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => guardComplaint(c)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      query === c
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-primary"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <StatusLine task={activeTask} litError={litError} />
            </div>
          </div>

          <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
            {!session ? (
              <SignInGate nextPath={authNext(query)} onSignIn={() => guardSearch(query)} />
            ) : matches.length === 0 && embedding ? (
              <div className="surface-card flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" /> Searching products…
              </div>
            ) : matches.length === 0 ? (
              <EmptyResults query={query} />
            ) : (
              <>
                <div className="mb-6 grid gap-3 print:hidden sm:flex sm:flex-wrap sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold tracking-tight text-foreground sm:truncate sm:text-lg">
                      {matches.length} product{matches.length === 1 ? "" : "s"} for “{query.trim()}”
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      Matched against the AMS indication database
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {session && safeQuery && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-10 flex-1 gap-1.5 rounded-full sm:flex-none"
                        onClick={() =>
                          onToggleFavorite("complaint", safeQuery.toLowerCase(), safeQuery)
                        }
                      >
                        <Star
                          className={`h-4 w-4 ${
                            favorites.has(`complaint:${safeQuery.toLowerCase()}`)
                              ? "fill-primary text-primary"
                              : ""
                          }`}
                        />
                        {favorites.has(`complaint:${safeQuery.toLowerCase()}`)
                          ? "Saved"
                          : "Save complaint"}
                      </Button>
                    )}
                    <Button
                      onClick={handleReport}
                      disabled={reporting}
                      className="bg-gradient-primary h-10 flex-1 gap-2 rounded-full px-4 text-sm font-semibold shadow-md transition-all hover:shadow-lg disabled:opacity-70 sm:flex-none sm:px-5"
                    >
                      {reporting ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <Wand2 className="h-4 w-4 shrink-0" />
                      )}
                      <span className="truncate">
                        {reporting
                          ? "Building report…"
                          : report
                            ? "Regenerate report"
                            : "Clinical Evidence Report"}
                      </span>
                    </Button>
                  </div>
                </div>


                {reportError && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    {reportError}
                  </div>
                )}

                {reporting && !report && <LoadingPanel />}

                {report && (
                  <ClinicalReport
                    markdown={report}
                    complaint={query.trim()}
                    onDismiss={() => setReport(null)}
                  />
                )}

                <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
                  {matches.map((m, i) => (
                    <ProductCard
                      key={m.product}
                      index={i}
                      // First card full width; the last one too when it would sit alone in its row.
                      featured={i === 0 || (i === matches.length - 1 && matches.length % 2 === 0)}
                      closest={
                        i === 0 &&
                        matches.length > 1 &&
                        Math.round(m.score * 100) > Math.round(matches[1].score * 100)
                      }
                      match={m}
                      complaint={query}
                      literature={literature}
                      literatureReady={useLiterature && !!session && !litLoading && !litError}
                      canFavorite={!!session}
                      favorited={favorites.has(`product:${m.product}`)}
                      onToggleFavorite={() => onToggleFavorite("product", m.product, m.product)}
                    />
                  ))}
                </div>

                {literature.length > 0 && (
                  <Collapsible
                    className="mt-8"
                    icon={<BookOpen className="h-4 w-4 text-primary" />}
                    title={`Peer-reviewed literature (${Math.min(literature.length, 12)})`}
                    subtitle={
                      literature.every((l) => !l.scope || l.scope === "recent")
                        ? "PubMed · PMC · Europe PMC · last 5 years"
                        : "Few recent studies of these ingredients: older or condition-only papers are marked"
                    }
                  >
                    <ol className="space-y-3">
                      {literature.slice(0, 12).map((l, i) => (
                        <li
                          key={i}
                          className="rounded-xl border border-border/70 bg-background p-4 transition-colors hover:border-primary/30"
                        >
                          <details className="group">
                            <summary
                              aria-label={`Show full paper details: ${l.title}`}
                              className="flex cursor-pointer list-none items-start justify-between gap-3 marker:content-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="mb-1.5 flex flex-wrap items-center gap-2">
                                  <Badge
                                    variant="secondary"
                                    className="rounded-full text-[10px] font-medium"
                                  >
                                    {l.pubType.split(";")[0]}
                                  </Badge>
                                  {(l.scope === "older" || l.scope === "condition") && (
                                    <Badge variant="outline" className="rounded-full text-[10px]">
                                      {l.scope === "older"
                                        ? "Older study"
                                        : "About the condition, not the product"}
                                    </Badge>
                                  )}
                                  <span className="text-[11px] text-muted-foreground">
                                    {l.publicationDate || l.year}
                                  </span>
                                </span>
                                <span className="block line-clamp-2 break-words text-sm font-semibold leading-snug text-foreground">
                                  {l.title}
                                </span>
                                <span className="mt-1 block break-words text-xs text-muted-foreground">
                                  {[l.journal, l.authors].filter(Boolean).join(" · ")}
                                </span>
                              </span>
                              <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                            </summary>

                            <div className="mt-4 space-y-4 border-t border-border/70 pt-4">
                              <div>
                                <h3 className="text-xs font-semibold text-muted-foreground">Full title</h3>
                                <p className="mt-1 break-words text-sm font-medium leading-relaxed text-foreground">
                                  {l.title}
                                </p>
                              </div>
                              <dl className="grid gap-3 text-xs sm:grid-cols-2">
                                <div className="min-w-0">
                                  <dt className="font-semibold text-muted-foreground">Authors</dt>
                                  <dd className="mt-1 break-words leading-relaxed text-foreground">
                                    {l.authors || "Not reported"}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="font-semibold text-muted-foreground">Journal</dt>
                                  <dd className="mt-1 break-words leading-relaxed text-foreground">
                                    {l.journal || "Not reported"}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="font-semibold text-muted-foreground">Publication date</dt>
                                  <dd className="mt-1 text-foreground">
                                    {l.publicationDate || l.year || "Not reported"}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="font-semibold text-muted-foreground">Study type</dt>
                                  <dd className="mt-1 text-foreground">{l.pubType}</dd>
                                </div>
                              </dl>
                              <section>
                                <h3 className="text-xs font-semibold text-muted-foreground">Abstract</h3>
                                <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-foreground/90">
                                  {l.abstract || "An abstract was not supplied by the source."}
                                </p>
                              </section>
                              <div className="flex flex-col gap-2 border-t border-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
                                <a
                                  href={
                                    l.pmcid
                                      ? `https://pmc.ncbi.nlm.nih.gov/articles/${l.pmcid}/`
                                      : l.doi
                                        ? `https://doi.org/${l.doi}`
                                        : l.pmid
                                          ? `https://europepmc.org/article/MED/${l.pmid}`
                                          : l.url
                                  }
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() =>
                                    track({
                                      event_type: "reference_opened",
                                      reference_id: l.doi ?? l.pmid ?? l.pmcid ?? l.title,
                                    })
                                  }
                                  className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                                >
                                  <Link2 className="h-3.5 w-3.5" />
                                  {l.pmcid ? "Open full text at PMC" : l.doi ? "Open publisher article page" : "Open article page"}
                                </a>
                                <LitLinks item={l} />
                              </div>
                              {l.validated && (
                                <p className="text-xs text-primary">
                                  ✓ Validated{l.validationNote ? ` — ${l.validationNote}` : ""}
                                </p>
                              )}
                            </div>
                          </details>
                        </li>
                      ))}
                    </ol>
                  </Collapsible>
                )}
              </>
            )}
            {session && currentUploads && (
              <UploadedPassages passages={currentUploads.items} error={currentUploads.failed} />
            )}
          </main>
        </>
      )}

      <AuthGate pending={pending} onClose={closeGate} onSuccess={resumePending} />
    </div>
  );
}

function SearchBox({
  query,
  setQuery,
  ready,
  qVec,
  embedding,
  large,
  onSubmit,
}: {
  query: string;
  setQuery: (v: string) => void;
  ready: boolean;
  qVec: Float32Array | null;
  embedding: boolean;
  large: boolean;
  onSubmit?: () => void;
}) {
  return (
    <div className="relative">
      <Search
        className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground sm:left-5 ${
          large ? "h-4.5 w-4.5 sm:h-5 sm:w-5" : "h-4 w-4 sm:h-4.5 sm:w-4.5"
        }`}
      />
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit?.();
        }}
        aria-label="Search by patient complaint, diagnosis, symptom, laboratory finding or product"
        placeholder="Search by patient complaint, diagnosis, symptom, laboratory finding or product..."
        className={`w-full rounded-full border border-border bg-card pl-11 text-foreground shadow-[var(--shadow-card)] outline-none transition-all placeholder:text-muted-foreground/80 focus:border-primary/40 focus:ring-4 focus:ring-ring/15 sm:pl-13 ${
          large
            ? "h-14 pr-20 text-[15px] sm:h-16 sm:pr-44 sm:text-[17px]"
            : "h-12 pr-20 text-sm sm:h-13 sm:pr-40 sm:text-base"
        }`}

      />

      <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          disabled
          title="Voice search — coming soon"
          aria-label="Voice search (coming soon)"
          className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground/60"
        >
          <Mic className="h-4 w-4" />
        </button>
        <span
          className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
            ready && qVec
              ? "border-primary/25 bg-primary/10 text-primary"
              : "border-border bg-muted text-muted-foreground"
          }`}
        >
          <Sparkles className="h-3 w-3" />
          {ready && qVec ? "Semantic" : "Keyword"}
        </span>
      </div>
    </div>
  );
}

/**
 * A single line that always says what the page is still doing. At most one
 * background task is shown (literature wins over the semantic upgrade), and an
 * optional literature error replaces the task message. Renders nothing when
 * the page is fully ready, in a fixed-height slot to avoid layout shift.
 */
function StatusLine({
  task,
  litError,
}: {
  task: { label: string } | null;
  litError: string | null;
}) {
  return (
    <div className="min-h-[1.25rem]">
      {litError && !task ? (
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
          <Info className="h-3 w-3" /> {litError}
        </p>
      ) : task ? (
        <p
          className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
          aria-live="polite"
        >
          <Loader2 className="h-3 w-3 animate-spin" /> {task.label}
        </p>
      ) : null}
    </div>
  );
}

const REPORT_STEPS = [
  "Reviewing clinical monographs…",
  "Searching recent medical literature…",
  "Synthesising clinical evidence…",
  "Preparing clinical report…",
];

function LoadingPanel() {
  const steps = REPORT_STEPS;
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => (s + 1) % steps.length), 1800);
    return () => clearInterval(t);
  }, [steps.length]);
  return (
    <div className="surface-card animate-fade-in mb-6 p-8 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary/10">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
      <p className="mt-4 text-sm font-medium text-foreground">{steps[step]}</p>
      <div className="mx-auto mt-5 max-w-md space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-3 animate-pulse rounded-full bg-muted" />
        ))}
      </div>
    </div>
  );
}

function EmptyResults({ query }: { query: string }) {
  return (
    <div className="surface-card animate-fade-in p-12 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-muted">
        <Microscope className="h-6 w-6 text-muted-foreground" />
      </div>
      <h2 className="mt-5 text-lg font-semibold text-foreground">
        No matching products were identified.
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Nothing in the AMS indication database matches “{query.trim()}”. Try another complaint or
        use different keywords.
      </p>
    </div>
  );
}

/** Absolute path used as the /auth `next` target, preserving the chosen query. */
function authNext(q: string): string {
  // This address passes through the sign-in providers: clinical terms only.
  const trimmed = clinicalText(q);
  return trimmed ? `/?q=${encodeURIComponent(trimmed)}` : "/";
}

function SignInGate({ nextPath, onSignIn }: { nextPath: string; onSignIn: () => void }) {
  return (
    <div className="surface-card animate-fade-in p-12 text-center">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10">
        <ShieldCheck className="h-6 w-6 text-primary" />
      </div>
      <h2 className="mt-5 text-lg font-semibold text-foreground">
        Sign in to view recommendations
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        Matched AMS products, official indications and the clinical evidence report are only
        available to authorised users. Sign in to continue — no password needed, we'll email you a
        secure sign-in link.
      </p>
      <div className="mt-6 flex justify-center">
        <Button className="gap-2 rounded-full" onClick={onSignIn}>
          <LogIn className="h-4 w-4" />
          Sign in to continue
        </Button>
      </div>
      <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
        Taking you to {nextPath === "/" ? "the homepage" : `“${nextPath}”`} after sign-in to pick up
        where you left off.
      </p>
    </div>
  );
}

function Collapsible({
  title,
  subtitle,
  icon,
  children,
  className = "",
  defaultOpen = false,
  alwaysPrint = false,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  defaultOpen?: boolean;
  /** Include the content when printing even while collapsed on screen. */
  alwaysPrint?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`surface-card overflow-hidden ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-accent/60 sm:gap-3 sm:px-5 sm:py-4"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">{title}</span>
          {subtitle && (
            <span className="block truncate text-xs text-muted-foreground">{subtitle}</span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {(open || alwaysPrint) && (
        <div
          className={`animate-fade-in border-t border-border/70 p-4 sm:p-5 ${
            open ? "" : "hidden print:block"
          }`}
        >
          {children}
        </div>
      )}
    </section>
  );
}

function LitLinks({ item }: { item: LiteratureItem }) {
  const links = [
    item.pmid && { label: "PubMed", href: `https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/` },
    item.pmcid && { label: "PMC", href: `https://pmc.ncbi.nlm.nih.gov/articles/${item.pmcid}/` },
    item.doi && { label: "Publisher", href: `https://doi.org/${item.doi}` },
    item.doi && {
      label: "CrossRef",
      href: `https://search.crossref.org/?q=${encodeURIComponent(item.doi)}`,
    },
  ].filter(Boolean) as { label: string; href: string }[];
  if (!links.length) return null;
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {links.map((l) => (
        <a
          key={l.label}
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            track({
              event_type: l.label === "Publisher" ? "monograph_opened" : "reference_opened",
              reference_id: item.doi ?? item.pmid ?? item.pmcid ?? l.label,
            })
          }
          className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-primary transition-colors hover:border-primary/40 hover:bg-primary/5"
        >
          <Link2 className="h-3 w-3" />
          {l.label}
        </a>
      ))}
    </div>
  );
}

/* ---------- Clinical report ---------- */

const REPORT_SECTION_ICONS: { test: RegExp; icon: React.ReactNode }[] = [
  { test: /executive/i, icon: <ClipboardList className="h-4 w-4 text-primary" /> },
  { test: /guideline/i, icon: <ShieldCheck className="h-4 w-4 text-primary" /> },
  { test: /medication|product summary/i, icon: <Pill className="h-4 w-4 text-primary" /> },
  { test: /interpretation|evidence/i, icon: <FlaskConical className="h-4 w-4 text-primary" /> },
  { test: /takeaway/i, icon: <Sparkles className="h-4 w-4 text-primary" /> },
  { test: /reference/i, icon: <BookOpen className="h-4 w-4 text-primary" /> },
  { test: /link/i, icon: <Link2 className="h-4 w-4 text-primary" /> },
];

function sectionIcon(title: string) {
  return (
    REPORT_SECTION_ICONS.find((s) => s.test.test(title))?.icon ?? (
      <FileText className="h-4 w-4 text-primary" />
    )
  );
}

function splitReport(markdown: string) {
  const lines = markdown.split("\n");
  const intro: string[] = [];
  const sections: { title: string; body: string[] }[] = [];
  let current: { title: string; body: string[] } | null = null;
  for (const line of lines) {
    const m = /^##\s+(.*)$/.exec(line.trim());
    if (m) {
      if (current) sections.push(current);
      current = { title: m[1].replace(/[#*]/g, "").trim(), body: [] };
    } else if (current) {
      current.body.push(line);
    } else {
      intro.push(line);
    }
  }
  if (current) sections.push(current);
  return { intro: intro.join("\n").trim(), sections };
}

function ClinicalReport({
  markdown,
  complaint,
  onDismiss,
}: {
  markdown: string;
  complaint: string;
  onDismiss: () => void;
}) {
  const { intro, sections } = useMemo(() => splitReport(markdown), [markdown]);
  const introTitle = intro.replace(/^#\s*/, "").split("\n")[0]?.replace(/[#*]/g, "").trim();

  return (
    <div id="clinical-report" className="animate-fade-in mb-10 print:m-0">
      <div className="surface-card overflow-hidden print:rounded-none print:border-0 print:shadow-none">
        <div className="bg-gradient-primary grid gap-3 px-4 py-4 print:hidden sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:px-6 sm:py-5">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-primary-foreground">
              <Sparkles className="h-4 w-4 shrink-0" /> Clinical Evidence Report
            </p>
            <p className="mt-0.5 truncate text-xs text-primary-foreground/80">
              {introTitle && introTitle.length < 90 ? introTitle : complaint}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                track({ event_type: "report_exported", complaint_raw: clinicalText(complaint) });
                window.print();
              }}
              className="h-9 flex-1 gap-1.5 rounded-full sm:flex-none"
            >
              <Printer className="h-4 w-4" /> Export PDF
            </Button>

            <button
              type="button"
              onClick={onDismiss}
              className="grid h-9 w-9 place-items-center rounded-full text-primary-foreground/80 transition-colors hover:bg-primary-foreground/15 hover:text-primary-foreground"
              aria-label="Dismiss report"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mb-4 hidden items-center gap-3 border-b pb-3 print:flex">
          <BrandLogo className="h-20 sm:h-20" />
        </div>

        <div className="space-y-3 bg-muted/30 p-3 sm:space-y-4 sm:p-6 print:bg-white print:p-0">
          {sections.length === 0 ? (
            <article className="surface-card p-4 sm:p-6">

              <Markdown>{markdown}</Markdown>
            </article>
          ) : (
            sections.map((s) =>
              /reference|link/i.test(s.title) ? (
                <Collapsible
                  key={s.title}
                  icon={sectionIcon(s.title)}
                  title={s.title}
                  subtitle="Expand to view full list"
                  alwaysPrint
                >
                  <Markdown>{s.body.join("\n")}</Markdown>
                </Collapsible>
              ) : (
                <article key={s.title} className="surface-card p-4 sm:p-6">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-primary">
                    {sectionIcon(s.title)}
                    {s.title}
                  </h3>
                  <Markdown>{s.body.join("\n")}</Markdown>
                </article>
              ),
            )
          )}

          <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
            AI-generated from the indexed documents and literature below. Always verify against the
            cited sources.
          </p>
        </div>
      </div>
    </div>
  );
}

function Markdown({ children }: { children: string }) {
  return (
    <div className="max-w-none text-sm leading-relaxed text-foreground/90 [&_em]:italic [&_strong]:font-semibold [&_strong]:text-foreground">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: (p) => (
            <h1 className="mb-2 text-lg font-bold tracking-tight text-foreground" {...p} />
          ),
          h2: (p) => (
            <h2 className="mt-6 mb-2 text-base font-semibold text-foreground" {...p} />
          ),
          h3: (p) => <h3 className="mt-4 mb-1.5 text-[15px] font-semibold text-foreground" {...p} />,
          h4: (p) => <h4 className="mt-3 mb-1 text-sm font-semibold text-foreground" {...p} />,
          p: (p) => <p className="my-2.5" {...p} />,
          ul: (p) => <ul className="my-2.5 list-disc space-y-1.5 pl-5" {...p} />,
          ol: (p) => <ol className="my-2.5 list-decimal space-y-1.5 pl-5" {...p} />,
          hr: () => <hr className="my-6 border-border" />,
          a: (p) => (
            <a
              className="font-medium text-primary underline underline-offset-2"
              target="_blank"
              rel="noopener noreferrer"
              {...p}
            />
          ),
          table: (p) => (
            <div className="my-4 overflow-x-auto rounded-xl border border-border">
              <table className="w-full border-collapse text-xs" {...p} />
            </div>
          ),
          thead: (p) => (
            <thead
              className="sticky top-0 bg-muted/80 backdrop-blur supports-[backdrop-filter]:bg-muted/70"
              {...p}
            />
          ),
          tbody: (p) => <tbody className="[&_tr:nth-child(even)]:bg-muted/30" {...p} />,
          th: (p) => (
            <th
              className="border-b border-border px-3.5 py-2.5 text-left font-semibold text-foreground"
              {...p}
            />
          ),
          td: (p) => (
            <td className="border-b border-border/60 px-3.5 py-2.5 align-top" {...p} />
          ),
          blockquote: (p) => (
            <blockquote
              className="my-3 rounded-r-lg border-l-2 border-primary/40 bg-muted/40 py-2 pl-3 italic"
              {...p}
            />
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

/* ---------- Product card ---------- */

// Based on AMS catalogue passages only, so the labels must not suggest clinical proof.
function evidenceLevel(match: ProductMatch) {
  const n = match.passages.length;
  if (match.score >= 0.75 && n >= 3)
    return { label: "Strong catalogue match", cls: "border-transparent bg-success/15 text-success" };
  if (n >= 1)
    return { label: "Catalogue match", cls: "border-transparent bg-warning/20 text-warning-foreground" };
  return { label: "Clinical recommendation", cls: "border-border bg-muted text-muted-foreground" };
}

function ProductCard({
  match,
  complaint,
  literature,
  literatureReady,
  canFavorite,
  favorited,
  onToggleFavorite,
  index,
  featured,
  closest,
}: {
  match: ProductMatch;
  complaint: string;
  literature: LiteratureItem[];
  /** True once the literature search has finished without an error. */
  literatureReady: boolean;
  canFavorite: boolean;
  favorited: boolean;
  onToggleFavorite: () => void;
  index: number;
  /** Full-width card with the photo beside the text. */
  featured: boolean;
  /** Scores strictly higher than every other result. */
  closest: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Matched indications first, then every other official one.
  const indications = [
    ...match.matchedIndications,
    ...match.allIndications.filter((i) => !match.matchedIndications.includes(i)),
  ];
  const evidence = evidenceLevel(match);

  const rationale = match.passages[0]?.text ?? null;
  const relevantLit = useMemo(
    () =>
      papersForProduct(literature, match.product, {
        phrases: complaintPhrases(complaint),
        core: coreTokens(complaintTokens(complaint)),
      }),
    [literature, complaint, match.product],
  );

  const percent = Math.round(match.score * 100);

  return (
    <article
      style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
      className={`surface-card animate-fade-in flex flex-col overflow-hidden transition-colors hover:border-primary/40 ${
        featured ? "md:flex-row lg:col-span-2" : ""
      }`}
    >
      <div className={`relative shrink-0 ${featured ? "md:w-[19rem] lg:w-[23rem]" : ""}`}>
        <ProductPhoto
          product={match.product}
          className={featured ? "h-80 md:h-full md:min-h-[27rem]" : "h-80"}
          imageClassName={featured ? "h-72 md:h-[23rem]" : "h-72"}
        />
        {closest && (
          <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-brand-blue px-3 py-1 text-xs font-semibold text-white shadow-sm">
            Closest match
          </span>
        )}
        {canFavorite && (
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={favorited ? "Remove from favorites" : "Add to favorites"}
            title={favorited ? "Remove from favorites" : "Add to favorites"}
            className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-card/90 text-muted-foreground shadow-sm ring-1 ring-border transition-colors hover:text-primary"
          >
            <Star className={`h-5 w-5 ${favorited ? "fill-primary text-primary" : ""}`} />
          </button>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 space-y-4 p-4 text-sm sm:space-y-5 sm:p-6">
          <div>
            <h3
              className={`break-words font-bold tracking-tight text-brand-blue ${
                featured ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"
              }`}
            >
              {match.product}
            </h3>
            <div className="mt-3 flex items-center gap-3">
              <div aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
                />
              </div>
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {percent}% match
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${evidence.cls}`}
              >
                <ShieldCheck className="h-3 w-3" />
                {evidence.label}
              </span>
              {relevantLit.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                  <BookOpen className="h-3 w-3" /> Recent literature
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-primary/5 p-3.5 sm:p-4">
            <Section
              title="Why it matches this complaint"
              icon={<Activity className="h-3.5 w-3.5" />}
            >
              <p className="leading-relaxed text-foreground/90">
                {match.matchedIndications.length
                  ? `Officially indicated for ${match.matchedIndications
                      .slice(0, 3)
                      .join(", ")} — directly addressing "${complaint}".`
                  : `Indicated for related conditions in the AMS complaint database.`}
                {rationale ? ` ${rationale.slice(0, 220).trim()}…` : ""}
              </p>
            </Section>
          </div>

          <Section title="Official indications" icon={<ClipboardList className="h-3.5 w-3.5" />}>
            <ul className="flex flex-wrap gap-1.5">
              {indications.map((i) => {
                const matched = match.matchedIndications.includes(i);
                return (
                  <li
                    key={i}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${
                      matched
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground/90"
                    }`}
                  >
                    {matched && <><Check aria-hidden="true" className="h-3 w-3" /><span className="sr-only">Matches this complaint: </span></>}
                    {i}
                  </li>
                );
              })}
            </ul>
          </Section>

          {(relevantLit.length > 0 || literatureReady) && (
            <Section title="Evidence & literature rationale" icon={<FlaskConical className="h-3.5 w-3.5" />}>
              {relevantLit.length > 0 ? (
                <>
                  <ul className="space-y-2">
                    {relevantLit.map(({ paper: l, match: link }) => (
                      <li key={l.url} className="text-xs leading-relaxed text-foreground/90">
                        <a
                          href={l.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-primary hover:underline"
                        >
                          {l.title.slice(0, 120)}
                        </a>
                        <span className="text-muted-foreground">
                          {" "}
                          — {[l.journal, l.year].filter(Boolean).join(", ")}
                        </span>
                        <span className="mt-0.5 block text-muted-foreground">
                          {link.level === "direct" ? "Direct match" : "Partial match"} · Studied ingredient:{" "}
                          {link.ingredients.join(", ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                    Evidence is for the ingredient, not for this product. Doses in studies may differ from the label.
                  </p>
                </>
              ) : (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  This search found no recent human trial or systematic review linking this product&apos;s key label
                  ingredients to this complaint.
                </p>
              )}
            </Section>
          )}
        </div>

        {match.passages.length > 0 && (
          <div className="border-t border-border/70 p-4">
            <Button
              variant="outline"
              size="sm"
              className="h-10 w-full gap-1.5 rounded-full"
              onClick={() => {
                if (!open) {
                  track({ event_type: "product_details_opened", product_id: match.product });
                }
                setOpen((o) => !o);
              }}
              aria-expanded={open}
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
              />
              {open ? "Hide details" : "View details"}
            </Button>
            {open && (
              <ol className="animate-fade-in mt-3 space-y-3">
                {match.passages.map((p, i) => (
                  <li key={i} className="rounded-xl border border-border/70 bg-background p-3.5">
                    <p className="text-[13px] leading-relaxed text-foreground/90">{p.text}</p>
                    {(p.sourceName || p.section || p.page != null) && (
                      <a
                        href={
                          p.sourceFile
                            ? `${p.sourceFile}${p.page != null ? `#page=${p.page}` : ""}`
                            : "#"
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() =>
                          track({
                            event_type: "evidence_report_opened",
                            product_id: match.product,
                            reference_id: `${p.sourceName ?? "source"}${p.page != null ? `#${p.page}` : ""}`,
                          })
                        }
                        className="mt-2.5 inline-flex flex-wrap items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-primary transition-colors hover:border-primary/40 hover:bg-primary/5"
                      >
                        <BookOpen className="h-3 w-3" />
                        <span className="font-medium">{p.sourceName ?? "Source"}</span>
                        {p.section && p.section !== p.text && (
                          <>
                            <span className="text-muted-foreground">·</span>
                            <span className="text-foreground/80">{p.section}</span>
                          </>
                        )}
                        {p.page != null && (
                          <>
                            <span className="text-muted-foreground">·</span>
                            <span className="inline-flex items-center gap-1">
                              <FileText className="h-3 w-3" /> p. {p.page}
                            </span>
                          </>
                        )}
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        {icon}
        {title}
      </p>
      {children}
    </div>
  );
}
