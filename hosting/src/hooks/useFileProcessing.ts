import { useState, useCallback } from 'react';
import type { XMLFile, BatchFileResult } from '../types/common';

export type ProgressStage = 'upload' | 'conversion' | 'submission' | 'confirmation' | null;

export function useFileProcessing() {
  const [uploadedFiles, setUploadedFiles] = useState<XMLFile[]>([]);
  const [selectedModelo, setSelectedModelo] = useState<'55' | '57'>('55');
  const [cteOperacao, setCteOperacao] = useState<0 | 1 | null>(null);

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentProgressStage, setCurrentProgressStage] = useState<ProgressStage>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [conversionProgress, setConversionProgress] = useState(0);
  const [submissionProgress, setSubmissionProgress] = useState(0);
  const [confirmationProgress, setConfirmationProgress] = useState(0);
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [batchFileResults, setBatchFileResults] = useState<BatchFileResult[]>([]);
  const [processLogs, setProcessLogs] = useState<string[]>([]);

  const handleRemoveFile = useCallback((fileId: string) => {
    setUploadedFiles((prev) => prev.filter((f) => f.id !== fileId));
  }, []);

  const handleModeloChange = useCallback((modelo: '55' | '57') => {
    setSelectedModelo(modelo);
    setCteOperacao(null);
    setUploadedFiles([]);
  }, []);

  const resetProgress = useCallback(() => {
    setCurrentProgressStage(null);
    setUploadProgress(0);
    setConversionProgress(0);
    setSubmissionProgress(0);
    setConfirmationProgress(0);
    setProcessingError(null);
  }, []);

  return {
    // Files
    uploadedFiles,
    setUploadedFiles,
    selectedModelo,
    setSelectedModelo,
    cteOperacao,
    setCteOperacao,
    handleRemoveFile,
    handleModeloChange,

    // Processing
    isProcessing,
    setIsProcessing,
    currentProgressStage,
    setCurrentProgressStage,
    uploadProgress,
    setUploadProgress,
    conversionProgress,
    setConversionProgress,
    submissionProgress,
    setSubmissionProgress,
    confirmationProgress,
    setConfirmationProgress,
    processingError,
    setProcessingError,
    batchFileResults,
    setBatchFileResults,
    processLogs,
    setProcessLogs,

    // Utilities
    resetProgress,
  };
}
