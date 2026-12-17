/* Pure Group Financial Health Radar analytics in the trip currency's minor units. */
"use strict";

const Radar = (() => {
  const categories = [
    "Food",
    "Travel",
    "Accommodation",
    "Shopping",
    "Entertainment",
    "OTT",
    "Other",
  ];

  const categoryAliases = Object.freeze({
    Food: "Food",
    Travel: "Travel",
    Transport: "Travel",
    Stay: "Accommodation",
    Accommodation: "Accommodation",
    Shopping: "Shopping",
    Fun: "Entertainment",
    Activities: "Entertainment",
    Entertainment: "Entertainment",
    OTT: "OTT",
    Other: "Other",
  });

  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const DEFAULT_TRIP_DAYS = 7;

  const normalizeCategory = (category) => categoryAliases[category] || "Other";

  function parseCalendarDay(value) {
    if (typeof value !== "string") return null;
    const text = value.trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const ms = Date.parse(text + "T00:00:00.000Z");
    return Number.isFinite(ms) ? ms : null;
  }

  function formatMoney(paise, currency) {
    const abs = Math.abs(Math.round(paise));
    const whole = Math.floor(abs / 100);
    const frac = abs % 100;
    const prefix = (paise < 0 ? "-" : "") + (currency === "INR" ? "₹" : currency + " ");
    return prefix + whole.toLocaleString("en-IN") + (frac ? "." + String(frac).padStart(2, "0") : "");
  }

  function activeRefundMap(trip) {
    const reversed = new Set(
      (trip.reversals || [])
        .filter((r) => r.kind === "refund")
        .map((r) => r.transactionId),
    );
    const map = new Map();
    for (const refund of trip.refunds || []) {
      if (reversed.has(refund.id)) continue;
      map.set(refund.expenseId, (map.get(refund.expenseId) || 0) + (refund.amount || 0));
    }
    return map;
  }

  function analyzeCategories(expenses, refundsByExpense, totalNetPaise) {
    const buckets = new Map(
      categories.map((name) => [name, { category: name, totalPaise: 0, grossPaise: 0, count: 0 }]),
    );
    for (const e of expenses) {
      const name = normalizeCategory(e.category);
      const entry = buckets.get(name);
      const gross = Number.isSafeInteger(e.total) ? e.total : 0;
      const refunded = refundsByExpense.get(e.id) || 0;
      const net = Math.max(0, gross - refunded);
      entry.grossPaise += gross;
      entry.totalPaise += net;
      entry.count += 1;
    }
    const denominator = totalNetPaise > 0
      ? totalNetPaise
      : [...buckets.values()].reduce((sum, item) => sum + item.totalPaise, 0);

    const items = [...buckets.values()].map((item) => ({
      ...item,
      percentage: denominator > 0 ? Math.round((item.totalPaise / denominator) * 1000) / 10 : 0,
    }));

    const nonZero = items.filter((item) => item.totalPaise > 0);
    const highest = nonZero.length
      ? nonZero.reduce((best, cur) => (cur.totalPaise > best.totalPaise ? cur : best))
      : null;

    return { items, highest, totalPaise: denominator };
  }

  function analyzeUnusualExpenses(expenses, insightsApi, formatAmount, minDelta) {
    const sortKey = (e) => {
      const exact = Date.parse(e.createdAt || "");
      if (Number.isFinite(exact)) return exact;
      return parseCalendarDay(e.date) ?? 0;
    };
    const sorted = [...expenses].sort((a, b) => sortKey(a) - sortKey(b));

    const alerts = [];
    const byCategory = new Map();
    for (const expense of sorted) {
      const cat = normalizeCategory(expense.category);
      if (!byCategory.has(cat)) byCategory.set(cat, []);
      byCategory.get(cat).push(expense);
    }

    for (const [cat, list] of byCategory.entries()) {
      for (let i = 0; i < list.length; i++) {
        const current = list[i];
        const previous = list.slice(0, i).filter((e) => Number.isSafeInteger(e.total) && e.total > 0);
        const peers = list.filter((e) => e.id !== current.id && Number.isSafeInteger(e.total) && e.total > 0);

        if (!Number.isSafeInteger(current.total) || current.total <= 0) continue;

        let flaggedReason = "";
        let averagePaise = null;
        let ratio = null;

        if (previous.length >= 1) {
          const prevAvg = previous.reduce((sum, e) => sum + e.total, 0) / previous.length;
          const prevRatio = prevAvg > 0 ? current.total / prevAvg : 0;
          if (
            (previous.length >= 2 && prevRatio >= 2 && current.total - prevAvg >= minDelta) ||
            (previous.length === 1 && prevRatio >= 2.5 && current.total - prevAvg >= minDelta)
          ) {
            averagePaise = Math.round(prevAvg);
            ratio = Math.round(prevRatio * 10) / 10;
            flaggedReason =
              formatAmount(current.total) +
              " is " +
              ratio +
              "× the average (" +
              formatAmount(averagePaise) +
              ") of " +
              previous.length +
              " earlier " +
              cat +
              " expense" +
              (previous.length === 1 ? "" : "s") +
              ".";
          }
        }

        if (!flaggedReason && peers.length >= 3) {
          const peerAvg = peers.reduce((sum, e) => sum + e.total, 0) / peers.length;
          const peerRatio = peerAvg > 0 ? current.total / peerAvg : 0;
          if (peerRatio >= 3) {
            averagePaise = Math.round(peerAvg);
            ratio = Math.round(peerRatio * 10) / 10;
            flaggedReason =
              formatAmount(current.total) +
              " is " +
              ratio +
              "× the " +
              cat +
              " category average of " +
              formatAmount(averagePaise) +
              " across " +
              peers.length +
              " peer expenses.";
          }
        }

        if (!flaggedReason && insightsApi?.detect) {
          const normalizedTrip = {
            ...{},
            expenses: sorted.map((e) => ({ ...e, category: normalizeCategory(e.category) })),
          };
          const signal = insightsApi.detect(
            normalizedTrip,
            { ...current, category: cat },
            { excludeId: current.id },
          );
          if (signal.high && signal.average) {
            averagePaise = Math.round(signal.average);
            ratio = Math.round((current.total / signal.average) * 10) / 10;
            flaggedReason =
              formatAmount(current.total) +
              " is " +
              ratio +
              "× the " +
              cat +
              " category average of " +
              formatAmount(averagePaise) +
              ".";
          }
        }

        if (flaggedReason) {
          alerts.push({
            expenseId: current.id,
            description: current.description,
            category: cat,
            amountPaise: current.total,
            averagePaise,
            ratio,
            reason: flaggedReason,
          });
        }
      }
    }

    return alerts.sort((a, b) => b.amountPaise - a.amountPaise);
  }

  function analyzeContributions(members, summaryRows, expenses) {
    const paidById = new Map(members.map((m) => [m.id, 0]));
    if (Array.isArray(summaryRows) && summaryRows.length) {
      for (const row of summaryRows) {
        if (paidById.has(row.id)) paidById.set(row.id, row.paid || 0);
      }
    } else {
      for (const e of expenses) {
        if (paidById.has(e.payer)) {
          paidById.set(e.payer, (paidById.get(e.payer) || 0) + (e.total || 0));
        }
      }
    }

    const totalPaidPaise = [...paidById.values()].reduce((sum, v) => sum + v, 0);
    const items = members
      .map((m) => {
        const paidPaise = paidById.get(m.id) || 0;
        return {
          memberId: m.id,
          name: m.name,
          archived: Boolean(m.archived),
          paidPaise,
          percentage: totalPaidPaise > 0 ? Math.round((paidPaise / totalPaidPaise) * 1000) / 10 : 0,
        };
      })
      .filter((item) => !item.archived || item.paidPaise > 0)
      .sort((a, b) => b.paidPaise - a.paidPaise);

    const highest = totalPaidPaise > 0 && items.length ? items[0] : null;
    return { items, totalPaidPaise, highest };
  }

  function analyzePrediction(trip, expenses, netSpentPaise, budgetInfo, options = {}) {
    const todayMs = parseCalendarDay(options.today || new Date().toISOString().slice(0, 10));
    const expenseDays = expenses
      .map((e) => parseCalendarDay(e.date || e.createdAt))
      .filter((ms) => ms !== null);

    const startMs = parseCalendarDay(trip.startDate) ?? (expenseDays.length ? Math.min(...expenseDays) : todayMs);
    const latestExpenseMs = expenseDays.length ? Math.max(...expenseDays) : startMs;
    const refMs = Math.max(latestExpenseMs, todayMs ?? latestExpenseMs);

    const inferredElapsed = startMs !== null && refMs !== null
      ? Math.max(1, Math.floor((refMs - startMs) / MS_PER_DAY) + 1)
      : 1;

    const requestedElapsed = Number.isSafeInteger(options.elapsedDays) && options.elapsedDays > 0
      ? options.elapsedDays
      : inferredElapsed;

    const configuredDuration = Number.isSafeInteger(trip.durationDays) && trip.durationDays > 0
      ? trip.durationDays
      : null;

    const requestedTotal = Number.isSafeInteger(options.totalDays) && options.totalDays > 0
      ? options.totalDays
      : configuredDuration;

    const totalDays = requestedTotal
      ? Math.max(requestedElapsed, requestedTotal)
      : Math.max(requestedElapsed, DEFAULT_TRIP_DAYS);

    const elapsedDays = Math.min(requestedElapsed, totalDays);
    const dailyAveragePaise = netSpentPaise > 0 ? Math.round(netSpentPaise / elapsedDays) : 0;
    const estimatedFinalPaise = netSpentPaise > 0 ? Math.round((netSpentPaise / elapsedDays) * totalDays) : 0;
    const exceedsBudget = Boolean(
      budgetInfo.configured && estimatedFinalPaise > budgetInfo.limit,
    );
    const projectedOverrunPaise = budgetInfo.configured
      ? estimatedFinalPaise - budgetInfo.limit
      : null;

    return {
      isEstimate: true,
      elapsedDays,
      totalDays,
      durationConfigured: Boolean(configuredDuration),
      startDate: trip.startDate || null,
      dailyAveragePaise,
      estimatedFinalPaise,
      exceedsBudget,
      projectedOverrunPaise,
    };
  }

  function evaluateHealth(budgetInfo, categoryStats, unusualAlerts, prediction, expenseCount, formatAmount) {
    const reasons = [];
    const recommendations = [];

    if (expenseCount === 0) {
      reasons.push("No expenses have been recorded for this group yet.");
      if (!budgetInfo.configured) {
        recommendations.push("Set a trip budget so spending utilization and forecasts can be tracked.");
      } else {
        recommendations.push("Start logging expenses to monitor category trends and daily spending pace.");
      }
      return { status: "Healthy", reasons, recommendations };
    }

    const util = budgetInfo.configured ? budgetInfo.percentage : null;
    const overrunRatio = budgetInfo.configured && budgetInfo.limit > 0
      ? prediction.estimatedFinalPaise / budgetInfo.limit
      : 0;

    let status = "Healthy";

    if (
      (util !== null && util >= 90) ||
      (budgetInfo.configured && overrunRatio >= 1.15 && util >= 75) ||
      (unusualAlerts.length >= 2 && util !== null && util >= 75)
    ) {
      status = "High Risk";
    } else if (
      (util !== null && util >= 75) ||
      prediction.exceedsBudget ||
      unusualAlerts.length >= 1 ||
      (expenseCount >= 2 && categoryStats.highest && categoryStats.highest.percentage >= 60)
    ) {
      status = "Moderate Risk";
    }

    if (budgetInfo.configured) {
      if (budgetInfo.status === "exceeded") {
        reasons.push(
          "Spending has exceeded the budget by " + formatAmount(-budgetInfo.remaining) + " (" + Math.round(util) + "% used).",
        );
      } else if (budgetInfo.status === "full") {
        reasons.push("100% of the trip budget has been used.");
      } else if (budgetInfo.status === "critical") {
        reasons.push("Budget utilization is critical at " + Math.round(util * 10) / 10 + "%.");
      } else if (budgetInfo.status === "approaching") {
        reasons.push("Budget utilization has reached " + Math.round(util * 10) / 10 + "%.");
      } else {
        reasons.push("Budget utilization is within safe limits at " + Math.round(util * 10) / 10 + "%.");
      }
    } else {
      reasons.push("No trip budget is configured; health is assessed from spending patterns and anomalies.");
    }

    if (prediction.exceedsBudget) {
      reasons.push(
        "Estimated final trip cost (" +
          formatAmount(prediction.estimatedFinalPaise) +
          ") exceeds the " +
          formatAmount(budgetInfo.limit) +
          " budget.",
      );
    }

    if (unusualAlerts.length > 0) {
      reasons.push(
        unusualAlerts.length +
          " unusually high expense" +
          (unusualAlerts.length === 1 ? " was" : "s were") +
          " detected compared to earlier category spending.",
      );
    }

    if (expenseCount >= 2 && categoryStats.highest && categoryStats.highest.percentage >= 60) {
      reasons.push(
        categoryStats.highest.category +
          " represents " +
          categoryStats.highest.percentage +
          "% of total spending.",
      );
    }

    // Smart recommendations based on actual group spending patterns
    if (budgetInfo.configured && util >= 90) {
      recommendations.push("Avoid additional spending because the budget is nearly exhausted.");
    } else if (prediction.exceedsBudget) {
      const remainingDays = Math.max(1, prediction.totalDays - prediction.elapsedDays);
      const targetDaily = budgetInfo.remaining > 0 ? Math.floor(budgetInfo.remaining / remainingDays) : 0;
      recommendations.push(
        targetDaily > 0
          ? "Keep remaining daily spending under " + formatAmount(targetDaily) + "/day to stay within budget."
          : "Avoid non-essential purchases to prevent further budget overrun.",
      );
    }

    const catByName = new Map(categoryStats.items.map((c) => [c.category, c]));
    const hasSpiked = (cat) => unusualAlerts.some((a) => a.category === cat);

    if ((catByName.get("Food")?.percentage || 0) >= 30 || hasSpiked("Food")) {
      recommendations.push("Reduce unnecessary food spending and consider shared group meals.");
    }
    if ((catByName.get("Travel")?.percentage || 0) >= 25 || hasSpiked("Travel")) {
      recommendations.push("Monitor transportation expenses and combine rides where possible.");
    }
    if ((catByName.get("Shopping")?.percentage || 0) >= 20 || hasSpiked("Shopping")) {
      recommendations.push("Trim discretionary shopping expenses for the rest of the trip.");
    }
    if ((catByName.get("Entertainment")?.percentage || 0) >= 25 || hasSpiked("Entertainment")) {
      recommendations.push("Prioritize pre-planned activities to control entertainment spending.");
    }
    if ((catByName.get("OTT")?.percentage || 0) >= 25 || hasSpiked("OTT")) {
      recommendations.push("Review subscription costs and upcoming renewals.");
    }
    if ((catByName.get("Accommodation")?.percentage || 0) >= 50) {
      recommendations.push("Accommodation makes up most of the spend; keep variable daily costs low.");
    }
    if (!budgetInfo.configured) {
      recommendations.push("Set a trip budget to activate 75%, 90%, and 100% spending alerts.");
    }
    if (recommendations.length === 0) {
      recommendations.push("Spending is balanced and within pace; keep logging expenses and reviewing settlements.");
    }

    return { status, reasons, recommendations: recommendations.slice(0, 4) };
  }

  function analyze(trip, options = {}) {
    const ledgerApi = options.ledger || (typeof Ledger !== "undefined" ? Ledger : null);
    const insightsApi = options.insights || (typeof Insights !== "undefined" ? Insights : null);
    const summary = options.summary || (ledgerApi ? ledgerApi.summary(trip) : { net: 0, rows: [] });
    const netSpentPaise = Number.isSafeInteger(options.netSpentPaise)
      ? options.netSpentPaise
      : summary.net || 0;

    const budgetInfo = insightsApi
      ? insightsApi.budget(trip, netSpentPaise)
      : {
          configured: trip.budget != null,
          limit: trip.budget ?? null,
          spent: netSpentPaise,
          remaining: trip.budget != null ? trip.budget - netSpentPaise : null,
          percentage: trip.budget ? (netSpentPaise / trip.budget) * 100 : null,
          visualPercentage: trip.budget ? Math.min(100, (netSpentPaise / trip.budget) * 100) : 0,
          status: trip.budget == null ? "unset" : netSpentPaise > trip.budget ? "exceeded" : "normal",
        };

    const expenses = trip.expenses || [];
    const members = trip.members || [];
    const currency = trip.baseCurrency || "INR";
    const formatAmount = amount => formatMoney(amount, currency);
    const refundsByExpense = activeRefundMap(trip);
    const categoryStats = analyzeCategories(expenses, refundsByExpense, netSpentPaise);
    const unusualAlerts = analyzeUnusualExpenses(expenses, insightsApi, formatAmount, currency === "INR" ? 50000 : 0);
    const contributions = analyzeContributions(members, summary.rows, expenses);
    const prediction = analyzePrediction(trip, expenses, netSpentPaise, budgetInfo, options);
    const health = evaluateHealth(budgetInfo, categoryStats, unusualAlerts, prediction, expenses.length, formatAmount);

    return {
      budget: budgetInfo,
      categories: categoryStats,
      unusual: unusualAlerts,
      contributions,
      prediction,
      health,
      expenseCount: expenses.length,
    };
  }

  return {
    categories,
    normalizeCategory,
    analyze,
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Radar;
