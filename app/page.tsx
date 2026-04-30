"use client"

import { useState, useRef, useEffect, useCallback } from "react"

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
const BUILD_TS = "v1.0"

type ModelResult = {
  verdict?: "Scam" | "Legitimate"
  scam_probability?: number
  top_scam_indicators?: string[]
  top_legit_indicators?: string[]
  offline?: boolean
  research_f1?: number
  error?: string
}

type AnalysisResponse = {
  ensemble: { verdict: string; confidence: number; votes: string } | null
  models: {
    logistic_regression?: ModelResult
    svm?: ModelResult
    ffnn?: ModelResult
    bert?: ModelResult
  }
}

type HistoryEntry = {
  id: number
  text: string
  verdict: string
  confidence: number
  latency: number
  timestamp: Date
  result: AnalysisResponse
}

const MODEL_META = {
  logistic_regression: { label: "Logistic Regression", short: "LR", desc: "TF-IDF + L2 logistic regression. Interpretable — exposes the exact tokens driving each prediction.", paperF1: 0.930, paperPrecision: 0.931, paperRecall: 0.929 },
  svm: { label: "Support Vector Machine", short: "SVM", desc: "Linear SVM with TF-IDF. High-margin classifier, excels at sparse text features.", paperF1: 0.993, paperPrecision: 0.994, paperRecall: 0.992 },
  ffnn: { label: "Feed-Forward Neural Net", short: "FFNN", desc: "Embedding → Dense network pre-trained on call transcripts, fine-tuned on email data.", paperF1: 0.972, paperPrecision: 0.969, paperRecall: 0.975 },
  bert: { label: "BERT", short: "BERT", desc: "Fine-tuned bert-base-uncased. Highest accuracy in the study — requires GPU.", paperF1: 0.9975, paperPrecision: 0.998, paperRecall: 0.997 },
}

const NIGERIAN_PRINCE_EMAILS = [
  `Dear Friend,

Greetings to you. I wish to accost you with this proposal which I know will be of great benefit to both of us. I am Dr. James Okonkwo, a senior official with the Central Bank of Nigeria. I have in my custody the sum of $47.5 million USD which needs to be transferred overseas for investment purposes.

I require your cooperation to help transfer these funds, and in return, you will receive 35% of the total sum. This matter is strictly confidential. Please respond with your full name, address, and bank account information so we can proceed immediately.

God bless you,
Dr. James Okonkwo`,

  `Dearest One,

I am Barrister Emmanuel Adeyemi, a solicitor based in Lagos, Nigeria. My late client, Mr. Heinrich Brandt, died intestate leaving behind $12.8 million USD in a private bank account. As you share the same surname, I am seeking your cooperation to present you as next of kin so that these funds may be released to us jointly.

You will receive 40% of the total funds for your assistance. All legal paperwork will be handled by my firm. This must be treated with utmost confidentiality. Kindly reply with your full name and telephone number to proceed.

Yours faithfully,
Barrister Emmanuel Adeyemi, Esq.`,

  `Good Day,

I am Mrs. Fatima Al-Hassan, widow of the late General Ibrahim Al-Hassan, former Minister of Petroleum in Khartoum. Before his untimely death, my husband deposited the sum of $31 million USD in a security firm abroad under a fictitious name.

I am contacting you to assist in moving these funds out of the country. You will be entitled to 30% of the total sum. I chose you after much prayer and believe God directed me to you. Please keep this confidential and respond urgently with your personal details.

In God we trust,
Mrs. Fatima Al-Hassan`,

  `ATTENTION: URGENT BUSINESS PROPOSAL

I am Mr. Kwame Asante, Chief Auditor at Ghana Commercial Bank. During a routine audit, I discovered an unclaimed deposit of $8.4 million USD belonging to a foreign national who died without a will or known relatives in 2019.

I am proposing that you stand as the beneficiary to claim these funds. We will share the proceeds — 45% for you, 45% for me, and 10% for expenses. There is no risk involved. Please respond with complete secrecy to avoid jeopardizing this arrangement.

Best regards,
Mr. Kwame Asante
Ghana Commercial Bank, Accra`,
]

const IRS_THREAT_EMAILS = [
  `FINAL NOTICE — IRS ACTION REQUIRED

Your tax account has been flagged for suspicious activity. Failure to respond within 24 hours will result in immediate arrest and criminal prosecution. You owe $4,923 in back taxes.

To avoid arrest, you must purchase iTunes gift cards and call us immediately at 1-800-555-0123 to provide the redemption codes. Do not contact a lawyer or the police as this will only delay the process.

— Internal Revenue Service, Criminal Investigation Division`,

  `URGENT: WARRANT ISSUED FOR YOUR ARREST

This is your final notification from the IRS Fraud Department. A federal arrest warrant has been issued in your name for tax evasion totaling $7,841. Officers have been dispatched to your home address.

To suspend the warrant you must pay immediately via wire transfer to our secure resolution account. Call 1-888-555-0177 within the next two hours or you will be taken into custody. Do NOT hang up on our agents.

— IRS Criminal Enforcement Unit
Case #: IRS-2024-88341`,

  `SOCIAL SECURITY NUMBER SUSPENSION NOTICE

Your Social Security number has been suspended due to suspicious activity and involvement in money laundering across state lines. A lawsuit has been filed against you.

To reactivate your SSN and avoid criminal charges, call our legal department immediately at 1-877-555-0244. Failure to respond will result in immediate arrest by local law enforcement. This is your last chance to resolve this matter before we proceed with prosecution.

— Social Security Administration, Office of Inspector General`,

  `TAX REFUND SEIZURE WARNING

Our records indicate you are owed a federal tax refund of $3,290, however this refund has been frozen pending verification of identity. Due to a processing error you must verify your information immediately or the refund will be forfeited and a penalty of $1,500 will be applied.

To claim your refund and avoid penalties, call 1-866-555-0392 and provide your Social Security number, date of birth, and bank routing number for direct deposit. Act now — this offer expires in 48 hours.

— U.S. Department of Treasury, Refund Processing Center`,
]

const LEGIT_EMAILS = [
  `Hi Grace,\n\nThanks for sending over the updated designs. I took a look and everything looks great — the new navigation structure is much cleaner than what we had before.\n\nOne small note: can we bump the font size on the mobile footer links? They're a bit hard to tap. Otherwise I'm happy to approve this for development.\n\nLet me know if you need anything else before the Wednesday handoff.\n\nBest,\nSarah`,
  `Hey,\n\nJust confirming our 2pm call tomorrow to go over the Q3 roadmap. I've added the Zoom link to the calendar invite — let me know if you didn't get it.\n\nAlso, can you send over the latest version of the deck before then? I want to review the pricing slide before we present.\n\nThanks,\nMarcus`,
  `Hi there,\n\nYour order #48291 has shipped! You can track your package using the link below. Estimated delivery is Thursday, May 1st.\n\nIf you have any questions about your order, reply to this email or visit our help center.\n\nThank you for your purchase,\nThe Team at Bookshop.org`,
  `Good morning,\n\nThis is a reminder that your dentist appointment is scheduled for Friday, May 2nd at 10:30am with Dr. Patel. Please arrive 10 minutes early to complete any paperwork.\n\nTo reschedule, call us at (617) 555-0198 or reply to this email.\n\nSee you soon,\nBrookline Dental`,
]

const EXAMPLES = [
  { label: "Nigerian Prince", pool: NIGERIAN_PRINCE_EMAILS },
  { label: "IRS Threat", pool: IRS_THREAT_EMAILS },
  { label: "Legitimate Email", pool: null },
]

// ── Helpers ───────────────────────────────────────────────────────────────────

function probToPercent(p: number) {
  return Math.round(Math.max(0, Math.min(1, p)) * 100)
}

// Reliable touch handler for iOS — onTouchStart fires before scroll detection
function tap(fn: () => void) {
  return {
    onTouchStart: (e: React.TouchEvent) => { e.preventDefault(); fn() },
    onClick: fn,
  }
}

function StatItem({ to, suffix = "", decimals = 0, label, delay = 0 }: { to: number; suffix?: string; decimals?: number; label: string; delay?: number }) {
  const display = decimals > 0 ? to.toFixed(decimals) : to.toLocaleString()
  return (
    <div className="fade-up" style={{ padding: "14px 10px", textAlign: "center", animationDelay: `${delay}ms` }}>
      <div style={{ fontSize: 18, fontWeight: 800, fontFamily: "monospace", letterSpacing: "-0.02em", marginBottom: 3 }}>
        {display}{suffix}
      </div>
      <div style={{ fontSize: 9, color: "var(--muted)", letterSpacing: "0.04em", textTransform: "uppercase", whiteSpace: "nowrap" }}>
        {label}
      </div>
    </div>
  )
}

// ── Confidence gauge ──────────────────────────────────────────────────────────

function ConfidenceGauge({ probability, verdict }: { probability: number; verdict: string }) {
  const pct = probToPercent(probability)
  const isScam = verdict === "Scam"
  const color = isScam ? "var(--scam)" : "var(--safe)"
  const r = 48
  const circ = 2 * Math.PI * r
  const stroke = circ * probability

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <div style={{ position: "relative", width: 120, height: 120 }}>
        <svg width="120" height="120" style={{ transform: "rotate(-90deg)" }}>
          <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
          <circle
            cx="60" cy="60" r={r} fill="none"
            stroke={color} strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${stroke} ${circ}`}
            style={{ transition: "stroke-dasharray 1.2s cubic-bezier(0.4,0,0.2,1)" }}
          />
        </svg>
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        }}>
          <div style={{ fontSize: 24, fontWeight: 800, fontFamily: "monospace", color, lineHeight: 1 }}>
            {pct}%
          </div>
          <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "monospace", marginTop: 2 }}>
            SCAM PROB
          </div>
        </div>
      </div>
      <div style={{ fontSize: 11, color: "var(--muted)", fontFamily: "monospace" }}>
        {verdict === "Scam" ? "⚠ likely scam" : "✓ likely legitimate"}
      </div>
    </div>
  )
}

// ── Model comparison chart ────────────────────────────────────────────────────

function ModelComparisonChart({ models }: { models: AnalysisResponse["models"] }) {
  const entries = (["logistic_regression", "svm", "ffnn"] as const)
    .map((id) => {
      const r = models[id]
      if (r?.scam_probability === undefined || !r?.verdict) return null
      return { id, label: MODEL_META[id].short, fullLabel: MODEL_META[id].label, prob: r.scam_probability, verdict: r.verdict }
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)

  if (!entries.length) return null

  return (
    <div className="fade-up" style={{
      background: "var(--surface)",
      border: "1px solid var(--border)", borderRadius: 16, padding: "22px 24px",
      marginBottom: 14, animationDelay: "60ms",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
        <span style={{ fontSize: 11, color: "var(--muted)", fontFamily: "monospace", letterSpacing: "0.06em" }}>
          MODEL PROBABILITY COMPARISON
        </span>
        <span className="chart-subtitle" style={{ fontSize: 10, color: "var(--muted)", fontFamily: "monospace" }}>
          scam probability ↓ &nbsp; 50% = decision boundary
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {entries.map(({ id, label, fullLabel, prob, verdict }, i) => {
          const pct = Math.round(prob * 100)
          const color = verdict === "Scam" ? "var(--scam)" : "var(--safe)"
          return (
            <div key={id} style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div className="chart-label" style={{ width: 100, flexShrink: 0 }}>
                <div style={{ fontSize: 11, fontFamily: "monospace", color: "var(--text)", fontWeight: 600 }}>{label}</div>
                <div className="chart-label-full" style={{ fontSize: 9, color: "var(--muted)", marginTop: 1 }}>{fullLabel}</div>
              </div>
              <div style={{ flex: 1, position: "relative", height: 24, borderRadius: 5, overflow: "hidden", background: "rgba(255,255,255,0.04)" }}>
                <div style={{
                  position: "absolute", top: 0, bottom: 0, left: "50%",
                  width: 1, background: "rgba(255,255,255,0.18)", zIndex: 2,
                }} />
                <div style={{
                  position: "absolute", top: 3, bottom: 3, left: 3,
                  width: `calc(${pct}% - 6px)`,
                  background: color,
                  borderRadius: 3,
                  opacity: 0.8,
                  animation: "bar-fill 1s cubic-bezier(0.4,0,0.2,1) both",
                  animationDelay: `${i * 120}ms`,
                }} />
              </div>
              <span style={{ width: 38, textAlign: "right", fontSize: 13, fontWeight: 800, fontFamily: "monospace", color, flexShrink: 0 }}>
                {pct}%
              </span>
            </div>
          )
        })}
      </div>

      <div className="chart-x-axis" style={{ display: "flex", justifyContent: "space-between", marginTop: 8, paddingLeft: 112, paddingRight: 50 }}>
        {["0%", "25%", "50%", "75%", "100%"].map(l => (
          <span key={l} style={{ fontSize: 9, color: "rgba(255,255,255,0.2)", fontFamily: "monospace" }}>{l}</span>
        ))}
      </div>
    </div>
  )
}

// ── Model card ────────────────────────────────────────────────────────────────

function VerdictBadge({ verdict }: { verdict: string }) {
  const isScam = verdict === "Scam"
  return (
    <span style={{
      display: "inline-block", padding: "2px 8px", borderRadius: 4,
      fontSize: 11, fontWeight: 700, fontFamily: "monospace", letterSpacing: "0.05em",
      color: isScam ? "var(--scam)" : "var(--safe)",
      background: isScam ? "var(--scam-dim)" : "var(--safe-dim)",
      border: `1px solid ${isScam ? "rgba(224,85,85,0.25)" : "rgba(76,175,125,0.25)"}`,
    }}>
      {verdict.toUpperCase()}
    </span>
  )
}

function ConfidenceBar({ probability, verdict }: { probability: number; verdict: string }) {
  const pct = probToPercent(probability)
  const color = verdict === "Scam" ? "var(--scam)" : "var(--safe)"
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
        <span style={{ fontSize: 11, color: "var(--muted)", fontFamily: "monospace" }}>scam probability</span>
        <span style={{ fontSize: 12, fontWeight: 700, fontFamily: "monospace", color }}>{pct}%</span>
      </div>
      <div style={{ height: 4, background: "var(--border)", borderRadius: 2, overflow: "hidden" }}>
        <div className="bar-fill" style={{
          height: "100%", width: `${pct}%`, background: color, borderRadius: 2,
          animationDuration: "0.9s", animationFillMode: "both",
        }} />
      </div>
    </div>
  )
}

function ModelCard({ id, result, delay }: { id: keyof typeof MODEL_META; result: ModelResult | undefined; delay: number }) {
  const meta = MODEL_META[id]
  const isOffline = result?.offline
  const hasError = result?.error

  return (
    <div className="fade-up" style={{
      background: "var(--surface)",
      border: "1px solid var(--border)", borderRadius: 16, padding: "20px 22px",
      animationDelay: `${delay}ms`,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 6 }}>
        <span style={{
          fontSize: 10, fontFamily: "monospace", color: "var(--muted)",
          background: "var(--surface2)", border: "1px solid var(--border)", padding: "1px 6px", borderRadius: 3,
        }}>{meta.short}</span>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{meta.label}</span>
      </div>
      <p style={{ fontSize: 11, color: "var(--muted)", lineHeight: 1.55, marginBottom: 10 }}>{meta.desc}</p>
      <div style={{
        display: "grid", gridTemplateColumns: "1fr 1fr 1fr",
        gap: 0, marginBottom: 14,
        border: "1px solid var(--border)", borderRadius: 7, overflow: "hidden",
      }}>
        {[
          { label: "Precision", val: meta.paperPrecision },
          { label: "Recall", val: meta.paperRecall },
          { label: "F1", val: meta.paperF1 },
        ].map((m, i) => (
          <div key={m.label} style={{
            padding: "7px 10px", textAlign: "center",
            borderRight: i < 2 ? "1px solid var(--border)" : "none",
            background: "var(--surface2)",
          }}>
            <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "monospace", marginBottom: 2, letterSpacing: "0.04em" }}>
              {m.label.toUpperCase()}
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, fontFamily: "monospace", color: "var(--text)" }}>
              {(m.val * 100).toFixed(1)}%
            </div>
          </div>
        ))}
      </div>

      {!result && <div style={{ height: 4, background: "var(--border)", borderRadius: 2 }} />}

      {isOffline && (
        <div style={{
          padding: "9px 12px", background: "rgba(255,255,255,0.025)",
          border: "1px solid var(--border)", borderRadius: 7,
          fontSize: 11, color: "var(--muted)", lineHeight: 1.6,
        }}>
          <span style={{ fontFamily: "monospace", color: "var(--muted)" }}>offline</span>
          {" — "}requires GPU · research result:{" "}
          <span style={{ color: "var(--text)", fontFamily: "monospace" }}>
            {result.research_f1 ? (result.research_f1 * 100).toFixed(2) : "—"}% F1
          </span>
        </div>
      )}

      {hasError && <div style={{ fontSize: 12, color: "var(--scam)", fontFamily: "monospace" }}>error: {result.error}</div>}

      {result && !isOffline && !hasError && result.verdict && (
        <div>
          <VerdictBadge verdict={result.verdict} />
          {result.scam_probability !== undefined && <ConfidenceBar probability={result.scam_probability} verdict={result.verdict} />}
          {result.top_scam_indicators && result.top_scam_indicators.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "monospace", marginBottom: 5 }}>scam signals</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {result.top_scam_indicators.map((w) => (
                  <span key={w} style={{
                    fontSize: 11, fontFamily: "monospace", padding: "2px 7px", borderRadius: 4,
                    background: "var(--scam-dim)", color: "var(--scam)", border: "1px solid rgba(224,85,85,0.15)",
                  }}>{w}</span>
                ))}
              </div>
            </div>
          )}
          {result.top_legit_indicators && result.top_legit_indicators.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "monospace", marginBottom: 5 }}>legit signals</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {result.top_legit_indicators.map((w) => (
                  <span key={w} style={{
                    fontSize: 11, fontFamily: "monospace", padding: "2px 7px", borderRadius: 4,
                    background: "var(--safe-dim)", color: "var(--safe)", border: "1px solid rgba(76,175,125,0.15)",
                  }}>{w}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function Home() {
  const [text, setText] = useState("")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<AnalysisResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [latency, setLatency] = useState<number | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [copied, setCopied] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("text")
    if (p) {
      setText(p)
      if (textareaRef.current) textareaRef.current.value = p
      // Clear the URL so a fresh reload starts empty
      window.history.replaceState(null, "", window.location.pathname)
    }
    try {
      const saved = localStorage.getItem("scam_history")
      if (saved) {
        const parsed = JSON.parse(saved) as HistoryEntry[]
        setHistory(parsed.map(e => ({ ...e, timestamp: new Date(e.timestamp) })))
      }
    } catch {}
  }, [])

  const analyze = useCallback(async (overrideText?: string) => {
    const t = (overrideText ?? text).trim()
    if (!t || loading) return
    setLoading(true)
    setError(null)
    setResult(null)
    const start = Date.now()
    try {
      const res = await fetch(`${API}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: t }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.detail || `HTTP ${res.status}`)
      }
      const data: AnalysisResponse = await res.json()
      const ms = Date.now() - start
      setResult(data)
      setLatency(ms)
      setHistory(prev => {
        const next = [{
          id: Date.now(),
          text: t,
          verdict: data.ensemble?.verdict ?? "—",
          confidence: data.ensemble?.confidence ?? 0,
          latency: ms,
          timestamp: new Date(),
          result: data,
        }, ...prev].slice(0, 4)
        try { localStorage.setItem("scam_history", JSON.stringify(next)) } catch {}
        return next
      })
      window.history.replaceState(null, "", `?text=${encodeURIComponent(t)}`)
      setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Request failed")
    } finally {
      setLoading(false)
    }
  }, [text, loading])

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const ensemble = result?.ensemble
  const isScam = ensemble?.verdict === "Scam"
  const signalCount = result ? new Set([
    ...(result.models.logistic_regression?.top_scam_indicators ?? []),
    ...(result.models.svm?.top_scam_indicators ?? []),
  ].map(w => w.toLowerCase())).size : 0

  // Static CSS gradient background — no JS blur filters, no compositor layers, fully touch-safe
  const pageBg = [
    "radial-gradient(ellipse 900px 800px at 15% 20%, rgba(210,65,0,0.28) 0%, transparent 60%)",
    "radial-gradient(ellipse 700px 600px at 85% 55%, rgba(235,110,0,0.22) 0%, transparent 60%)",
    "radial-gradient(ellipse 600px 500px at 10% 85%, rgba(190,45,0,0.18) 0%, transparent 60%)",
    "radial-gradient(ellipse 500px 400px at 60% 10%, rgba(220,80,0,0.14) 0%, transparent 55%)",
    "var(--bg)",
  ].join(", ")

  return (
    <main style={{ minHeight: "100vh", background: pageBg, position: "relative" }}>

<div className="page-container" style={{ position: "relative", maxWidth: 900, margin: "0 auto", padding: "72px 24px 0" }}>

        {/* header */}
        <div style={{ marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{
            fontSize: 10, fontFamily: "monospace", color: "var(--muted)",
            background: "var(--surface)",
            border: "1px solid var(--border)", padding: "2px 8px", borderRadius: 4, letterSpacing: "0.08em",
          }}>NLP RESEARCH</span>
          <span style={{ fontSize: 10, color: "var(--muted)", fontFamily: "monospace" }}>Northeastern University · 2025</span>
        </div>

        <h1 style={{ fontSize: "clamp(28px, 5vw, 46px)", fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.15, marginBottom: 14 }}>
          Scam Detection
        </h1>

        <p style={{ fontSize: 15, color: "var(--muted)", lineHeight: 1.65, maxWidth: 560, marginBottom: 8 }}>
          Cross-domain NLP model trained on phone call transcripts and fine-tuned on email data.
          Paste any message — four ML models analyze it in parallel.
        </p>
        <p style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5, maxWidth: 560, marginBottom: 32 }}>
          Originally researched to protect elderly Spanish-speaking populations via La Alianza.
          Platform independently designed and built by Addison Seay post-research.
        </p>

        {/* stats bar */}
        <div className="stats-bar" style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr 1fr",
          marginBottom: 40,
          background: "rgba(255,255,255,0.06)",
          border: "1px solid var(--border)", borderRadius: 14, overflow: "hidden",
        }}>
          {([
            { to: 11928, label: "emails trained", suffix: "" },
            { to: 333, label: "call transcripts", suffix: "" },
            { to: 4, label: "ML models", suffix: "" },
            { to: 99.8, label: "peak F1 score", suffix: "%", decimals: 1 },
          ] as const).map((s, i) => (
            <div key={i} className={`stats-item-${i}`} style={{ borderRight: i < 3 ? "1px solid var(--border)" : "none" }}>
              <StatItem to={s.to} suffix={s.suffix} decimals={"decimals" in s ? s.decimals : 0} label={s.label} delay={i * 80} />
            </div>
          ))}
        </div>

        {/* Input card — frosted glass */}
        <div style={{
          background: "rgba(255,255,255,0.06)",
          backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
          border: "1px solid var(--border)", borderRadius: 16,
        }}>
          {/* Uncontrolled textarea — avoids React synthetic event issues on iOS */}
          <textarea
            ref={textareaRef}
            defaultValue=""
            onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) analyze() }}
            placeholder="Paste an email, message, or call transcript here..."
            style={{
              width: "100%", minHeight: 180, background: "transparent",
              border: "none", outline: "none", padding: "18px 20px",
              fontSize: 14, lineHeight: 1.65, color: "var(--text)",
              resize: "vertical", fontFamily: "inherit", display: "block",
            }}
          />

          <div style={{
            borderTop: "1px solid var(--border)", padding: "12px 16px",
            display: "flex", alignItems: "center", justifyContent: "space-between",
            gap: 12, flexWrap: "wrap",
          }}>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: 11, color: "var(--muted)" }}>try:</span>
              {EXAMPLES.map((ex) => {
                const handler = () => {
                  const pool = ex.pool ?? LEGIT_EMAILS
                  const t = pool[Math.floor(Math.random() * pool.length)]
                  if (textareaRef.current) textareaRef.current.value = t
                  setText(t); setResult(null); setError(null)
                }
                return (
                  <a
                    key={ex.label}
                    href="#"
                    role="button"
                    onClick={(e) => { e.preventDefault(); handler() }}
                    style={{
                      fontSize: 11, padding: "6px 10px", borderRadius: 5,
                      border: "1px solid var(--border)", background: "var(--surface2)",
                      color: "var(--muted)", cursor: "pointer", textDecoration: "none",
                      WebkitTapHighlightColor: "transparent", touchAction: "manipulation",
                      display: "inline-block",
                    }}
                  >{ex.label}</a>
                )
              })}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              {text.length > 0 && (
                <span style={{ fontSize: 11, color: text.length > 45000 ? "var(--scam)" : "var(--muted)", fontFamily: "monospace" }}>
                  {text.length.toLocaleString()} / 50,000
                </span>
              )}
              <span className="hide-mobile" style={{ fontSize: 11, color: "var(--muted)" }}>⌘↵</span>
              <a
                href="#"
                role="button"
                onClick={(e) => { e.preventDefault(); if (text.trim() && !loading) analyze() }}
                style={{
                  padding: "8px 20px", borderRadius: 7,
                  background: text.trim() && !loading ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.06)",
                  color: text.trim() && !loading ? "#111" : "rgba(255,255,255,0.2)",
                  fontSize: 13, fontWeight: 600, textDecoration: "none",
                  cursor: text.trim() && !loading ? "pointer" : "default",
                  display: "flex", alignItems: "center", gap: 7, transition: "background 0.2s",
                  WebkitTapHighlightColor: "transparent", touchAction: "manipulation",
                }}
              >
                {loading ? (
                  <>
                    <span style={{
                      width: 12, height: 12,
                      border: "2px solid rgba(255,255,255,0.25)", borderTopColor: "#fff",
                      borderRadius: "50%", display: "inline-block",
                      animation: "spin 0.7s linear infinite",
                    }} />
                    Analyzing
                  </>
                ) : "Analyze"}
              </a>
            </div>
          </div>
        </div>

        {error && (
          <div style={{
            marginTop: 14, padding: "12px 16px",
            background: "var(--scam-dim)", border: "1px solid rgba(224,85,85,0.2)",
            borderRadius: 8, fontSize: 13, color: "var(--scam)", fontFamily: "monospace",
          }}>
            {error.includes("fetch") || error.includes("connect")
              ? "Cannot reach API — run: uvicorn api:app --reload (in backend/)"
              : error}
          </div>
        )}

        {/* history */}
        {history.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "monospace", letterSpacing: "0.06em" }}>
                RECENT ANALYSES
              </div>
              <a
                href="#"
                onClick={(e) => { e.preventDefault(); setHistory([]); try { localStorage.removeItem("scam_history") } catch {} }}
                style={{
                  fontSize: 10, fontFamily: "monospace", color: "var(--muted)",
                  cursor: "pointer", padding: "2px 4px", textDecoration: "none",
                  touchAction: "manipulation", WebkitTapHighlightColor: "transparent",
                }}
              >× clear</a>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {history.map((entry) => {
                const isS = entry.verdict === "Scam"
                const snippet = entry.text.replace(/\s+/g, " ").slice(0, 72)
                const time = entry.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                return (
                  <a
                    key={entry.id}
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      if (textareaRef.current) textareaRef.current.value = entry.text
                      setText(entry.text); setResult(entry.result); setLatency(entry.latency)
                    }}
                    style={{
                      display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
                      padding: "9px 14px", borderRadius: 9, cursor: "pointer", textDecoration: "none",
                      background: "var(--surface2)", border: "1px solid var(--border)",
                      touchAction: "manipulation", WebkitTapHighlightColor: "transparent",
                    }}
                  >
                    <span style={{
                      fontSize: 9, fontFamily: "monospace", fontWeight: 700, flexShrink: 0,
                      padding: "2px 6px", borderRadius: 3,
                      color: isS ? "var(--scam)" : "var(--safe)",
                      background: isS ? "var(--scam-dim)" : "var(--safe-dim)",
                    }}>{entry.verdict.toUpperCase()}</span>
                    <span style={{ fontSize: 11, color: "var(--muted)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {snippet}{entry.text.length > 72 ? "…" : ""}
                    </span>
                    <span className="hide-mobile" style={{ fontSize: 10, color: "var(--muted)", fontFamily: "monospace", flexShrink: 0 }}>
                      {entry.latency}ms · {time}
                    </span>
                  </a>
                )
              })}
            </div>
          </div>
        )}

        {/* results */}
        {result && (
          <div ref={resultsRef} style={{ marginTop: 40 }}>

            {/* ensemble */}
            {ensemble && (
              <div className="fade-up" style={{
                marginBottom: 28, padding: "28px 32px",
                background: isScam ? "rgba(224,85,85,0.10)" : "rgba(76,175,125,0.10)",
                border: `1px solid ${isScam ? "rgba(224,85,85,0.22)" : "rgba(76,175,125,0.22)"}`,
                borderRadius: 16,
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
                  <div style={{ fontSize: 11, color: "var(--muted)", fontFamily: "monospace", letterSpacing: "0.08em", display: "flex", alignItems: "center", gap: 8 }}>
                    ENSEMBLE VERDICT
                    {latency !== null && (
                      <span style={{
                        fontSize: 10, fontFamily: "monospace", color: "var(--muted)",
                        background: "rgba(255,255,255,0.05)", border: "1px solid var(--border)",
                        padding: "1px 7px", borderRadius: 3,
                      }}>{latency}ms</span>
                    )}
                  </div>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); handleShare() }}
                    style={{
                      fontSize: 11, fontFamily: "monospace", padding: "4px 12px", borderRadius: 5,
                      cursor: "pointer", border: `1px solid ${copied ? "rgba(76,175,125,0.4)" : "rgba(255,255,255,0.15)"}`,
                      background: copied ? "rgba(76,175,125,0.12)" : "rgba(255,255,255,0.06)",
                      color: copied ? "var(--safe)" : "var(--muted)",
                      transition: "all 0.2s", touchAction: "manipulation",
                      textDecoration: "none", WebkitTapHighlightColor: "transparent",
                    }}
                  >{copied ? "✓ copied" : "share ↗"}</a>
                </div>

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 36, fontWeight: 900, letterSpacing: "-0.03em", color: isScam ? "var(--scam)" : "var(--safe)", marginBottom: 8 }}>
                      {ensemble.verdict.toUpperCase()}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)", fontFamily: "monospace" }}>
                      {ensemble.votes} models agree
                    </div>
                    {signalCount > 0 && (
                      <div style={{ fontSize: 11, color: isScam ? "var(--scam)" : "var(--muted)", fontFamily: "monospace", marginTop: 4 }}>
                        {isScam ? `⚠ ${signalCount} scam signal${signalCount !== 1 ? "s" : ""} detected` : `${signalCount} signals checked — below threshold`}
                      </div>
                    )}
                    <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      {(["logistic_regression", "svm", "ffnn"] as const).map((id) => {
                        const r = result.models[id]
                        if (!r?.verdict) return null
                        const s = r.verdict === "Scam"
                        return (
                          <span key={id} style={{
                            fontSize: 10, fontFamily: "monospace", padding: "2px 8px", borderRadius: 4,
                            color: s ? "var(--scam)" : "var(--safe)",
                            background: s ? "var(--scam-dim)" : "var(--safe-dim)",
                            border: `1px solid ${s ? "rgba(224,85,85,0.2)" : "rgba(76,175,125,0.2)"}`,
                          }}>
                            {MODEL_META[id].short}: {r.verdict === "Scam" ? "⚠" : "✓"}
                          </span>
                        )
                      })}
                      <span style={{
                        fontSize: 10, fontFamily: "monospace", padding: "2px 8px", borderRadius: 4,
                        color: "var(--muted)", background: "rgba(255,255,255,0.04)",
                        border: "1px solid var(--border)",
                      }}>
                        BERT: offline
                      </span>
                    </div>
                  </div>
                  <div className="hide-mobile"><ConfidenceGauge probability={ensemble.confidence} verdict={ensemble.verdict} /></div>
                </div>
              </div>
            )}

            <ModelComparisonChart models={result.models} />

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 14, marginBottom: 60 }}>
              {(["logistic_regression", "svm", "ffnn", "bert"] as const).map((id, i) => (
                <ModelCard key={id} id={id} result={result.models[id]} delay={i * 60} />
              ))}
            </div>
          </div>
        )}
      </div>

      <footer style={{
        position: "relative",
        borderTop: "1px solid var(--border)", padding: "28px 24px",
        textAlign: "center", fontSize: 12, color: "var(--muted)",
        marginTop: result ? 0 : 80,
      }}>
        <span style={{ fontFamily: "monospace", fontSize: 10, opacity: 0.3 }}>{BUILD_TS}</span>
        <span style={{ margin: "0 8px", color: "var(--border)" }}>·</span>
        <span style={{ color: "var(--muted)" }}>Platform designed & built by</span>{" "}
        <span style={{ color: "var(--text)" }}>Addison Seay</span>
        <span style={{ margin: "0 8px", color: "var(--border)" }}>·</span>
        Research by Welch, Alawi, Seay, Panchal · Northeastern University · 2025
        <span style={{ margin: "0 8px", color: "var(--border)" }}>·</span>
        <a href="https://www.kaggle.com/datasets/mealss/call-transcripts-scam-determinations"
          target="_blank" rel="noopener noreferrer" style={{ color: "var(--muted)", textDecoration: "underline" }}>Call dataset</a>
        {" · "}
        <a href="https://www.kaggle.com/datasets/llabhishekll/fraud-email-dataset"
          target="_blank" rel="noopener noreferrer" style={{ color: "var(--muted)", textDecoration: "underline" }}>Email dataset</a>
      </footer>
    </main>
  )
}
