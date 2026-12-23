import React, { useState, useEffect } from 'react';
import {
  Category,
  SubProduct,
  BusinessVerticalId,
  FileState,
  ReconRecord,
  ReconJob
} from '../types';
import {
  CATEGORIES,
  SUB_PRODUCTS,
  getCycleOptionsForCategory
} from '../data/categoriesAndSubProducts';
import {
  Check,
  Calendar,
  Clock,
  UploadCloud,
  FileText,
  Loader2,
  Server,
  Download,
  CheckCircle2,
  QrCode,
  Building2,
  Wallet,
  Send,
  CreditCard,
  Fingerprint,
  ArrowRightLeft,
  Zap,
  Receipt,
  Play
} from 'lucide-react';
import { exportSampleFile } from '../utils/excelExporter';
import { generateReconDataset } from '../utils/mockDataGenerator';

interface SingleScreenReconProps {
  onReconciliationInitiated: (
    subProduct: SubProduct,
    category: Category,
    targetDate: string,
    targetCycle: string,
    files: FileState[],
    matchedRecords: ReconRecord[],
    mismatchedRecords: ReconRecord[],
    job: ReconJob
  ) => void;
  initialVertical?: BusinessVerticalId;
  initialCategoryId?: string;
  initialSubProductId?: string;
  initialDate?: string;
  initialCycle?: string;
}

const getCategoryIcon = (iconName: string) => {
  switch (iconName) {
    case 'QrCode':
      return <QrCode className="w-[18px] h-[18px]" />;
    case 'Building2':
      return <Building2 className="w-[18px] h-[18px]" />;
    case 'Wallet':
      return <Wallet className="w-[18px] h-[18px]" />;
    case 'Send':
      return <Send className="w-[18px] h-[18px]" />;
    case 'CreditCard':
      return <CreditCard className="w-[18px] h-[18px]" />;
    case 'Fingerprint':
      return <Fingerprint className="w-[18px] h-[18px]" />;
    case 'ArrowRightLeft':
      return <ArrowRightLeft className="w-[18px] h-[18px]" />;
    case 'Zap':
      return <Zap className="w-[18px] h-[18px]" />;
    case 'Receipt':
      return <Receipt className="w-[18px] h-[18px]" />;
    default:
      return <Building2 className="w-[18px] h-[18px]" />;
  }
};

export const SingleScreenRecon: React.FC<SingleScreenReconProps> = ({
  onReconciliationInitiated,
  initialVertical = 'acquiring',
  initialCategoryId = 'upi',
  initialSubProductId = 'nsdlpaupi',
  initialDate = '2026-07-28',
  initialCycle = 'Cycle 1 (00:00 - 03:00 Window)'
}) => {
  const [activeVertical, setActiveVertical] = useState<BusinessVerticalId>(initialVertical);

  const availableCategories = CATEGORIES.filter((c) => c.verticalId === activeVertical);
  const [selectedCategory, setSelectedCategory] = useState<Category>(() => {
    const found = availableCategories.find((c) => c.id === initialCategoryId);
    return found || availableCategories[0] || CATEGORIES[0];
  });

  const availableSubProducts = SUB_PRODUCTS.filter((sp) => sp.categoryId === selectedCategory.id);
  const [selectedSubProduct, setSelectedSubProduct] = useState<SubProduct>(() => {
    const found = availableSubProducts.find((sp) => sp.id === initialSubProductId);
    return found || availableSubProducts[0] || SUB_PRODUCTS[0];
  });

  const handleSelectCategory = (cat: Category) => {
    setSelectedCategory(cat);
    const subs = SUB_PRODUCTS.filter((sp) => sp.categoryId === cat.id);
    if (subs.length > 0) {
      setSelectedSubProduct(subs[0]);
    }
  };

  const isAutoIngestCategory = selectedCategory?.id === 'pos' || selectedCategory?.id === 'prepaidcard';

  const [targetDate, setTargetDate] = useState<string>(initialDate);
  const [targetCycle, setTargetCycle] = useState<string>(initialCycle);

  const requiredFiles = selectedSubProduct?.requiredFiles || [];
  const hasInternalFiles = requiredFiles.some((f) => f.type === 'internal');
  const [activeFileIndex, setActiveFileIndex] = useState<number>(0);
  const [fileStates, setFileStates] = useState<Record<string, FileState>>({});
  const [isProcessingRecon, setIsProcessingRecon] = useState<boolean>(false);
  const [isIngestingFile, setIsIngestingFile] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedSubProduct) return;
    const initialStates: Record<string, FileState> = {};
    selectedSubProduct.requiredFiles.forEach((file) => {
      initialStates[file.id] = {
        fileId: file.id,
        name: file.name,
        type: file.type,
        channel: file.channel,
        status: 'pending',
        recordCount: file.defaultRecordCount,
        previewData: []
      };
    });
    setFileStates(initialStates);
    setActiveFileIndex(0);
    setIsIngestingFile(false);
    setUploadProgress(0);
  }, [selectedSubProduct]);

  const activeFile = requiredFiles[activeFileIndex] || requiredFiles[0];

  const startIngestionSequence = (fileId?: string) => {
    setIsIngestingFile(true);
    setUploadProgress(15);

    if (fileId) {
      setFileStates((prev) => ({
        ...prev,
        [fileId]: {
          ...prev[fileId],
          status: 'fetching'
        }
      }));
    }

    setTimeout(() => setUploadProgress(48), 400);
    setTimeout(() => setUploadProgress(83), 850);

    setTimeout(() => {
      setUploadProgress(100);
      let nextPendingIdx = -1;
      let allDone = false;

      if (fileId) {
        const nextStates: Record<string, FileState> = {
          ...fileStates,
          [fileId]: {
            ...fileStates[fileId],
            status: 'success',
            recordCount:
              requiredFiles.find((rf) => rf.id === fileId)?.defaultRecordCount ||
              Math.floor(Math.random() * 5000 + 35000)
          }
        };
        setFileStates(nextStates);
        nextPendingIdx = requiredFiles.findIndex((rf) => nextStates[rf.id]?.status !== 'success');
        allDone = nextPendingIdx === -1;
      } else {
        setFileStates((prev) => {
          const updated = { ...prev };
          requiredFiles.forEach((rf) => {
            updated[rf.id] = {
              ...updated[rf.id],
              status: 'success',
              recordCount: rf.defaultRecordCount || Math.floor(Math.random() * 5000 + 35000)
            };
          });
          return updated;
        });
        allDone = true;
      }

      setTimeout(() => {
        setIsIngestingFile(false);
        setUploadProgress(0);
        if (allDone) {
          handleExecuteReconciliation();
        } else if (nextPendingIdx !== -1) {
          setActiveFileIndex(nextPendingIdx);
        }
      }, 450);
    }, 1350);
  };

  const handleFileUpload = (fileId: string) => startIngestionSequence(fileId);
  const handleAutoFetchGCP = (fileId: string) => startIngestionSequence(fileId);
  const handleStartAutoIngestRecon = () => startIngestionSequence();

  const handleExecuteReconciliation = () => {
    if (!selectedSubProduct || !selectedCategory) return;
    setIsProcessingRecon(true);

    setTimeout(() => {
      const baseRecordCount = selectedSubProduct.requiredFiles[0]?.defaultRecordCount || 15800;
      const { matchedRecords, mismatchedRecords, job } = generateReconDataset(
        selectedSubProduct.id,
        selectedSubProduct.name,
        selectedCategory.name,
        targetDate,
        targetCycle,
        baseRecordCount
      );

      setIsProcessingRecon(false);
      onReconciliationInitiated(
        selectedSubProduct,
        selectedCategory,
        targetDate,
        targetCycle,
        Object.values(fileStates),
        matchedRecords,
        mismatchedRecords,
        job
      );
    }, 650);
  };

  const cycleOptions = getCycleOptionsForCategory(selectedCategory?.id);

  useEffect(() => {
    setActiveVertical(initialVertical);
    const cats = CATEGORIES.filter((c) => c.verticalId === initialVertical);
    if (cats.length > 0) {
      setSelectedCategory(cats[0]);
      const subs = SUB_PRODUCTS.filter((sp) => sp.categoryId === cats[0].id);
      if (subs.length > 0) {
        setSelectedSubProduct(subs[0]);
      }
    }
  }, [initialVertical]);

  return (
    <div className="space-y-8">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold text-[#1b2a3e] tracking-[-0.03em] leading-tight">
            Product Reconciliation
          </h1>
          <p className="text-[14px] text-[#475569] mt-1">
            Select a product, set the settlement window, and ingest source files to run matching.
          </p>
        </div>
        <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-[#e2e8f0] text-[12px] font-medium text-[#475569] shadow-[0_1px_2px_rgba(0,0,0,0.03)] self-start sm:self-auto">
          {selectedCategory?.name} <span className="mx-1.5 text-[#94a3b8]">/</span> <span className="text-[#1b2a3e]">{selectedSubProduct?.name}</span>
        </span>
      </div>

      {/* Category Tiles */}
      {availableCategories.length > 1 && (
        <section className="space-y-2.5">
          <h2 className="text-[12px] font-medium text-[#475569] px-1">
            Category
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {availableCategories.map((cat) => {
              const isSelected = selectedCategory?.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className={`text-left rounded-[14px] p-4 transition-all duration-150 cursor-pointer flex flex-col justify-between gap-4 border ${
                    isSelected
                      ? 'bg-white border-[#10b981] shadow-[0_0_0_3px_rgba(16,185,129,0.15),0_1px_2px_rgba(0,0,0,0.04)]'
                      : 'bg-white border-[#e2e8f0] hover:border-[#cbd5e1] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className="w-9 h-9 rounded-[10px] flex items-center justify-center bg-[#e6f7f8] text-[#0e8696]"
                    >
                      {getCategoryIcon(cat.iconName)}
                    </div>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-[#10b981] text-white flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[2.75]" />
                      </span>
                    )}
                  </div>
                  <span className="text-[13.5px] font-semibold text-[#1b2a3e] tracking-[-0.01em] truncate">
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Sub-Product Grouped Grid */}
      <section className="space-y-2.5">
        <h2 className="text-[12px] font-medium text-[#475569] px-1">
          Sub-Product
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {availableSubProducts.map((sp) => {
            const isSelected = selectedSubProduct?.id === sp.id;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSelectedSubProduct(sp)}
                className={`rounded-[12px] px-4 py-3.5 transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 text-left border ${
                  isSelected
                    ? 'bg-emerald-50/30 border-[#10b981] shadow-[0_0_0_3px_rgba(16,185,129,0.15)]'
                    : 'bg-white border-[#e2e8f0] hover:border-[#cbd5e1] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                }`}
              >
                <span className="text-[13.5px] font-medium text-[#1b2a3e] truncate">{sp.name}</span>
                <span
                  className={`w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 transition ${
                    isSelected
                      ? 'bg-[#10b981] text-white'
                      : 'border border-slate-300 bg-white'
                  }`}
                >
                  {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Parameters Inset Group */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[12px] font-medium text-[#475569]">
            Settlement Parameters
          </h2>
          <span className="text-[12px] text-[#64748b] tabular-nums">
            {requiredFiles.length} source files
          </span>
        </div>

        <div className="hig-card p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="recon-date" className="block text-[12px] font-medium text-[#475569]">
              Business Date (T)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b] pointer-events-none" />
              <input
                id="recon-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-[10px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13.5px] text-[#1b2a3e] font-medium tabular-nums focus:outline-none transition"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="recon-cycle" className="block text-[12px] font-medium text-[#475569]">
              Settlement Cycle Window
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#64748b] pointer-events-none" />
              <select
                id="recon-cycle"
                value={targetCycle}
                onChange={(e) => setTargetCycle(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-[10px] bg-[#f0f4f8] border border-transparent focus:bg-white focus:border-[#119db0] focus:ring-3 focus:ring-[#119db0]/15 text-[13.5px] text-[#1b2a3e] font-medium focus:outline-none transition cursor-pointer"
              >
                {cycleOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* Source Files */}
      <section className="space-y-2.5">
        <h2 className="text-[12px] font-medium text-[#475569] px-1">
          Source Files
        </h2>

        {isAutoIngestCategory ? (
          <div className="hig-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-[11px] bg-[#f0f4f8] text-[#119db0] flex items-center justify-center shrink-0">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[15px] font-semibold text-[#1b2a3e] tracking-[-0.01em]">
                    Automatic Cloud Bucket Ingestion
                  </h3>
                  <p className="text-[13px] text-[#475569] mt-0.5">
                    All {requiredFiles.length} files for {selectedCategory.name} are retrieved directly from the configured bucket.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStartAutoIngestRecon}
                disabled={isIngestingFile || isProcessingRecon}
                className="px-4 py-2.5 rounded-full bg-[#00b074] hover:bg-[#009663] text-white font-medium text-[13px] transition cursor-pointer flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
              >
                {isIngestingFile ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span className="tabular-nums">Ingesting {uploadProgress}%</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Start Reconciliation</span>
                  </>
                )}
              </button>
            </div>

            <div className="rounded-[12px] bg-[#f0f4f8] divide-y divide-[#e2e8f0] sm:divide-y-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-2.5 sm:bg-transparent">
              {requiredFiles.map((rf, i) => (
                <div key={rf.id} className="p-3.5 sm:rounded-[11px] sm:bg-[#f0f4f8] flex sm:flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#64748b]">
                    <span className="tabular-nums">File {i + 1}</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#10b981]" />
                  </div>
                  <div className="font-medium text-[13px] text-[#1b2a3e] truncate">{rf.name}</div>
                  <div className="text-[11px] text-[#10b981] hidden sm:block">Ready to fetch</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="hig-card overflow-hidden">
            {/* Segmented File Switcher */}
            <div className="px-5 pt-5 pb-1 overflow-x-auto">
              <div className="hig-segmented inline-flex items-center gap-0.5 min-w-max">
                {requiredFiles.map((file, idx) => {
                  const isTabActive = activeFileIndex === idx;
                  const isFileDone = fileStates[file.id]?.status === 'success';
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setActiveFileIndex(idx)}
                      className={`px-3.5 py-1.5 rounded-[7px] text-[12.5px] font-medium whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                        isTabActive
                          ? 'hig-segmented-active'
                          : 'text-[#475569] hover:text-[#1b2a3e]'
                      }`}
                    >
                      {isFileDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#10b981] shrink-0" />
                      ) : (
                        <span className="tabular-nums text-[#64748b]">{idx + 1}.</span>
                      )}
                      <span>{file.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeFile && (
              <div className="p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-[11px] bg-[#f0f4f8] text-[#475569] flex items-center justify-center shrink-0">
                      <FileText className="w-[18px] h-[18px]" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-[15px] font-semibold text-[#1b2a3e] tracking-[-0.01em]">
                          {activeFile.name}
                        </h3>
                        <span className="text-[11px] font-medium text-[#475569] bg-[#f0f4f8] px-2 py-0.5 rounded-full">
                          {activeFile.type === 'counterparty' ? 'Counterparty Bank' : 'Internal Log'}
                        </span>
                      </div>
                      <p className="text-[12.5px] text-[#475569] mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>Source {activeFileIndex + 1} of {requiredFiles.length} · {activeFile.channel}</span>
                        {fileStates[activeFile.id]?.status === 'success' && (
                          <span className="inline-flex items-center gap-1 text-[#047857] font-medium">
                            · <CheckCircle2 className="w-3 h-3" /> Loaded
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        exportSampleFile('xlsx', `sample_${activeFile.id || 'npci'}_format`);
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] font-medium text-[12px] transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#475569]" />
                      <span>Sample .xlsx</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        exportSampleFile('csv', `sample_${activeFile.id || 'npci'}_format`);
                      }}
                      className="px-3 py-1.5 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#475569] font-medium text-[12px] transition cursor-pointer"
                    >
                      .csv
                    </button>
                  </div>
                </div>

                {isIngestingFile ? (
                  <div className="rounded-[14px] bg-[#f0f4f8] py-12 px-6 text-center space-y-4">
                    <Loader2 className="w-6 h-6 animate-spin text-[#119db0] mx-auto" />
                    <div className="space-y-1">
                      <h4 className="font-semibold text-[15px] text-[#1b2a3e]">
                        Ingesting source file{hasInternalFiles ? ' & backend logs' : ''}
                      </h4>
                      <p className="text-[13px] text-[#475569]">
                        {hasInternalFiles
                          ? 'Fetching corresponding Switch and Middleware journals from the bucket.'
                          : 'Validating schema and parsing transaction records.'}
                      </p>
                    </div>

                    <div className="max-w-sm mx-auto space-y-2">
                      <div className="w-full h-1.5 bg-[#e2e8f0] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#119db0] rounded-full transition-all duration-300 ease-out"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                      <p className="text-[12px] font-medium text-[#475569] tabular-nums">
                        {uploadProgress}%
                      </p>
                    </div>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleFileUpload(activeFile.id);
                    }}
                    className="rounded-[14px] border border-dashed border-[#38bdf8]/60 bg-[#f8fafc] hover:bg-[#f0f4f8]/70 transition py-11 px-6 text-center space-y-3.5"
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={() => handleFileUpload(activeFile.id)}
                      className="hidden"
                      accept=".csv,.xlsx,.txt"
                    />

                    <div className="w-11 h-11 rounded-full bg-white border border-[#e2e8f0] shadow-[0_1px_3px_rgba(0,0,0,0.05)] text-[#475569] flex items-center justify-center mx-auto">
                      <UploadCloud className="w-5 h-5" />
                    </div>

                    <div className="space-y-0.5">
                      <h4 className="font-medium text-[14px] text-[#1b2a3e]">
                        Drop {activeFile.name} to upload
                      </h4>
                      <p className="text-[12.5px] text-[#64748b]">
                        Supports .csv, .txt, and .xlsx files
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (fileInputRef.current) {
                            fileInputRef.current.click();
                          } else {
                            handleFileUpload(activeFile.id);
                          }
                        }}
                        className="px-5 py-2 rounded-full bg-[#119db0] hover:bg-[#0e8696] text-white font-medium text-[13px] transition cursor-pointer"
                      >
                        Choose File
                      </button>

                      {activeFile.type === 'internal' && (
                        <button
                          type="button"
                          onClick={() => handleAutoFetchGCP(activeFile.id)}
                          className="px-4 py-2 rounded-full bg-[#f0f4f8] hover:bg-[#e2e8f0] text-[#1b2a3e] font-medium text-[13px] transition cursor-pointer flex items-center gap-1.5"
                        >
                          <Server className="w-3.5 h-3.5 text-[#475569]" />
                          <span>Fetch from GCP Bucket</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
