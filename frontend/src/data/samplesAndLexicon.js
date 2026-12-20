export const API_BASE = import.meta.env.VITE_API_BASE || ''

export const SAMPLE_REQUESTS = [
  {
    id: 'modern-website-quickly',
    title: 'Modern Website Quickly',
    tag: 'Official Example',
    text: 'Build a modern website quickly.',
  },
  {
    id: 'bakery-whatsapp',
    title: 'Bakery Shop DM',
    tag: 'WhatsApp',
    text:
      'Hi team, can you build a modern website quickly for our new bakery business? ' +
      'We need Home, Menu, and Contact pages, and maybe online cake orders too. ' +
      'We want it clean and mobile friendly on a tight budget.',
  },
  {
    id: 'fitness-app-email',
    title: 'Fitness Studio MVP',
    tag: 'Detailed Email',
    text:
      'Hello, we need a cross-platform mobile app for our fitness coaching studio by 15th January 2027. ' +
      'Confirmed features: user login with email, workout video library, and Stripe subscription billing. ' +
      'Our trainer team will provide all workout videos and copy, and our budget cap is ₹1,80,000. ' +
      'Make the UI sleek and intuitive, and let us know what else you need to start.',
  },
  {
    id: 'saas-portal-vague',
    title: 'Logistics SaaS Portal',
    tag: 'Missing DoD',
    text:
      'Hey, looking for someone to create a scalable admin dashboard for our logistics startup ASAP. ' +
      'It should show live shipment tracking, user roles, CSV export, and notifications. ' +
      'Tech stack is open to suggestions—just keep it fast, secure, and user-friendly.',
  },
  {
    id: 'portfolio-pii-test',
    title: 'Architect Portfolio',
    tag: 'PII Scrub Demo',
    text:
      'Hi Sujan, this is Priya Sharma (priya.sharma@studioexample.in, +91 9876543210). ' +
      'I need a simple 4-page architecture portfolio website (Home, Projects, About, Contact) ' +
      'launched before 10th February. I will provide all project photos and text. ' +
      'Please keep the layout minimal and modern and deploy it on Vercel.',
  },
]

const VAGUE_TERMS = [
  { term: 'modern', axis: 'deliverables', priority: 'P1', reason: 'Subjective visual style ("modern") has no design references or brand guide.' },
  { term: 'clean', axis: 'deliverables', priority: 'P1', reason: 'Subjective style modifier ("clean") lacks layout examples.' },
  { term: 'minimal', axis: 'deliverables', priority: 'P1', reason: 'Subjective style modifier ("minimal") lacks layout examples.' },
  { term: 'sleek', axis: 'deliverables', priority: 'P1', reason: 'Subjective style modifier ("sleek") lacks visual direction.' },
  { term: 'simple', axis: 'features', priority: 'P0', reason: 'Complexity term ("simple") does not define exact screens or workflows.' },
  { term: 'intuitive', axis: 'features', priority: 'P1', reason: 'UX expectation ("intuitive") has no concrete flow or benchmark.' },
  { term: 'user-friendly', axis: 'features', priority: 'P1', reason: 'UX expectation ("user-friendly") has no concrete flow.' },
  { term: 'scalable', axis: 'constraints', priority: 'P1', reason: 'Scale target ("scalable") specifies no concurrent user or traffic numbers.' },
  { term: 'quickly', axis: 'timeline', priority: 'P0', reason: 'Relative time phrase ("quickly") gives no calendar launch date.' },
  { term: 'asap', axis: 'timeline', priority: 'P0', reason: 'Relative time phrase ("ASAP") gives no calendar launch date.' },
  { term: 'soon', axis: 'timeline', priority: 'P0', reason: 'Relative time phrase ("soon") gives no target deadline.' },
  { term: 'tight budget', axis: 'constraints', priority: 'P1', reason: 'Budget phrase ("tight budget") gives no numeric cap.' },
  { term: 'mobile friendly', axis: 'constraints', priority: 'P1', reason: 'Device requirement ("mobile friendly") does not specify breakpoints or native app.' },
  { term: 'fast', axis: 'constraints', priority: 'P2', reason: 'Performance adjective ("fast") gives no target latency.' },
  { term: 'secure', axis: 'constraints', priority: 'P1', reason: 'Security adjective ("secure") specifies no auth or compliance standard.' },
  { term: 'open to suggestions', axis: 'constraints', priority: 'P1', reason: 'Tech stack left open; hosting and maintenance preferences unconfirmed.' },
]

export function formatQuestionsClient(questions) {
  const plain = questions.map((q, i) => `${i + 1}. [${q.priority}] ${q.question}`).join('\n')
  const whatsapp =
    'Hi! Thanks for sharing the project idea. Before we lock the scope & timeline, could you quickly confirm these points?\n\n' +
    questions.map((q, i) => `*${i + 1}.* ${q.question}`).join('\n') +
    "\n\nOnce confirmed, I'll share an exact milestone plan!"
  const email =
    'Subject: Quick Clarifications Before We Finalize Your Project Brief\n\n' +
    'Hi,\n\nThanks for reaching out! To make sure we quote accurately and build exactly what you expect, could you confirm the following?\n\n' +
    questions.map((q, i) => `${i + 1}. (${q.priority}) ${q.question}`).join('\n') +
    '\n\nLooking forward to your reply.\nBest regards,'
  return { whatsapp, email, plain }
}

/**
 * Deterministic zero-backend fallback so the app still runs 100% end-to-end
 * even if deployed as static frontend or if API server is cold-starting.
 */
export function analyzeClientFallback(rawText, scrubPii = false) {
  const t0 = performance.now()
  const original = rawText.trim()
  let processed = original
  let piiCount = 0
  if (scrubPii) {
    processed = processed.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
      piiCount += 1
      return '[REDACTED_EMAIL]'
    })
    processed = processed.replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}/g, m => {
      if (m.replace(/\D/g, '').length < 7) return m
      piiCount += 1
      return '[REDACTED_PHONE]'
    })
  }

  const points = []
  const spans = []
  const audit = []
  const checklist = []
  const questions = []
  const seen = new Set()

  const addPoint = (axis, status, title, detail, quote, vagueTerm = null, unsettled = null) => {
    const idx = processed.toLowerCase().indexOf(quote.toLowerCase())
    if (idx === -1) return false
    const exact = processed.slice(idx, idx + quote.length)
    const key = `${axis}:${title.toLowerCase()}`
    if (seen.has(key)) return false
    seen.add(key)
    const id = `pt-${points.length + 1}`
    points.push({
      id,
      axis,
      status,
      title,
      detail,
      quote: exact,
      span_start: idx,
      span_end: idx + exact.length,
      vague_term: vagueTerm,
      unsettled_decision: unsettled,
      verification_status: status === 'confirmed' ? 'EXACT_MATCH' : 'LEXICON_FLAG',
    })
    spans.push({
      id,
      quote: exact,
      start: idx,
      end: idx + exact.length,
      status: status === 'confirmed' ? 'confirmed' : 'unclear',
      axis,
      label: title,
      match_type: status === 'confirmed' ? 'EXACT_MATCH' : 'LEXICON_FLAG',
    })
    audit.push({
      claim: title,
      quote: exact,
      span: `[${idx}:${idx + exact.length}]`,
      outcome: status === 'confirmed' ? 'EXACT_MATCH' : 'LEXICON_FLAG',
      note: `Anchored '${exact}' at chars ${idx}–${idx + exact.length}.`,
    })
    return true
  }

  const delivMatches = processed.match(/\b(?:\d+[\s-]page\s+)?(?:e-?commerce\s+|portfolio\s+|bakery\s+|business\s+)?(?:website|web\s*app|mobile\s+app|cross-platform\s+mobile\s+app|admin\s+dashboard|dashboard|landing\s+page|SaaS\s+platform)\b/gi) || []
  const confirmedDeliv = []
  delivMatches.forEach(m => {
    if (addPoint('deliverables', 'confirmed', `Primary deliverable: ${m}`, `Explicitly stated in input: "${m}".`, m)) {
      confirmedDeliv.push(m)
      checklist.push({ id: `chk-${checklist.length + 1}`, title: `Deliver ${m}`, status: 'confirmed', checked: false, citation: m, axis: 'deliverables' })
    }
  })

  const featMatches = processed.match(/\b(?:user\s+login|Stripe\s+subscription\s+billing|workout\s+video\s+library|live\s+shipment\s+tracking|user\s+roles|CSV\s+export|notifications|online\s+cake\s+orders|contact\s+form)\b/gi) || []
  const confirmedFeat = []
  featMatches.forEach(m => {
    if (addPoint('features', 'confirmed', `Feature: ${m}`, `Functional requirement requested via "${m}".`, m)) {
      confirmedFeat.push(m)
      checklist.push({ id: `chk-${checklist.length + 1}`, title: `Implement ${m}`, status: 'confirmed', checked: false, citation: m, axis: 'features' })
    }
  })

  const dateMatches = processed.match(/\b(?:by|before)?\s*\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+\d{4})?\b/gi) || []
  const confirmedDates = []
  dateMatches.forEach(m => {
    if (addPoint('timeline', 'confirmed', `Target date: ${m.trim()}`, `Concrete target date stated.`, m.trim())) {
      confirmedDates.push(m.trim())
    }
  })

  const budgetOrTech = processed.match(/(?:₹\s*\d[\d,]*|\$\s*\d[\d,]*|\b(?:Vercel|Stripe|React|Next\.js|FastAPI|Python|Flutter)\b)/gi) || []
  const confirmedConstraints = []
  budgetOrTech.forEach(m => {
    if (addPoint('constraints', 'confirmed', `Constraint / Stack: ${m}`, `Explicit constraint stated.`, m)) {
      confirmedConstraints.push(m)
    }
  })

  const ownerMatch = processed.match(/\b(?:I|we|our\s+\w+\s+team)\s+will\s+(?:provide|supply)\s+[^.;!?\n]{3,55}/i)
  const confirmedOwner = []
  if (ownerMatch) {
    if (addPoint('ownership', 'confirmed', 'Content responsibility stated', `Client stated: "${ownerMatch[0]}".`, ownerMatch[0])) {
      confirmedOwner.push(ownerMatch[0])
    }
  }

  VAGUE_TERMS.forEach(rule => {
    const re = new RegExp(`\\b${rule.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    const hit = processed.match(re)
    if (hit) {
      addPoint('unclear' === 'unclear' ? rule.axis : rule.axis, 'unclear', `Vague term flagged: "${hit[0]}"`, rule.reason, hit[0], hit[0], rule.reason)
      questions.push({
        id: `q-${questions.length + 1}`,
        priority: rule.priority,
        axis: rule.axis,
        question: `You mentioned "${hit[0]}" — could you clarify the specific target or references for this?`,
        reason: rule.reason,
        citation: hit[0],
      })
    }
  })

  const axes = [
    ['deliverables', 'Deliverables & Scope', 20],
    ['features', 'Core Features & Flows', 20],
    ['timeline', 'Timeline & Milestones', 20],
    ['ownership', 'Content & Asset Ownership', 15],
    ['constraints', 'Budget & Tech Constraints', 15],
    ['definition_of_done', 'Deployment & Done Criteria', 10],
  ]

  const missingQuestions = {
    deliverables: ['P0', 'How many pages or screens are needed, and what should each cover?'],
    features: ['P0', 'What core actions must users perform on the product (forms, auth, payments, admin)?'],
    timeline: ['P0', 'What is your concrete target launch date or milestone deadline?'],
    ownership: ['P1', 'Who will provide the written copy, logos, and images before build starts?'],
    constraints: ['P1', 'Do you have an approximate budget range or preferred tech/hosting stack?'],
    definition_of_done: ['P2', 'What defines "done" for handoff (live deployment, domain setup, source code)?'],
  }

  const axisBreakdown = []
  let total = 0
  axes.forEach(([axis, label, maxScore]) => {
    const c = points.filter(p => p.axis === axis && p.status === 'confirmed').length
    const u = points.filter(p => p.axis === axis && p.status === 'unclear').length
    if (c === 0) {
      points.push({
        id: `pt-${points.length + 1}`,
        axis,
        status: 'missing',
        title: `${label} not stated`,
        detail: `No explicit confirmed details found on ${label}; locked as To be confirmed.`,
        unsettled_decision: `${label} is To be confirmed.`,
        verification_status: 'MISSING_DECISION',
      })
      checklist.push({
        id: `chk-${checklist.length + 1}`,
        title: `Confirm ${label} (To be confirmed)`,
        status: 'to_be_confirmed',
        checked: false,
        axis,
      })
      audit.push({
        claim: `${label} not stated`,
        quote: null,
        span: 'NONE',
        outcome: 'MISSING_DECISION',
        note: `Zero confirmed evidence found on ${axis}; locked as To be confirmed.`,
      })
      if (!questions.some(q => q.axis === axis)) {
        const [prio, qText] = missingQuestions[axis]
        questions.push({ id: `q-${questions.length + 1}`, priority: prio, axis, question: qText, reason: `${label} is missing.` })
      }
    }
    const score = c > 0 && u === 0 ? maxScore : c > 0 ? Math.round(maxScore * 0.55) : u > 0 ? Math.round(maxScore * 0.2) : 0
    total += score
    axisBreakdown.push({
      axis,
      label,
      score,
      max_score: maxScore,
      status: c > 0 && u === 0 ? 'confirmed' : c > 0 || u > 0 ? 'unclear' : 'missing',
      confirmed_count: c,
      unclear_count: u,
      missing_count: c === 0 ? 1 : 0,
      reason: c > 0 ? `${c} confirmed item(s) anchored verbatim.` : `Missing confirmed details; locked as To be confirmed.`,
    })
  })

  const sortedQ = questions
    .sort((a, b) => ({ P0: 0, P1: 1, P2: 2 }[a.priority] - { P0: 0, P1: 1, P2: 2 }[b.priority]))
    .slice(0, 6)
    .map((q, i) => ({ ...q, id: `q-${i + 1}` }))

  const dedupedSpans = []
  let lastEnd = -1
  ;[...spans]
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .forEach(sp => {
      if (sp.start >= lastEnd) {
        dedupedSpans.push(sp)
        lastEnd = sp.end
      }
    })

  return {
    analysis_id: `br-local-${Date.now().toString(36)}`,
    engine_mode: 'Client-Side Deterministic Verifier Engine (Offline Fallback)',
    latency_ms: Number((performance.now() - t0).toFixed(2)),
    original_request: original,
    processed_request: processed,
    pii_masked_count: piiCount,
    clarity_score: total,
    readiness_label:
      total >= 75
        ? 'Strong Scope — Ready to Lock Brief'
        : total >= 40
          ? 'Partial Clarity — Clarify Highlighted Gaps'
          : 'Critical Gaps — Clarify Before Quoting',
    quote_spans: dedupedSpans,
    triaged_points: points,
    draft_brief: {
      project_summary: confirmedDeliv.length ? `Build ${confirmedDeliv.join(', ')}.` : 'To be confirmed',
      deliverables: confirmedDeliv.length ? confirmedDeliv.join('; ') : 'To be confirmed',
      key_features: confirmedFeat.length ? confirmedFeat.join('; ') : 'To be confirmed',
      timeline: confirmedDates.length ? confirmedDates.join('; ') : 'To be confirmed',
      content_and_ownership: confirmedOwner.length ? confirmedOwner.join('; ') : 'To be confirmed',
      constraints_and_budget: confirmedConstraints.length ? confirmedConstraints.join('; ') : 'To be confirmed',
      definition_of_done: 'To be confirmed',
    },
    deliverables_checklist: checklist,
    client_questions: sortedQ,
    axis_breakdown: axisBreakdown,
    verifier_audit: audit,
    formatted_questions: formatQuestionsClient(sortedQ),
  }
}
