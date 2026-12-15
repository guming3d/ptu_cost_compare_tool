export type CommitmentType = "Monthly" | "Yearly";
export type DeploymentType = "Global / Data Zone" | "Regional" | "Global" | "Data Zone" | "Global (standard capacity)";
export type ImageQuality = "low" | "high";
export type ContextMode = "short" | "long";

export interface PtuInputTokenWeights {
  uncached: number;
  cached: number;
  cacheWrite: number;
  cacheWrite12h?: number;
}

export interface TokenConfig {
  "input token price per 1k": number | null;
  "input token price per 1k with cache hit": number | null;
  "cache write token price per 1k"?: number;
  "12-hour cache write token price per 1k"?: number;
  "output token price per 1k": number | null;
  "output token multiple ratio"?: number;
  "PTU input token weights"?: PtuInputTokenWeights;
}

export interface CatalogMetadata {
  "verified date": string;
  currency: string;
  "pricing scope": string;
  "ptu sizing source": string;
  "pricing source": string;
  "ptu reservation source": string;
  notes: string[];
}

export interface ModelConfig extends TokenConfig {
  "model name": string;
  "catalog model id"?: string;
  provider: string;
  "PayGO status"?: "available" | "retired" | "unverified";
  "PayGO retirement date"?: string;
  "PayGO pricing scope"?: string;
  "PTU maximum prompt tokens"?: number;
  "PTU deployments"?: Partial<Record<DeploymentType, {
    minimumPtus: number;
    scaleIncrement: number;
    inputTpmPerPtu: number;
    paygo?: TokenConfig;
    paygoScope?: string;
  }>>;
  "long context"?: TokenConfig;
  "image input TPM per PTU"?: number;
  "image output-to-input ratio"?: number;
  "image input token price per 1k"?: number | null;
  "configuration notes"?: string[];
  "PTU minumum deployment unit": number;
  "PTU scale increment": number;
  "PTU price of monthly commitment": number;
  "PTU price of yearly commitment": number;
  "PTU monthly discount": number;
  "PTU yearly discount": number;
  "regional PTU minimum deployment unit"?: number;
  "regional PTU scale increment"?: number;
  "input TPM per PTU"?: number;
  "PTU sizing mode"?: string;
  "global provisioned only"?: boolean;
  "chars per GSU"?: number;
  "price per image(<=128k input tokens)"?: number;
  "price per image(>128k input tokens)"?: number;
  "chars per image(<=128k input tokens)"?: number;
  "chars per image(>128k input tokens)"?: number;
}

export interface CatalogDocument {
  metadata: CatalogMetadata;
  models: ModelConfig[];
}

export interface WorkloadImage {
  id: string;
  width: number;
  height: number;
  quality: ImageQuality;
}

export interface ScenarioInput {
  model: ModelConfig;
  inputTextTokens: number;
  outputTokens: number;
  rpm: number;
  cacheHitRate: number;
  images: WorkloadImage[];
  commitmentType: CommitmentType;
  deploymentType: DeploymentType;
  manualRequiredPtus?: number;
  /** Replaces an automatic PTU estimate with manualRequiredPtus. */
  ptuOverride?: boolean;
  contextMode?: ContextMode;
  cacheWriteTokens?: number;
  /** Subset of cacheWriteTokens; the remainder uses 30-minute retention. */
  cacheWrite12hTokens?: number;
  imageInputTokens?: number;
}

export interface NormalizedTokenBucket {
  category: keyof PtuInputTokenWeights | "image" | "output";
  tokens: number;
  weight: number;
  normalizedTokens: number;
}

export interface TokenNormalization {
  buckets: NormalizedTokenBucket[];
  normalizedTokensPerRequest: number;
}

export interface PtuMetrics {
  effectiveTextInput: number;
  totalInputTpm: number;
  totalOutputTpm: number;
  normalizedTpm: number;
  tokenNormalization?: TokenNormalization;
}

export interface CalculationStep {
  output: string;
  result: number | string;
  unit: string;
  formula: string;
  substitution: string;
  note?: string;
}

export interface CalculationExplanation {
  modelName: string;
  provider: string;
  deploymentType: string;
  commitmentType: CommitmentType;
  inputs: Record<string, number | string>;
  steps: CalculationStep[];
}

export interface CostBreakdown {
  nonCachedInputCost: number;
  cachedInputCost: number;
  inputCost: number;
  imageCost: number;
  outputCost: number;
  totalCost: number;
  cacheWriteCost?: number;
}

export interface ComparisonResult {
  id: string;
  createdAt: string;
  modelName: string;
  provider: string;
  inputTextTokens: number;
  inputImageTokens: number;
  cacheHitRate: number;
  outputTokens: number;
  rpm: number;
  commitmentType: CommitmentType;
  deploymentType: string;
  requiredPtus: number;
  deployedPtus: number;
  ptuUtilization: number;
  paygoCost: number | null;
  paygoPricingScope?: string;
  ptuCost: number;
  tpmPerDollar: number;
  costSavingPercentage: number | null;
  paygoBreakdown: CostBreakdown | null;
  ptuCostBeforeDiscount: number;
  ptuDiscount: number;
  normalizedTpm?: number;
  tokenNormalization?: TokenNormalization;
  contextMode?: ContextMode;
  cacheWriteTokens?: number;
  cacheWrite12hTokens?: number;
  explanation: CalculationExplanation;
}

export interface CostCurvePoint {
  rpm: number;
  paygoCost: number | null;
  ptuCost: number;
  requiredPtus: number;
  deployedPtus: number;
}

export interface PtuConfigurationCurve {
  id: string;
  commitmentType: CommitmentType;
  deploymentType: string;
  paygoPricingScope?: string;
  points: CostCurvePoint[];
  current: CostCurvePoint & {
    savings: number | null;
    savingsPercentage: number | null;
  };
  breakEvenRpm?: number;
}

export interface CostOptimization {
  maxRpm: number;
  configurations: PtuConfigurationCurve[];
  bestConfiguration: PtuConfigurationCurve;
}
