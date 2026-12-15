import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { CalculatorForm } from "./components/CalculatorForm";
import { CatalogEditor } from "./components/CatalogEditor";
import { CostOptimizer } from "./components/CostOptimizer";
import { ExplanationPanel } from "./components/ExplanationPanel";
import { MetricBars } from "./components/MetricBars";
import { PtuEstimationPanel } from "./components/PtuEstimationPanel";
import { ReferenceInfo } from "./components/ReferenceInfo";
import { ResultsTable } from "./components/ResultsTable";
import { readStoredCatalog } from "./data/catalog";
import {
  DEFAULT_LANGUAGE,
  getLocale,
  getUiText,
  languageOptions,
} from "./i18n";
import {
  calculateAutomaticCacheWriteTokens,
  calculateCostOptimization,
  calculateScenario,
  getAvailableDeployments,
  usesImageTokenSizing,
} from "./lib/calculations";
import { exportResultsToExcel } from "./lib/exportExcel";
import type { Language } from "./i18n";
import type {
  CatalogDocument,
  CommitmentType,
  ComparisonResult,
  ContextMode,
  DeploymentType,
  WorkloadImage,
} from "./types";

type WorkspaceMode = "estimation" | "comparison";
type ActiveTab = "comparison" | "explanations";

function App() {
  const [language, setLanguage] = useState<Language>(DEFAULT_LANGUAGE);
  const [workspaceMode, setWorkspaceMode] =
    useState<WorkspaceMode>("estimation");
  const [justAddedComparison, setJustAddedComparison] = useState(false);
  const estimationTabRef = useRef<HTMLButtonElement>(null);
  const comparisonTabRef = useRef<HTMLButtonElement>(null);
  const [catalog, setCatalog] = useState<CatalogDocument>(readStoredCatalog);
  const [selectedModelName, setSelectedModelName] = useState(
    () => catalog.models[0]["model name"],
  );
  const [inputTextTokens, setInputTextTokens] = useState(3500);
  const [outputTokens, setOutputTokens] = useState(300);
  const [rpm, setRpm] = useState(60);
  const [cacheHitRate, setCacheHitRate] = useState(0);
  const [contextMode, setContextMode] = useState<ContextMode>("short");
  const [cacheWriteTokensOverride, setCacheWriteTokensOverride] =
    useState<number | null>(null);
  const [cacheWrite12hTokens, setCacheWrite12hTokens] = useState(0);
  const [imageInputTokens, setImageInputTokens] = useState(0);
  const [images, setImages] = useState<WorkloadImage[]>([]);
  const [deploymentType, setDeploymentType] =
    useState<DeploymentType>("Global / Data Zone");
  const [commitmentType, setCommitmentType] =
    useState<CommitmentType>("Monthly");
  const [manualRequiredPtus, setManualRequiredPtus] = useState(
    catalog.models[0]["PTU minumum deployment unit"],
  );
  const [ptuOverride, setPtuOverride] = useState(false);
  const [results, setResults] = useState<ComparisonResult[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>("comparison");
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const text = getUiText(language);
  const locale = getLocale(language);
  const currencyFormatter = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
      }),
    [locale],
  );

  const selectedModel =
    catalog.models.find(
      (model) => model["model name"] === selectedModelName,
    ) ?? catalog.models[0];
  const cacheWriteTokens =
    cacheWriteTokensOverride ??
    calculateAutomaticCacheWriteTokens(inputTextTokens, cacheHitRate);
  const contextTier = contextMode === "long" ? selectedModel["long context"] : selectedModel;
  const active12hWrites = contextTier?.["PTU input token weights"]?.cacheWrite12h
    ? cacheWrite12hTokens
    : undefined;

  useEffect(() => {
    const selectedStillExists = catalog.models.some(
      (model) => model["model name"] === selectedModelName,
    );
    if (!selectedStillExists) {
      setSelectedModelName(catalog.models[0]["model name"]);
    }
  }, [catalog, selectedModelName]);

  useEffect(() => {
    setManualRequiredPtus(selectedModel["PTU sizing mode"] === "manual" ? 0 : selectedModel["PTU minumum deployment unit"]);
    setPtuOverride(false);
    const deployments = getAvailableDeployments(selectedModel);
    setDeploymentType((current) => deployments.includes(current) ? current : deployments[0]);
  }, [selectedModel]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const scenarioInput = useMemo(
    () => ({
      model: selectedModel,
      inputTextTokens,
      outputTokens,
      rpm,
      cacheHitRate,
      images: usesImageTokenSizing(selectedModel) ? [] : images,
      commitmentType,
      deploymentType,
      manualRequiredPtus,
      ptuOverride,
      contextMode: selectedModel["long context"] ? contextMode : undefined,
      cacheWriteTokens: selectedModel["PTU input token weights"]
        ? cacheWriteTokens
        : undefined,
      cacheWrite12hTokens: active12hWrites,
      imageInputTokens: usesImageTokenSizing(selectedModel)
        ? imageInputTokens
        : undefined,
    }),
    [
      cacheHitRate,
      commitmentType,
      deploymentType,
      images,
      inputTextTokens,
      manualRequiredPtus,
      outputTokens,
      ptuOverride,
      rpm,
      selectedModel,
      contextMode,
      cacheWriteTokens,
      active12hWrites,
      imageInputTokens,
    ],
  );

  const previewState = useMemo(() => {
    try {
      const result = calculateScenario(scenarioInput);
      return {
        value: result,
        error: null,
      };
    } catch (error) {
      return {
        value: null,
        error: error instanceof Error ? error.message : text.errors.calculate,
      };
    }
  }, [scenarioInput, text.errors.calculate]);
  const preview = previewState.value;

  const updatePtuOverride = (enabled: boolean) => {
    if (enabled && preview) {
      setManualRequiredPtus(Math.max(1, Math.ceil(preview.requiredPtus)));
    }
    setPtuOverride(enabled);
  };

  const optimization = useMemo(() => {
    try {
      return calculateCostOptimization(scenarioInput);
    } catch {
      return null;
    }
  }, [scenarioInput]);

  useEffect(() => {
    setJustAddedComparison(false);
  }, [scenarioInput, workspaceMode]);

  const addComparison = (stayInEstimation = false) => {
    try {
      const result = calculateScenario(scenarioInput);
      setResults((current) => [...current, result]);
      setSubmissionError(null);
      setActiveTab("comparison");
      if (stayInEstimation) {
        setJustAddedComparison(true);
      }
    } catch (error) {
      setSubmissionError(
        error instanceof Error ? error.message : text.errors.calculate,
      );
    }
  };

  const handleWorkspaceKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key !== "ArrowLeft" &&
      event.key !== "ArrowRight" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    const nextMode: WorkspaceMode =
      event.key === "Home"
        ? "estimation"
        : event.key === "End"
          ? "comparison"
          : workspaceMode === "estimation"
            ? "comparison"
            : "estimation";
    setWorkspaceMode(nextMode);
    if (nextMode === "estimation") {
      estimationTabRef.current?.focus();
    } else {
      comparisonTabRef.current?.focus();
    }
  };

  const updateCatalog = (nextCatalog: CatalogDocument) => {
    setCatalog(nextCatalog);
    setResults([]);
    setSubmissionError(null);
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <a
          className="wordmark"
          href="#top"
          aria-label={text.header.homeLabel}
        >
          Azure Foundry PTU Cost Planner
        </a>
        <div className="header-actions">
          <nav aria-label={text.header.navigationLabel}>
            <a href="#calculator">{text.header.calculator}</a>
            <a
              href={catalog.metadata["ptu sizing source"]}
              target="_blank"
              rel="noreferrer"
            >
              {text.header.sizingGuide}
            </a>
          </nav>
          <label className="language-select">
            <span>{text.header.language}</span>
            <select
              value={language}
              onChange={(event) =>
                setLanguage(event.target.value as Language)
              }
            >
              {languageOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main id="top">
        <section id="calculator">
          <div
            className="workspace-switcher"
            role="tablist"
            aria-label={text.workspace.ariaLabel}
            onKeyDown={handleWorkspaceKeyDown}
          >
            <button
              ref={estimationTabRef}
              id="workspace-tab-estimation"
              className={`workspace-tab${workspaceMode === "estimation" ? " active" : ""}`}
              type="button"
              role="tab"
              aria-selected={workspaceMode === "estimation"}
              aria-controls="workspace-panel"
              tabIndex={workspaceMode === "estimation" ? 0 : -1}
              onClick={() => setWorkspaceMode("estimation")}
            >
              <strong>{text.workspace.estimationTab}</strong>
            </button>
            <button
              ref={comparisonTabRef}
              id="workspace-tab-comparison"
              className={`workspace-tab${workspaceMode === "comparison" ? " active" : ""}`}
              type="button"
              role="tab"
              aria-selected={workspaceMode === "comparison"}
              aria-controls="workspace-panel"
              tabIndex={workspaceMode === "comparison" ? 0 : -1}
              onClick={() => setWorkspaceMode("comparison")}
            >
              <span className="workspace-tab-title">
                <strong>{text.workspace.comparisonTab}</strong>
                {results.length > 0 ? (
                  <span className="count-badge">{results.length}</span>
                ) : null}
              </span>
            </button>
          </div>

          <div
            id="workspace-panel"
            className="calculator-layout"
            role="tabpanel"
            aria-labelledby={
              workspaceMode === "estimation"
                ? "workspace-tab-estimation"
                : "workspace-tab-comparison"
            }
          >
            <CalculatorForm
              models={catalog.models}
              selectedModelName={selectedModel["model name"]}
              onModelChange={setSelectedModelName}
              selectedModel={selectedModel}
              inputTextTokens={inputTextTokens}
              onInputTextTokensChange={setInputTextTokens}
              cacheHitRate={cacheHitRate}
              onCacheHitRateChange={setCacheHitRate}
              contextMode={contextMode}
              onContextModeChange={setContextMode}
              cacheWriteTokens={cacheWriteTokens}
              onCacheWriteTokensChange={setCacheWriteTokensOverride}
              cacheWrite12hTokens={active12hWrites}
              onCacheWrite12hTokensChange={setCacheWrite12hTokens}
              cacheWriteOverride={cacheWriteTokensOverride !== null}
              onUseAutomaticCacheWriteTokens={() => setCacheWriteTokensOverride(null)}
              imageInputTokens={imageInputTokens}
              onImageInputTokensChange={setImageInputTokens}
              outputTokens={outputTokens}
              onOutputTokensChange={setOutputTokens}
              rpm={rpm}
              onRpmChange={setRpm}
              images={images}
              onImagesChange={setImages}
              deploymentType={deploymentType}
              onDeploymentTypeChange={setDeploymentType}
              commitmentType={commitmentType}
              onCommitmentTypeChange={setCommitmentType}
              manualRequiredPtus={manualRequiredPtus}
              onManualRequiredPtusChange={setManualRequiredPtus}
              ptuOverride={ptuOverride}
              onPtuOverrideChange={updatePtuOverride}
              preview={preview}
              error={previewState.error ?? submissionError}
              onAdd={() => addComparison(false)}
              onClear={() => setResults([])}
              hasResults={results.length > 0}
              mode={workspaceMode}
              language={language}
            />

            {workspaceMode === "estimation" ? (
              <PtuEstimationPanel
                model={selectedModel}
                result={preview}
                error={previewState.error ?? submissionError}
                cacheWriteOverride={cacheWriteTokensOverride !== null}
                sourceUrl={catalog.metadata["ptu sizing source"]}
                comparisonCount={results.length}
                justAdded={justAddedComparison}
                onAddComparison={() => addComparison(true)}
                onOpenComparison={() => setWorkspaceMode("comparison")}
                language={language}
              />
            ) : (
              <div className="results-column">
                <section
                  className="summary-grid"
                  aria-label={text.summary.ariaLabel}
                >
                  <article>
                    <span>{text.summary.paygoEstimate}</span>
                    <strong>
                      {preview ? preview.paygoCost === null ? "N/A" : currencyFormatter.format(preview.paygoCost) : "--"}
                    </strong>
                    <small>{preview?.paygoCost === null ? text.summary.paygoUnavailable : text.summary.perMonth}</small>
                    {preview?.paygoPricingScope ? <small>{preview.paygoPricingScope}</small> : null}
                  </article>
                  <article>
                    <span>{text.summary.ptuEstimate}</span>
                    <strong>
                      {preview ? currencyFormatter.format(preview.ptuCost) : "--"}
                    </strong>
                    <small>
                      {preview
                        ? `${preview.deployedPtus.toLocaleString(locale)} PTUs · ${text.summary.perMonth}`
                        : text.summary.perMonth}
                    </small>
                  </article>
                  <article>
                    <span>{text.summary.estimatedSavings}</span>
                    <strong
                      className={
                        preview?.costSavingPercentage == null
                          ? ""
                          : preview.costSavingPercentage >= 0 ? "positive-text" : "negative-text"
                      }
                    >
                      {preview ? preview.costSavingPercentage === null ? "N/A" : `${preview.costSavingPercentage.toFixed(2)}%` : "--"}
                    </strong>
                    <small>{text.summary.ptuVersusPaygo}</small>
                  </article>
                </section>

                {optimization ? (
                  <CostOptimizer
                    optimization={optimization}
                    currentRpm={rpm}
                    language={language}
                  />
                ) : null}

                <section className="content-card results-card">
                  <div className="results-toolbar">
                    <div
                      className="tab-list"
                      role="tablist"
                      aria-label={text.results.ariaLabel}
                    >
                      <button
                        className={activeTab === "comparison" ? "active" : ""}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "comparison"}
                        onClick={() => setActiveTab("comparison")}
                      >
                        {text.results.comparison}
                        {results.length > 0 ? <span>{results.length}</span> : null}
                      </button>
                      <button
                        className={activeTab === "explanations" ? "active" : ""}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "explanations"}
                        onClick={() => setActiveTab("explanations")}
                      >
                        {text.results.calculationDetails}
                      </button>
                    </div>
                    <button
                      className="button button-secondary button-small"
                      type="button"
                      disabled={results.length === 0}
                      onClick={() => exportResultsToExcel(results, language)}
                    >
                      {text.results.exportExcel}
                    </button>
                  </div>

                  {results.length === 0 ? (
                    <div className="empty-state">
                      <span aria-hidden="true">+</span>
                      <h2>{text.results.emptyTitle}</h2>
                      <p>{text.results.emptyDescription}</p>
                      <button
                        className="button button-primary empty-state-action"
                        type="button"
                        disabled={!preview}
                        onClick={() => addComparison(false)}
                      >
                        + {text.results.addCurrentScenario}
                      </button>
                    </div>
                  ) : activeTab === "comparison" ? (
                    <>
                      <ResultsTable
                        results={results}
                        onRemove={(id) =>
                          setResults((current) =>
                            current.filter((result) => result.id !== id),
                          )
                        }
                        language={language}
                      />
                      <div className="chart-grid">
                        <MetricBars
                          title={text.results.monthlyPtuCost}
                          description={text.results.monthlyPtuCostDescription}
                          results={results}
                          value={(result) => result.ptuCost}
                          format={(value) => currencyFormatter.format(value)}
                        />
                        <MetricBars
                          title={text.results.throughputEfficiency}
                          description={
                            text.results.throughputEfficiencyDescription
                          }
                          results={results}
                          value={(result) => result.tpmPerDollar}
                          format={(value) => value.toFixed(2)}
                        />
                      </div>
                    </>
                  ) : (
                    <ExplanationPanel results={results} language={language} />
                  )}
                </section>
              </div>
            )}
          </div>
        </section>

        <div id="methodology">
          <ReferenceInfo language={language} />
        </div>

        <CatalogEditor
          catalog={catalog}
          onCatalogChange={updateCatalog}
          language={language}
        />
      </main>

      <footer>
        <span>Azure Foundry PTU Cost Planner</span>
        <span>
          {text.footer.disclaimer}
        </span>
        <span>
          {text.footer.author}:{" "}
          <a href="mailto:minggu@microsoft.com">minggu@microsoft.com</a>
          {" | "}
          <a
            href="https://github.com/guming3d/ptu_cost_compare_tool"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
          </a>
        </span>
      </footer>
    </div>
  );
}

export default App;
