import { analyzeTradeDependence } from "./dependence-analysis.js";
import { DONCHIAN_SWING_PARAMS } from "./donchian-swing.js";

export type Exp10SignalRowInput = {
  symbol: string;
  decision: string; // "ACCEPTED" | "REJECTED"
  outcomeStatus: string; // "PENDING_OUTCOME" | "RESOLVED" | ...
  grossR: number | null;
  netR20bps: number | null;
  netR30bps: number | null;
  evaluationTimestampMs: number;
  regime?: string;
};

export type Exp10SymbolBreakdown = {
  symbol: string;
  closedTrades: number;
  netR20bps: number;
  netR30bps: number;
  expectancy20bpsR: number;
  shareOfPositiveNetR20Pct: number;
};

export type Exp10ProspectiveAnalytics = {
  prospectiveOnly: true;
  eligibleSignals: number;
  acceptedSignals: number;
  rejectedSignals: number;
  openPositions: number;
  completedTrades: number;
  winRatePct: number;
  grossExpectancyR: number;
  netExpectancy20bpsR: number;
  netExpectancy30bpsR: number;
  grossPf: number;
  netPf20bps: number;
  netPf30bps: number;
  maxDrawdown20bpsPct: number;
  maxDrawdown30bpsPct: number;
  effectiveSampleSize: number;
  independentClusters: number;
  clusterCi95Lower: number;
  clusterCi95Upper: number;
  concentration: {
    topSymbol: string | null;
    topSymbolNetR20bps: number;
    topSymbolShareOfPositiveRPct: number;
    trxUsdtNetR20bps: number;
    trxUsdtShareOfPositiveRPct: number;
    expectancy20bpsExcludingTopSymbolR: number;
    bySymbol: Exp10SymbolBreakdown[];
  };
  byRegime: Record<string, { closedTrades: number; netExpectancy20bpsR: number; netPf20bps: number }>;
};

function calcPf(rs: readonly number[]): number {
  let wins = 0;
  let losses = 0;
  for (const r of rs) {
    if (r > 0) wins += r;
    else if (r < 0) losses += Math.abs(r);
  }
  if (losses === 0) return wins > 0 ? 99.0 : 0.0;
  return wins / losses;
}

function calcMaxDdPct(rs: readonly number[], riskPct = DONCHIAN_SWING_PARAMS.baseRiskPerTradePct): number {
  let eq = 1.0;
  let peak = 1.0;
  let maxDd = 0.0;
  for (const r of rs) {
    eq *= Math.max(0.01, 1.0 + r * riskPct);
    if (eq > peak) peak = eq;
    const dd = (peak - eq) / peak;
    if (dd > maxDd) maxDd = dd;
  }
  return Number((maxDd * 100).toFixed(4));
}

export function summarizeExp10ProspectiveAnalytics(rows: readonly Exp10SignalRowInput[]): Exp10ProspectiveAnalytics {
  const accepted = rows.filter((r) => r.decision === "ACCEPTED");
  const rejected = rows.filter((r) => r.decision === "REJECTED");
  const open = accepted.filter((r) => r.outcomeStatus === "PENDING_OUTCOME");
  const closed = accepted
    .filter((r) => r.outcomeStatus !== "PENDING_OUTCOME" && r.netR20bps !== null)
    .sort((a, b) => a.evaluationTimestampMs - b.evaluationTimestampMs);

  const grossRs = closed.map((r) => r.grossR ?? r.netR20bps ?? 0);
  const net20Rs = closed.map((r) => r.netR20bps ?? 0);
  const net30Rs = closed.map((r) => r.netR30bps ?? r.netR20bps ?? 0);
  const mean = (xs: readonly number[]) => (xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

  const wins = net20Rs.filter((r) => r > 0).length;
  const dep =
    closed.length > 0
      ? analyzeTradeDependence({
          trades: closed.map((c, idx) => ({
            signalKey: `${c.symbol}_${c.evaluationTimestampMs}_${idx}`,
            eventKey: `${c.symbol}_${c.evaluationTimestampMs}`,
            symbol: c.symbol,
            entryTimestamp: c.evaluationTimestampMs,
            netR: c.netR20bps ?? 0
          })),
          experimentsTested: 12
        })
      : { effectiveSampleSize: 0, uniqueClusterCount: 0, clusterCi95: [0, 0] as [number, number] };

  const bySymMap = new Map<string, { n: number; r20: number; r30: number }>();
  for (const c of closed) {
    const cur = bySymMap.get(c.symbol) ?? { n: 0, r20: 0, r30: 0 };
    cur.n += 1;
    cur.r20 += c.netR20bps ?? 0;
    cur.r30 += c.netR30bps ?? c.netR20bps ?? 0;
    bySymMap.set(c.symbol, cur);
  }

  let totalPosSymbolR = 0;
  for (const v of bySymMap.values()) {
    if (v.r20 > 0) totalPosSymbolR += v.r20;
  }

  const bySymbol: Exp10SymbolBreakdown[] = [...bySymMap.entries()]
    .map(([symbol, v]) => ({
      symbol,
      closedTrades: v.n,
      netR20bps: Number(v.r20.toFixed(4)),
      netR30bps: Number(v.r30.toFixed(4)),
      expectancy20bpsR: Number((v.r20 / v.n).toFixed(4)),
      shareOfPositiveNetR20Pct: totalPosSymbolR > 0 && v.r20 > 0 ? Number(((v.r20 / totalPosSymbolR) * 100).toFixed(2)) : 0
    }))
    .sort((a, b) => b.netR20bps - a.netR20bps);

  const topSym = bySymbol[0] ?? null;
  const trxRow = bySymbol.find((b) => b.symbol === "TRXUSDT");
  const exTop = topSym ? closed.filter((c) => c.symbol !== topSym.symbol).map((c) => c.netR20bps ?? 0) : net20Rs;

  const byRegime: Record<string, { closedTrades: number; netExpectancy20bpsR: number; netPf20bps: number }> = {};
  for (const c of closed) {
    const reg = c.regime ?? "UNKNOWN";
    const list = closed.filter((x) => (x.regime ?? "UNKNOWN") === reg).map((x) => x.netR20bps ?? 0);
    byRegime[reg] = {
      closedTrades: list.length,
      netExpectancy20bpsR: Number(mean(list).toFixed(4)),
      netPf20bps: Number(calcPf(list).toFixed(4))
    };
  }

  return {
    prospectiveOnly: true,
    eligibleSignals: rows.length,
    acceptedSignals: accepted.length,
    rejectedSignals: rejected.length,
    openPositions: open.length,
    completedTrades: closed.length,
    winRatePct: closed.length > 0 ? Number(((wins / closed.length) * 100).toFixed(2)) : 0,
    grossExpectancyR: Number(mean(grossRs).toFixed(4)),
    netExpectancy20bpsR: Number(mean(net20Rs).toFixed(4)),
    netExpectancy30bpsR: Number(mean(net30Rs).toFixed(4)),
    grossPf: Number(calcPf(grossRs).toFixed(4)),
    netPf20bps: Number(calcPf(net20Rs).toFixed(4)),
    netPf30bps: Number(calcPf(net30Rs).toFixed(4)),
    maxDrawdown20bpsPct: calcMaxDdPct(net20Rs),
    maxDrawdown30bpsPct: calcMaxDdPct(net30Rs),
    effectiveSampleSize: dep.effectiveSampleSize,
    independentClusters: dep.uniqueClusterCount,
    clusterCi95Lower: dep.clusterCi95[0],
    clusterCi95Upper: dep.clusterCi95[1],
    concentration: {
      topSymbol: topSym ? topSym.symbol : null,
      topSymbolNetR20bps: topSym ? topSym.netR20bps : 0,
      topSymbolShareOfPositiveRPct: topSym ? topSym.shareOfPositiveNetR20Pct : 0,
      trxUsdtNetR20bps: trxRow ? trxRow.netR20bps : 0,
      trxUsdtShareOfPositiveRPct: trxRow ? trxRow.shareOfPositiveNetR20Pct : 0,
      expectancy20bpsExcludingTopSymbolR: Number(mean(exTop).toFixed(4)),
      bySymbol
    },
    byRegime
  };
}
