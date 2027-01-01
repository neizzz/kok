export type WorkflowNodeStatus =
  | 'completed'
  | 'running'
  | 'waiting'
  | 'error'
  | 'pending'
  | 'skipped';

export type WorkflowNodeRole = 'trigger' | 'step' | 'branch' | 'error_handler';

export type WorkflowProgressDataAvailability =
  | 'live'
  | 'final'
  | 'no_progress_data'
  | 'workflow_only'
  | 'unavailable';

export interface ExternalWorkflowConnectionTarget {
  node: string;
  type: string;
  index: number;
}

export type ExternalWorkflowConnections = Record<
  string,
  {
    main?: Array<Array<ExternalWorkflowConnectionTarget>>;
  }
>;

export interface ExternalWorkflowNode {
  id: string;
  name: string;
  type: string;
  position: [number, number];
  disabled?: boolean;
  onError?: string;
  webhookPath?: string | null;
}

export interface ExternalWorkflowSettings {
  saveExecutionProgress?: boolean;
  executionOrder?: string;
}

export interface ExternalWorkflowDefinition {
  id: string;
  name: string;
  active: boolean;
  nodes: ExternalWorkflowNode[];
  connections: ExternalWorkflowConnections;
  settings: ExternalWorkflowSettings;
}

export interface ExternalNodeRunEntry {
  startTime: number | null;
  executionTime: number | null;
  executionStatus: string | null;
  errorMessage: string | null;
  nonEmptyOutputIndices: number[] | null;
}

export interface ExternalExecutionDetail {
  id: string;
  workflowId: string | null;
  status: string;
  finished: boolean;
  startedAt: string | null;
  stoppedAt: string | null;
  lastNodeExecuted: string | null;
  runData: Record<string, ExternalNodeRunEntry[]>;
  nodeExecutionStack: string[];
  triggerJobId: string | null;
}

export interface WorkflowNodeProgress {
  id: string;
  name: string;
  type: string;
  kindLabel: string;
  role: WorkflowNodeRole;
  status: WorkflowNodeStatus;
  inferred: boolean;
  disabled: boolean;
  order: number;
  depth: number;
  branchLabel: string | null;
  startTime: string | null;
  executionTimeMs: number | null;
  runsCount: number;
  errorMessage: string | null;
}

export interface WorkflowProgressSummary {
  totalSteps: number;
  completedSteps: number;
  runningSteps: number;
  waitingSteps: number;
  errorSteps: number;
  skippedSteps: number;
  pendingSteps: number;
  progressPercent: number;
}

export interface JobWorkflowProgress {
  available: boolean;
  availability: WorkflowProgressDataAvailability;
  reason: string | null;
  workflowId: string | null;
  workflowName: string | null;
  executionId: string | null;
  executionStatus: string | null;
  executionUrl: string | null;
  workflowUrl: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
  lastNodeExecuted: string | null;
  currentNodes: string[];
  saveExecutionProgressEnabled: boolean | null;
  summary: WorkflowProgressSummary;
  nodes: WorkflowNodeProgress[];
  errorHandlerNodes: WorkflowNodeProgress[];
}

export function createUnavailableWorkflowProgress(
  reason: string,
  partial?: {
    workflowId?: string | null;
    workflowName?: string | null;
    executionId?: string | null;
    executionStatus?: string | null;
    n8nPublicUrl?: string | null;
  },
): JobWorkflowProgress {
  const workflowId = partial?.workflowId ?? null;
  const executionId = partial?.executionId ?? null;
  const publicBase = partial?.n8nPublicUrl?.replace(/\/+$/, '') || null;

  return {
    available: false,
    availability: 'unavailable',
    reason,
    workflowId,
    workflowName: partial?.workflowName ?? null,
    executionId,
    executionStatus: partial?.executionStatus ?? null,
    executionUrl:
      publicBase && workflowId && executionId
        ? `${publicBase}/workflow/${workflowId}/executions/${executionId}`
        : null,
    workflowUrl: publicBase && workflowId ? `${publicBase}/workflow/${workflowId}` : null,
    startedAt: null,
    stoppedAt: null,
    lastNodeExecuted: null,
    currentNodes: [],
    saveExecutionProgressEnabled: null,
    summary: {
      totalSteps: 0,
      completedSteps: 0,
      runningSteps: 0,
      waitingSteps: 0,
      errorSteps: 0,
      skippedSteps: 0,
      pendingSteps: 0,
      progressPercent: 0,
    },
    nodes: [],
    errorHandlerNodes: [],
  };
}

export function normalizeWebhookPath(rawUrlOrPath: string): string | null {
  const trimmed = rawUrlOrPath.trim();
  if (!trimmed) return null;

  let pathname = trimmed;
  if (trimmed.includes('://')) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      pathname = trimmed;
    }
  } else {
    const queryIdx = pathname.indexOf('?');
    if (queryIdx !== -1) pathname = pathname.slice(0, queryIdx);
  }

  pathname = pathname.replace(/^\/+|\/+$/g, '');
  if (!pathname) return null;

  for (const prefix of ['webhook/', 'webhook-test/']) {
    if (pathname.startsWith(prefix)) {
      return pathname.slice(prefix.length).replace(/^\/+|\/+$/g, '') || null;
    }
  }
  return pathname;
}

export function classifyNodeKindLabel(nodeType: string): string {
  const lower = nodeType.toLowerCase();
  const short = lower.includes('.') ? (lower.split('.').pop() ?? lower) : lower;

  if (short === 'webhook') return 'Webhook 트리거';
  if (short === 'executeworkflowtrigger') return '서브워크플로 트리거';
  if (short === 'scheduletrigger' || short === 'cron') return '예약 트리거';
  if (short === 'manualtrigger') return '수동 트리거';
  if (short.includes('trigger')) return '트리거';
  if (short === 'httprequest') return 'HTTP 요청';
  if (short === 'code' || short === 'function' || short === 'functionitem') return '코드';
  if (short === 'if') return '조건 분기';
  if (short === 'switch') return '다중 분기';
  if (short === 'merge') return '병합';
  if (short === 'wait') return '대기';
  if (short === 'executeworkflow') return '서브 워크플로';
  if (short === 'set') return '데이터 변환';
  if (short === 'splitinbatches' || short === 'itemlists') return '배치 처리';
  if (short === 'noop') return '패스스루';
  return short || '노드';
}

function isTriggerNode(node: ExternalWorkflowNode): boolean {
  const lower = node.type.toLowerCase();
  return (
    lower.endsWith('.webhook') ||
    lower.includes('trigger') ||
    lower.endsWith('.start')
  );
}

function isBranchNode(node: ExternalWorkflowNode): boolean {
  const lower = node.type.toLowerCase();
  return lower.endsWith('.if') || lower.endsWith('.switch');
}

function isKnownErrorHandlerName(name: string): boolean {
  return (
    /^collect failure detail$/i.test(name.trim()) ||
    /^report failure to kok$/i.test(name.trim())
  );
}

function isErrorOutputBranch(
  sourceNode: ExternalWorkflowNode | undefined,
  outputIndex: number,
  targets: ExternalWorkflowConnectionTarget[],
): boolean {
  if (targets.some((t) => isKnownErrorHandlerName(t.node))) {
    return true;
  }
  if (!sourceNode || sourceNode.onError !== 'continueErrorOutput') {
    return false;
  }
  const lower = sourceNode.type.toLowerCase();
  if (lower.endsWith('.if')) {
    return outputIndex >= 2;
  }
  return outputIndex >= 1;
}

interface OutgoingEdge {
  to: string;
  outputIndex: number;
  isError: boolean;
}

function extractEdges(
  nodesByName: Map<string, ExternalWorkflowNode>,
  connections: ExternalWorkflowConnections,
): {
  outgoing: Map<string, OutgoingEdge[]>;
  incoming: Map<string, Array<{ from: string; outputIndex: number; isError: boolean }>>;
} {
  const outgoing = new Map<string, OutgoingEdge[]>();
  const incoming = new Map<string, Array<{ from: string; outputIndex: number; isError: boolean }>>();

  for (const [sourceName, conn] of Object.entries(connections)) {
    const mainOutputs = conn?.main ?? [];
    for (let outputIndex = 0; outputIndex < mainOutputs.length; outputIndex += 1) {
      const targets = mainOutputs[outputIndex] ?? [];
      if (targets.length === 0) continue;

      const sourceNode = nodesByName.get(sourceName);
      const isError = isErrorOutputBranch(sourceNode, outputIndex, targets);

      for (const target of targets) {
        if (!target?.node || !nodesByName.has(target.node)) continue;
        const outList = outgoing.get(sourceName) ?? [];
        outList.push({ to: target.node, outputIndex, isError });
        outgoing.set(sourceName, outList);

        const inList = incoming.get(target.node) ?? [];
        inList.push({ from: sourceName, outputIndex, isError });
        incoming.set(target.node, inList);
      }
    }
  }

  return { outgoing, incoming };
}

function findErrorHandlerNodes(
  nodes: ExternalWorkflowNode[],
  outgoing: Map<string, OutgoingEdge[]>,
  incoming: Map<string, Array<{ from: string; outputIndex: number; isError: boolean }>>,
): Set<string> {
  // 1. 정상 엣지로만 도달 가능한 노드 집합을 구한다 (트리거 또는 정상 진입점에서 출발).
  const errorSeedNames = new Set<string>();
  for (const node of nodes) {
    if (isKnownErrorHandlerName(node.name)) {
      errorSeedNames.add(node.name);
    }
  }
  for (const [, edges] of outgoing.entries()) {
    for (const edge of edges) {
      if (edge.isError) {
        errorSeedNames.add(edge.to);
      }
    }
  }

  if (errorSeedNames.size === 0) {
    return new Set();
  }

  // 정상 진입점: 트리거 노드 또는 에러 시드가 아니면서 정상 incoming이 없는 노드
  const normalReachable = new Set<string>();
  const queue: string[] = [];

  for (const node of nodes) {
    if (errorSeedNames.has(node.name)) continue;
    const inEdges = incoming.get(node.name) ?? [];
    const hasNormalIn = inEdges.some((e) => !e.isError);
    if (isTriggerNode(node) || !hasNormalIn) {
      normalReachable.add(node.name);
      queue.push(node.name);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of outgoing.get(current) ?? []) {
      if (edge.isError || errorSeedNames.has(edge.to)) continue;
      if (!normalReachable.has(edge.to)) {
        normalReachable.add(edge.to);
        queue.push(edge.to);
      }
    }
  }

  // 에러 시드에서 나가는 노드 중 정상 경로에서 도달할 수 없는 노드만 에러 핸들러로 분류
  const errorHandlers = new Set<string>();
  const errQueue: string[] = [];
  for (const seed of errorSeedNames) {
    if (!normalReachable.has(seed)) {
      errorHandlers.add(seed);
      errQueue.push(seed);
    }
  }

  while (errQueue.length > 0) {
    const current = errQueue.shift()!;
    for (const edge of outgoing.get(current) ?? []) {
      if (!normalReachable.has(edge.to) && !errorHandlers.has(edge.to)) {
        errorHandlers.add(edge.to);
        errQueue.push(edge.to);
      }
    }
  }

  return errorHandlers;
}

function sortNodesTopologically(
  nodeNames: string[],
  nodesByName: Map<string, ExternalWorkflowNode>,
  outgoing: Map<string, OutgoingEdge[]>,
  preferredStartNames: string[],
  includeErrorEdges = false,
): { ordered: string[]; depthByName: Map<string, number>; branchLabelByName: Map<string, string | null> } {
  const subset = new Set(nodeNames);
  const inDegree = new Map<string, number>();
  const subOutgoing = new Map<string, OutgoingEdge[]>();

  for (const name of nodeNames) {
    inDegree.set(name, 0);
    subOutgoing.set(name, []);
  }

  for (const name of nodeNames) {
    const edges = (outgoing.get(name) ?? []).filter(
      (e) => (includeErrorEdges || !e.isError) && subset.has(e.to),
    );
    subOutgoing.set(name, edges);
    for (const edge of edges) {
      inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1);
    }
  }

  // 시작점으로부터의 BFS depth 계산
  const depthByName = new Map<string, number>();
  const branchLabelByName = new Map<string, string | null>();
  const bfsQueue: string[] = [];
  const startSet = new Set(preferredStartNames.filter((n) => subset.has(n)));

  for (const name of nodeNames) {
    if (startSet.has(name) || (inDegree.get(name) ?? 0) === 0) {
      depthByName.set(name, 0);
      bfsQueue.push(name);
    }
  }

  while (bfsQueue.length > 0) {
    const current = bfsQueue.shift()!;
    const currentDepth = depthByName.get(current) ?? 0;
    const sourceNode = nodesByName.get(current);
    const edges = subOutgoing.get(current) ?? [];
    const distinctOutputs = new Set(edges.map((e) => e.outputIndex));

    for (const edge of edges) {
      const nextDepth = currentDepth + 1;
      if (!depthByName.has(edge.to) || nextDepth < (depthByName.get(edge.to) ?? Infinity)) {
        depthByName.set(edge.to, nextDepth);
        bfsQueue.push(edge.to);
      }

      if (sourceNode && isBranchNode(sourceNode) && distinctOutputs.size >= 2 && !branchLabelByName.has(edge.to)) {
        const lower = sourceNode.type.toLowerCase();
        if (lower.endsWith('.if')) {
          branchLabelByName.set(edge.to, edge.outputIndex === 0 ? 'True' : 'False');
        } else {
          branchLabelByName.set(edge.to, `분기 ${edge.outputIndex + 1}`);
        }
      }
    }
  }

  const compareNodes = (a: string, b: string): number => {
    const aPreferred = startSet.has(a) ? 0 : 1;
    const bPreferred = startSet.has(b) ? 0 : 1;
    if (aPreferred !== bPreferred) return aPreferred - bPreferred;

    const depthA = depthByName.get(a) ?? 9999;
    const depthB = depthByName.get(b) ?? 9999;
    if (depthA !== depthB) return depthA - depthB;

    const posA = nodesByName.get(a)?.position ?? [0, 0];
    const posB = nodesByName.get(b)?.position ?? [0, 0];
    if (posA[0] !== posB[0]) return posA[0] - posB[0];
    if (posA[1] !== posB[1]) return posA[1] - posB[1];
    return a.localeCompare(b);
  };

  const remaining = new Set(nodeNames);
  const ordered: string[] = [];

  while (remaining.size > 0) {
    const zeroIn = Array.from(remaining)
      .filter((n) => (inDegree.get(n) ?? 0) === 0)
      .sort(compareNodes);

    // 사이클(루프) 때문에 inDegree === 0 노드가 없으면 가장 앞선 노드를 강제 선택해 사이클을 끊는다.
    const next = zeroIn[0] ?? Array.from(remaining).sort(compareNodes)[0]!;
    remaining.delete(next);
    ordered.push(next);

    for (const edge of subOutgoing.get(next) ?? []) {
      if (remaining.has(edge.to)) {
        inDegree.set(edge.to, Math.max(0, (inDegree.get(edge.to) ?? 1) - 1));
      }
    }
  }

  return { ordered, depthByName, branchLabelByName };
}

function summarizeRunEntries(entries: ExternalNodeRunEntry[]): {
  status: WorkflowNodeStatus;
  startTime: string | null;
  executionTimeMs: number | null;
  runsCount: number;
  errorMessage: string | null;
  nonEmptyOutputIndices: number[] | null;
} {
  const last = entries[entries.length - 1]!;
  const firstStart = entries
    .map((e) => e.startTime)
    .filter((t): t is number => typeof t === 'number' && Number.isFinite(t));
  const minStart = firstStart.length > 0 ? Math.min(...firstStart) : null;

  const validDurations = entries
    .map((e) => e.executionTime)
    .filter((t): t is number => typeof t === 'number' && Number.isFinite(t) && t >= 0);
  const totalDuration =
    validDurations.length > 0 ? validDurations.reduce((acc, v) => acc + v, 0) : null;

  const rawStatus = (last.executionStatus ?? '').toLowerCase();
  let status: WorkflowNodeStatus;
  if (rawStatus === 'error' || last.errorMessage) {
    status = 'error';
  } else if (rawStatus === 'running') {
    status = 'running';
  } else if (rawStatus === 'waiting') {
    status = 'waiting';
  } else if (rawStatus === 'canceled') {
    status = 'skipped';
  } else {
    status = 'completed';
  }

  return {
    status,
    startTime: minStart !== null ? new Date(minStart).toISOString() : null,
    executionTimeMs: totalDuration,
    runsCount: entries.length,
    errorMessage: last.errorMessage ?? null,
    nonEmptyOutputIndices: last.nonEmptyOutputIndices,
  };
}

function computeSkippedNodes(params: {
  mainNodeNames: string[];
  nodesByName: Map<string, ExternalWorkflowNode>;
  outgoing: Map<string, OutgoingEdge[]>;
  runData: Record<string, ExternalNodeRunEntry[]>;
  statusByName: Map<string, WorkflowNodeStatus>;
  unusedTriggers: Set<string>;
  executionIsFinishedSuccess: boolean;
}): Set<string> {
  const {
    mainNodeNames,
    nodesByName,
    outgoing,
    runData,
    statusByName,
    unusedTriggers,
    executionIsFinishedSuccess,
  } = params;

  const mainSet = new Set(mainNodeNames);
  const skipped = new Set<string>(unusedTriggers);

  if (executionIsFinishedSuccess) {
    for (const name of mainNodeNames) {
      if (!runData[name] && statusByName.get(name) === 'pending') {
        skipped.add(name);
      }
    }
    return skipped;
  }

  // 실행 중/실패 상태에서: 아직 활성 가능성이 있는 시작점들로부터 '닫힌 분기 엣지'를 제외하고 도달 가능한 노드를 구한다.
  const closedEdges = new Set<string>();
  for (const name of mainNodeNames) {
    const entries = runData[name];
    if (!entries || entries.length === 0) continue;
    const summary = summarizeRunEntries(entries);
    if (summary.status !== 'completed' || !summary.nonEmptyOutputIndices) continue;

    const edges = (outgoing.get(name) ?? []).filter((e) => !e.isError && mainSet.has(e.to));
    const distinctOutputs = new Set(edges.map((e) => e.outputIndex));
    if (distinctOutputs.size < 2) continue;

    const activeIndices = new Set(summary.nonEmptyOutputIndices);
    for (const edge of edges) {
      if (!activeIndices.has(edge.outputIndex)) {
        closedEdges.add(`${name}::${edge.outputIndex}::${edge.to}`);
      }
    }
  }

  if (closedEdges.size === 0) {
    return skipped;
  }

  const reachable = new Set<string>();
  const queue: string[] = [];

  for (const name of mainNodeNames) {
    if (unusedTriggers.has(name)) continue;
    const node = nodesByName.get(name);
    if (runData[name] || (node && isTriggerNode(node))) {
      reachable.add(name);
      queue.push(name);
    }
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of outgoing.get(current) ?? []) {
      if (edge.isError || !mainSet.has(edge.to)) continue;
      if (closedEdges.has(`${current}::${edge.outputIndex}::${edge.to}`)) continue;
      if (!reachable.has(edge.to)) {
        reachable.add(edge.to);
        queue.push(edge.to);
      }
    }
  }

  for (const name of mainNodeNames) {
    if (!runData[name] && statusByName.get(name) === 'pending' && !reachable.has(name)) {
      skipped.add(name);
    }
  }

  return skipped;
}

export function buildWorkflowProgress(params: {
  workflow: ExternalWorkflowDefinition;
  execution: ExternalExecutionDetail | null;
  n8nPublicUrl?: string | null;
}): JobWorkflowProgress {
  const { workflow, execution } = params;
  const publicBase = params.n8nPublicUrl?.replace(/\/+$/, '') || null;
  const nodesByName = new Map(workflow.nodes.map((n) => [n.name, n]));
  const { outgoing, incoming } = extractEdges(nodesByName, workflow.connections);
  const errorHandlerSet = findErrorHandlerNodes(workflow.nodes, outgoing, incoming);

  const mainNodeNames = workflow.nodes
    .filter((n) => !errorHandlerSet.has(n.name))
    .map((n) => n.name);
  const errorNodeNames = workflow.nodes
    .filter((n) => errorHandlerSet.has(n.name))
    .map((n) => n.name);

  const runData = execution?.runData ?? {};
  const triggerNodes = workflow.nodes.filter(
    (n) => !errorHandlerSet.has(n.name) && isTriggerNode(n),
  );

  // 실행된 트리거 우선, 없으면 Webhook 트리거 우선
  const executedTriggers = triggerNodes.filter((n) => Boolean(runData[n.name]?.length));
  const activeTriggerNames =
    executedTriggers.length > 0
      ? executedTriggers.map((n) => n.name)
      : triggerNodes
          .filter((n) => n.type.toLowerCase().endsWith('.webhook'))
          .map((n) => n.name);
  const primaryTriggerNames =
    activeTriggerNames.length > 0
      ? activeTriggerNames
      : triggerNodes.slice(0, 1).map((n) => n.name);

  const unusedTriggers = new Set(
    triggerNodes
      .filter((n) => !primaryTriggerNames.includes(n.name) && !runData[n.name]?.length)
      .map((n) => n.name),
  );

  const mainSorted = sortNodesTopologically(
    mainNodeNames,
    nodesByName,
    outgoing,
    primaryTriggerNames,
  );
  const errorSorted = sortNodesTopologically(errorNodeNames, nodesByName, outgoing, [], true);

  const execStatus = execution?.status?.toLowerCase() ?? null;
  const isExecActive = execStatus === 'running' || execStatus === 'waiting' || execStatus === 'new';
  const isExecSuccess = execStatus === 'success';
  const hasRunData = Object.keys(runData).length > 0;
  const stackNames = execution?.nodeExecutionStack ?? [];

  const statusByName = new Map<string, WorkflowNodeStatus>();
  const inferredByName = new Map<string, boolean>();
  const metaByName = new Map<
    string,
    {
      startTime: string | null;
      executionTimeMs: number | null;
      runsCount: number;
      errorMessage: string | null;
      nonEmptyOutputIndices: number[] | null;
    }
  >();

  for (const node of workflow.nodes) {
    const entries = runData[node.name];
    if (entries && entries.length > 0) {
      const s = summarizeRunEntries(entries);
      statusByName.set(node.name, s.status);
      inferredByName.set(node.name, false);
      metaByName.set(node.name, s);
    } else if (node.disabled) {
      statusByName.set(node.name, 'skipped');
      inferredByName.set(node.name, false);
    } else {
      statusByName.set(node.name, 'pending');
      inferredByName.set(node.name, false);
    }
  }

  // 활성 실행 시 nodeExecutionStack으로 현재 실행/대기 노드 표시
  if (isExecActive) {
    const activeNodeState: WorkflowNodeStatus = execStatus === 'waiting' ? 'waiting' : 'running';
    for (const stackNodeName of stackNames) {
      if (!nodesByName.has(stackNodeName)) continue;
      const currentStatus = statusByName.get(stackNodeName);
      if (currentStatus === 'pending' || currentStatus === 'completed') {
        statusByName.set(stackNodeName, activeNodeState);
        inferredByName.set(stackNodeName, false);
      }
    }

    // 실행 중인 노드가 아직 하나도 특정되지 않았으면 lastNodeExecuted의 다음 연결 노드를 추론
    const hasExplicitActive = Array.from(statusByName.values()).some(
      (s) => s === 'running' || s === 'waiting',
    );
    if (!hasExplicitActive && execution?.lastNodeExecuted) {
      const lastName = execution.lastNodeExecuted;
      const lastMeta = metaByName.get(lastName);
      const outEdges = outgoing.get(lastName) ?? [];
      const activeOutputs = lastMeta?.nonEmptyOutputIndices;

      const candidateEdges =
        activeOutputs && activeOutputs.length > 0
          ? outEdges.filter((e) => activeOutputs.includes(e.outputIndex))
          : outEdges.filter((e) => !e.isError && e.outputIndex === 0);

      for (const edge of candidateEdges) {
        const targetNode = nodesByName.get(edge.to);
        if (!targetNode || targetNode.disabled) continue;
        if (statusByName.get(edge.to) === 'pending') {
          statusByName.set(edge.to, activeNodeState);
          inferredByName.set(edge.to, true);
        }
      }
    }
  }

  // 미선택 분기 / 미사용 대체 트리거를 skipped로 마킹
  const skippedMain = computeSkippedNodes({
    mainNodeNames,
    nodesByName,
    outgoing,
    runData,
    statusByName,
    unusedTriggers,
    executionIsFinishedSuccess: isExecSuccess,
  });
  for (const name of skippedMain) {
    if (statusByName.get(name) === 'pending') {
      statusByName.set(name, 'skipped');
    }
  }

  const toProgressNode = (
    name: string,
    index: number,
    depthByName: Map<string, number>,
    branchLabelByName: Map<string, string | null>,
    roleOverride?: WorkflowNodeRole,
  ): WorkflowNodeProgress => {
    const node = nodesByName.get(name)!;
    const meta = metaByName.get(name);
    const role: WorkflowNodeRole =
      roleOverride ??
      (isTriggerNode(node) ? 'trigger' : isBranchNode(node) ? 'branch' : 'step');

    return {
      id: node.id,
      name: node.name,
      type: node.type,
      kindLabel: classifyNodeKindLabel(node.type),
      role,
      status: statusByName.get(name) ?? 'pending',
      inferred: inferredByName.get(name) ?? false,
      disabled: Boolean(node.disabled),
      order: index + 1,
      depth: depthByName.get(name) ?? 0,
      branchLabel: branchLabelByName.get(name) ?? null,
      startTime: meta?.startTime ?? null,
      executionTimeMs: meta?.executionTimeMs ?? null,
      runsCount: meta?.runsCount ?? 0,
      errorMessage: meta?.errorMessage ?? null,
    };
  };

  const mainNodes = mainSorted.ordered.map((name, idx) =>
    toProgressNode(name, idx, mainSorted.depthByName, mainSorted.branchLabelByName),
  );
  const errorHandlerNodes = errorSorted.ordered.map((name, idx) =>
    toProgressNode(
      name,
      idx,
      errorSorted.depthByName,
      errorSorted.branchLabelByName,
      'error_handler',
    ),
  );

  // 진행률 요약은 메인 파이프라인 중 skipped/disabled 제외 대상 기준으로 계산
  let totalSteps = 0;
  let completedSteps = 0;
  let runningSteps = 0;
  let waitingSteps = 0;
  let errorSteps = 0;
  let skippedSteps = 0;
  let pendingSteps = 0;

  for (const node of mainNodes) {
    if (node.status === 'skipped' || node.disabled) {
      skippedSteps += 1;
      continue;
    }
    totalSteps += 1;
    if (node.status === 'completed') completedSteps += 1;
    else if (node.status === 'running') runningSteps += 1;
    else if (node.status === 'waiting') waitingSteps += 1;
    else if (node.status === 'error') errorSteps += 1;
    else pendingSteps += 1;
  }

  const progressPercent = isExecSuccess
    ? 100
    : totalSteps > 0
      ? Math.min(100, Math.round((completedSteps / totalSteps) * 100))
      : 0;

  const currentNodes = [...mainNodes, ...errorHandlerNodes]
    .filter((n) => n.status === 'running' || n.status === 'waiting')
    .map((n) => n.name);

  let availability: WorkflowProgressDataAvailability;
  let reason: string | null = null;

  if (!execution) {
    availability = 'workflow_only';
    reason = '아직 n8n 실행 ID가 연결되지 않아 전체 워크플로 구조만 표시합니다.';
  } else if (isExecActive && !hasRunData && stackNames.length === 0) {
    availability = 'no_progress_data';
    reason =
      'n8n에서 실행 중 노드 진행 저장(saveExecutionProgress)이 꺼져 있어 완료 전까지 실시간 노드 상태가 비어 있습니다.';
  } else if (isExecActive) {
    availability = 'live';
  } else {
    availability = 'final';
  }

  return {
    available: true,
    availability,
    reason,
    workflowId: workflow.id,
    workflowName: workflow.name,
    executionId: execution?.id ?? null,
    executionStatus: execStatus,
    executionUrl:
      publicBase && execution?.id
        ? `${publicBase}/workflow/${workflow.id}/executions/${execution.id}`
        : null,
    workflowUrl: publicBase ? `${publicBase}/workflow/${workflow.id}` : null,
    startedAt: execution?.startedAt ?? null,
    stoppedAt: execution?.stoppedAt ?? null,
    lastNodeExecuted: execution?.lastNodeExecuted ?? null,
    currentNodes,
    saveExecutionProgressEnabled:
      typeof workflow.settings.saveExecutionProgress === 'boolean'
        ? workflow.settings.saveExecutionProgress
        : null,
    summary: {
      totalSteps,
      completedSteps,
      runningSteps,
      waitingSteps,
      errorSteps,
      skippedSteps,
      pendingSteps,
      progressPercent,
    },
    nodes: mainNodes,
    errorHandlerNodes,
  };
}
