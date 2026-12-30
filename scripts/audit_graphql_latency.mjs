const endpoint = process.env.GRAPHQL_URL ?? 'http://127.0.0.1:8000/graphql'
const samples = Number(process.env.AUDIT_SAMPLES ?? 30)
const warmupPerOperation = Number(process.env.AUDIT_WARMUP ?? 5)

if (!Number.isInteger(samples) || samples < 1) throw new Error('AUDIT_SAMPLES must be positive')
if (!Number.isInteger(warmupPerOperation) || warmupPerOperation < 0) {
  throw new Error('AUDIT_WARMUP must be non-negative')
}

const queries = {
  positions: '{ positions { id name } }',
  state_with_outgoing_transitions:
    '{ state(id:"closed-guard-bottom") { id transitions { id technique { name } destination { id } } } }',
  technique_search: '{ techniques(search:"kimura") { id name } }',
  technique_contexts:
    '{ technique(id:"hip-bump-sweep") { id contexts { id source { id } destination { id } } } }',
  neighborhood_depth_1:
    '{ graphNeighborhood(stateId:"closed-guard-bottom",depth:1,direction:"BOTH") { states { id } transitions { transition { id } } } }',
  neighborhood_depth_2:
    '{ graphNeighborhood(stateId:"closed-guard-bottom",depth:2,direction:"BOTH") { states { id } transitions { transition { id } } } }',
  neighborhood_depth_3:
    '{ graphNeighborhood(stateId:"closed-guard-bottom",depth:3,direction:"BOTH") { states { id } transitions { transition { id } } } }',
  find_paths:
    '{ findPaths(fromStateId:"closed-guard-bottom",toStateId:"mount-top",maxDepth:6,maxResults:5) { truncated paths { states { id } transitions { id } } } }',
  search: '{ searchKnowledge(query:"guard") { id name kind } }',
}

async function request(query) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query }),
  })
  const body = await response.json()
  return { ok: response.ok && !body.errors?.length, status: response.status, errors: body.errors }
}

const report = {
  endpoint,
  samples,
  warmupPerOperation,
  operations: {},
}

for (const [name, query] of Object.entries(queries)) {
  for (let i = 0; i < warmupPerOperation; i += 1) {
    const result = await request(query)
    if (!result.ok) throw new Error(`${name} warmup failed: ${JSON.stringify(result.errors)}`)
  }

  const times = []
  let errors = 0
  for (let i = 0; i < samples; i += 1) {
    const started = performance.now()
    const result = await request(query)
    times.push(performance.now() - started)
    if (!result.ok) errors += 1
  }
  times.sort((left, right) => left - right)
  const percentile = (p) => times[Math.ceil(p * times.length) - 1]
  report.operations[name] = {
    n: samples,
    errors,
    min_ms: Number(times[0].toFixed(2)),
    median_ms: Number(percentile(0.5).toFixed(2)),
    p95_ms: Number(percentile(0.95).toFixed(2)),
    max_ms: Number(times.at(-1).toFixed(2)),
  }
}

console.log(JSON.stringify(report, null, 2))
